/* Éditions d'un tome et chapitres d'un album : ce que dit le catalogue, et ce que Clem a choisi ou saisi.
   Dans own, trois champs : suit (l'édition suivie pour toute la série), ed { n° : [{ k, l }] } (éditions possédées)
   et ch { n° : texte } (chapitres saisis à la main). */
import { chapitres, comparer, indexer, resume } from './doublons.js'
import { D, S, followed, has, tous } from './etat.js'
import { numerotes } from './lecture.js'

/* Remplis par etat.js : EDITIONS[série] = { ed, lie }, CONTENUS[fiche BnF] = texte. */
export const EDITIONS = {}, CONTENUS = {}

const LOT = /^(Coffret|Intégrale|Recueil) tomes /
export const nomEdition = e => e.l || e.p || (e.y?.length ? 'Édition de ' + e.y[0] : 'Édition sans nom')
/* Une variante (« Marvel omnibus, Édition collector ») compte avec sa collection. */
const base = e => nomEdition(e).split(', ')[0], pareil = s => s.toLowerCase()
export const annees = e => e.y?.length ? (e.y.length > 1 ? e.y[0] + '-' + e.y.at(-1) : String(e.y[0])) : ''
export const editions = (i, n) => EDITIONS[i]?.ed?.[n] || []

/* Les éditions qu'on peut suivre d'un bout à l'autre d'une série, avec leurs numéros de tomes. */
export function groupes(i) {
  const m = new Map()
  for (const [n, l] of Object.entries(EDITIONS[i]?.ed || {})) for (const e of l) {
    if (LOT.test(e.l) || !(e.l || e.p)) continue
    const nom = base(e)
    if (!m.has(nom)) m.set(nom, new Set())
    m.get(nom).add(+n)
  }
  return [...m].map(([nom, s]) => ({ nom, nums: [...s].sort((a, b) => a - b) })).sort((a, b) => b.nums.length - a.nums.length || a.nom.localeCompare(b.nom, 'fr'))
}

export const suivie = i => { const s = pareil((D.own[i]?.suit || '').split(', ')[0]); return s ? groupes(i).find(g => pareil(g.nom) === s)?.nom || '' : '' }
const dansSuivie = (i, n) => { const s = suivie(i); return s ? editions(i, n).filter(e => base(e) === s).sort((a, b) => a.l.length - b.l.length)[0] : undefined }

/* Les éditions possédées d'un tome, telles que choisies, ou celle qu'on suit. */
export function choisies(i, n) {
  const l = D.own[i]?.ed?.[n]
  if (l) return l.map(x => editions(i, n).find(e => e.k === x.k) || x)
  const e = dansSuivie(i, n)
  return e ? [e] : []
}

/* Les tomes à montrer : ceux de l'édition suivie, et ceux qu'on a déjà. Le titre est celui de l'édition. */
export function filtrer(i, liste) {
  if (!suivie(i)) return liste
  return liste.flatMap(v => {
    const e = dansSuivie(i, v.n)
    if (e) return [{ ...v, t: e.t || v.t, y: e.y?.[0] || v.y, isbn: e.i?.[0] || v.isbn, ark: e.k }]
    return has(i, v.n) || v.extra ? [v] : []
  })
}

/* Les chapitres d'un album : la saisie d'abord, sinon ceux connus pour l'édition choisie. */
export function contenu(i, n) {
  const main = D.own[i]?.ch?.[n]
  if (main) return { texte: main, main: true }
  const l = choisies(i, n), toutes = editions(i, n), v = tous(i).find(x => x.n === n)
  if (l.length) return { texte: [...new Set(l.map(e => CONTENUS[e.k]).filter(Boolean))].join(' ; '), main: false }
  // Des éditions aux titres différents n'ont pas le même contenu : il faut savoir laquelle c'est.
  if (toutes.some(e => e.t)) return { texte: '', main: false, choisir: toutes.some(e => CONTENUS[e.k]) }
  return { texte: [v?.ark, ...toutes.filter(e => !LOT.test(e.l)).map(e => e.k)].map(k => CONTENUS[k]).find(Boolean) || '', main: false }
}

/* Les chapitres à cocher d'un tome : la liste saisie, sinon leur nombre saisi, sinon la liste connue. */
export function aCocher(i, n) {
  const c = contenu(i, n), nb = D.own[i]?.nb?.[n]
  return !c.main && nb ? numerotes(nb) : chapitres(c.texte)
}

/* Tous les albums possédés dont on connaît les chapitres. */
export const possedes = () => indexer(followed().flatMap(i => tous(i).filter(v => has(i, v.n)).map(v => ({ id: i + '|' + v.n, texte: contenu(i, v.n).texte })).filter(a => a.texte)))

/* Ce qu'on a déjà d'un album : { total, vus, sur, albums } pour ses chapitres, histoires pour les titres identiques. */
export function deja(i, n, index) {
  const { texte } = contenu(i, n), r = texte ? comparer(i + '|' + n, texte, index) : { total: 0, vus: 0, sur: 0, albums: [] }
  const histoires = (EDITIONS[i]?.lie?.[n] || []).filter(([j, m]) => D.series[j] && has(j, m) && !r.albums.some(a => a.id === j + '|' + m)).map(([j, m]) => j + '|' + m)
  return { ...r, histoires }
}

export { chapitres, resume }
