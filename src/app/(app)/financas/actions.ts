"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { CURRENCIES, MARKETS, TX_TYPES, applyTransaction, assetKey, emptyState, round } from "@/lib/finance/core";
import { MAX_IMPORT_BYTES, commitImport, parseNumber, prepareImport, type ImportPreview } from "@/lib/finance/importer";
import { loadFinance, updateFinance } from "@/lib/finance/store";

type ActionState = { error?: string; ok?: string } | undefined;

const fail = (e: unknown): ActionState => ({ error: e instanceof Error ? e.message : "Não foi possível salvar." });
const done = (ok: string): ActionState => {
  revalidatePath("/financas");
  return { ok };
};

/** Números digitados no padrão brasileiro ("1.234,56") ou internacional. */
const decimal = (msg: string) =>
  z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v || !v.trim()) return undefined;
      const n = parseNumber(v);
      if (n === null) {
        ctx.addIssue({ code: "custom", message: msg });
        return z.NEVER;
      }
      return n;
    });

const txSchema = z.object({
  type: z.enum(TX_TYPES),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  market: z.enum(MARKETS),
  currency: z.enum(CURRENCIES),
  symbol: z.string().max(24).optional(),
  quantity: decimal("Quantidade inválida"),
  price: decimal("Preço inválido"),
  amount: decimal("Valor inválido"),
  fees: decimal("Taxas inválidas"),
  fxAtTrade: decimal("Câmbio da compra inválido"),
});

export async function addTransaction(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = txSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const t = parsed.data;
    await updateFinance(user.id, (s) => applyTransaction({ ...t, source: "Manual" }, s));
    await audit(user.id, "financas.operacao", { tipo: t.type, mercado: t.market });
    return done("Operação registrada.");
  } catch (e) {
    return fail(e);
  }
}

const keySchema = z.string().regex(/^(B3|GLOBAL|CRYPTO):[A-Z0-9.]{1,24}:[A-Z]{3,4}$/, "Ativo inválido");

export async function setQuote(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = z
    .object({ key: keySchema, price: decimal("Cotação inválida") })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { key, price } = parsed.data;
  try {
    await updateFinance(user.id, (s) => {
      const quotes = { ...s.quotes };
      if (price === undefined) delete quotes[key];
      else if (price <= 0) throw Error("A cotação deve ser maior que zero.");
      else quotes[key] = { price: round(price, 10), asOf: new Date().toISOString(), source: "Manual" };
      return { ...s, quotes };
    });
    return done(price === undefined ? "Cotação removida." : "Cotação atualizada.");
  } catch (e) {
    return fail(e);
  }
}

export async function saveFxRates(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  try {
    const rates: Record<string, number> = {};
    for (const c of CURRENCIES) {
      if (c === "BRL") continue;
      const raw = String(form.get(`fx_${c}`) ?? "").trim();
      if (!raw) continue;
      const n = parseNumber(raw);
      if (n === null || n <= 0) throw Error(`Câmbio inválido para ${c}.`);
      rates[c] = n;
    }
    await updateFinance(user.id, (s) => ({ ...s, fxRates: rates }));
    return done("Câmbio salvo.");
  } catch (e) {
    return fail(e);
  }
}

export async function saveTargets(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  try {
    await updateFinance(user.id, (s) => {
      const keys = new Set(s.holdings.map(assetKey));
      const targets: Record<string, number> = {};
      for (const [field, value] of form.entries()) {
        if (!field.startsWith("target_")) continue;
        const key = field.slice(7);
        if (!keys.has(key) || !String(value).trim()) continue;
        const n = parseNumber(value);
        if (n === null || n < 0 || n > 100) throw Error(`Meta inválida para ${key.split(":")[1]}.`);
        targets[key] = n;
      }
      return { ...s, targets };
    });
    return done("Metas salvas.");
  } catch (e) {
    return fail(e);
  }
}

// ── Importação: a prévia não grava nada; o commit refaz a análise no servidor ──
const importSchema = z.object({
  text: z.string().min(1, "Arquivo vazio").max(MAX_IMPORT_BYTES, "Arquivo excede 10 MB"),
  market: z.enum(MARKETS),
  currency: z.enum(CURRENCIES).optional(),
  source: z.string().trim().max(90).optional(),
});

export async function previewImport(input: z.input<typeof importSchema>): Promise<{ preview?: ImportPreview; error?: string }> {
  const user = await requireUser();
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const { state } = await loadFinance(user.id);
    const { text, market, currency, source } = parsed.data;
    return { preview: prepareImport(text, { market, currency, source: source || "Arquivo CSV" }, state) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function confirmImport(
  input: z.input<typeof importSchema> & { mode: "append" | "rebuild"; lines: number[] },
): Promise<{ ok?: string; error?: string }> {
  const user = await requireUser();
  const parsed = importSchema
    .extend({ mode: z.enum(["append", "rebuild"]), lines: z.array(z.number().int().positive()).max(20001) })
    .safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { text, market, currency, source, mode, lines } = parsed.data;
  try {
    let count = 0;
    await updateFinance(user.id, (s) => {
      const preview = prepareImport(text, { market, currency, source: source || "Arquivo CSV" }, s);
      const result = commitImport(preview, s, { mode, selectedLines: lines });
      count = result.count;
      return result.state;
    });
    await audit(user.id, "financas.importacao", { mercado: market, modo: mode, linhas: count });
    revalidatePath("/financas");
    return { ok: `${count} ${count === 1 ? "linha importada" : "linhas importadas"}.` };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function resetPortfolio(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (form.get("confirm") !== "APAGAR") return { error: "Digite APAGAR para confirmar." };
  try {
    await updateFinance(user.id, () => emptyState());
    await audit(user.id, "financas.carteira_apagada", {});
    return done("Carteira apagada.");
  } catch (e) {
    return fail(e);
  }
}
