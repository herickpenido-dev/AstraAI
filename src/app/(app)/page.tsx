import Link from "next/link";
import { and, count, desc, eq } from "drizzle-orm";
import { ArrowRight, BrainCircuit, FolderKanban, Gauge, MessageSquarePlus } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";
import { budgetStatus } from "@/lib/ai/budget";
import { greetingFor } from "@/lib/greeting";
import { modelLabel } from "@/lib/chat-page";
import { resolveModel } from "@/lib/ai/registry";
import { PageShell } from "@/components/page-header";
import { NAV } from "@/lib/nav";
import { usd } from "@/lib/format";

export const metadata = { title: "Início" };

export default async function Dashboard() {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  const [[conv], [mem], [proj], recent, budget] = await Promise.all([
    db.select({ n: count() }).from(schema.conversations).where(eq(schema.conversations.userId, user.id)),
    db.select({ n: count() }).from(schema.memories).where(eq(schema.memories.userId, user.id)),
    db
      .select({ n: count() })
      .from(schema.projects)
      .where(and(eq(schema.projects.userId, user.id), eq(schema.projects.status, "ativo"))),
    db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.userId, user.id))
      .orderBy(desc(schema.conversations.updatedAt))
      .limit(5),
    budgetStatus(user.id, settings.timezone, Number(settings.dailyBudgetUsd), Number(settings.monthlyBudgetUsd)),
  ]);

  const name = settings.preferredAddress || settings.displayName;
  const today = new Intl.DateTimeFormat("pt-BR", {
    timeZone: settings.timezone, weekday: "long", day: "numeric", month: "long",
  }).format(new Date());
  const demo = resolveModel(settings.defaultModel) === "astra-demo";
  const pctMonth = budget.monthly > 0 ? Math.min(100, (budget.thisMonth / budget.monthly) * 100) : 0;
  const upcoming = NAV.flatMap((g) => g.items).filter((i) => i.phase);

  return (
    <PageShell>
      <p className="text-sm text-muted">{today.charAt(0).toUpperCase() + today.slice(1)}</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">{greetingFor(name, settings.timezone)}</h1>

      {demo && (
        <div className="mt-6 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          <strong>Modo demonstração.</strong> Nenhum provedor de IA está configurado; as respostas do chat são
          simuladas. Configure <code>ANTHROPIC_API_KEY</code> no servidor para ativar a Astra de verdade.
        </div>
      )}
      {!settings.displayName && (
        <Link
          href="/configuracoes"
          className="mt-4 flex items-center justify-between rounded-xl border border-violet/30 bg-violet/10 px-4 py-3 text-sm text-soft hover:bg-violet/15"
        >
          <span>Complete seu perfil para a Astra conhecer você melhor.</span>
          <ArrowRight size={16} />
        </Link>
      )}

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat href="/conversas" icon={<MessageSquarePlus size={16} />} label="Conversas" value={conv.n} />
        <Stat href="/memoria" icon={<BrainCircuit size={16} />} label="Memórias" value={mem.n} />
        <Stat href="/projetos" icon={<FolderKanban size={16} />} label="Projetos ativos" value={proj.n} />
        <Link href="/consumo" className="card block p-4 hover:border-line-strong">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
            <Gauge size={16} /> Custo no mês
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">{usd(budget.thisMonth)}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-night" aria-hidden="true">
            <div
              className={`h-full rounded-full ${budget.warn ? "bg-warn" : "bg-teal"}`}
              style={{ width: `${pctMonth}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-faint">de {usd(budget.monthly)} · hoje {usd(budget.today)}</p>
        </Link>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Conversas recentes</h2>
            <Link href="/chat" className="btn-primary py-1.5 text-xs">
              <MessageSquarePlus size={14} /> Nova
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="text-sm text-muted">Nenhuma conversa ainda. Comece uma agora.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((c) => (
                <li key={c.id}>
                  <Link href={`/chat/${c.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-electric">
                    <span className="truncate">{c.title}</span>
                    <span className="shrink-0 text-xs text-faint">
                      {new Intl.DateTimeFormat("pt-BR", { timeZone: settings.timezone, day: "2-digit", month: "short" }).format(c.updatedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 lg:col-span-2">
          <h2 className="font-semibold">Status da Astra</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Row label="Modelo" value={modelLabel(settings.defaultModel)} />
            <Row label="Profundidade" value={{ low: "Baixa", medium: "Média", high: "Alta" }[settings.effort] ?? settings.effort} />
            <Row label="Modo sábado" value={settings.sabbathMode ? "Ativo" : "Desativado"} />
            <Row label="MFA" value="Ativo" />
          </dl>
          <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-faint">Em construção</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {upcoming.map((i) => (
              <li key={i.href}>
                <Link href={i.href} className="chip hover:text-soft">
                  {i.label} · F{i.phase}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PageShell>
  );
}

function Stat({ href, icon, label, value }: { href: string; icon: React.ReactNode; label: string; value: number }) {
  return (
    <Link href={href} className="card block p-4 hover:border-line-strong">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
        {icon} {label}
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums">{value}</p>
    </Link>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
