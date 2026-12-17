export type NavItem = {
  href: string;
  label: string;
  icon: string;
  phase?: number; // fase do roadmap em que o módulo será entregue (ausente = disponível)
};

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Principal",
    items: [
      { href: "/", label: "Início", icon: "LayoutDashboard" },
      { href: "/chat", label: "Nova conversa", icon: "MessageSquarePlus" },
      { href: "/conversas", label: "Histórico", icon: "History" },
      { href: "/projetos", label: "Projetos", icon: "FolderKanban" },
      { href: "/memoria", label: "Memória", icon: "BrainCircuit" },
    ],
  },
  {
    section: "Módulos",
    items: [
      { href: "/especialistas", label: "Especialistas", icon: "Sparkles", phase: 2 },
      { href: "/financas", label: "Radar financeiro", icon: "LineChart", phase: 3 },
      { href: "/agenda", label: "Agenda", icon: "CalendarDays", phase: 4 },
      { href: "/automacoes", label: "Automações", icon: "Workflow", phase: 4 },
      { href: "/integracoes", label: "Integrações", icon: "Plug", phase: 4 },
      { href: "/notificacoes", label: "Notificações", icon: "Bell", phase: 4 },
    ],
  },
  {
    section: "Sistema",
    items: [
      { href: "/consumo", label: "Consumo e custos", icon: "Gauge" },
      { href: "/configuracoes", label: "Configurações", icon: "Settings" },
    ],
  },
];
