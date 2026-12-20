// Service worker da AstraAI.
// Regra de privacidade: NUNCA guarda páginas ou respostas da API em cache — elas contêm
// dados pessoais e financeiros. Só a página "sem conexão" e os ícones ficam no aparelho.
const CACHE = "astra-shell-v1";
const SHELL = ["/offline.html", "/icon.svg", "/apple-touch-icon.png", "/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Só navegações (abrir uma tela). Se a rede falhar, mostra a página offline.
  if (request.mode !== "navigate") return;
  event.respondWith(fetch(request).catch(() => caches.match("/offline.html")));
});
