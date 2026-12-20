/** Valores em dólar no padrão brasileiro: US$ 1.234,56 */
export function usd(value: number, digits = 2) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Valor monetário em qualquer moeda (USDT é exibida como código, pois não é ISO 4217). */
export function money(value: number | null | undefined, currency = "BRL", digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  if (currency === "USDT") return `${num(value, digits)} USDT`;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export const brl = (value: number | null | undefined) => money(value, "BRL");

/** Número com até `max` casas (quantidades fracionárias de cripto chegam a 10). */
export function num(value: number | null | undefined, max = 2, min = 0) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max }).format(value);
}

export function pct(value: number | null | undefined, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${num(value, digits, digits)}%`;
}
