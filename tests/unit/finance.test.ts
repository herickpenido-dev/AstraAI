import { describe, expect, it } from "vitest";
import {
  applyTransaction,
  calculatePortfolio,
  cashByCurrency,
  csvExport,
  emptyState,
  planContribution,
  simulateGrowth,
  validateState,
  type FinanceState,
} from "@/lib/finance/core";
import { commitImport, parseDate, parseDelimited, parseNumber, prepareImport } from "@/lib/finance/importer";

const date = "2026-11-08";
const withQuote = (s: FinanceState, key: string, price: number): FinanceState => ({
  ...s,
  quotes: { ...s.quotes, [key]: { price, asOf: "2026-11-08T12:00:00Z", source: "Manual" } },
});

describe("núcleo financeiro (portado da v0.5)", () => {
  it("aportes não são lucro; compra e venda preservam o caixa", () => {
    let s = emptyState();
    s = applyTransaction({ type: "deposit", date, amount: 1000 }, s);
    s = applyTransaction({ type: "buy", date, symbol: "TEST3", quantity: 5, price: 100, fees: 2 }, s);
    expect(cashByCurrency(s.transactions).BRL).toBe(498);
    expect(s.holdings[0].avgCost).toBe(100.4);
    s = applyTransaction({ type: "sell", date, symbol: "TEST3", quantity: 2, price: 110, fees: 1 }, s);
    expect(s.transactions[0].realized).toBe(18.2);
    expect(cashByCurrency(s.transactions).BRL).toBe(717);
    const p = calculatePortfolio(withQuote(s, "B3:TEST3:BRL", 110));
    expect(p.unrealized).toBe(28.8);
    expect(p.realized).toBe(18.2);
    expect(p.equity).toBe(330 + 717);
  });

  it("custo médio desconhecido não é inventado", () => {
    const preview = prepareImport("Ticker;Quantidade\nITUB4;6\n", { market: "B3" });
    let s = commitImport(preview, emptyState()).state;
    s = applyTransaction({ type: "buy", date, symbol: "ITUB4", quantity: 1, price: 40 }, s);
    expect(s.holdings[0].avgCost).toBeNull();
    expect(calculatePortfolio(withQuote(s, "B3:ITUB4:BRL", 30)).unrealized).toBeNull();
  });

  it("rejeita venda acima da posição", () => {
    let s = applyTransaction({ type: "buy", date, symbol: "ABC3", quantity: 1, price: 10 }, emptyState());
    expect(() => (s = applyTransaction({ type: "sell", date, symbol: "ABC3", quantity: 100, price: 10 }, s))).toThrow(/superior/);
  });

  it("planejamento de aporte respeita as metas e distribui o valor inteiro", () => {
    let s = emptyState();
    s = applyTransaction({ type: "buy", date, symbol: "AAA3", quantity: 50, price: 10 }, s);
    s = applyTransaction({ type: "buy", date, symbol: "BBB3", quantity: 50, price: 10 }, s);
    s = withQuote(withQuote(s, "B3:AAA3:BRL", 10), "B3:BBB3:BRL", 10);
    const rows = calculatePortfolio(s).rows;
    const plan = planContribution(rows, 200, { "B3:AAA3:BRL": 70, "B3:BBB3:BRL": 30 });
    expect(plan.reduce((a, x) => a + x.allocation, 0)).toBe(200);
    expect(plan[0].symbol).toBe("AAA3");
    expect(() => planContribution(rows, 200, { "B3:AAA3:BRL": 20, "B3:BBB3:BRL": 20 })).toThrow(/100%/);
  });

  it("planejamento exige cotação de todos os ativos", () => {
    const s = applyTransaction({ type: "buy", date, symbol: "AAA3", quantity: 1, price: 10 }, emptyState());
    expect(() => planContribution(calculatePortfolio(s).rows, 100, { "B3:AAA3:BRL": 100 })).toThrow(/cotações/);
  });

  it("estado inválido não é aceito; estado exportado volta íntegro", () => {
    expect(() => validateState({ holdings: [{ symbol: "TEST3", quantity: -1 }], transactions: [] })).toThrow(/inválida/);
    const s = applyTransaction({ type: "buy", date, symbol: "TEST3", quantity: 2, price: 10 }, emptyState());
    expect(validateState(JSON.parse(JSON.stringify(s))).holdings[0].quantity).toBe(2);
  });

  it("exportação CSV neutraliza fórmulas de planilha", () => {
    const s = applyTransaction({ type: "deposit", date, amount: 10, source: "=HYPERLINK(1)" }, emptyState());
    expect(csvExport(s.transactions)).toContain("'=HYPERLINK");
  });

  it("simulador mantém aportes separados do rendimento", () => {
    const s = simulateGrowth({ initial: 1000, monthly: 100, years: 1, annual: 0 });
    expect(s).toMatchObject({ balance: 2200, invested: 2200, earnings: 0 });
    expect(simulateGrowth({ initial: 1000, monthly: 100, years: 1, annual: 12 }).balance).toBeGreaterThan(2200);
  });
});

