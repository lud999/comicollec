/* Garde l'appli et les tomes déjà vus sur l'appareil, pour l'ouvrir vite et sans réseau.
   La mise en ligne remplace __VERSION__ : une nouvelle version de l'appli sert à l'ouverture suivante. */
const VERSION = '__VERSION__', APPLI = 'appli-' + VERSION, DONNEES = 'donnees', COUVERTURES = 'couvertures'
const FICHIERS = ['./', 'bnf.js', 'manifest.webmanifest', 'icones/icone-192.png', 'app/style.css',
  'app/main.js', 'app/base.js', 'app/etat.js', 'app/vues.js', 'app/synchro.js', 'app/editions.js', 'app/lecture.js', 'app/doublons.js', 'app/couvertures.js', 'app/collection.js', 'app/compte.js', 'app/config.js',
  'app/polices/figtree-latin-wght-normal.woff2', 'app/polices/figtree-latin-ext-wght-normal.woff2']

addEventListener('install', e => e.waitUntil((async () => {
  await (await caches.open(APPLI)).addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))
  await skipWaiting()
})()))

addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== APPLI && k !== DONNEES && k !== COUVERTURES) await caches.delete(k)
  await clients.claim()
})()))

/* Les données fraîches d'abord ; la copie si le réseau manque ou traîne. */
async function donnees(e) {
  const cache = await caches.open(DONNEES), copy = await cache.match(e.request)
  const net = fetch(e.request).then(async r => { if (r.ok) await cache.put(e.request, r.clone()); return r })
  if (!copy) return net
  e.waitUntil(net.catch(() => {}))
  const slow = new Promise(ok => setTimeout(ok, 3000, copy))
  return Promise.race([net.then(r => r.ok ? r : copy, () => copy), slow])
}

addEventListener('fetch', e => {
  const u = new URL(e.request.url), root = new URL('./', location)
  if (e.request.method !== 'GET' || u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) return
  if (u.pathname.startsWith(root.pathname + 'data/')) return e.respondWith(donnees(e))
  e.respondWith((async () => (await (await caches.open(APPLI)).match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request))())
})
