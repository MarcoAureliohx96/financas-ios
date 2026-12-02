/* Service worker do site (GitHub Pages / qualquer host https).
   Não é usado no app iOS: o index.html só registra em http/https, e o
   scripts/prepare-www.js de propósito não copia este arquivo para www/.

   Estratégia:
   - navegação (abrir o app)  -> rede primeiro, cache como reserva (offline)
   - demais arquivos          -> cache primeiro, revalidando em segundo plano
   Assim o app abre sem internet e, com internet, atualiza sozinho. */

const VERSION = 'v2';
const CACHE = 'financas-' + VERSION;

// Relativos ao escopo do SW, para funcionar em subpasta (…/financas-ios/).
const ASSETS = [
  './',
  'index.html',
  'config.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // addAll falha inteiro se um item faltar; pedimos um a um para ser tolerante.
      .then((c) => Promise.all(ASSETS.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const putIfOk = (req, res) => {
  if (res && res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  // Abrir o app: tenta a rede para pegar a versão mais nova; sem rede, usa o cache.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => putIfOk(req, res))
        .catch(() => caches.match(req).then((r) => r || caches.match('index.html')).then((r) => r || caches.match('./')))
    );
    return;
  }

  // Demais arquivos: responde do cache na hora e atualiza por baixo.
  e.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req).then((res) => putIfOk(req, res)).catch(() => null);
      return cached || net.then((r) => r || new Response('', { status: 504, statusText: 'Offline' }));
    })
  );
});
