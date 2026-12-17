import Link from "next/link";
import { and, desc, eq, ilike } from "drizzle-orm";
import { MessageSquarePlus, Trash2 } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";
import { PageHeader, PageShell } from "@/components/page-header";
import { ConfirmButton } from "@/components/form-bits";
import { deleteConversation } from "../actions";

export const metadata = { title: "Histórico" };

export default async function ConversationsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  const { q } = await searchParams;
  const term = q?.trim().slice(0, 100);

  const rows = await db
    .select({ c: schema.conversations, projectName: schema.projects.name })
    .from(schema.conversations)
    .leftJoin(schema.projects, eq(schema.projects.id, schema.conversations.projectId))
    .where(
      and(
        eq(schema.conversations.userId, user.id),
        term ? ilike(schema.conversations.title, `%${term.replace(/[%_\\]/g, "\\$&")}%`) : undefined,
      ),
    )
    .orderBy(desc(schema.conversations.updatedAt))
    .limit(200);

  const fmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone: settings.timezone, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
  });

  return (
    <PageShell narrow>
      <PageHeader
        title="Histórico de conversas"
        subtitle="Todas as suas conversas com a Astra, da mais recente para a mais antiga."
        actions={
          <Link href="/chat" className="btn-primary">
            <MessageSquarePlus size={16} /> Nova conversa
          </Link>
        }
      />
      <form className="mb-6">
        <label htmlFor="q" className="sr-only">Buscar por título</label>
        <input id="q" name="q" defaultValue={term} placeholder="Buscar por título…" className="input" />
      </form>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{term ? "Nada encontrado." : "Nenhuma conversa ainda."}</p>
      ) : (
        <ul className="card divide-y divide-line">
          {rows.map(({ c, projectName }) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3">
              <Link href={`/chat/${c.id}`} className="min-w-0 flex-1 hover:text-electric">
                <p className="truncate text-sm font-medium">{c.title}</p>
                <p className="mt-0.5 text-xs text-faint">
                  {fmt.format(c.updatedAt)}
                  {projectName && <> · {projectName}</>}
                </p>
              </Link>
              <form action={deleteConversation}>
                <input type="hidden" name="id" value={c.id} />
                <ConfirmButton message="Excluir esta conversa definitivamente?" className="rounded-md p-2 text-faint hover:bg-danger/10 hover:text-danger">
                  <Trash2 size={15} />
                  <span className="sr-only">Excluir</span>
                </ConfirmButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