describe("importação CSV (portada da v0.5)", () => {
  it("B3 em pt-BR: cabeçalho, vírgula decimal e data nacional", () => {
    const csv = "Data do Negócio;Tipo de Movimentação;Código de Negociação;Quantidade;Preço unitário;Taxas\n08/11/2026;Compra;WEGE3;2;42,50;0,50\n";
    const p = prepareImport(csv, { market: "B3", currency: "BRL" });
    expect(p.summary.valid).toBe(1);
    expect(p.items[0].row.price).toBe(42.5);
    const s = commitImport(p, emptyState()).state;
    expect(s.holdings[0]).toMatchObject({ quantity: 2, avgCost: 42.75 });
  });

  it("internacional em USD: patrimônio em BRL só com câmbio; resultado só com câmbio da compra", () => {
    const csv = "Date,Action,Symbol,Quantity,Price,Currency,Fees,Order ID\n2026-11-07,BUY,AAPL,1.25,215.75,USD,0.50,XX101\n";
    let s = commitImport(prepareImport(csv, { market: "GLOBAL", currency: "USD" }), emptyState()).state;
    s = withQuote(s, "GLOBAL:AAPL:USD", 220);
    expect(calculatePortfolio(s).equity).toBeNull();
    s.fxRates.USD = 5.2;
    const r = calculatePortfolio(s);
    expect(r.rows[0].localValue).toBe(275);
    expect(r.rows[0].value).toBe(1430);
    expect(r.unrealized).toBeNull();
  });

  it("cripto USDT: preserva frações pequenas", () => {
    const csv = "Time,Side,Pair,Executed,Price,Fee\n2026-11-08 12:00:00,BUY,BTCUSDT,0.00001234 BTC,96000.50,0.0001\n";
    const p = prepareImport(csv, { market: "CRYPTO", currency: "USD" });
    expect(p.items[0].row).toMatchObject({ symbol: "BTC", currency: "USDT" });
    expect(commitImport(p, emptyState()).state.holdings[0].quantity).toBe(0.00001234);
  });

  it("o mesmo arquivo importado duas vezes vira duplicata", () => {
    const csv = "type,date,symbol,quantity,price,amount,fees\nbuy,2026-11-08,WEGE3,1,50,0,0\n";
    const s = commitImport(prepareImport(csv, { market: "B3" }), emptyState()).state;
    const second = prepareImport(csv, { market: "B3" }, s);
    expect(second.summary.duplicate).toBe(1);
    expect(() => commitImport(second, s)).toThrow(/Nenhuma linha/);
  });

  it("linhas inválidas ficam de fora e as válidas entram", () => {
    const csv = "type,date,symbol,quantity,price,amount,fees\nbuy,2026-11-08,TEST3,2,10,0,0\ntransfer,2026-11-08,TEST3,2,10,0,0\n";
    const p = prepareImport(csv, { market: "B3" });
    expect(p.summary.invalid).toBe(1);
    expect(commitImport(p, emptyState()).state.transactions).toHaveLength(1);
  });

  it("erro no meio da importação não altera nada (atômico)", () => {
    const csv = "type,date,symbol,quantity,price,amount,fees\nbuy,2026-11-08,ABC3,1,10,0,0\nsell,2026-11-08,ABC3,3,10,0,0\n";
    const s = emptyState();
    expect(() => commitImport(prepareImport(csv), s)).toThrow(/Nada foi alterado/);
    expect(s.transactions).toHaveLength(0);
    expect(s.holdings).toHaveLength(0);
  });

  it("reconstrução substitui só o mercado do arquivo", () => {
    let s = applyTransaction({ type: "buy", date, symbol: "AAA3", quantity: 2, price: 10 }, emptyState());
    s = applyTransaction({ type: "buy", date, symbol: "AAPL", quantity: 1, price: 200, market: "GLOBAL", currency: "USD" }, s);
    const csv = "type,date,symbol,quantity,price,amount,fees\nbuy,2026-11-08,BBB3,4,30,0,0\n";
    const next = commitImport(prepareImport(csv, { market: "B3" }, s), s, { mode: "rebuild" }).state;
    expect(next.holdings.map((x) => x.symbol).sort()).toEqual(["AAPL", "BBB3"]);
  });

  it("posições iniciais sem histórico e bloqueio de contagem dupla", () => {
    const csv = "Ticker;Quantidade;Custo médio;Moeda\nAAPL;1,25;215,90;USD\nMSFT;3;;USD\n";
    const p = prepareImport(csv, { market: "GLOBAL", currency: "USD" });
    expect(p.kind).toBe("positions");
    const s = commitImport(p, emptyState()).state;
    expect(s.holdings.find((x) => x.symbol === "AAPL")?.avgCost).toBe(215.9);
    const again = prepareImport(csv, { market: "GLOBAL", currency: "USD" }, s);
    expect(() => commitImport(again, s)).toThrow(/já está cadastrado/);
    expect(commitImport(again, s, { mode: "rebuild" }).state.holdings).toHaveLength(2);
  });

  it("números e datas malformados não quebram", () => {
    expect(parseNumber("1.234,56")).toBe(1234.56);
    expect(parseNumber("1,234.56")).toBe(1234.56);
    expect(parseNumber("0,00000015")).toBe(0.00000015);
    expect(parseNumber("abc")).toBeNull();
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("2026-13-01")).toBeNull();
    expect(() => parseDelimited("abc")).toThrow(/separador/);
  });
});
