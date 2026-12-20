import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { emptyState, validateState, type FinanceState } from "./core";

/** Lê a carteira do usuário (cria uma vazia na primeira vez). */
export async function loadFinance(userId: string): Promise<{ state: FinanceState; rev: number }> {
  const [row] = await db.select().from(schema.financeStates).where(eq(schema.financeStates.userId, userId));
  if (row) return { state: validateState(row.state), rev: row.rev };
  await db.insert(schema.financeStates).values({ userId, state: emptyState(), rev: 0 }).onConflictDoNothing();
  return { state: emptyState(), rev: 0 };
}

/**
 * Aplica uma alteração de forma atômica. Se outra aba ou dispositivo salvou no
 * meio do caminho, nada é gravado e o usuário é avisado (controle otimista por `rev`).
 */
export async function updateFinance(userId: string, mutate: (s: FinanceState) => FinanceState) {
  const { state, rev } = await loadFinance(userId);
  const next = validateState(mutate(state));
  const updated = await db
    .update(schema.financeStates)
    .set({ state: next, rev: sql`${schema.financeStates.rev} + 1`, updatedAt: new Date() })
    .where(and(eq(schema.financeStates.userId, userId), eq(schema.financeStates.rev, rev)))
    .returning({ rev: schema.financeStates.rev });
  if (!updated.length) throw Error("A carteira foi alterada em outra janela. Recarregue a página e tente de novo.");
  return next;
}
