// Importação conciliada de CSV/TSV — portada da v0.5 (importer.mjs).
// Fluxo: prepareImport (prévia, nada é gravado) → commitImport (atômico: ou tudo, ou nada).
import {
  CURRENCIES,
  type Currency,
  type FinanceState,
  type Market,
  MARKETS,
  applyTransaction,
  assetKey,
  defaultAssetClass,
  fingerprint,
  round,
  safeSymbol,
  validateTransaction,
} from "./core";

const MAX_ROWS = 20000;
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

export const HEADER_ALIASES: Record<string, string[]> = {
  type: ["type", "tipo", "operacao", "tipo de operacao", "movimentacao", "tipo de movimentacao", "movimento", "acao", "side", "action", "transaction type", "trade type", "entrada saida", "buy sell", "natureza"],
  date: ["date", "data", "data do negocio", "data do negocio b3", "data da negociacao", "data hora", "date utc", "datetime", "timestamp", "time", "trade time", "activity date", "executed at", "created at", "order time", "date time"],
  name: ["nome", "name", "descricao", "description", "asset name"],
  symbol: ["symbol", "ticker", "ativo", "papel", "codigo", "codigo de negociacao", "produto", "asset", "instrument", "coin", "cripto", "criptomoeda", "pair", "par", "trading pair", "currency code"],
  quantity: ["quantity", "quantidade", "quant", "qtd", "qty", "shares", "units", "filled", "executed", "executed qty", "executed quantity", "size", "volume"],
  avgCost: ["avg cost", "average cost", "custo medio", "preco medio", "average purchase price", "preco de aquisicao"],
  price: ["price", "preco", "preco unitario", "preco medio", "unit price", "average price", "avg price", "price per share", "trade price", "execution price"],
  amount: ["amount", "valor", "valor da operacao", "valor total", "total", "net amount", "net", "gross amount", "volume financeiro", "total amount", "provento", "cash amount"],
  fees: ["fees", "fee", "taxas", "taxa", "commission", "comissao", "corretagem", "emolumentos", "custos", "brokerage"],
  currency: ["currency", "moeda", "quote currency", "pricing currency", "settlement currency", "cotacao moeda"],
  market: ["market", "mercado", "exchange", "bolsa", "regiao"],
  assetClass: ["assetclass", "asset class", "classe", "categoria", "category", "asset type", "tipo ativo"],
  externalId: ["externalid", "trade id", "transaction id", "order id", "id transacao", "id da transacao", "numero ordem", "id ordem", "id"],
};

export function normalizeHeader(v: unknown) {
  return String(v ?? "")
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_/()[\]–—-]+/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Aceita "1.234,56", "1,234.56", "R$ 10", "(5)", "1e-3". Devolve null se não for número. */
export function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  let s = String(value)
    .trim()
    .replace(/[\s\u00a0\u202f]/g, "")
    .replace(/^(R\$|US\$|\$|€|£)/, "")
    .replace(/(BRL|USD|EUR|USDT|BTC|ETH)$/i, "")
    .trim();
  if (/^\(.*\)$/.test(s)) s = "-" + s.slice(1, -1);
  if (!/^[+-]?(?:\d[\d.,]*|[.,]\d+)(?:e[+-]?\d+)?$/i.test(s)) return null;
  const exponent = s.match(/e[+-]?\d+$/i)?.[0] || "";
  if (exponent) s = s.slice(0, -exponent.length);
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) s = comma > dot ? s.replaceAll(".", "").replace(",", ".") : s.replaceAll(",", "");
  else if (comma >= 0) {
    if ((s.match(/,/g) || []).length > 1) s = s.replace(/,(?=\d{3}(?:,|$))/g, "").replace(",", ".");
    else s = s.replace(",", ".");
  } else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\.(?=\d{3}(?:\.|$))/g, "");
  const n = Number(s + exponent);
  return Number.isFinite(n) ? n : null;
}

