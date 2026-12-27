/* Les données de l'appli : le catalogue commun, la collection de l'appareil et leurs changements. */
import * as COLLECTION from './collection.js'
import { fr, plural, say, today, warn } from './base.js'
import { draw } from './vues.js'
import { CONTENUS, EDITIONS, choisies, filtrer, nomEdition } from './editions.js'
import { VIDE, garder, lire, ranger } from './lecture.js'

/* series : le catalogue et les séries ajoutées à la main ; own : tomes possédés et lus ; out : sorties notées. */
export const D = { series: {}, own: {}, out: {} }
/* db : null tant que rien n'est chargé ; cur : série ouverte ; view : écran affiché ; shown : résultats affichés ;
   tome : tome ouvert dans la fiche d'une série ; ouvert : ce qui y est déplié ; seg : l'onglet choisi en haut de chaque écran. */
export const S = { db: null, cur: '', view: '', shown: 60, tome: 0, ouvert: '', seg: {}, busy: new Set(), alerte: '', apres: () => {} }

export const ready = () => !!S.db
const parNom = l => l.filter(i => D.series[i]).sort((a, b) => D.series[a].name.localeCompare(D.series[b].name, 'fr'))
/* Une série dont on a seulement lu des tomes a une entrée dans own, sans être suivie. */
export const suit = i => !!D.own[i] && !D.own[i].hors
export const followed = () => parNom(Object.keys(D.own).filter(suit))
export const lusAilleurs = () => parNom(Object.keys(D.own).filter(i => !suit(i)))
export const has = (i, n, f = 'has') => (D.own[i]?.[f] || []).includes(n)

/* Les tomes d'une série : ceux du catalogue, complétés par ceux ajoutés à la main. */
export function tous(i) {
  const m = new Map()
  for (const v of D.own[i]?.extra || []) m.set(v.n, { ...v, extra: 1 })
  for (const v of D.series[i]?.vols || []) m.set(v.n, { ...m.get(v.n), ...v, t: v.t || m.get(v.n)?.t, extra: 0 })
  // Un tome coché que le catalogue ne connaît plus reste visible : rien ne disparaît sans être vu.
  if (D.series[i]?.vols) for (const n of [...D.own[i]?.has || [], ...D.own[i]?.read || [], ...Object.keys(D.own[i]?.lus || {}).map(Number)]) if (!m.has(n)) m.set(n, { n, t: '', extra: 1 })
  return [...m.values()].sort((a, b) => a.n - b.n)
}
/* Les mêmes, réduits à l'édition que l'on suit. */
export const vols = i => filtrer(i, tous(i))

async function getJson(url) {
  const r = await fetch(url, { cache: 'no-cache' })
  if (!r.ok) throw Error(url)
  return r.json()
}

let moved = {}
/* L'index du catalogue : une ligne par série, sans ses tomes. */
export async function catalogue() {
  const x = await getJson('data/catalogue.json'), base = {}
  moved = x.moved || {}
  for (const [i, name, hint, t, n, c] of x.series) base[i] = { name, hint, kind: t & 1 ? 'comics' : 'bd', one: !!(t & 2), n, c }
  return { base, date: x.date }
}

const keep = part => localStorage.setItem('mesbd.' + part, JSON.stringify(S.db.mine[part]))

/* Ouvre, ou rouvre après un changement venu d'ailleurs, la collection enregistrée sur l'appareil. */
export async function openStore(base, date) {
  const { data: mine, repaired } = COLLECTION.open(localStorage, today())
  S.db = { mine, base, date }
  if (COLLECTION.regroup(mine, moved, base)) { keep('own'); keep('out') }
  if (repaired !== null) {
    S.alerte = repaired
      ? `L'enregistrement de ta collection était abîmé. L'appli a repris la copie du ${fr(repaired, { day: 'numeric', month: 'long' })} : vérifie tes derniers ajouts.`
      : "L'enregistrement de ta collection est abîmé et cet appareil n'en a pas de copie. Reprends un fichier de sauvegarde, ou connecte-toi à ton compte."
  }
  const old = D.series
  D.series = {}
  for (const i in base) D.series[i] = { ...base[i], synced: date, vols: S.db.mine.series[i] ? undefined : old[i]?.vols }
  for (const [i, x] of Object.entries(mine.series)) if (!base[i]) D.series[i] = { ...x, vols: x.vols || [] }
  D.own = mine.own
  D.out = mine.out
  await Promise.all([...Object.keys(D.own).map(i => load(i)), lireContenus()])
}

