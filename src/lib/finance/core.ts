// Núcleo financeiro da AstraAI — portado da v0.5 (core.mjs) para TypeScript.
// Funções puras: recebem um estado e devolvem um novo estado. Nenhum número é
// estimado sem dados — quando falta cotação, câmbio ou custo, o resultado é `null`.

export const MARKETS = ["B3", "GLOBAL", "CRYPTO"] as const;
export const CURRENCIES = ["BRL", "USD", "EUR", "USDT", "GBP", "CHF", "JPY", "CAD", "AUD"] as const;
export const TX_TYPES = ["buy", "sell", "dividend", "deposit", "withdraw"] as const;

export type Market = (typeof MARKETS)[number];
export type Currency = (typeof CURRENCIES)[number];
export type TxType = (typeof TX_TYPES)[number];

export const MARKET_LABEL: Record<Market, string> = { B3: "Brasil (B3)", GLOBAL: "Internacional", CRYPTO: "Cripto" };
export const TX_LABEL: Record<TxType, string> = {
  buy: "Compra",
  sell: "Venda",
  dividend: "Provento",
  deposit: "Depósito",
  withdraw: "Saque",
};

export type Holding = {
  symbol: string;
  name: string;
  kind: string;
  market: Market;
  currency: Currency;
  quantity: number;
  avgCost: number | null; // na moeda do ativo
  avgCostBRL: number | null; // só quando o câmbio da compra é conhecido
};

export type Transaction = {
  id: string;
  type: TxType;
  date: string; // AAAA-MM-DD
  symbol: string;
  market: Market;
  currency: Currency;
  quantity: number;
  price: number;
  amount: number;
  fees: number;
  assetClass: string;
  source: string;
  externalId: string;
  fingerprint: string;
  realized?: number | null;
  realizedBRL?: number | null;
};

export type TxInput = Partial<Omit<Transaction, "type">> & {
  type: string | null;
  date: string | null;
  fxAtTrade?: number;
  kind?: string;
};

export type Quote = { price: number; asOf: string; source: string };

export type ImportBatch = {
  id: string;
  source: string;
  market: string;
  mode: "append" | "rebuild";
  kind: "transactions" | "positions";
  count: number;
  importedAt: string;
};

export type FinanceState = {
  version: 1;
  holdings: Holding[];
  transactions: Transaction[];
  targets: Record<string, number>; // chave do ativo → % desejado
  fxRates: Partial<Record<Currency, number>>; // BRL por unidade da moeda (informado manualmente)
  quotes: Record<string, Quote>; // chave do ativo → cotação (manual nesta versão)
  importBatches: ImportBatch[];
};

export const emptyState = (): FinanceState => ({
  version: 1,
  holdings: [],
  transactions: [],
  targets: {},
  fxRates: {},
  quotes: {},
  importBatches: [],
});

export function safeSymbol(s: unknown) {
  return String(s ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9.]/g, "")
    .slice(0, 24);
}

export function round(n: number, places = 2) {
  const v = Number(n);
  return Number.isFinite(v) ? Number(v.toFixed(places)) : NaN;
}

const clone = <T>(s: T): T => structuredClone(s);
const validMoney = (n: unknown) => Number.isFinite(Number(n)) && Number(n) >= 0;

export function marketOf(x: { market?: unknown }): Market {
  const m = String(x?.market ?? "").toUpperCase();
  return (MARKETS as readonly string[]).includes(m) ? (m as Market) : "B3";
}

export function currencyOf(x: { currency?: unknown; market?: unknown }): Currency {
  const c = String(x?.currency ?? "").trim().toUpperCase();
  if ((CURRENCIES as readonly string[]).includes(c)) return c as Currency;
  return marketOf(x) === "B3" ? "BRL" : "USD";
}

export function assetKey(x: { market?: unknown; symbol?: unknown; currency?: unknown }) {
  return `${marketOf(x)}:${safeSymbol(x.symbol)}:${currencyOf(x)}`;
}

