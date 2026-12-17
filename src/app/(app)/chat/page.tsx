import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";
import { greetingFor } from "@/lib/greeting";
import { modelLabel } from "@/lib/chat-page";
import { ChatView } from "@/components/chat-view";

export const metadata = { title: "Nova conversa" };

export default async function NewChatPage({ searchParams }: { searchParams: Promise<{ projeto?: string }> }) {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  const { projeto } = await searchParams;

  let project: { id: string; name: string } | undefined;
  if (projeto && /^[0-9a-f-]{36}$/i.test(projeto)) {
    [project] = await db
      .select({ id: schema.projects.id, name: schema.projects.name })
      .from(schema.projects)
      .where(and(eq(schema.projects.id, projeto), eq(schema.projects.userId, user.id)));
  }

  return (
    <ChatView
      key={project?.id ?? "geral"}
      conversationId={null}
      initialMessages={[]}
      projectId={project?.id ?? null}
      projectName={project?.name}
      modelLabel={modelLabel(settings.defaultModel)}
      greeting={greetingFor(settings.preferredAddress || settings.displayName, settings.timezone)}
    />
  );
}
