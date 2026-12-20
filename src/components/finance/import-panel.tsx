"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CURRENCIES, MARKET_LABEL, MARKETS, TX_LABEL, type Currency, type Market } from "@/lib/finance/core";
import type { ImportPreview } from "@/lib/finance/importer";
import { confirmImport, previewImport } from "@/app/(app)/financas/actions";
import { money, num } from "@/lib/format";

type Templates = Record<string, { label: string; filename: string; content: string }>;
const STATUS = { valid: "Válida", invalid: "Inválida", duplicate: "Duplicada" } as const;

/** Importação em duas etapas: prévia conferida pelo usuário → confirmação atômica. */
export function ImportPanel({ templates }: { templates: Templates }) {
  const router = useRouter();
  const [market, setMarket] = useState<Market>("B3");
  const [currency, setCurrency] = useState<Currency | "">("");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<"append" | "rebuild">("append");
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();

  const input = () => ({ text, market, currency: currency || undefined, source: fileName || "Arquivo CSV" });

  function analyze(content = text) {
    setMsg({});
    start(async () => {
      const r = await previewImport({ ...input(), text: content });
      if (r.error || !r.preview) {
        setPreview(null);
        setMsg({ error: r.error });
        return;
      }
      setPreview(r.preview);
      setSelected(new Set(r.preview.items.filter((i) => i.selected).map((i) => i.line)));
      setMode(r.preview.kind === "positions" ? "rebuild" : "append");
    });
  }

  function commit() {
    if (mode === "rebuild" && !confirm(`Reconstruir substitui TODAS as posições e operações de ${MARKET_LABEL[market]} pelo conteúdo do arquivo. Continuar?`))
      return;
    start(async () => {
      const r = await confirmImport({ ...input(), mode, lines: [...selected] });
      setMsg(r);
      if (r.ok) {
        setPreview(null);
        setText("");
        setFileName("");
        router.refresh();
      }
    });
  }

  function download(key: string) {
    const t = templates[key];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + t.content], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: t.filename });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <section className="card space-y-4 p-5">
        <div>
          <h2 className="font-semibold">Importar CSV ou TSV</h2>
          <p className="mt-1 text-sm text-muted">
            Operações (compras, vendas, proventos) ou posições atuais. Nada é gravado antes da sua conferência. Excel: salve como CSV.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="imp-market">Mercado</label>
            <select id="imp-market" className="input" value={market} onChange={(e) => { setMarket(e.target.value as Market); setPreview(null); }}>
              {MARKETS.map((m) => <option key={m} value={m}>{MARKET_LABEL[m]}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="imp-currency">Moeda padrão</label>
            <select id="imp-currency" className="input" value={currency} onChange={(e) => { setCurrency(e.target.value as Currency | ""); setPreview(null); }}>
              <option value="">Automática ({market === "B3" ? "BRL" : market === "GLOBAL" ? "USD" : "USDT"})</option>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="imp-file">Arquivo</label>
            <input
              id="imp-file"
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
              className="input file:mr-3 file:rounded-md file:border-0 file:bg-deep-2 file:px-3 file:py-1 file:text-soft"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (f.size > 10 * 1024 * 1024) return setMsg({ error: "Arquivo excede 10 MB." });
                const content = await f.text();
                setFileName(f.name.slice(0, 90));
                setText(content);
                analyze(content);
              }}
            />
          </div>
        </div>
        <details>
          <summary className="cursor-pointer text-sm text-muted">Ou cole o conteúdo do CSV</summary>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className="input mt-2 font-mono text-xs" placeholder="tipo;data;ativo;quantidade;preco..." />
          <button type="button" className="btn-ghost mt-2" disabled={!text || pending} onClick={() => analyze()}>Analisar</button>
        </details>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-faint">Modelos (dados fictícios):</span>
          {Object.entries(templates).map(([k, t]) => (
            <button key={k} type="button" onClick={() => download(k)} className="chip hover:text-soft">{t.label}</button>
          ))}
        </div>
        {pending && <p className="text-sm text-muted">Processando…</p>}
        {msg.error && <p role="alert" className="text-sm text-danger">{msg.error}</p>}
        {msg.ok && <p role="status" className="text-sm text-teal">{msg.ok}</p>}
      </section>

      {preview && (
        <section className="card overflow-hidden">
          <div className="space-y-3 p-5">
            <h2 className="font-semibold">Conferência — {preview.kind === "positions" ? "posições atuais" : "operações"}</h2>
            <p className="text-sm text-muted">
              {preview.summary.total} linhas · <span className="text-teal">{preview.summary.valid} válidas</span> ·{" "}
              <span className="text-danger">{preview.summary.invalid} inválidas</span> · <span className="text-warn">{preview.summary.duplicate} duplicadas</span>.
              Inválidas e duplicadas não entram.
            </p>
            <fieldset className="flex flex-wrap gap-4 text-sm">
              <legend className="sr-only">Modo de importação</legend>
              <label className="flex items-center gap-2">
                <input type="radio" name="mode" checked={mode === "append"} onChange={() => setMode("append")} className="accent-electric" />
                Adicionar ao que já existe
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="mode" checked={mode === "rebuild"} onChange={() => setMode("rebuild")} className="accent-electric" />
                Reconstruir {MARKET_LABEL[market]} a partir do arquivo
              </label>
            </fieldset>
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="sticky top-0 bg-deep text-left text-xs uppercase tracking-wide text-faint">
                <tr className="border-y border-line">
                  <th className="px-5 py-2"><span className="sr-only">Selecionar</span></th>
                  <th className="px-2 py-2 font-medium">Linha</th>
                  <th className="px-2 py-2 font-medium">Situação</th>
                  <th className="px-2 py-2 font-medium">Tipo</th>
                  <th className="px-2 py-2 font-medium">Data</th>
                  <th className="px-2 py-2 font-medium">Ativo</th>
                  <th className="px-2 py-2 text-right font-medium">Qtd.</th>
                  <th className="px-2 py-2 text-right font-medium">Preço / valor</th>
                  <th className="px-5 py-2 font-medium">Observações</th>
                </tr>
              </thead>
              <tbody>
                {preview.items.map((i) => (
                  <tr key={i.line} className="border-b border-line/60 align-top last:border-0">
                    <td className="px-5 py-2">
                      <input
                        type="checkbox"
                        disabled={i.status !== "valid"}
                        checked={selected.has(i.line)}
                        aria-label={`Importar linha ${i.line}`}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(i.line);
                          else next.delete(i.line);
                          setSelected(next);
                        }}
                        className="accent-electric"
                      />
                    </td>
                    <td className="px-2 py-2 tabular-nums text-faint">{i.line}</td>
                    <td className={`px-2 py-2 ${i.status === "valid" ? "text-teal" : i.status === "invalid" ? "text-danger" : "text-warn"}`}>{STATUS[i.status]}</td>
                    <td className="px-2 py-2">{i.row.type === "position" ? "Posição" : TX_LABEL[i.row.type as keyof typeof TX_LABEL] ?? "—"}</td>
                    <td className="px-2 py-2 tabular-nums">{i.row.date ? i.row.date.split("-").reverse().join("/") : "—"}</td>
                    <td className="px-2 py-2">{i.row.symbol || "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{i.row.quantity ? num(i.row.quantity, 10) : "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{money(i.row.price || i.row.amount || null, i.row.currency)}</td>
                    <td className="px-5 py-2 text-xs">
                      {[...i.errors.map((e) => ({ e, c: "text-danger" })), ...i.warnings.map((e) => ({ e, c: "text-warn" }))].map(({ e, c }) => (
                        <p key={e} className={c}>{e}</p>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-line p-5">
            <button type="button" className="btn-primary" disabled={pending || selected.size === 0} onClick={commit}>
              Importar {selected.size} {selected.size === 1 ? "linha" : "linhas"}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setPreview(null)}>Cancelar</button>
          </div>
        </section>
      )}
    </div>
  );
}
