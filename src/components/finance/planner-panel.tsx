"use client";

import { useMemo, useState } from "react";
import { planContribution, simulateGrowth, type PortfolioRow } from "@/lib/finance/core";
import { parseNumber } from "@/lib/finance/importer";
import { brl, pct } from "@/lib/format";

/** Cálculos determinísticos no navegador: nenhum dado sai do aparelho. */
export function PlannerPanel({ rows, targets }: { rows: PortfolioRow[]; targets: Record<string, number> }) {
  const [amount, setAmount] = useState("500");
  const [sim, setSim] = useState({ initial: "0", monthly: "500", years: "10", annual: "10" });

  const plan = useMemo(() => {
    try {
      return { items: planContribution(rows, parseNumber(amount) ?? NaN, targets) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [rows, amount, targets]);

  const growth = useMemo(() => {
    try {
      const n = (v: string) => parseNumber(v) ?? NaN;
      return { r: simulateGrowth({ initial: n(sim.initial), monthly: n(sim.monthly), years: n(sim.years), annual: n(sim.annual) }) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [sim]);

  const max = growth.r ? Math.max(...growth.r.yearly, 1) : 1;

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="font-semibold">Onde colocar o próximo aporte</h2>
        <p className="mt-1 text-sm text-muted">Distribui o valor entre os ativos mais abaixo da meta. É aritmética sobre as suas metas — não é recomendação de compra.</p>
        <label className="label mt-4" htmlFor="aporte">Valor do aporte (R$)</label>
        <input id="aporte" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="input max-w-40" />
        {plan.error ? (
          <p className="mt-3 text-sm text-warn">{plan.error}</p>
        ) : (
          <ul className="mt-4 divide-y divide-line/60 text-sm">
            {plan.items!.map((i) => (
              <li key={i.key} className="flex items-center justify-between py-2">
                <span>
                  <span className="font-medium">{i.symbol}</span> <span className="text-xs text-faint">meta {pct(i.weight)}</span>
                </span>
                <span className={`tabular-nums ${i.allocation > 0 ? "text-teal" : "text-faint"}`}>{brl(i.allocation)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Simulador de juros compostos</h2>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {(
            [
              ["initial", "Valor inicial (R$)"],
              ["monthly", "Aporte mensal (R$)"],
              ["years", "Prazo (anos)"],
              ["annual", "Rentabilidade anual (%)"],
            ] as const
          ).map(([k, label]) => (
            <div key={k}>
              <label className="label" htmlFor={`sim-${k}`}>{label}</label>
              <input id={`sim-${k}`} inputMode="decimal" value={sim[k]} onChange={(e) => setSim({ ...sim, [k]: e.target.value })} className="input" />
            </div>
          ))}
        </div>
        {growth.error ? (
          <p className="mt-3 text-sm text-warn">{growth.error}</p>
        ) : (
          <>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div><dt className="text-xs text-faint">Saldo final</dt><dd className="font-semibold tabular-nums">{brl(growth.r!.balance)}</dd></div>
              <div><dt className="text-xs text-faint">Total aportado</dt><dd className="tabular-nums">{brl(growth.r!.invested)}</dd></div>
              <div><dt className="text-xs text-faint">Rendimento</dt><dd className="tabular-nums text-teal">{brl(growth.r!.earnings)}</dd></div>
            </dl>
            <div className="mt-4 flex h-28 items-end gap-1" role="img" aria-label="Evolução do saldo ano a ano">
              {growth.r!.yearly.map((v, i) => (
                <div key={i} title={`Ano ${i + 1}: ${brl(v)}`} className="flex-1 rounded-t bg-gradient-to-t from-electric/60 to-violet" style={{ height: `${(v / max) * 100}%` }} />
              ))}
            </div>
            <p className="mt-2 text-xs text-faint">Taxa constante, sem impostos nem inflação. Projeção ilustrativa, não promessa de retorno.</p>
          </>
        )}
      </section>
    </div>
  );
}
