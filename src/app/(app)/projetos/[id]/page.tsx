import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { MessageSquarePlus, Trash2 } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { PageHeader, PageShell } from "@/components/page-header";
import { ActionForm, ConfirmButton } from "@/components/form-bits";
import { ProjectFields } from "@/components/project-fields";
import { deleteProject, updateProject } from "../../actions";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [project] = await db
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.id, id), eq(schema.projects.userId, user.id)));
  if (!project) notFound();

  const [conversations, memories] = await Promise.all([
    db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.projectId, id))
      .orderBy(desc(schema.conversations.updatedAt))
      .limit(50),
    db
      .select()
      .from(schema.memories)
      .where(eq(schema.memories.projectId, id))
      .orderBy(desc(schema.memories.updatedAt))
      .limit(50),
  ]);

  return (
    <PageShell>
      <p className="mb-2 text-sm text-muted">
        <Link href="/projetos" className="hover:text-soft">Projetos</Link> /
      </p>
      <PageHeader
        title={project.name}
        subtitle={project.description || undefined}
        actions={
          <Link href={`/chat?projeto=${project.id}`} className="btn-primary">
            <MessageSquarePlus size={16} /> Conversar neste projeto
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card h-fit p-5">
          <h2 className="mb-4 font-semibold">Configuração</h2>
          <ActionForm action={updateProject} submit="Salvar">
            <ProjectFields d={project} />
          </ActionForm>
          <form action={deleteProject} className="mt-6 border-t border-line pt-4">
            <input type="hidden" name="id" value={project.id} />
            <ConfirmButton message="Excluir o projeto e suas memórias? As conversas serão mantidas sem projeto.">
              <Trash2 size={14} /> Excluir projeto
            </ConfirmButton>
          </form>
        </section>
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Conversas</h2>
            {conversations.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma conversa neste projeto.</p>
            ) : (
              <ul className="divide-y divide-line">
                {conversations.map((c) => (
                  <li key={c.id}>
                    <Link href={`/chat/${c.id}`} className="block truncate py-2.5 text-sm hover:text-electric">{c.title}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Memórias do projeto</h2>
              <Link href="/memoria?camada=projeto" className="text-xs text-muted hover:text-soft">Gerenciar</Link>
            </div>
            {memories.length === 0 ? (
              <p className="text-sm text-muted">
                Nenhuma memória. No chat do projeto, use <code className="text-teal">/lembrar …</code>.
              </p>
            ) : (
              <ul className="space-y-2">
                {memories.map((m) => (
                  <li key={m.id} className="rounded-lg border border-line px-3 py-2 text-sm">{m.content}</li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </PageShell>
  );
}
