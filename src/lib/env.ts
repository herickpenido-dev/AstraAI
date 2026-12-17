import "server-only";
import { z } from "zod";

/**
 * Variáveis de ambiente validadas no servidor.
 * Nenhuma chave aqui é exposta ao navegador (não usamos o prefixo NEXT_PUBLIC_).
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL é obrigatória"),
  APP_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "APP_ENCRYPTION_KEY deve ter 64 caracteres hexadecimais (32 bytes)"),
  SETUP_TOKEN: z.string().min(16, "SETUP_TOKEN deve ter ao menos 16 caracteres"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ALLOW_DEMO_PROVIDER: z.enum(["true", "false"]).default("true"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

let cached: z.infer<typeof schema> | null = null;

export function env() {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}
