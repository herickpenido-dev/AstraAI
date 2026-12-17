import { PageHeader, PageShell } from "./page-header";

export const MODULES: Record<string, { title: string; phase: number; summary: string; items: string[] }> = {
  especialistas: {
    title: "Especialistas virtuais",
    phase: 2,
    summary: "Variações da Astra com conhecimento, ferramentas e permissões próprias, mantendo a mesma identidade e memória.",
    items: ["Astra Invest", "Astra Pastoral", "Astra Theology", "Astra Health", "Astra Legal", "Astra Business", "Astra Creative", "Astra Dev", "Seleção automática ou manual", "Colaboração entre especialistas"],
  },
  financas: {
    title: "Radar financeiro",
    phase: 3,
    summary: "Carteira consolidada com cálculos determinísticos; a IA interpreta e explica, mas nunca inventa preços ou saldos.",
    items: ["Inserção manual e importação de planilhas", "Patrimônio em R$ e US$", "Rentabilidade e benchmarks", "Dividendos e preço médio", "Exposição setorial, geográfica e cambial", "Alertas e lista de observação", "Integração somente leitura com a IBKR"],
  },
  agenda: {
    title: "Agenda",
    phase: 4,
    summary: "Compromissos pastorais, pessoais e familiares em uma visão só, com proteção do sábado e do tempo com a família.",
    items: ["Google Calendar", "Resumo da agenda", "Visitas e pregações", "Detecção de sobrecarga", "Blocos protegidos"],
  },
  automacoes: {
    title: "Automações",
    phase: 4,
    summary: "Tarefas agendadas e por evento, executadas no servidor da AstraAI, com registro, limite de custo e prevenção de duplicidade.",
    items: ["Resumo matinal", "Radar antes da abertura do mercado", "Fechamento do mercado", "Relatório semanal", "Horários silenciosos", "Níveis: informativo, importante, urgente, crítico"],
  },
  integracoes: {
    title: "Central de integrações",
    phase: 4,
    summary: "Conexões autorizadas por OAuth ou API oficial, com permissões mínimas, registro de atividades e desconexão a qualquer momento.",
    items: ["Google Workspace", "Interactive Brokers", "Banco Central (SGS/PTAX)", "Canva e Gamma", "Telegram", "Compatibilidade com MCP"],
  },
  notificacoes: {
    title: "Notificações",
    phase: 4,
    summary: "Uma caixa de entrada única para alertas da Astra, sem redundância e respeitando horários silenciosos.",
    items: ["Push no navegador (PWA)", "Telegram", "E-mail", "Agrupamento inteligente", "Prioridades"],
  },
};

export function ComingSoon({ slug }: { slug: keyof typeof MODULES }) {
  const m = MODULES[slug];
  return (
    <PageShell narrow>
      <PageHeader title={m.title} subtitle={m.summary} />
      <div className="card p-6">
        <span className="chip border-violet/40 text-violet">Previsto para a Fase {m.phase}</span>
        <p className="mt-4 text-sm text-muted">
          Este módulo ainda não está ativo. Nada nesta tela é simulado: ele será liberado quando estiver funcionando de verdade.
        </p>
        <h2 className="mt-6 text-xs font-semibold uppercase tracking-wider text-faint">Escopo planejado</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {m.items.map((i) => (
            <li key={i} className="rounded-lg border border-line px-3 py-2 text-sm">{i}</li>
          ))}
        </ul>
      </div>
    </PageShell>
  );
}
