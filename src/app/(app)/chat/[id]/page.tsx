import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";
import { greetingFor } from "@/lib/greeting";
import { modelLabel } from "@/lib/chat-page";
import { ChatView, type UiMessage } from "@/components/chat-view";

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [conversation] = await db
    .select({ c: schema.conversations, projectName: schema.projects.name })
    .from(schema.conversations)
    .leftJoin(schema.projects, eq(schema.projects.id, schema.conversations.projectId))
    .where(and(eq(schema.conversations.id, id), eq(schema.conversations.userId, user.id)));
  if (!conversation) notFound();

  const [settings, rows] = await Promise.all([
    getSettings(user.id),
    db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.conversationId, id))
      .orderBy(asc(schema.messages.createdAt)),
  ]);
  const initial: UiMessage[] = rows.map((r) => ({
    id: r.id,
    role: r.role as UiMessage["role"],
    content: r.content,
    model: r.model,
  }));

  return (
    <ChatView
      key={id}
      conversationId={id}
      initialMessages={initial}
      projectId={conversation.c.projectId}
      projectName={conversation.projectName}
      modelLabel={modelLabel(settings.defaultModel)}
      greeting={greetingFor(settings.preferredAddress || settings.displayName, settings.timezone)}
    />
  );
}
