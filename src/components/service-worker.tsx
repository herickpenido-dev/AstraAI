"use client";

import { useEffect } from "react";

/** Registra o service worker (só em produção), habilitando a tela "sem conexão" no app instalado. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
