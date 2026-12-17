import Link from "next/link";
import { and, desc, eq, sql } from "drizzle-orm";
import { Download, Pin, ShieldAlert, Trash2 } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { PageHeader, PageShell } from "@/components/page-header";
import { ActionForm, ConfirmButton } from "@/components/form-bits";
import { KINDS, LAYERS, MemoryFields, SENSITIVITY } from "@/components/memory-fields";
import { createMemory, deleteMemory, importMemories, updateMemory } from "../actions";

export const metadata = { title: "Memória" };

const label = (list: readonly (readonly [string, string])[], v: string) => list.find(([k]) => k === v)?.[1] ?? v;

export default async function MemoryPage({ searchParams }: { searchParams: Promise<{ camada?: string; q?: string }> }) {
  const user = await requireUser();
  const { camada, q } = await searchParams;
  const layer = LAYERS.some(([k]) => k === camada) ? (camada as (typeof LAYERS)[number][0]) : undefined;
  const term = q?.trim().slice(0, 200);

  const [rows, projects, counts] = await Promise.all([
    db
      .select({ m: schema.memories, projectName: schema.projects.name })
      .from(schema.memories)
      .leftJoin(schema.projects, eq(schema.projects.id, schema.memories.projectId))
      .where(
        and(
          eq(schema.memories.userId, user.id),
          layer ? eq(schema.memories.layer, layer) : undefined,
          term ? sql`${schema.memories.content} ilike ${"%" + term.replace(/[%_\\]/g, "\\$&") + "%"}` : undefined,
        ),
      )
      .orderBy(desc(schema.memories.pinned), desc(schema.memories.updatedAt))
      .limit(300),
    db
      .select({ id: schema.projects.id, name: schema.projects.name })
      .from(schema.projects)
      .where(eq(schema.projects.userId, user.id)),
    db
      .select({ layer: schema.memories.layer, n: sql<number>`count(*)::int` })
      .from(schema.memories)
      .where(eq(schema.memories.userId, user.id))
      .groupBy(schema.memories.layer),
  ]);
  const total = counts.reduce((s, c) => s + c.n, 0);
  const now = new Date();

  return (
    <PageShell>
      <PageHeader
        title="Central de memória"
        subtitle="O que a Astra sabe sobre você. Você controla tudo: o que é fato ou hipótese, o que é sensível e o que pode ser enviado a provedores de IA."
        actions={
          <a href="/api/export?tipo=memorias" className="btn-ghost">
            <Download size={16} /> Exportar
          </a>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <section className="card p-5">
            <h2 className="mb-4 font-semibold">Nova memória</h2>
            <ActionForm action={createMemory} submit="Salvar memória" resetOnSuccess>
              <MemoryFields projects={projects} />
            </ActionForm>
          </section>
          <section className="card p-5">
            <h2 className="font-semibold">Importar</h2>
            <p className="mb-3 mt-1 text-xs text-muted">Arquivo JSON no mesmo formato da exportação.</p>
            <ActionForm action={importMemories} submit="Importar" submitClass="btn-ghost">
              <input type="file" name="file" accept="application/json,.json" className="block w-full text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-deep-2 file:px-3 file:py-1.5 file:text-soft" />
            </ActionForm>
          </section>
          <p className="text-xs leading-relaxed text-faint">
            Dica: no chat, escreva <code className="text-teal">/lembrar …</code> para salvar uma memória sem custo, ou use o
            ícone de marcador numa resposta da Astra.
          </p>
        </div>

        <section className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <Link href="/memoria" className={`chip ${!layer ? "border-electric text-soft" : ""}`}>Todas · {total}</Link>
            {LAYERS.map(([k, l]) => (
              <Link key={k} href={`/memoria?camada=${k}`} className={`chip ${layer === k ? "border-electric text-soft" : ""}`}>
                {l} · {counts.find((c) => c.layer === k)?.n ?? 0}
              </Link>
            ))}
          </div>
          <form className="mb-4">
            {layer && <input type="hidden" name="camada" value={layer} />}
            <label htmlFor="mq" className="sr-only">Buscar memórias</label>
            <input id="mq" name="q" defaultValue={term} placeholder="Buscar nas memórias…" className="input" />
          </form>

          {rows.length === 0 ? (
            <p className="card p-6 text-sm text-muted">
              Nenhuma memória {layer ? "nesta camada" : "ainda"}. Comece registrando quem você é, sua rotina e suas preferências.
            </p>
          ) : (
            <ul className="space-y-3">
              {rows.map(({ m, projectName }) => {
                const expired = m.expiresAt && m.expiresAt < now;
                return (
                  <li key={m.id} className={`card p-4 ${expired ? "opacity-60" : ""}`}>
                    <div className="flex items-start gap-3">
                      <p className="flex-1 whitespace-pre-wrap text-sm leading-relaxed">{m.content}</p>
                      {m.pinned && <Pin size={14} className="mt-0.5 shrink-0 text-violet" aria-label="Fixada" />}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="chip">{label(LAYERS, m.layer)}</span>
                      <span className={`chip ${m.kind === "hipotese" || m.kind === "intencao" ? "border-warn/40 text-warn" : ""}`}>
                        {label(KINDS, m.kind)}
                      </span>
                      {m.sensitivity !== "normal" && (
                        <span className="chip border-danger/30 text-danger">
                          <ShieldAlert size={11} /> {label(SENSITIVITY, m.sensitivity).split(" ")[0]}
                        </span>
                      )}
                      {!m.shareWithAi && <span className="chip">Não enviada à IA</span>}
                      {projectName && <span className="chip">{projectName}</span>}
                      {expired && <span className="chip border-warn/40 text-warn">Expirada</span>}
                      <span className="ml-auto text-[11px] text-faint">
                        {m.source} · conf. {m.confidence.toFixed(1)} · {m.updatedAt.toISOString().slice(0, 10)}
                      </span>
                    </div>
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs text-muted hover:text-soft">Editar</summary>
                      <div className="mt-3 space-y-3 border-t border-line pt-3">
                        <ActionForm action={updateMemory} submit="Atualizar">
                          <MemoryFields d={m} projects={projects} />
                        </ActionForm>
                        <form action={deleteMemory}>
                          <input type="hidden" name="id" value={m.id} />
                          <ConfirmButton message="Excluir esta memória definitivamente?">
                            <Trash2 size={14} /> Excluir
                          </ConfirmButton>
                        </form>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </PageShell>
  );
}
