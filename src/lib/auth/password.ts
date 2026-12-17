import "server-only";
import { hash, verify } from "@node-rs/argon2";

// Parâmetros recomendados pela OWASP para Argon2id (m=19 MiB, t=2, p=1).
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const MIN_PASSWORD_LENGTH = 12;

export function hashPassword(password: string) {
  return hash(password, OPTIONS);
}

export async function verifyPassword(hashed: string, password: string) {
  try {
    return await verify(hashed, password);
  } catch {
    return false;
  }
}

/** Hash fixo usado para gastar o mesmo tempo quando o e-mail não existe (evita enumeração). */
let dummy: Promise<string> | null = null;
export function dummyHash() {
  dummy ??= hashPassword("astra-dummy-password-for-timing");
  return dummy;
}
