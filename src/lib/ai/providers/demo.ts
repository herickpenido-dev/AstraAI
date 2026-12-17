import "server-only";
import { env } from "../../env";
import type { AIProvider, ChatRequest, StreamEvent } from "../types";

/**
 * Provedor de DEMONSTRAÇÃO. Não usa IA: devolve um texto fixo que deixa isso explícito.
 * Serve para testar a interface, o histórico, a memória e o controle de custos sem gastar nada.
 */
export const demoProvider: AIProvider = {
  id: "demo",
  label: "Demonstração",
  isAvailable: () => env().ALLOW_DEMO_PROVIDER === "true",
  models: () => [
    {
      id: "astra-demo",
      label: "Modo demonstração",
      provider: "demo",
      tier: "demo",
      description: "Respostas simuladas, sem IA real e sem custo. Apenas para testes.",
    },
  ],

  async *stream(req: ChatRequest): AsyncGenerator<StreamEvent> {
    const last = req.messages.at(-1)?.content ?? "";
    const stable = (req.system.match(/<memoria /g) ?? []).length;
    const relevant = ((req.context ?? "").match(/<memoria /g) ?? []).length;
    const text = [
      "**[MODO DEMONSTRAÇÃO — esta resposta não foi gerada por IA]**",
      "",
      `Recebi sua mensagem (${last.length} caracteres). O fluxo completo funcionou: autenticação, histórico ` +
        `(${req.messages.length} mensagem(ns)), ${stable} memória(s) permanente(s), ${relevant} memória(s) ` +
        `relevante(s) recuperada(s) pela busca e registro de custo.`,
      "",
      "Para respostas reais, configure `ANTHROPIC_API_KEY` no servidor e escolha um modelo Claude em **Configurações**.",
    ].join("\n");

    for (const chunk of text.match(/[\s\S]{1,24}/g) ?? []) {
      if (req.signal?.aborted) return;
      await new Promise((r) => setTimeout(r, 15));
      yield { type: "text", text: chunk };
    }
    yield {
      type: "done",
      model: "astra-demo",
      stopReason: "end_turn",
      usage: {
        inputTokens: Math.ceil((req.system.length + (req.context?.length ?? 0) + last.length) / 4),
        outputTokens: Math.ceil(text.length / 4),
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      },
    };
  },
};
