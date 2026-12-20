"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Bell, BrainCircuit, CalendarDays, FolderKanban, Gauge, History, LayoutDashboard, LineChart, LogOut, Menu,
  MessageSquarePlus, Plug, Settings, Sparkles, Workflow, X,
} from "lucide-react";
import { NAV } from "@/lib/nav";
import { AstraWordmark } from "./logo";

const ICONS = {
  Bell, BrainCircuit, CalendarDays, FolderKanban, Gauge, History, LayoutDashboard, LineChart, MessageSquarePlus,
  Plug, Settings, Sparkles, Workflow,
} as const;

export function Sidebar({
  logout,
  demoMode,
  recent,
}: {
  logout: () => Promise<void>;
  demoMode: boolean;
  recent: { id: string; title: string }[];
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-night/90 px-4 py-3 backdrop-blur lg:hidden">
        <AstraWordmark />
        <button onClick={() => setOpen(true)} aria-label="Abrir menu" className="btn-ghost px-2.5">
          <Menu size={18} />
        </button>
      </header>

      {open && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setOpen(false)} />}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col pb-[env(safe-area-inset-bottom)] border-r border-line bg-night/95 backdrop-blur transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Navegação principal"
      >
        <div className="flex items-center justify-between px-5 py-5">
          <Link href="/" onClick={() => setOpen(false)}>
            <AstraWordmark />
          </Link>
          <button onClick={() => setOpen(false)} aria-label="Fechar menu" className="text-muted lg:hidden">
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4">
          {NAV.map((group) => (
            <div key={group.section}>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">{group.section}</p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = ICONS[item.icon as keyof typeof ICONS];
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                          active ? "bg-deep-2 text-soft" : "text-muted hover:bg-deep hover:text-soft"
                        }`}
                      >
                        <Icon size={16} className={active ? "text-electric" : ""} />
                        <span className="flex-1">{item.label}</span>
                        {item.phase && <span className="chip px-1.5 py-0 text-[10px]">F{item.phase}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {recent.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">Recentes</p>
              <ul className="space-y-0.5">
                {recent.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/chat/${c.id}`}
                      onClick={() => setOpen(false)}
                      className={`block truncate rounded-lg px-2.5 py-1.5 text-[13px] ${
                        pathname === `/chat/${c.id}` ? "bg-deep-2 text-soft" : "text-muted hover:bg-deep hover:text-soft"
                      }`}
                    >
                      {c.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </nav>

        <div className="border-t border-line p-3">
          {demoMode && (
            <p className="mb-2 rounded-lg border border-warn/30 bg-warn/10 px-2.5 py-1.5 text-[11px] text-warn">
              Modo demonstração ativo — sem IA real.
            </p>
          )}
          <form action={logout}>
            <button className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted hover:bg-deep hover:text-soft">
              <LogOut size={16} /> Sair
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
