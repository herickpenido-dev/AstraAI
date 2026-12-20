"use client";

import { useSyncExternalStore } from "react";
import { Eye, EyeOff } from "lucide-react";

const KEY = "astra-privacy";
const listeners = new Set<() => void>();
const read = () => (typeof document !== "undefined" && document.documentElement.dataset.privacy === "on" ? "on" : "off");

if (typeof window !== "undefined" && localStorage.getItem(KEY) === "on") document.documentElement.dataset.privacy = "on";

/** Oculta os valores financeiros na tela (útil em público). A escolha fica só neste aparelho. */
export function PrivacyToggle() {
  const mode = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => "off",
  );
  const on = mode === "on";
  return (
    <button
      type="button"
      className="btn-ghost"
      aria-pressed={on}
      onClick={() => {
        const next = on ? "off" : "on";
        document.documentElement.dataset.privacy = next;
        localStorage.setItem(KEY, next);
        listeners.forEach((l) => l());
      }}
    >
      {on ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      {on ? "Mostrar valores" : "Ocultar valores"}
    </button>
  );
}
