import { userFromRequest } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { csvExport } from "@/lib/finance/core";
import { loadFinance } from "@/lib/finance/store";

export const dynamic = "force-dynamic";

/** Todas as operações da carteira em CSV (abre no Excel/Numbers). */
export async function GET() {
  const user = await userFromRequest();
  if (!user) return Response.json({ error: "Não autenticado" }, { status: 401 });
  const { state } = await loadFinance(user.id);
  await audit(user.id, "exportacao.financas_csv", { linhas: state.transactions.length });
  const date = new Date().toISOString().slice(0, 10);
  return new Response("\uFEFF" + csvExport(state.transactions), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="astraai-operacoes-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
