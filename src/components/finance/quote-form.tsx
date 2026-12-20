"use client";

import { startTransition, useActionState, useState } from "react";
import { setQuote } from "@/app/(app)/financas/actions";
import { money, num } from "@/lib/format";

/** Cotação editável na própria linha da tabela (manual nesta versão). */
export function QuoteForm({ assetKey, price, currency, asOf }: { assetKey: string; price: number | null; currency: string; asOf: string | null }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof setQuote>>, data: FormData) => {
    const result = await setQuote(prev, data);
    if (result?.ok) setEditing(false);
    return result;
  }, undefined);

  if (!editing) {
    const when = asOf ? new Date(asOf).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : null;
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="rounded-md px-2 py-1 text-right tabular-nums hover:bg-deep-2"
        aria-label={`Atualizar cotação de ${assetKey.split(":")[1]}`}
      >
        {price === null ? <span className="text-warn">Informar</span> : money(price, currency)}
        {when && <span className="block text-[11px] text-faint">manual · {when}</span>}
      </button>
    );
  }
  return (
    <form
      className="flex items-center justify-end gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <input type="hidden" name="key" value={assetKey} />
      <input
        name="price"
        inputMode="decimal"
        autoFocus
        defaultValue={price === null ? "" : num(price, 10)}
        placeholder={currency}
        aria-label="Nova cotação"
        className="input w-28 py-1 text-right"
      />
      <button type="submit" disabled={pending} className="btn-primary px-3 py-1 text-xs">OK</button>
      <button type="button" onClick={() => setEditing(false)} className="btn-ghost px-2 py-1 text-xs" aria-label="Cancelar">✕</button>
      {state?.error && <span role="alert" className="text-xs text-danger">{state.error}</span>}
    </form>
  );
}
