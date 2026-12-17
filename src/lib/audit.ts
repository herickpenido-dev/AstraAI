import "server-only";
import { db, schema } from "./db";
import { clientInfo } from "./auth/session";

/** Registro de atividades. Nunca grave senhas, códigos ou conteúdo sensível em `detail`. */
export async function audit(userId: string | null, action: string, detail: Record<string, unknown> = {}) {
  try {
    const { ip } = await clientInfo();
    await db.insert(schema.auditLog).values({ userId, action, detail, ip });
  } catch (err) {
    console.error("[audit] falha ao registrar", action, err);
  }
}
