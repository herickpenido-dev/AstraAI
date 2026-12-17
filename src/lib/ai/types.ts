/**
 * Contrato neutro entre a Astra e qualquer provedor de IA.
 * Cada provedor (Anthropic, OpenAI, Gemini, local...) implementa `AIProvider`.
 * A identidade e a memória da Astra vivem fora do provedor: são montadas pelo orquestrador.
 */

export type ChatRole = "user" | "assistant";

export interface ChatTurn {
  role: ChatRole;
  content: string;
}

export type Effort = "low" | "medium" | "high";

export interface ChatRequest {
  model: string;
  system: string;
  messages: ChatTurn[];
  /** Contexto variável (memórias relevantes para esta pergunta). Vai depois da última mensagem. */
  context?: string;
  effort: Effort;
  maxTokens: number;
  signal?: AbortSignal;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "done"; usage: Usage; model: string; stopReason: string | null };

export interface ModelInfo {
  id: string;
  label: string;
  provider: string;
  tier: "premium" | "equilibrado" | "economico" | "demo";
  description: string;
}

export interface AIProvider {
  id: string;
  label: string;
  isAvailable(): boolean;
  models(): ModelInfo[];
  stream(req: ChatRequest): AsyncGenerator<StreamEvent>;
}

/** Falha de provedor. `retryable` indica se vale tentar o próximo modelo da cadeia. */
export class ProviderError extends Error {
  constructor(message: string, readonly retryable: boolean, readonly provider: string) {
    super(message);
  }
}
