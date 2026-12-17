import "server-only";
import { generateSecret, generateURI, verifySync } from "otplib";

export function newTotpSecret() {
  return generateSecret();
}

export function totpUri(secret: string, label: string) {
  return generateURI({ issuer: "AstraAI", label, secret });
}

/**
 * Valida o código e devolve o passo de tempo usado (para impedir reutilização).
 * Tolera ±1 passo (30 s) de diferença de relógio.
 */
export function checkTotp(secret: string, token: string, lastStep: number | null): { ok: boolean; step?: number } {
  const clean = token.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return { ok: false };
  const result = verifySync({ secret, token: clean, epochTolerance: 30 });
  if (!result.valid) return { ok: false };
  const step = "timeStep" in result && typeof result.timeStep === "number"
    ? result.timeStep + (typeof result.delta === "number" ? result.delta : 0)
    : Math.floor(Date.now() / 30000);
  if (lastStep !== null && step <= lastStep) return { ok: false };
  return { ok: true, step };
}