export function parseDate(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  let y: number, m: number, d: number;
  let a = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T].*)?$/);
  if (a) [y, m, d] = [+a[1], +a[2], +a[3]];
  else {
    a = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T].*)?$/);
    if (!a) return null;
    [d, m, y] = [+a[1], +a[2], +a[3]];
  }
  const iso = [y, String(m).padStart(2, "0"), String(d).padStart(2, "0")].join("-");
  const parsed = new Date(iso + "T12:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso ? iso : null;
}

export function parseType(v: unknown) {
  const s = normalizeHeader(v);
  if (["buy", "compra", "comprar", "aquisicao", "bought", "b", "c", "buy market", "purchase", "purchased"].includes(s)) return "buy";
  if (["sell", "venda", "vender", "vendido", "sold", "s", "v", "sale"].includes(s)) return "sell";
  if (["dividend", "dividendo", "dividendos", "jcp", "juros sobre capital proprio", "rendimento", "rendimentos", "interest", "dividends"].includes(s))
    return "dividend";
  if (["deposit", "deposito", "aporte", "credit", "credito", "deposito em conta"].includes(s)) return "deposit";
  if (["withdraw", "withdrawal", "saque", "retirada", "debit", "debito"].includes(s)) return "withdraw";
  return null;
}

export function parseDelimited(text: string) {
  if (typeof text !== "string" || text.length > MAX_IMPORT_BYTES) throw Error("Arquivo excede 10 MB.");
  const clean = text.replace(/^\uFEFF/, "");
  const first = clean.split(/\r?\n/, 1)[0] || "";
  const count = (sep: string) => {
    let n = 0;
    let quoted = false;
    for (let i = 0; i < first.length; i++) {
      if (first[i] === '"') {
        if (quoted && first[i + 1] === '"') i++;
        else quoted = !quoted;
      } else if (!quoted && first[i] === sep) n++;
    }
    return n;
  };
  const delimiter = ["\t", ";", ","].sort((a, b) => count(b) - count(a))[0];
  if (count(delimiter) < 1) throw Error("Não encontrei um separador de colunas (vírgula, ponto e vírgula ou tabulação).");
  const out: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c === '"') {
      if (quoted && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (!field.trim() || quoted) quoted = !quoted;
      else field += '"';
    } else if (c === delimiter && !quoted) {
      row.push(field);
      field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((x) => x.trim())) out.push(row);
      row = [];
      field = "";
      if (out.length > MAX_ROWS + 1) throw Error("Arquivo com mais de 20.000 linhas.");
    } else field += c;
  }
  if (quoted) throw Error("CSV com aspas não fechadas.");
  row.push(field);
  if (row.some((x) => x.trim())) out.push(row);
  if (out.length < 2) throw Error("CSV sem dados.");
  return { header: out[0], rows: out.slice(1), delimiter };
}

export function detectColumns(header: string[]) {
  const headers = header.map(normalizeHeader);
  const cols: Record<string, number> = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    const exact = aliases.map(normalizeHeader);
    let i = headers.findIndex((h) => exact.includes(h));
    if (i < 0) i = headers.findIndex((h) => exact.some((alias) => alias.length >= 5 && (h.startsWith(alias + " ") || h.endsWith(" " + alias))));
    if (i >= 0) cols[key] = i;
  }
  return cols;
}

export type ImportRow = {
  type: string | null;
  date: string;
  symbol: string;
  name?: string;
  quantity: number;
  price: number;
  avgCost?: number | null;
  amount: number;
  fees: number;
  market: Market;
  currency: Currency;
  assetClass: string;
  externalId?: string;
  source: string;
  fingerprint?: string;
};

export type PreviewItem = {
  line: number;
  status: "valid" | "invalid" | "duplicate";
  selected: boolean;
  errors: string[];
  warnings: string[];
  row: ImportRow;
};

export type ImportPreview = {
  kind: "transactions" | "positions";
  header: string[];
  items: PreviewItem[];
  summary: { valid: number; invalid: number; duplicate: number; total: number };
  source: string;
  market: Market;
  defaultCurrency: Currency;
};

