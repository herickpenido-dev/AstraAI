import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { PageHeader, PageShell } from "@/components/page-header";
import { ActionForm } from "@/components/form-bits";
import { ProjectFields } from "@/components/project-fields";
import { createProject } from "../actions";

export const metadata = { title: "Projetos" };

const STATUS: Record<string, string> = { ativo: "text-teal", pausado: "text-warn", concluido: "text-faint" };

export default async function ProjectsPage() {
  const user = await requireUser();
  const rows = await db
    .select({
      p: schema.projects,
      conversations: sql<number>`(select count(*)::int from ${schema.conversations} c where c.project_id = ${schema.projects.id})`,
      memories: sql<number>`(select count(*)::int from ${schema.memories} m where m.project_id = ${schema.projects.id})`,
    })
    .from(schema.projects)
    .where(eq(schema.projects.userId, user.id))
    .orderBy(desc(schema.projects.updatedAt));

  return (
    <PageShell>
      <PageHeader
        title="Projetos"
        subtitle="Cada projeto tem instruções, conversas e memórias próprias. A Astra usa esse contexto automaticamente."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card h-fit p-5">
          <h2 className="mb-4 font-semibold">Novo projeto</h2>
          <ActionForm action={createProject} submit="Criar projeto">
            <ProjectFields />
          </ActionForm>
        </section>
        <section className="grid gap-3 sm:grid-cols-2 lg:col-span-2 lg:content-start">
          {rows.length === 0 && <p className="card p-6 text-sm text-muted sm:col-span-2">Nenhum projeto ainda.</p>}
          {rows.map(({ p, conversations, memories }) => (
            <Link key={p.id} href={`/projetos/${p.id}`} className="card block p-5 hover:border-line-strong">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{p.name}</h3>
                <span className={`text-xs font-semibold capitalize ${STATUS[p.status] ?? ""}`}>{p.status}</span>
              </div>
              {p.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{p.description}</p>}
              <p className="mt-4 text-xs text-faint">
                {conversations} conversa(s) · {memories} memória(s)
              </p>
            </Link>
          ))}
        </section>
      </div>
    </PageShell>
  );
}
