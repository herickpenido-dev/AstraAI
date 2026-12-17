import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";
import { budgetStatus } from "@/lib/ai/budget";
import { PageHeader, PageShell } from "@/components/page-header";
import { daysAgo } from "@/lib/time";
import { usd } from "@/lib/format";

export const metadata = { title: "Consumo e custos" };

const tokens = (n: number) => new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(n);

export default async function UsagePage() {
  const user = await requireUser();
  const s = await getSettings(user.id);
  const since = daysAgo(30);
  const [budget, byModel, byDay, recent] = await Promise.all([
    budgetStatus(user.id, s.timezone, Number(s.dailyBudgetUsd), Number(s.monthlyBudgetUsd)),
    db
      .select({
        model: schema.usageEvents.model,
        calls: sql<number>`count(*)::int`,
        failures: sql<number>`count(*) filter (where not ${schema.usageEvents.ok})::int`,
        input: sql<number>`sum(${schema.usageEvents.inputTokens})::int`,
        output: sql<number>`sum(${schema.usageEvents.outputTokens})::int`,
        cache: sql<number>`sum(${schema.usageEvents.cacheReadTokens})::int`,
        cost: sql<number>`sum(${schema.usageEvents.costUsd})::float`,
        latency: sql<number>`avg(${schema.usageEvents.latencyMs})::int`,
      })
      .from(schema.usageEvents)
      .where(and(eq(schema.usageEvents.userId, user.id), gte(schema.usageEvents.createdAt, since)))
      .groupBy(schema.usageEvents.model),
    db
      .select({
        day: sql<string>`to_char(${schema.usageEvents.createdAt} at time zone ${s.timezone}, 'YYYY-MM-DD')`,
        cost: sql<number>`sum(${schema.usageEvents.costUsd})::float`,
        calls: sql<number>`count(*)::int`,
      })
      .from(schema.usageEvents)
      .where(and(eq(schema.usageEvents.userId, user.id), gte(schema.usageEvents.createdAt, since)))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    db
      .select()
      .from(schema.usageEvents)
      .where(eq(schema.usageEvents.userId, user.id))
      .orderBy(desc(schema.usageEvents.createdAt))
      .limit(15),
  ]);
  const maxDay = Math.max(0.0001, ...byDay.map((d) => d.cost));
  const avgDay = byDay.length ? byDay.reduce((a, d) => a + d.cost, 0) / byDay.length : 0;

  return (
    <PageShell>
      <PageHeader
        title="Consumo e custos"
        subtitle="Custos calculados a partir dos tokens informados pelo provedor e da tabela de preços oficial. Últimos 30 dias."
      />
      <div className="grid gap-3 sm:grid-cols-4">
        <Kpi label="Hoje" value={usd(budget.today)} sub={`limite ${usd(budget.daily)}`} warn={budget.today >= budget.daily * 0.8} />
        <Kpi label="Este mês" value={usd(budget.thisMonth)} sub={`limite ${usd(budget.monthly)}`} warn={budget.thisMonth >= budget.monthly * 0.8} />
        <Kpi label="Média diária (dias com uso)" value={usd(avgDay)} sub="últimos 30 dias" />
        <Kpi label="Projeção mensal" value={usd(avgDay * 30)} sub="se o ritmo se mantiver" />
      </div>

      <section className="card mt-6 p-5">
        <h2 className="mb-4 font-semibold">Custo por dia</h2>
        {byDay.length === 0 ? (
          <p className="text-sm text-muted">Sem uso registrado nos últimos 30 dias.</p>
        ) : (
          <div className="flex h-40 items-end gap-1" role="img" aria-label="Gráfico de custo diário">
            {byDay.map((d) => (
              <div key={d.day} className="group relative flex-1" title={`${d.day}: ${usd(d.cost, 4)} · ${d.calls} chamada(s)`}>
                <div className="w-full rounded-t bg-electric/70 group-hover:bg-electric" style={{ height: `${Math.max(2, (d.cost / maxDay) * 150)}px` }} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card mt-6 overflow-x-auto p-5">
        <h2 className="mb-4 font-semibold">Por modelo</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-faint">
              <th className="pb-2 font-semibold">Modelo</th>
              <th className="pb-2 text-right font-semibold">Chamadas</th>
              <th className="pb-2 text-right font-semibold">Falhas</th>
              <th className="pb-2 text-right font-semibold">Entrada</th>
              <th className="pb-2 text-right font-semibold">Cache</th>
              <th className="pb-2 text-right font-semibold">Saída</th>
              <th className="pb-2 text-right font-semibold">Latência</th>
              <th className="pb-2 text-right font-semibold">Custo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {byModel.map((m) => (
              <tr key={m.model}>
                <td className="py-2">{m.model}</td>
                <td className="py-2 text-right">{m.calls}</td>
                <td className="py-2 text-right">{m.failures}</td>
                <td className="py-2 text-right">{tokens(m.input ?? 0)}</td>
                <td className="py-2 text-right">{tokens(m.cache ?? 0)}</td>
                <td className="py-2 text-right">{tokens(m.output ?? 0)}</td>
                <td className="py-2 text-right">{m.latency ? `${(m.latency / 1000).toFixed(1)} s` : "—"}</td>
                <td className="py-2 text-right">{usd(m.cost ?? 0, 4)}</td>
              </tr>
            ))}
            {byModel.length === 0 && (
              <tr><td colSpan={8} className="py-3 text-muted">Sem dados.</td></tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="card mt-6 p-5">
        <h2 className="mb-3 font-semibold">Últimas chamadas</h2>
        <ul className="divide-y divide-line text-sm tabular-nums">
          {recent.map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span className="text-muted">
                {new Intl.DateTimeFormat("pt-BR", { timeZone: s.timezone, dateStyle: "short", timeStyle: "short" }).format(r.createdAt)} · {r.model}
                {!r.ok && <span className="ml-2 text-danger">falhou</span>}
              </span>
              <span>{tokens(r.inputTokens)} → {tokens(r.outputTokens)} · {usd(Number(r.costUsd), 4)}</span>
            </li>
          ))}
          {recent.length === 0 && <li className="py-2 text-muted">Nenhuma chamada ainda.</li>}
        </ul>
      </section>
    </PageShell>
  );
}

function Kpi({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className={`mt-2 text-2xl font-bold tabular-nums ${warn ? "text-warn" : ""}`}>{value}</p>
      <p className="mt-1 text-xs text-faint">{sub}</p>
    </div>
  );
}
