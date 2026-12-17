import "server-only";
import { and, desc, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { escapeXml } from "../ai/persona";

type Memory = typeof schema.memories.$inferSelect;

const STABLE_LIMIT_CHARS = 6000;
const RELEVANT_LIMIT = 12;

function shareable(userId: string) {
  return and(
    eq(schema.memories.userId, userId),
    eq(schema.memories.shareWithAi, true),
    ne(schema.memories.sensitivity, "restrita"),
    or(isNull(schema.memories.expiresAt), gt(schema.memories.expiresAt, new Date())),
  );
}

export function formatMemories(tag: string, items: Memory[], limitChars: number) {
  if (items.length === 0) return "";
  let used = 0;
  const lines: string[] = [];
  for (const m of items) {
    const line = `<memoria tipo="${m.kind}" camada="${m.layer}" confianca="${m.confidence.toFixed(1)}" atualizada="${m.updatedAt
      .toISOString()
      .slice(0, 10)}">${escapeXml(m.content)}</memoria>`;
    if (used + line.length > limitChars) break;
    used += line.length;
    lines.push(line);
  }
  return `<${tag}>\n${lines.join("\n")}\n</${tag}>`;
}

/**
 * Memórias estáveis: fixadas + camada pessoal (+ memórias do projeto ativo).
 * Vão no prompt de sistema, que muda pouco e por isso aproveita o cache.
 */
export async function stableMemories(userId: string, projectId: string | null) {
  const rows = await db
    .select()
    .from(schema.memories)
    .where(
      and(
        shareable(userId),
        or(
          eq(schema.memories.pinned, true),
          and(eq(schema.memories.layer, "pessoal"), isNull(schema.memories.projectId)),
          projectId ? eq(schema.memories.projectId, projectId) : sql`false`,
        ),
      ),
    )
    .orderBy(desc(schema.memories.pinned), desc(schema.memories.updatedAt))
    .limit(80);
  return { ids: new Set(rows.map((r) => r.id)), block: formatMemories("memorias", rows, STABLE_LIMIT_CHARS) };
}

/**
 * Memórias relevantes para a mensagem atual (busca textual em português no PostgreSQL).
 * Na Fase 2 esta função ganha busca semântica com pgvector, mantendo a mesma assinatura.
 */
export async function relevantMemories(userId: string, query: string, exclude: Set<string>) {
  const q = query.slice(0, 500);
  if (q.trim().length < 3) return "";
  // Qualquer termo relevante (OU), ordenado por relevância. Perguntas naturais raramente contêm todas as palavras.
  const tsq = sql`to_tsquery('portuguese', replace(plainto_tsquery('portuguese', ${q})::text, '&', '|'))`;
  const rank = sql<number>`ts_rank(to_tsvector('portuguese', ${schema.memories.content}), ${tsq})`;
  const rows = await db
    .select()
    .from(schema.memories)
    .where(
      and(
        shareable(userId),
        sql`to_tsvector('portuguese', ${schema.memories.content}) @@ ${tsq}`,
      ),
    )
    .orderBy(desc(rank))
    .limit(RELEVANT_LIMIT + exclude.size);
  const fresh = rows.filter((r) => !exclude.has(r.id)).slice(0, RELEVANT_LIMIT);
  return formatMemories("contexto_recuperado", fresh, 3000);
}
