import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { loadFinance } from "@/lib/finance/store";
import { CURRENCIES, MARKET_LABEL, MARKETS, TX_LABEL, calculatePortfolio, type Portfolio } from "@/lib/finance/core";
import { CSV_TEMPLATES } from "@/lib/finance/importer";
import { brl, money, num, pct } from "@/lib/format";
import { PageHeader, PageShell } from "@/components/page-header";
import { ActionForm } from "@/components/form-bits";
import { ImportPanel } from "@/components/finance/import-panel";
import { PlannerPanel } from "@/components/finance/planner-panel";
import { QuoteForm } from "@/components/finance/quote-form";
import { PrivacyToggle } from "@/components/finance/privacy-toggle";
import { addTransaction, resetPortfolio, saveFxRates, saveTargets } from "./actions";

export const metadata = { title: "Finanças" };

const TABS = [
  { id: "carteira", label: "Carteira" },
  { id: "lancar", label: "Lançar" },
  { id: "importar", label: "Importar" },
  { id: "planejar", label: "Planejar" },
  { id: "historico", label: "Histórico" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const user = await requireUser();
  const { aba } = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === aba) ? (aba as Tab) : "carteira";
  const { state } = await loadFinance(user.id);
  const p = calculatePortfolio(state);

  return (
    <PageShell>
      <PageHeader
        title="Finanças"
        subtitle="Sua carteira no Brasil, no exterior e em cripto. Cotações e câmbio são informados por você nesta versão — nada é estimado sem dados."
        actions={<PrivacyToggle />}
      />
      <nav className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-deep p-1" aria-label="Seções de finanças">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/financas?aba=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm transition ${
              tab === t.id ? "bg-deep-2 font-medium text-soft" : "text-muted hover:text-soft"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "carteira" && <Overview p={p} state={state} />}
      {tab === "lancar" && <NewTransaction />}
      {tab === "importar" && <ImportPanel templates={CSV_TEMPLATES} />}
      {tab === "planejar" && <Plan p={p} targets={state.targets} />}
      {tab === "historico" && <History state={state} />}
    </PageShell>
  );
}

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "pos" | "neg" }) {
  const color = tone === "pos" ? "text-teal" : tone === "neg" ? "text-danger" : "text-soft";
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-wide text-faint">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${color}`} data-privacy>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </div>
  );
}

const tone = (n: number | null) => (n === null || n === 0 ? undefined : n > 0 ? "pos" : "neg");