const DEFAULT_CURRENCY: Record<Market, Currency> = { B3: "BRL", GLOBAL: "USD", CRYPTO: "USDT" };
const isCurrency = (c: string): c is Currency => (CURRENCIES as readonly string[]).includes(c);

function normalizeMarket(raw: string, fallback: Market): Market {
  const m = raw.toUpperCase();
  if (["US", "USA", "NYSE", "NASDAQ", "INTERNACIONAL", "EXTERIOR", "FOREIGN"].includes(m)) return "GLOBAL";
  if (["CRIPTO", "CRYPTOCURRENCY", "BINANCE", "COINBASE"].includes(m)) return "CRYPTO";
  if (["BRASIL", "BOVESPA", "BMFBOVESPA"].includes(m)) return "B3";
  return (MARKETS as readonly string[]).includes(m) ? (m as Market) : fallback;
}

export function prepareImport(
  text: string,
  { market = "B3" as Market, currency, source = "Arquivo CSV" }: { market?: Market; currency?: Currency; source?: string } = {},
  existing: Pick<FinanceState, "transactions" | "holdings"> = { transactions: [], holdings: [] },
): ImportPreview {
  const parsed = parseDelimited(text);
  const columns = detectColumns(parsed.header);
  const defaultCurrency = currency || DEFAULT_CURRENCY[market];
  if (columns.type === undefined && columns.date === undefined && columns.symbol !== undefined && columns.quantity !== undefined)
    return preparePositions(parsed, columns, { market, defaultCurrency, source }, existing);
  for (const key of ["type", "date", "symbol"])
    if (columns[key] === undefined)
      throw Error(
        `Não identifiquei a coluna "${key}". Cabeçalho recebido: ${parsed.header.join(" / ").slice(0, 180)}. Use um dos modelos de CSV.`,
      );

  const prior = new Set(existing.transactions.map((t) => t.fingerprint || fingerprint(t)));
  const seen = new Set<string>();
  let valid = 0;
  let invalid = 0;
  let duplicate = 0;
  const items = parsed.rows.map((cells, index): PreviewItem => {
    const line = index + 2;
    const warnings: string[] = [];
    const errors: string[] = [];
    const get = (k: string) => (columns[k] === undefined ? "" : String(cells[columns[k]] ?? "").trim());
    if (cells.length !== parsed.header.length) errors.push("Número de colunas diferente do cabeçalho.");
    const type = parseType(get("type"));
    const date = parseDate(get("date"));
    let symbol = safeSymbol(get("symbol").replace(/\b(Acao|Fundo|ETF|Stock)\b/gi, "").trim().split(" - ")[0]);
    let quote = String(get("currency") || defaultCurrency).toUpperCase().trim();
    const pair = symbol.match(/^(BTC|ETH|SOL|BNB|ADA|XRP|DOGE|AVAX|LTC)(USDT|USD|BRL|EUR)$/);
    if (market === "CRYPTO" && pair) {
      symbol = pair[1];
      if (!get("currency")) quote = pair[2];
    }
    if (!type) errors.push(`Tipo desconhecido: "${get("type")}".`);
    if (!date) errors.push(`Data inválida: "${get("date")}".`);
    if (!symbol && type && ["buy", "sell", "dividend"].includes(type)) errors.push("Ativo ausente.");
    const qty = parseNumber(get("quantity"));
    let price = parseNumber(get("price"));
    const amount = parseNumber(get("amount"));
    let fees = parseNumber(get("fees"));
    if (fees === null) {
      if (!get("fees")) fees = 0;
      else errors.push("Taxa inválida.");
    }
    for (const k of ["quantity", "price", "amount", "fees"])
      if (/^\d{1,3}[.,]\d{3}$/.test(get(k))) warnings.push(`${k}: separador ambíguo — confira se é decimal ou milhar.`);
    if (price === null && qty !== null && qty > 0 && amount !== null && amount > 0 && (type === "buy" || type === "sell")) {
      price = amount / qty;
      warnings.push("Preço unitário calculado a partir de valor total ÷ quantidade.");
    }
    if ((type === "dividend" || type === "deposit" || type === "withdraw") && amount === null) errors.push("Valor financeiro ausente.");
    if ((type === "buy" || type === "sell") && (qty === null || price === null)) errors.push("Informe quantidade e preço (ou valor total).");
    if (!isCurrency(quote)) errors.push(`Moeda não suportada: ${quote}.`);
    const rowMarket = normalizeMarket(get("market") || market, market);
    const row: ImportRow = {
      type,
      date: date ?? "",
      symbol,
      quantity: qty ?? 0,
      price: price ?? 0,
      amount: amount ?? 0,
      fees: fees ?? 0,
      market: rowMarket,
      currency: isCurrency(quote) ? quote : defaultCurrency,
      assetClass: get("assetClass") || defaultAssetClass(rowMarket, symbol),
      externalId: get("externalId"),
      source,
    };
    if (!errors.length) {
      try {
        validateTransaction(row);
      } catch (e) {
        errors.push((e as Error).message);
      }
    }
    if (errors.length) {
      invalid++;
      return { line, status: "invalid", selected: false, errors, warnings, row };
    }
    row.fingerprint = fingerprint({ ...row, type: row.type as "buy" });
    if (prior.has(row.fingerprint) || seen.has(row.fingerprint)) {
      duplicate++;
      warnings.push("Possível operação duplicada — ignorada por segurança.");
      return { line, status: "duplicate", selected: false, errors, warnings, row };
    }
    seen.add(row.fingerprint);
    valid++;
    return { line, status: "valid", selected: true, errors, warnings, row };
  });
  return { kind: "transactions", header: parsed.header, items, summary: { valid, invalid, duplicate, total: items.length }, source, market, defaultCurrency };
}