export function conversionRate(state: Pick<FinanceState, "fxRates">, currency: Currency): number | null {
  if (currency === "BRL") return 1;
  const n = Number(state.fxRates?.[currency]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function defaultAssetClass(market: Market, symbol: string) {
  if (market === "CRYPTO") return "Cripto";
  if (market === "GLOBAL") return "Ação internacional";
  return symbol.endsWith("11") ? "ETF/FII" : "Ação";
}

export function validateTransaction(t: TxInput) {
  if (!(TX_TYPES as readonly string[]).includes(String(t.type))) throw Error("Tipo de operação inválido.");
  const date = String(t.date ?? "");
  const d = new Date(`${date}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date)
    throw Error("Data inválida.");
  const type = t.type as TxType;
  if (["buy", "sell", "dividend"].includes(type) && !safeSymbol(t.symbol)) throw Error("Informe o ativo.");
  if (
    ["buy", "sell"].includes(type) &&
    (!Number.isFinite(Number(t.quantity)) || Number(t.quantity) <= 0 || !Number.isFinite(Number(t.price)) || Number(t.price) <= 0)
  )
    throw Error("Quantidade/preço inválidos.");
  if (["deposit", "withdraw", "dividend"].includes(type) && (!Number.isFinite(Number(t.amount)) || Number(t.amount) <= 0))
    throw Error("Valor deve ser maior que zero.");
  if (!validMoney(t.fees ?? 0)) throw Error("Taxas inválidas.");
}

export function applyTransaction(input: TxInput, state: FinanceState): FinanceState {
  validateTransaction(input);
  const s = clone(state);
  const m = marketOf(input);
  const c = currencyOf(input);
  const symbol = safeSymbol(input.symbol);
  const t: Transaction = {
    id: input.id || `tx_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    type: input.type as TxType,
    date: String(input.date),
    symbol,
    market: m,
    currency: c,
    quantity: round(Number(input.quantity || 0), 10),
    price: round(Number(input.price || 0), 10),
    amount: round(Number(input.amount || 0), 8),
    fees: round(Number(input.fees || 0), 8),
    assetClass: String(input.assetClass || input.kind || defaultAssetClass(m, symbol)).slice(0, 50),
    source: String(input.source || "Manual").slice(0, 90),
    externalId: String(input.externalId || "").slice(0, 120),
    fingerprint: String(input.fingerprint || "").slice(0, 240),
  };
  if (!t.fingerprint) t.fingerprint = fingerprint(t);

  if (t.type === "buy" || t.type === "sell") {
    let h = s.holdings.find((x) => assetKey(x) === assetKey(t));
    if (!h && t.type === "sell") throw Error(`Venda de ${t.symbol} sem posição anterior (${m}/${c}).`);
    if (!h) {
      h = { symbol: t.symbol, name: t.symbol, quantity: 0, avgCost: 0, avgCostBRL: null, kind: t.assetClass, market: m, currency: c };
      s.holdings.push(h);
    }
    if (t.type === "buy") {
      const old = h.quantity;
      const total = old + t.quantity;
      // Custo médio desconhecido continua desconhecido: não se mistura com compras novas.
      h.avgCost = old > 0 && h.avgCost === null ? null : round(((h.avgCost ?? 0) * old + t.quantity * t.price + t.fees) / total, 10);
      const tradeFx = Number(input.fxAtTrade);
      if (c === "BRL") h.avgCostBRL = h.avgCost;
      else if (Number.isFinite(tradeFx) && tradeFx > 0 && (h.avgCostBRL !== null || old === 0)) {
        h.avgCostBRL = round(((h.avgCostBRL ?? 0) * old + (t.quantity * t.price + t.fees) * tradeFx) / total, 8);
      } else h.avgCostBRL = null;
      h.quantity = round(total, 10);
    } else {
      if (t.quantity > h.quantity + 1e-10) throw Error(`Venda superior ao saldo de ${t.symbol} (${h.quantity}).`);
      t.realized = h.avgCost === null ? null : round(t.quantity * (t.price - h.avgCost) - t.fees, 8);
      t.realizedBRL = c === "BRL" && t.realized !== null ? t.realized : null;
      h.quantity = round(Math.max(0, h.quantity - t.quantity), 10);
    }
  }
  s.transactions.unshift(t);
  return s;
}

export function fingerprint(t: Pick<Transaction, "type" | "date" | "symbol" | "quantity" | "price" | "amount" | "fees"> & {
  market?: unknown;
  currency?: unknown;
  externalId?: string;
}) {
  const base = [marketOf(t), currencyOf(t), safeSymbol(t.symbol), t.type];
  if (t.externalId) return ["ext", ...base, t.date, String(t.externalId).trim()].join("|");
  return [
    "line",
    ...base,
    t.date,
    Number(t.quantity || 0).toPrecision(12),
    Number(t.price || 0).toPrecision(12),
    Number(t.amount || 0).toPrecision(12),
    Number(t.fees || 0).toPrecision(10),
  ].join("|");
}

export function cashByCurrency(transactions: Transaction[]) {
  const balances: Partial<Record<Currency, number>> = {};
  for (const t of transactions) {
    const c = currencyOf(t);
    balances[c] ??= 0;
    if (t.type === "deposit" || t.type === "dividend") balances[c]! += t.amount;
    else if (t.type === "withdraw") balances[c]! -= t.amount;
    else if (t.type === "buy") balances[c]! -= t.quantity * t.price + t.fees;
    else if (t.type === "sell") balances[c]! += t.quantity * t.price - t.fees;
  }
  return Object.fromEntries(Object.entries(balances).map(([c, v]) => [c, round(v!, 8)])) as Partial<Record<Currency, number>>;
}

export type PortfolioRow = Holding & {
  key: string;
  price: number | null;
  priceAsOf: string | null;
  priceSource: string | null;
  fx: number | null;
  localValue: number | null;
  value: number | null; // em BRL
  basis: number | null; // em BRL
  weight: number | null; // % do patrimônio em ativos
};

export type Portfolio = {
  rows: PortfolioRow[];
  priced: number;
  totalCount: number;
  complete: boolean;
  pnlReady: boolean;
  marketValue: number;
  costBasis: number;
  unrealized: number | null;
  realized: number | null;
  dividends: number | null;
  cash: number | null;
  cashCurrencies: Partial<Record<Currency, number>>;
  equity: number | null;
  byMarket: Record<Market, number>;
};

export function calculatePortfolio(state: FinanceState): Portfolio {
  let marketValue = 0;
  let costBasis = 0;
  let priced = 0;
  let costed = 0;
  const byMarket: Record<Market, number> = { B3: 0, GLOBAL: 0, CRYPTO: 0 };
  const rows: PortfolioRow[] = state.holdings
    .filter((h) => h.quantity > 0)
    .map((h) => {
      const key = assetKey(h);
      const q = state.quotes[key];
      const price = q && Number.isFinite(q.price) && q.price > 0 ? q.price : null;
      const fx = conversionRate(state, h.currency);
      const localValue = price === null ? null : round(h.quantity * price, 8);
      const value = localValue === null || fx === null ? null : round(localValue * fx);
      const basis = h.avgCostBRL === null ? null : round(h.quantity * h.avgCostBRL);
      if (value !== null) {
        marketValue += value;
        byMarket[h.market] += value;
        priced++;
      }
      if (basis !== null) {
        costBasis += basis;
        costed++;
      }
      return { ...h, key, price, priceAsOf: q?.asOf ?? null, priceSource: q?.source ?? null, fx, localValue, value, basis, weight: null };
    });
  for (const r of rows) r.weight = r.value !== null && marketValue > 0 ? round((r.value / marketValue) * 100, 2) : null;
  rows.sort((a, b) => (b.value ?? -1) - (a.value ?? -1));

  const complete = rows.length > 0 && priced === rows.length;
  const pnlReady = complete && costed === rows.length;
  const cashCurrencies = cashByCurrency(state.transactions);
  let cash = 0;
  let cashComplete = true;
  for (const [c, amount] of Object.entries(cashCurrencies)) {
    if (Math.abs(amount!) < 1e-9) continue;
    const fx = conversionRate(state, c as Currency);
    if (fx === null) cashComplete = false;
    else cash += amount! * fx;
  }
  const totalOf = (type: TxType) => {
    let sum = 0;
    for (const t of state.transactions.filter((t) => t.type === type)) {
      const rate = conversionRate(state, t.currency);
      if (rate === null) return null;
      sum += t.amount * rate;
    }
    return round(sum);
  };
  let realized = 0;
  let realizedKnown = true;
  for (const t of state.transactions.filter((t) => t.type === "sell")) {
    if (t.realizedBRL !== null && t.realizedBRL !== undefined) realized += t.realizedBRL;
    else realizedKnown = false;
  }
  return {
    rows,
    priced,
    totalCount: rows.length,
    complete,
    pnlReady,
    marketValue: round(marketValue),
    costBasis: round(costBasis),
    unrealized: pnlReady ? round(marketValue - costBasis) : null,
    realized: realizedKnown ? round(realized) : null,
    dividends: totalOf("dividend"),
    cash: cashComplete ? round(cash) : null,
    cashCurrencies,
    equity: (rows.length === 0 || complete) && cashComplete ? round(marketValue + cash) : null,
    byMarket,
  };
}

/** Distribui um aporte entre os ativos que estão abaixo do peso-alvo. */
export function planContribution(rows: PortfolioRow[], amountIn: number, targets: Record<string, number>) {
  const amount = Number(amountIn);
  if (!Number.isFinite(amount) || amount <= 0) throw Error("Informe um aporte válido.");
  if (!rows.length) throw Error("Cadastre posições antes de planejar o aporte.");
  if (rows.some((r) => r.value === null)) throw Error("Informe as cotações e os câmbios de todos os ativos antes de planejar.");
  const keys = new Set(rows.map((r) => r.key));
  const sum = Object.entries(targets)
    .filter(([key]) => keys.has(key))
    .reduce((a, [, v]) => a + Number(v || 0), 0);
  if (Math.abs(sum - 100) > 0.01) throw Error(`A soma dos pesos-alvo deve ser 100% (atual: ${round(sum)}%).`);
  const total = rows.reduce((a, r) => a + r.value!, 0);
  const gaps = rows.map((r) => {
    const weight = targets[r.key] || 0;
    return { symbol: r.symbol, key: r.key, weight, current: r.value!, gap: Math.max(0, ((total + amount) * weight) / 100 - r.value!) };
  });
  const sumGaps = gaps.reduce((a, g) => a + g.gap, 0);
  return gaps
    .map((g) => ({ ...g, allocation: sumGaps > 0 ? round((amount * g.gap) / sumGaps) : 0 }))
    .sort((a, b) => b.allocation - a.allocation);
}

export function simulateGrowth({ initial = 0, monthly = 0, years = 0, annual = 0 }) {
  for (const n of [initial, monthly, years, annual]) if (!Number.isFinite(Number(n))) throw Error("Parâmetros inválidos.");
  if (initial < 0 || monthly < 0 || years <= 0 || years > 60 || annual < -99 || annual > 100)
    throw Error("Parâmetros fora dos limites permitidos.");
  const months = Math.round(years * 12);
  const rate = Math.pow(1 + annual / 100, 1 / 12) - 1;
  let balance = initial;
  const yearly: number[] = [];
  for (let m = 1; m <= months; m++) {
    balance = balance * (1 + rate) + monthly;
    if (m % 12 === 0) yearly.push(round(balance));
  }
  const invested = initial + monthly * months;
  return { balance: round(balance), invested: round(invested), earnings: round(balance - invested), months, yearly };
}

/** Valida e normaliza um estado vindo do banco ou de um backup JSON. */
export function validateState(raw: unknown): FinanceState {
  const r = raw as Partial<FinanceState> | null;
  if (!r || !Array.isArray(r.holdings) || !Array.isArray(r.transactions)) throw Error("Arquivo de dados incompatível.");
  if (r.holdings.length > 5000 || r.transactions.length > 60000) throw Error("Arquivo excede o limite.");
  const holdings = r.holdings.map((h) => {
    const symbol = safeSymbol(h.symbol);
    const quantity = Number(h.quantity);
    if (!symbol || !Number.isFinite(quantity) || quantity < 0) throw Error("Posição inválida no arquivo.");
    const avgCost = h.avgCost === null || h.avgCost === undefined ? null : Number(h.avgCost);
    const currency = currencyOf(h);
    const avgCostBRL = h.avgCostBRL === undefined ? (currency === "BRL" ? avgCost : null) : h.avgCostBRL === null ? null : Number(h.avgCostBRL);
    if ((avgCost !== null && !validMoney(avgCost)) || (avgCostBRL !== null && !validMoney(avgCostBRL))) throw Error("Custo médio inválido.");
    return {
      symbol,
      name: String(h.name || symbol).slice(0, 70),
      kind: String(h.kind || "Ação").slice(0, 50),
      market: marketOf(h),
      currency,
      quantity,
      avgCost,
      avgCostBRL,
    };
  });
  const keys = holdings.map(assetKey);
  if (new Set(keys).size !== keys.length) throw Error("Posições duplicadas no arquivo.");
  const transactions = r.transactions.map((t) => {
    validateTransaction(t);
    return { ...t, market: marketOf(t), currency: currencyOf(t), symbol: safeSymbol(t.symbol) } as Transaction;
  });
  const targets = Object.fromEntries(
    Object.entries(r.targets ?? {}).filter(([k, v]) => k.includes(":") && Number.isFinite(Number(v)) && v >= 0 && v <= 100),
  );
  const fxRates: FinanceState["fxRates"] = {};
  for (const [k, v] of Object.entries(r.fxRates ?? {})) {
    const n = Number(v);
    if ((CURRENCIES as readonly string[]).includes(k) && k !== "BRL" && n > 0 && Number.isFinite(n)) fxRates[k as Currency] = round(n, 8);
  }
  const quotes: Record<string, Quote> = {};
  for (const [k, q] of Object.entries(r.quotes ?? {})) {
    if (k.includes(":") && q && Number(q.price) > 0) quotes[k] = { price: Number(q.price), asOf: String(q.asOf), source: String(q.source).slice(0, 60) };
  }
  return {
    version: 1,
    holdings,
    transactions,
    targets,
    fxRates,
    quotes,
    importBatches: Array.isArray(r.importBatches) ? r.importBatches.slice(-150) : [],
  };
}

export function csvExport(transactions: Transaction[]) {
  const keys = ["type", "date", "market", "symbol", "currency", "quantity", "price", "amount", "fees", "assetClass", "externalId", "source"] as const;
  const esc = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = "'" + s; // evita injeção de fórmula em planilhas
    return /[",;\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  };
  return [keys.join(","), ...transactions.map((t) => keys.map((k) => esc(t[k])).join(","))].join("\r\n");
}
