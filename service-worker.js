/*
  Service Worker — Trilha Financeira
  - Cache do "app shell" para funcionamento 100% offline
  - Estratégia: cache-first com atualização em segundo plano (stale-while-revalidate)
  - Limpa caches de versões antigas na ativação
  - Nunca intercepta nada que não seja GET (protege o localStorage/dados do usuário)
*/

const CACHE_VERSION = 'v1';
const CACHE_NAME = 'trilha-financeira-' + CACHE_VERSION;

// Arquivos que compõem o aplicativo (app shell completo)
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './favicon.ico'
];

/* ---------- INSTALL ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()) // ativa a nova versão assim que possível
  );
});

/* ---------- ACTIVATE ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((name) => name.startsWith('trilha-financeira-') && name !== CACHE_NAME)
          .map((name) => caches.delete(name)) // remove caches de versões antigas
      ))
      .then(() => self.clients.claim()) // assume controle das abas já abertas
  );
});

/* ---------- FETCH ---------- */
self.addEventListener('fetch', (event) => {
  // Só intercepta requisições GET — nunca mexe em nada que possa afetar
  // dados salvos (localStorage não passa por aqui de forma alguma, é do navegador).
  if (event.request.method !== 'GET') return;

  // Não cacheia chamadas de outras origens (por segurança/simplicidade,
  // já que este app não depende de nenhum recurso externo).
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      // Atualiza o cache em segundo plano sempre que há rede disponível
      const networkFetch = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse); // sem rede: usa o que já está em cache

      // Responde imediatamente do cache se existir (rápido e funciona offline);
      // se não existir ainda, espera a rede.
      return cachedResponse || networkFetch;
    })
  );
});

/* ---------- MENSAGENS (permite forçar atualização a partir da página) ---------- */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
