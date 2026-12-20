import { desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { userFromRequest } from "@/lib/auth/session";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/** Exportação dos dados do usuário (portabilidade — LGPD art. 18, V). Nunca inclui hash de senha ou semente MFA. */
export async function GET(request: Request) {
  const user = await userFromRequest();
  if (!user) return Response.json({ error: "Não autenticado" }, { status: 401 });
  const onlyMemories = new URL(request.url).searchParams.get("tipo") === "memorias";

  const memories = await db
    .select({
      content: schema.memories.content,
      layer: schema.memories.layer,
      kind: schema.memories.kind,
      sensitivity: schema.memories.sensitivity,
      confidence: schema.memories.confidence,
      shareWithAi: schema.memories.shareWithAi,
      pinned: schema.memories.pinned,
      source: schema.memories.source,
      expiresAt: schema.memories.expiresAt,
      createdAt: schema.memories.createdAt,
      updatedAt: schema.memories.updatedAt,
    })
    .from(schema.memories)
    .where(eq(schema.memories.userId, user.id));

  let payload: Record<string, unknown> = { formato: "astraai-export-v1", exportadoEm: new Date().toISOString(), memories };

  if (!onlyMemories) {
    const [settings, projects, conversations, usage, finance] = await Promise.all([
      db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, user.id)),
      db.select().from(schema.projects).where(eq(schema.projects.userId, user.id)),
      db.select().from(schema.conversations).where(eq(schema.conversations.userId, user.id)),
      db.select().from(schema.usageEvents).where(eq(schema.usageEvents.userId, user.id)).orderBy(desc(schema.usageEvents.createdAt)),
      db.select({ state: schema.financeStates.state }).from(schema.financeStates).where(eq(schema.financeStates.userId, user.id)),
    ]);
    const ids = conversations.map((c) => c.id);
    const msgs = ids.length
      ? await db.select().from(schema.messages).where(inArray(schema.messages.conversationId, ids))
      : [];
    payload = {
      ...payload,
      conta: { email: user.email, criadaEm: user.createdAt },
      configuracoes: settings[0] ?? null,
      projects,
      conversations: conversations.map((c) => ({ ...c, messages: msgs.filter((m) => m.conversationId === c.id) })),
      usage,
      financas: finance[0]?.state ?? null,
    };
  }

  await audit(user.id, onlyMemories ? "exportacao.memorias" : "exportacao.completa");
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="astraai-${onlyMemories ? "memorias" : "dados"}-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
