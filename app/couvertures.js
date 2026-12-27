/* Les couvertures : celles de la BnF d'abord, d'une édition à l'autre, puis celles d'Open Library.
   Seules les couvertures visibles sont demandées. Celles de la BnF sont gardées sur l'appareil avec leur date.
   En attendant, ou s'il n'y en a pas, l'écran montre un dos dessiné (vues.js). */
import { $, esc, fr, today } from './base.js'
import { choisies, editions } from './editions.js'
import { D, load, tous } from './etat.js'

const BNF_IMAGE = 'https://openapi.bnf.fr/couverture/image/image/recupererImage?couverture=1&taille=originale&largeur=220&hauteur=300&idArk='
const OPEN_LIBRARY = isbn => `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`
const CACHE = 'couvertures', MAX = 3000, OUBLI = 7 * 864e5
const LOT = /coffret|intégral|recueil|double|diptyque/i

/* Ce qu'il faut essayer pour un tome, dans l'ordre : l'édition possédée, la fiche du catalogue, puis les autres éditions.
   Une autre édition qui porte un autre titre est écartée : le tome 2 d'une série d'albums doubles contient les tomes 3 et 4. */
export function pistes(v, mes, autres) {
  const l = [...mes, { k: v.ark, i: [v.isbn] }, ...autres.filter(e => !e.t && !LOT.test(e.l || ''))]
  return {
    arks: [...new Set(l.map(e => e.k).filter(k => /^ark:\/12148\/\w+$/.test(k || '')))].slice(0, 6),
    isbns: [...new Set(l.flatMap(e => e.i || []).filter(x => /^(\d{13}|\d{9}[\dX])$/.test(x || '')))].slice(0, 3)
  }
}

/* Les couvertures absentes, pour ne pas les redemander avant une semaine. */
const ABSENTES = 'couvertures.absentes'
let absentes = {}
try { const d = JSON.parse(localStorage.getItem(ABSENTES)) || {}; for (const k in d) if (Date.now() - d[k] < OUBLI) absentes[k] = d[k] } catch { absentes = {} }
let ecrire
function manque(k) {
  absentes[k] = Date.now()
  clearTimeout(ecrire)
  ecrire = setTimeout(() => { try { localStorage.setItem(ABSENTES, JSON.stringify(absentes)) } catch { /* sans gravité : elles seront redemandées */ } }, 1000)
}

/* Quatre demandes à la fois, pour ménager les services. */
let libres = 4
const file = []
async function tour(f) {
  if (libres) libres--; else await new Promise(ok => file.push(ok))
  try { return await f() } finally { if (file.length) file.shift()(); else libres++ }
}

const boite = globalThis.caches?.open(CACHE).catch(() => null)
const dates = new Set()
let openLibrary = false

/* Rend l'adresse de l'image, '' si la BnF n'en a pas. Une panne de réseau est une erreur, pas une absence. */
async function bnf(ark) {
  const url = BNF_IMAGE + ark, cache = await boite, copy = await cache?.match(url)
  if (copy) { dates.add(copy.headers.get('x-date')); return URL.createObjectURL(await copy.blob()) }
  if (absentes[ark]) return ''
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (!r.ok || !/^image\//.test(r.headers.get('content-type'))) { manque(ark); return '' }
  const image = await r.blob()
  await cache?.put(url, new Response(image, { headers: { 'Content-Type': image.type, 'x-date': today() } })).catch(() => {})
  dates.add(today())
  return URL.createObjectURL(image)
}

/* Open Library accepte 100 demandes toutes les 5 minutes : on s'arrête avant. */
const demandes = []
async function library(isbn) {
  if (absentes[isbn]) return ''
  while (demandes[0] < Date.now() - 3e5) demandes.shift()
  if (demandes.length >= 80 || !navigator.onLine) throw new Error('plus tard')
  demandes.push(Date.now())
  const url = OPEN_LIBRARY(isbn), image = new Image()
  image.src = url
  try { await image.decode() } catch { if (navigator.onLine) manque(isbn); return '' }
  openLibrary = true
  return url
}

const connues = new Map(), enCours = new Map()
async function chercher(cle) {
  const [i, n] = cle.split('|')
  if (!D.series[i]?.vols) await load(i, true)
  const l = tous(i), v = n ? l.find(x => x.n === +n) : l[0]
  if (!v) return ''
  const { arks, isbns } = pistes(v, choisies(i, v.n), editions(i, v.n))
  for (const a of arks) { const url = await tour(() => bnf(a)); if (url) return url }
  for (const x of isbns) { const url = await tour(() => library(x)); if (url) return url }
  return ''
}
/* La clé change avec l'édition choisie, dont la couverture passe alors en premier. */
const memoire = cle => { const [i, n] = cle.split('|'); return cle + '|' + (n ? choisies(i, +n).map(e => e.k).join() : '') }

function montrer(e, url) {
  if (!url || e.querySelector('img')) return
  const image = new Image()
  image.alt = ''
  image.src = url
  e.append(image)
  e.classList.add('vue')
}
async function remplir(e) {
  const cle = e.dataset.v, m = memoire(cle)
  try {
    if (!enCours.has(m)) enCours.set(m, chercher(cle))
    const url = await enCours.get(m)
    connues.set(m, url)
    montrer(e, url)
    credits()
  } catch { enCours.delete(m); e.removeAttribute('data-vu') }
}

const vigie = globalThis.IntersectionObserver && new IntersectionObserver(l => {
  for (const x of l) if (x.isIntersecting) { vigie.unobserve(x.target); if (x.target.isConnected) remplir(x.target) }
}, { rootMargin: '150px' })

/* À appeler après chaque dessin : remet tout de suite les couvertures connues et surveille les autres. */
export function poser() {
  for (const e of document.querySelectorAll('.couv:not([data-vu])')) {
    e.dataset.vu = ''
    const url = connues.get(memoire(e.dataset.v))
    if (url) montrer(e, url)
    else if (url === undefined) vigie?.observe(e)
  }
}

/* La licence de la BnF demande la source et la date de récupération. */
function credits() {
  const l = [...dates].filter(Boolean).sort(), jour = d => fr(d, { day: 'numeric', month: 'long', year: 'numeric' }), out = []
  if (l.length) out.push(`<a href="https://api.bnf.fr/fr/api-service-couvertures-du-catalogue-general">Bibliothèque nationale de France</a>, récupérées ${l.length > 1 ? `entre le ${esc(jour(l[0]))} et le ${esc(jour(l.at(-1)))}` : `le ${esc(jour(l[0]))}`}`)
  if (openLibrary) out.push('<a href="https://openlibrary.org">Open Library</a>')
  const html = out.length ? 'Couvertures : ' + out.join(' ; ') + '.' : ''
  if ($('credits').innerHTML !== html) $('credits').innerHTML = html
}

/* Au-delà de 3 000 couvertures gardées, les plus anciennes partent. */
boite?.then(async cache => { const l = await cache?.keys() || []; for (const k of l.slice(0, Math.max(0, l.length - MAX))) await cache.delete(k) }).catch(() => {})
