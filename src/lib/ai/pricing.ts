import type { Usage } from "./types";

/**
 * Preços em US$ por 1 milhão de tokens (fonte: tabela oficial da Anthropic, ref. nov/2026).
 * `cacheWrite` é estimado em 1,25× a entrada (cache de 5 minutos).
 * Atualize esta tabela quando os preços mudarem — ela é a única fonte de verdade do app.
 */
export const PRICING: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  // Haiku 5.5: preço até 100 mil tokens de entrada por requisição. Leitura de cache estimada.
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "astra-demo": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};

export function costUsd(model: string, usage: Usage): number {
  const p = PRICING[model];
  if (!p) return 0;
  return (
    (usage.inputTokens * p.input +
      usage.outputTokens * p.output +
      usage.cacheReadTokens * p.cacheRead +
      usage.cacheWriteTokens * p.cacheWrite) /
    1_000_000
  );
}
