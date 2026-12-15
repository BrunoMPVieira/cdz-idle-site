// CDZ IDLE · service worker mínimo (update60): só existe para o jogo poder ser INSTALADO como app.
// Sempre busca na rede (nunca guarda versão velha).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => { /* rede normal */ });
