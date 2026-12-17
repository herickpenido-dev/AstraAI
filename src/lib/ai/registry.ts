import "server-only";
import type { AIProvider, ModelInfo } from "./types";
import { anthropicProvider } from "./providers/anthropic";
import { demoProvider } from "./providers/demo";

/**
 * Registro de provedores. Para adicionar OpenAI, Gemini ou um modelo local,
 * crie um arquivo em ./providers implementando AIProvider e inclua-o aqui.
 */
const PROVIDERS: AIProvider[] = [anthropicProvider, demoProvider];

export function availableModels(): ModelInfo[] {
  return PROVIDERS.filter((p) => p.isAvailable()).flatMap((p) => p.models());
}

export function providerForModel(modelId: string): AIProvider | null {
  return PROVIDERS.find((p) => p.isAvailable() && p.models().some((m) => m.id === modelId)) ?? null;
}

/**
 * Cadeia de alternância: se o modelo escolhido falhar antes de começar a responder,
 * tenta os seguintes. Nunca cai para o modo demonstração silenciosamente.
 */
export function fallbackChain(preferred: string): string[] {
  const order = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];
  const chain = [preferred, ...order.filter((m) => m !== preferred)];
  const available = new Set(availableModels().map((m) => m.id));
  const filtered = chain.filter((m) => available.has(m));
  if (preferred === "astra-demo") return available.has("astra-demo") ? ["astra-demo"] : [];
  return filtered.filter((m) => m !== "astra-demo");
}

/** Modelo efetivo: o preferido, se disponível; senão o primeiro disponível. */
export function resolveModel(preferred: string): string | null {
  const ids = availableModels().map((m) => m.id);
  if (ids.includes(preferred)) return preferred;
  return ids.find((id) => id !== "astra-demo") ?? ids[0] ?? null;
}