function Overview({ p, state }: { p: Portfolio; state: Awaited<ReturnType<typeof loadFinance>>["state"] }) {
  if (!p.rows.length && !state.transactions.length) {
    return (
      <section className="card p-8 text-center">
        <h2 className="text-lg font-semibold">Sua carteira está vazia</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          Importe um CSV da corretora (B3, internacional ou cripto) ou lance as operações manualmente.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link href="/financas?aba=importar" className="btn-primary">Importar CSV</Link>
          <Link href="/financas?aba=lancar" className="btn-ghost">Lançar operação</Link>
        </div>
      </section>
    );
  }
  const missingPrices = p.totalCount - p.priced;
  const usedCurrencies = new Set([...p.rows.map((r) => r.currency), ...Object.keys(p.cashCurrencies)].filter((c) => c !== "BRL"));
  return (
    <div className="space-y-6">
      {missingPrices > 0 && (
        <p role="status" className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
          {missingPrices} {missingPrices === 1 ? "ativo está" : "ativos estão"} sem cotação ou câmbio. O patrimônio total só aparece quando todos tiverem preço.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Kpi label="Patrimônio total" value={brl(p.equity)} hint={p.equity === null ? "Faltam cotações ou câmbio" : "Ativos + caixa"} />
        <Kpi label="Em ativos" value={brl(p.marketValue)} hint={`${p.priced} de ${p.totalCount} com cotação`} />
        <Kpi label="Caixa" value={brl(p.cash)} hint={p.cash === null ? "Falta câmbio de alguma moeda" : "Depósitos − compras + vendas"} />
        <Kpi label="Resultado não realizado" value={brl(p.unrealized)} tone={tone(p.unrealized)} hint={p.unrealized === null ? "Requer cotação e custo em R$" : undefined} />
        <Kpi label="Resultado realizado" value={brl(p.realized)} tone={tone(p.realized)} hint={p.realized === null ? "Vendas sem custo em R$" : undefined} />
        <Kpi label="Proventos" value={brl(p.dividends)} />
      </div>

      {p.marketValue > 0 && (
        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Distribuição por mercado</h2>
          <div className="flex h-3 overflow-hidden rounded-full bg-deep-2">
            {MARKETS.map((m, i) => (
              <div
                key={m}
                style={{ width: `${(p.byMarket[m] / p.marketValue) * 100}%` }}
                className={["bg-electric", "bg-violet", "bg-teal"][i]}
                title={MARKET_LABEL[m]}
              />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-4 text-sm text-muted">
            {MARKETS.map((m, i) => (
              <li key={m} className="flex items-center gap-2">
                <span className={`size-2.5 rounded-full ${["bg-electric", "bg-violet", "bg-teal"][i]}`} />
                {MARKET_LABEL[m]} <span className="tabular-nums text-soft">{pct((p.byMarket[m] / p.marketValue) * 100)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="font-semibold">Posições</h2>
          <span className="text-xs text-faint">Toque na cotação para atualizar</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-faint">
              <tr className="border-y border-line">
                <th className="px-5 py-2 font-medium">Ativo</th>
                <th className="px-3 py-2 text-right font-medium">Quantidade</th>
                <th className="px-3 py-2 text-right font-medium">Custo médio</th>
                <th className="px-3 py-2 text-right font-medium">Cotação</th>
                <th className="px-3 py-2 text-right font-medium">Valor (R$)</th>
                <th className="px-5 py-2 text-right font-medium">Peso</th>
              </tr>
            </thead>
            <tbody>
              {p.rows.map((r) => (
                <tr key={r.key} className="border-b border-line/60 last:border-0">
                  <td className="px-5 py-3">
                    <p className="font-medium">{r.symbol}</p>
                    <p className="text-xs text-faint">
                      {MARKET_LABEL[r.market]} · {r.currency}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums" data-privacy>{num(r.quantity, 10)}</td>
                  <td className="px-3 py-3 text-right tabular-nums" data-privacy>{money(r.avgCost, r.currency)}</td>
                  <td className="px-3 py-3 text-right">
                    <QuoteForm assetKey={r.key} price={r.price} currency={r.currency} asOf={r.priceAsOf} />
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums" data-privacy>{brl(r.value)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{pct(r.weight)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Câmbio (R$ por unidade)</h2>
        <p className="mt-1 text-sm text-muted">Informado manualmente. Usado para converter posições e caixa em reais — nunca para inventar o custo histórico.</p>
        <ActionForm action={saveFxRates} submit="Salvar câmbio" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CURRENCIES.filter((c) => c !== "BRL" && (usedCurrencies.has(c) || state.fxRates[c])).map((c) => (
              <div key={c}>
                <label className="label" htmlFor={`fx_${c}`}>{c} → BRL</label>
                <input id={`fx_${c}`} name={`fx_${c}`} inputMode="decimal" defaultValue={state.fxRates[c] ? num(state.fxRates[c], 6) : ""} placeholder="Ex.: 5,40" className="input" />
              </div>
            ))}
            {usedCurrencies.size === 0 && <p className="col-span-full text-sm text-faint">Sua carteira está toda em reais.</p>}
          </div>
        </ActionForm>
      </section>
    </div>
  );
}

function NewTransaction() {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="card max-w-2xl p-5">
      <h2 className="font-semibold">Lançar operação</h2>
      <p className="mt-1 text-sm text-muted">Compras e vendas pedem quantidade e preço; proventos, depósitos e saques pedem o valor.</p>
      <ActionForm action={addTransaction} submit="Registrar" resetOnSuccess className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Select label="Tipo" name="type" options={Object.entries(TX_LABEL)} />
          <div>
            <label className="label" htmlFor="date">Data</label>
            <input id="date" name="date" type="date" defaultValue={today} required className="input" />
          </div>
          <Select label="Mercado" name="market" options={Object.entries(MARKET_LABEL)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="symbol">Ativo</label>
            <input id="symbol" name="symbol" placeholder="Ex.: WEGE3, AAPL, BTC" autoCapitalize="characters" className="input uppercase" />
          </div>
          <Select label="Moeda" name="currency" options={CURRENCIES.map((c) => [c, c])} />
          <Decimal label="Taxas" name="fees" placeholder="0,00" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Decimal label="Quantidade" name="quantity" placeholder="Ex.: 10 ou 0,0015" />
          <Decimal label="Preço unitário" name="price" placeholder="Ex.: 42,50" />
          <Decimal label="Valor (proventos/caixa)" name="amount" placeholder="Ex.: 120,00" />
        </div>
        <Decimal label="Câmbio na data da compra (só para moeda estrangeira, opcional)" name="fxAtTrade" placeholder="Ex.: 5,12 — permite calcular o resultado em R$" />
      </ActionForm>
    </section>
  );
}

function Plan({ p, targets }: { p: Portfolio; targets: Record<string, number> }) {
  const total = p.rows.reduce((a, r) => a + (targets[r.key] ?? 0), 0);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5">
        <h2 className="font-semibold">Metas de alocação</h2>
        <p className="mt-1 text-sm text-muted">Percentual desejado de cada ativo. A soma deve ser 100%.</p>
        {p.rows.length ? (
          <ActionForm action={saveTargets} submit="Salvar metas" className="mt-4 space-y-3">
            {p.rows.map((r) => (
              <div key={r.key} className="flex items-center gap-3">
                <label htmlFor={`target_${r.key}`} className="w-28 text-sm font-medium">{r.symbol}</label>
                <span className="w-16 text-right text-xs text-faint tabular-nums">{pct(r.weight)}</span>
                <input id={`target_${r.key}`} name={`target_${r.key}`} inputMode="decimal" defaultValue={targets[r.key] !== undefined ? num(targets[r.key], 2) : ""} placeholder="%" className="input w-24 text-right" />
              </div>
            ))}
            <p className={`text-sm ${Math.abs(total - 100) < 0.01 ? "text-teal" : "text-warn"}`}>Soma atual: {pct(total, 2)}</p>
          </ActionForm>
        ) : (
          <p className="mt-4 text-sm text-faint">Cadastre posições para definir metas.</p>
        )}
      </section>
      <PlannerPanel rows={p.rows} targets={targets} />
    </div>
  );
}

function History({ state }: { state: Awaited<ReturnType<typeof loadFinance>>["state"] }) {
  return (
    <div className="space-y-6">
      <section className="card overflow-hidden">
        <h2 className="p-5 pb-3 font-semibold">Operações ({state.transactions.length})</h2>
        {state.transactions.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-faint">
                <tr className="border-y border-line">
                  <th className="px-5 py-2 font-medium">Data</th>
                  <th className="px-3 py-2 font-medium">Tipo</th>
                  <th className="px-3 py-2 font-medium">Ativo</th>
                  <th className="px-3 py-2 text-right font-medium">Qtd.</th>
                  <th className="px-3 py-2 text-right font-medium">Preço / valor</th>
                  <th className="px-5 py-2 font-medium">Origem</th>
                </tr>
              </thead>
              <tbody>
                {state.transactions.slice(0, 300).map((t) => (
                  <tr key={t.id} className="border-b border-line/60 last:border-0">
                    <td className="px-5 py-2 tabular-nums">{t.date.split("-").reverse().join("/")}</td>
                    <td className="px-3 py-2">{TX_LABEL[t.type]}</td>
                    <td className="px-3 py-2">{t.symbol || "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{t.quantity ? num(t.quantity, 10) : "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(t.price || t.amount, t.currency)}</td>
                    <td className="px-5 py-2 text-xs text-faint">{t.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {state.transactions.length > 300 && <p className="p-4 text-xs text-faint">Mostrando as 300 mais recentes. A exportação traz todas.</p>}
          </div>
        ) : (
          <p className="px-5 pb-5 text-sm text-faint">Nenhuma operação registrada.</p>
        )}
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Seus dados</h2>
        <p className="mt-1 text-sm text-muted">A exportação completa (Configurações → Exportar) inclui a carteira.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href="/api/financas/csv" className="btn-ghost">Baixar operações (CSV)</a>
        </div>
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-danger">Apagar a carteira inteira</summary>
          <ActionForm action={resetPortfolio} submit="Apagar definitivamente" submitClass="btn-danger" className="mt-3 space-y-3">
            <p className="text-sm text-muted">Remove posições, operações, metas, cotações e câmbio. Não pode ser desfeito — exporte antes.</p>
            <input name="confirm" placeholder="Digite APAGAR" className="input max-w-xs" autoComplete="off" />
          </ActionForm>
        </details>
      </section>
    </div>
  );
}

function Select({ label, name, options }: { label: string; name: string; options: [string, string][] }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <select id={name} name={name} className="input">
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </div>
  );
}

function Decimal({ label, name, placeholder }: { label: string; name: string; placeholder?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} inputMode="decimal" placeholder={placeholder} autoComplete="off" className="input" />
    </div>
  );
}