function preparePositions(
  parsed: { header: string[]; rows: string[][] },
  columns: Record<string, number>,
  { market, defaultCurrency, source }: { market: Market; defaultCurrency: Currency; source: string },
  existing: Pick<FinanceState, "holdings">,
): ImportPreview {
  const seen = new Set<string>();
  let valid = 0;
  let invalid = 0;
  let duplicate = 0;
  const items = parsed.rows.map((cells, index): PreviewItem => {
    const line = index + 2;
    const errors: string[] = [];
    const warnings: string[] = [];
    const get = (k: string) => (columns[k] === undefined ? "" : String(cells[columns[k]] ?? "").trim());
    if (cells.length !== parsed.header.length) errors.push("Número de colunas diferente do cabeçalho.");
    const symbol = safeSymbol(get("symbol"));
    const quantity = parseNumber(get("quantity"));
    const curr = String(get("currency") || defaultCurrency).toUpperCase().trim();
    const avgCost = get("avgCost") ? parseNumber(get("avgCost")) : null;
    if (get("avgCost") && avgCost === null) errors.push("Custo médio inválido.");
    if (!symbol) errors.push("Ativo ausente.");
    if (quantity === null || quantity < 0) errors.push("Quantidade inválida.");
    if (!isCurrency(curr)) errors.push("Moeda não suportada.");
    const row: ImportRow = {
      type: "position",
      date: "",
      symbol,
      name: get("name") || symbol,
      quantity: quantity ?? 0,
      price: avgCost ?? 0,
      avgCost,
      amount: 0,
      fees: 0,
      market,
      currency: isCurrency(curr) ? curr : defaultCurrency,
      assetClass: get("assetClass") || defaultAssetClass(market, symbol),
      source,
    };
    const key = assetKey(row);
    if (!errors.length && seen.has(key)) {
      duplicate++;
      warnings.push("Posição repetida neste arquivo.");
      return { line, status: "duplicate", selected: false, errors, warnings, row };
    }
    if (errors.length) {
      invalid++;
      return { line, status: "invalid", selected: false, errors, warnings, row };
    }
    seen.add(key);
    if (existing.holdings.some((h) => assetKey(h) === key)) warnings.push("Já existe na carteira — use “Reconstruir” para substituir.");
    if (avgCost === null) warnings.push("Custo médio não informado: o resultado ficará indisponível.");
    valid++;
    return { line, status: "valid", selected: true, errors, warnings, row };
  });
  return { kind: "positions", header: parsed.header, items, summary: { valid, invalid, duplicate, total: items.length }, source, market, defaultCurrency };
}

