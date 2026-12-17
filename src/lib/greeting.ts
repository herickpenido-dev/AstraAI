export function greetingFor(name: string, timezone: string, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "numeric", hour12: false }).format(now));
  const period = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  return name ? `${period}, ${name}.` : `${period}.`;
}
