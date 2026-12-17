import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "../../env";
import { ProviderError, type AIProvider, type ChatRequest, type ModelInfo, type StreamEvent } from "../types";

const MODELS: ModelInfo[] = [
  {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    provider: "anthropic",
    tier: "premium",
    description: "Máxima qualidade para estratégia, análise e textos longos.",
  },
  {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    provider: "anthropic",
    tier: "equilibrado",
    description: "Rápido e capaz; metade do custo do Opus.",
  },
  {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    provider: "anthropic",
    tier: "economico",
    description: "Muito barato; ideal para tarefas simples e rotinas automáticas.",
  },
];

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, maxRetries: 2 });
  return client;
}

function toProviderError(err: unknown): unknown {
  if (err instanceof Anthropic.RateLimitError) {
    return new ProviderError("Limite de uso do provedor atingido. Tente novamente em instantes.", true, "anthropic");
  }
  if (err instanceof Anthropic.AuthenticationError) {
    return new ProviderError("Chave da API Anthropic inválida ou expirada.", false, "anthropic");
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new ProviderError("Falha de conexão com a Anthropic.", true, "anthropic");
  }
  if (err instanceof Anthropic.APIError) {
    const retryable = typeof err.status === "number" && (err.status >= 500 || err.status === 404);
    return new ProviderError(`Erro do provedor Anthropic (${err.status ?? "?"}).`, retryable, "anthropic");
  }
  return err;
}

export const anthropicProvider: AIProvider = {
  id: "anthropic",
  label: "Anthropic",
  isAvailable: () => Boolean(env().ANTHROPIC_API_KEY),
  models: () => MODELS,

  async *stream(req: ChatRequest): AsyncGenerator<StreamEvent> {
    try {
      const stream = getClient().beta.messages.stream(
        {
          model: req.model,
          max_tokens: req.maxTokens,
          // Cache automático do prefixo estável (sistema + histórico) — reduz custo em conversas longas.
          cache_control: { type: "ephemeral" },
          system: req.system,
          // O contexto variável entra como mensagem de sistema no fim: preserva o cache do prefixo.
          messages: req.context
            ? [...req.messages, { role: "system" as const, content: req.context }]
            : req.messages,
          thinking: { type: "adaptive" },
          output_config: { effort: req.effort },
          // Se o modelo recusar por política de segurança, a API tenta um modelo alternativo na mesma chamada.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { signal: req.signal },
      );

      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield { type: "text", text: event.delta.text };
        }
      }
      const final = await stream.finalMessage();
      const u = final.usage;
      if (final.stop_reason === "refusal") {
        yield { type: "text", text: "\n\n_[A solicitação foi recusada pelas políticas do provedor.]_" };
      } else if (final.stop_reason === "max_tokens") {
        yield { type: "text", text: "\n\n_[Resposta interrompida pelo limite de tamanho.]_" };
      }
      yield {
        type: "done",
        model: final.model,
        stopReason: final.stop_reason,
        usage: {
          inputTokens: u.input_tokens ?? 0,
          outputTokens: u.output_tokens ?? 0,
          cacheReadTokens: u.cache_read_input_tokens ?? 0,
          cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
        },
      };
    } catch (err) {
      throw toProviderError(err);
    }
  },
};