export function commitImport(
  preview: ImportPreview,
  state: FinanceState,
  { mode = "append", selectedLines }: { mode?: "append" | "rebuild"; selectedLines?: number[] } = {},
) {
  const selected = preview.items.filter((i) => i.status === "valid" && (selectedLines ? selectedLines.includes(i.line) : i.selected));
  if (!selected.length) throw Error("Nenhuma linha válida selecionada.");
  const markets = new Set(selected.map((i) => i.row.market));
  if (mode === "rebuild" && markets.size !== 1) throw Error("A reconstrução exige um único mercado por arquivo.");
  let next = structuredClone(state);
  if (mode === "rebuild") {
    const market = [...markets][0];
    next.holdings = next.holdings.filter((h) => h.market !== market);
    next.transactions = next.transactions.filter((t) => t.market !== market);
    next.targets = Object.fromEntries(Object.entries(next.targets).filter(([key]) => !key.startsWith(market + ":")));
  }
  const rows = selected.map((i) => ({ ...i.row, line: i.line })).sort((a, b) => a.date.localeCompare(b.date) || a.line - b.line);
  if (preview.kind === "positions") {
    for (const t of rows) {
      const key = assetKey(t);
      if (next.holdings.some((h) => assetKey(h) === key))
        throw Error(`Linha ${t.line}: ${t.symbol} já está cadastrado. Use “Reconstruir” ou desmarque essa linha. Nada foi alterado.`);
      next.holdings.push({
        symbol: t.symbol,
        name: String(t.name || t.symbol).slice(0, 70),
        kind: t.assetClass,
        market: t.market,
        currency: t.currency,
        quantity: round(t.quantity, 10),
        avgCost: t.avgCost ?? null,
        avgCostBRL: t.currency === "BRL" ? (t.avgCost ?? null) : null,
      });
    }
  } else {
    const already = new Set(next.transactions.map((t) => t.fingerprint || fingerprint(t)));
    for (const t of rows) {
      if (t.fingerprint && already.has(t.fingerprint)) throw Error(`Linha ${t.line}: operação já registrada. Nada foi alterado.`);
      try {
        next = applyTransaction(t, next);
      } catch (e) {
        throw Error(`Linha ${t.line} (${t.symbol || t.type}): ${(e as Error).message} Nada foi alterado.`);
      }
      if (t.fingerprint) already.add(t.fingerprint);
    }
  }
  next.importBatches = [
    ...next.importBatches,
    {
      id: "batch_" + Date.now(),
      source: preview.source,
      market: [...markets].join(","),
      mode,
      kind: preview.kind,
      count: rows.length,
      importedAt: new Date().toISOString(),
    },
  ].slice(-150);
  return { state: next, count: rows.length };
}

export const CSV_TEMPLATES: Record<string, { label: string; filename: string; content: string }> = {
  b3: {
    label: "Operações B3",
    filename: "modelo_operacoes_b3.csv",
    content: "tipo;data;ativo;quantidade;preco;valor;taxas;moeda\ncompra;02/01/2026;EXEMPLO3;10;25,50;;0,00;BRL\nprovento;15/03/2026;EXEMPLO3;;;12,40;;BRL\n",
  },
  global: {
    label: "Operações internacionais",
    filename: "modelo_operacoes_global.csv",
    content: "type,date,symbol,quantity,price,amount,fees,currency\nbuy,2026-01-02,EXMPL,1.5,100.00,,0.35,USD\n",
  },
  crypto: {
    label: "Operações cripto",
    filename: "modelo_operacoes_cripto.csv",
    content: "type,date,pair,quantity,price,fees\nbuy,2026-01-02,BTCUSDT,0.0015,60000,0.05\n",
  },
  positions: {
    label: "Posições atuais",
    filename: "modelo_posicoes.csv",
    content: "Ticker;Quantidade;Custo médio;Moeda\nEXEMPLO3;10;25,50;BRL\n",
  },
};
