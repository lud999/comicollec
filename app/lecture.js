/* Ce qu'on a lu, tome par tome et chapitre par chapitre. Dans own, quatre champs :
   read [n°] (tomes lus en entier), lus { n° : [repères] } (chapitres lus d'un tome commencé),
   nb { n° : nombre } (nombre de chapitres saisi, quand leur liste est inconnue)
   et hors (vrai pour une série dont on a lu des tomes sans la suivre ni en posséder).
   Le même fichier sert à la page et aux tests (Node). */
const croissant = (a, b) => a - b
export const VIDE = () => ({ has: [], read: [], extra: [] })
export const NB_MAX = 200

/* Un nombre de chapitres (« 6 », « 6 chapitres »), ou 0 si le texte dit autre chose. */
export function nombre(texte) {
  const n = +(texte.match(/^(\d{1,3})(?:\s*chapitres?)?$/i)?.[1] || 0)
  return n <= NB_MAX ? n : 0
}
export const numerotes = nb => Array.from({ length: nb }, (_, k) => ({ nom: 'Chapitre', cle: '', an: '', vol: '', n: String(k + 1) }))

/* Un repère par chapitre. Il ignore l'année et le volume : corriger la liste ne décoche pas les chapitres lus. */
export function reperes(liste) {
  const vus = new Map()
  return liste.map(c => {
    const r = c.cle + '|' + c.n, x = (vus.get(r) || 0) + 1
    vus.set(r, x)
    return x > 1 ? r + '|' + x : r
  })
}

const sans = (x, n) => { const { [n]: _, ...reste } = x || {}; return reste }
const avecLus = (o, n, l) => {
  const { lus, ...reste } = o, tous = l.length ? { ...lus, [n]: l } : sans(lus, n)
  return Object.keys(tous).length ? { ...reste, lus: tous } : reste
}

/* Marque un tome lu ou non lu en entier. */
export function lire(o, n, on) {
  const read = new Set(o.read)
  if (on) read.add(n); else read.delete(n)
  return avecLus({ ...o, read: [...read].sort(croissant) }, n, [])
}

/* Les chapitres lus d'un tome, parmi ses repères. */
export const lusDe = (o, n, rep) => o?.read?.includes(n) ? rep : rep.filter(r => o?.lus?.[n]?.includes(r))

/* Coche ou décoche un chapitre. Le tome est lu quand tous ses chapitres le sont. */
export function cocher(o, n, rep, r) {
  const l = new Set(lusDe(o, n, rep))
  if (!l.delete(r)) l.add(r)
  return l.size === rep.length ? lire(o, n, true) : avecLus(lire(o, n, false), n, [...l])
}

/* Enlève tout ce qui a été lu d'un tome. */
export const oublier = (o, n) => lire(o, n, false)

/* Une série qu'on ne suit plus : seules ses lectures restent. */
export const garder = ({ read = [], extra = [], lus, nb, ch, suit }) => ranger({ ...VIDE(), read, extra: extra.filter(x => read.includes(x.n) || lus?.[x.n]), ...lus && { lus }, ...nb && { nb }, ...ch && { ch }, ...suit && { suit }, hors: true })

/* Posséder un tome, c'est suivre sa série ; une série ni suivie ni lue n'a plus d'entrée. */
export function ranger(o) {
  if (!o?.hors) return o
  const { hors, ...reste } = o
  if (o.has.length) return reste
  return [o.read, o.extra, ...[o.lus, o.nb, o.ch].map(x => Object.keys(x || {}))].some(l => l?.length) ? o : null
}