/* Les chapitres des albums de comics, par fiche BnF. L'appli marche sans ce fichier. */
async function lireContenus() {
  if (Object.keys(CONTENUS).length) return
  try { Object.assign(CONTENUS, (await getJson('data/chapitres.json')).albums) } catch { /* nouvel essai à la prochaine ouverture */ }
}

export function replaceAll(d) {
  for (const part of COLLECTION.PARTS) { S.db.mine[part] = d[part] || {}; keep(part) }
}

/* Charge les tomes d'une série du catalogue, rangés par paquets. */
const packs = {}
export async function load(i, muet) {
  const s = D.series[i]
  if (!s || s.vols || !S.db.base[i]) return
  const k = BNF.pack(i)
  try {
    const [all, ed] = await Promise.all([packs[k] ||= getJson('data/tomes/' + k + '.json'), packs['ed' + k] ||= getJson('data/editions/' + k + '.json').catch(() => { delete packs['ed' + k]; return {} })])
    if (ed[i]) EDITIONS[i] = ed[i]
    if (D.series[i]) D.series[i].vols = BNF.merge(S.db.mine.series[i]?.vols, all[i]?.vols || [], today())
  } catch {
    delete packs[k]
    if (!muet) warn("Des tomes n'ont pas pu être chargés. Vérifie ta connexion, puis recharge la page.")
  }
}

/* Cherche à la BnF les tomes d'une série absente du catalogue commun. */
export async function lookup(i) {
  if (!S.db || S.busy.has(i) || S.db.base[i]) return
  S.busy.add(i)
  draw()
  try {
    const s = D.series[i], v = await BNF.collect(s)
    if (D.series[i]) put('series/' + i, { ...s, vols: BNF.merge(s.vols, v, today()), synced: today() })
    if (!v.length) say(`La BnF n'a rien trouvé pour ${s.name}. Vérifie le nom ou retire l'auteur.`)
    else if (!s.synced) say(`${s.name} : ${plural(v.length, 'tome trouvé', 'tomes trouvés')}`)
  } catch { say('La BnF ne répond pas. Nouvel essai à la prochaine ouverture.') }
  S.busy.delete(i)
  draw()
}

/* Enregistre une entrée (« own/xiii »), ou la supprime si data est vide. */
export function put(path, data) {
  const [part, i] = path.split('/')
  if (part === 'own') data = ranger(data)
  for (const d of [D[part], S.db.mine[part]]) if (data) d[i] = data; else delete d[i]
  draw()
  try { keep(part); S.apres() } catch { warn("Le dernier changement n'a pas pu être enregistré. Recharge la page et recommence.") }
}

/* Comme put, avec un message et la possibilité d'annuler. */
export function change(path, data, msg) {
  if (!ready()) return say('Ta collection se charge encore.')
  const [part, i] = path.split('/'), old = D[part][i]
  put(path, data)
  if (msg) say(msg, () => put(path, old))
}

export function toggle(i, n, f) {
  const on = !has(i, n, f), s = D.series[i], o = D.own[i] || { ...VIDE(), ...f === 'read' && { hors: true } }, set = new Set(o[f] || [])
  if (f === 'read') {
    change('own/' + i, lire(o, n, on), `${s.name}${s.one ? '' : ' ' + n} : ${on ? 'lu' : 'non lu'}`)
    if (!s.vols) load(i).then(draw)
    return
  }
  if (on) set.add(n); else set.delete(n)
  if (s.one && !on && S.view === 'catalogue') return change('own/' + i, garder(o), s.name + ' : retiré')
  const next = { ...o, has: [...set].sort((a, b) => a - b) }
  // L'édition cochée est retenue avec le tome : elle ne changera pas si on suit ensuite une autre édition.
  const ed = { ...o.ed }, e = on && !ed[n] && o.suit ? choisies(i, n) : []
  if (e.length) ed[n] = e.map(x => ({ k: x.k, l: nomEdition(x) })); else if (!on) delete ed[n]
  if (o.ed || e.length) next.ed = ed
  change('own/' + i, next, `${s.name}${s.one ? '' : ' ' + n} : ${on ? 'ajouté' : 'retiré'}`)
  if (!s.vols) load(i).then(draw)
}
