// Lit sur Wikipédia en français les chapitres américains contenus dans les albums de comics en VF.
// Seules les lignes qui donnent à la fois un ISBN et un contenu sont gardées : l'ISBN désigne l'album sans ambiguïté.
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chapitres, meme, resume } from '../app/doublons.js'
import { lireEditions } from './editions.mjs'
import { lire } from './fichiers.mjs'

/* Le texte d'un morceau de wikicode, avec « # » devant les numéros. */
export const nu = s => String(s ?? '')
  .replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>/]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '')
  .replace(/\{\{\s*n(?:°|o|os|uméros?)\s*\|\s*([^{}|]*)(?:\|[^{}]*)?\}\}/gi, ' #$1')
  .replace(/\bn\s*(?:<sup>\s*os?\s*<\/sup>|[°º])s?\s*/gi, ' #')
  .replace(/\{\{\s*(?:langue|lang)\s*\|[^{}|]*\|([^{}|]*)(?:\|[^{}]*)?\}\}/gi, '$1')
  .replace(/\{\{\s*(?:citation|guil|nobr|unité|date-?)\s*\|([^{}|]*)[^{}]*\}\}/gi, '$1')
  .replace(/\{\{[^{}]*\}\}/g, ' ').replace(/\[\[(?:[^[\]|]*\|)?([^[\]]*)\]\]/g, '$1').replace(/\[https?:\S+\s?([^\]]*)\]/g, '$1')
  .replace(/<br\s*\/?>/gi, ' ; ').replace(/<[^>]+>/g, '').replace(/'{2,}/g, '').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&')
  .replace(/[\u00a0\u202f]/g, ' ').replace(/#\s*#/g, '#').replace(/\s+/g, ' ').trim()

const ISBN = /(?:97[89][-\s–]?)?(?:\d[-\s–]?){9}[\dXx](?!\d)/g
const cle = s => s.toUpperCase().replace(/[^0-9X]/g, '')
function valable(x) {
  if (x.length === 13) return /^97[89]/.test(x) && [...x].reduce((a, c, i) => a + c * (i % 2 ? 3 : 1), 0) % 10 === 0
  return x.length === 10 && [...x].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 === 0
}
export const treize = x => {
  if (x.length === 13) return x
  const b = '978' + x.slice(0, 9)
  return b + (10 - [...b].reduce((a, c, i) => a + c * (i % 2 ? 3 : 1), 0) % 10) % 10
}
const isbns = s => [...new Set((s.match(ISBN) || []).map(cle).filter(valable).map(treize))]

/* Retire d'un contenu la date, les remarques et le nom de l'éditeur qui le suivent. */
const couper = s => s.replace(/\((?![^)]*(?:\d{4}|vol))[^)]*\)/gi, ' ')
  .replace(/\s*[.,;(]?\s*(?:(?:\d{1,2}(?:er)?\s+)?(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\s+|en\s+)?(?:19|20)\d\d\)?\s*[.,;(]*\s*(?:ISBN)?[\s:(,.]*$/i, '')
  .replace(/[\s,;:(.]*(?:ISBN|EAN)?[\s:(,.]*$/i, '').trim()

/* Une série suivie d'un seul chiffre est un volume : « Batman 2 #17 ». */
const volume = s => s.replace(/(?<!\bvol\.? ?|\bv)( )(\d)(?= #)/gi, '$1vol. $2')

/** Les albums décrits par une page : [{ isbn, texte }]. */
export function lirePage(titre, code) {
  const out = [], page = titre.replace(/\s*\(.*\)$/, '')
  let vol = ''
  const ajouter = (ids, texte) => {
    // « #1-4 + 7-8 » et « + Annual #1 » continuent la même série ; sinon « + » en commence une autre.
    const t = volume(couper(texte)).replace(/\s*\+\s*(?=#|\d|annual|special)/gi, ', ').replace(/\s*\+\s*/g, ' ; ').replace(/(\d)\)/g, '$1').replace(/\s*\.\s*$/, '')
    // Sans numéro, on ne sait pas si c'est un récit ou la suite de la phrase : on ne garde que les numéros.
    const l = chapitres(t).filter(c => c.n && c.cle).map(c => ({ ...c, nom: c.nom.replace(/^(?:en plus d[^,]*, |(?:les |des |un |une |le )?(?:back-ups?|extraits?|one-shots?) (?:de |du |des |d['’]?))/i, '').replace(/[()]/g, '').trim() })).map(c => vol && !c.an && !c.vol && c.cle === chapitres(page)[0]?.cle ? { ...c, vol } : c)
    if (!l.length || l.some(c => !c.nom || c.nom.length > 70 || c.nom.split(' ').length > 11)) return
    for (const isbn of ids) if (/^9782|^97910/.test(isbn)) out.push({ isbn, texte: resume(l) })
  }
  const lignes = code.replace(/<ref[\s\S]*?(?:<\/ref>|\/>)/gi, '').split('\n')
  let table = null, colonne = -1, rang = null
  const cellules = () => {
    if (!rang) return
    const cells = rang.join('\n').split(/\n[|!]|\|\||!!/).map(c => c.replace(/^\s*(?:[a-z]+\s*=\s*"[^"]*"\s*;?\s*)+\|(?!\|)/i, ''))
    if (rang.entete) { const k = cells.findIndex(c => /épisodes?|contenu|contient|num[ée]ros? (?:vo|us)|\bV\.?O\b/i.test(nu(c))); if (k >= 0) colonne = k }
    else if (colonne >= 0 && cells[colonne]) { const ids = isbns(cells.filter((c, k) => k !== colonne).join(' | ')); if (ids.length) ajouter(ids, nu(cells[colonne].replace(/\n+/g, ' ; ').replace(/,\s*;/g, ';'))) }
    rang = null
  }
  for (const l of lignes) {
    const titreSection = l.match(/^\s*(?:=+\s*(.*?)\s*=+|'''([^']+)'''\s*:?)\s*$/)
    if (titreSection) { const m = nu(titreSection[1] || titreSection[2]).match(/^(?:s[ée]rie|volume|vol\.?)\s*(\d)\b/i); if (m) vol = m[1]; else if (/^=/.test(l.trim())) vol = '' }
    if (/^\s*[:*]*\{\|/.test(l)) { table = true; colonne = -1; rang = Object.assign([], { entete: false }); continue }
    if (table) {
      if (/^\s*\|\}/.test(l)) { cellules(); table = null; continue }
      if (/^\s*\|-/.test(l)) { cellules(); rang = []; continue }
      rang ||= []
      if (/^\s*!/.test(l)) { rang.entete = true; if (!rang.length) rang.push('') }
      else if (!rang.length && /^\s*\|/.test(l)) rang.push('')
      rang.push(l.trim())
      if (!/contient|contenant|comprend|reprend/i.test(l)) continue
    }
    const avant = l.search(/ISBN|97[89][-\s]/i)
    if (avant < 0) continue
    const m = nu(l.slice(0, avant).replace(/\{\{\s*$/, '')).match(/\b(?:contient|contenant|comprend|comprenant|reprend|reprenant|regroupe|compile|[ée]pisodes)\b\s*:?\s*(?:les |des )?(?:[ée]pisodes|num[ée]ros)?\s*(?:de |d')?(.*)$/i)
    if (m) ajouter(isbns(l.slice(avant)), m[1])
  }
  return out
}

/* Les collections d'Urban qui reprennent une époque de DC, où chaque série repart du numéro 1. */
const EPOQUES = [[/^dc renaissance/i, 'New 52'], [/^dc rebirth/i, 'Rebirth'], [/^dc infinite/i, 'Infinite Frontier']]
const dater = (texte, edition) => {
  const e = EPOQUES.find(([r]) => r.test(edition))?.[1]
  return e ? resume(chapitres(texte).map(c => !c.an && !c.vol && +c.n <= 52 ? { ...c, an: e } : c)) : texte
}

/** Range les contenus par fiche BnF : { ark: texte }. Un album décrit deux fois garde sa description la plus complète. */
export function rattacher(albums, series, editions) {
  const parIsbn = new Map(), out = {}
  const noter = (isbn, ark, nom) => { if (!isbn || !ark) return; const k = treize(isbn); if (!parIsbn.has(k)) parIsbn.set(k, new Map()); parIsbn.get(k).set(ark, nom || parIsbn.get(k).get(ark) || '') }
  for (const s of Object.values(series)) for (const v of s.vols) noter(v.isbn, v.ark, '')
  for (const e of Object.values(editions)) for (const l of Object.values(e.ed || {})) for (const x of l) for (const i of x.i) noter(i, x.k, x.l)
  const manquants = new Set()
  for (const { isbn, texte } of albums) {
    const arks = parIsbn.get(isbn)
    if (!arks) { manquants.add(isbn); continue }
    const nom = [...arks.values()].find(Boolean) || ''
    // Une collection reliée à son édition vaut pour toutes les fiches du même ISBN.
    for (const ark of arks.keys()) {
      const t = dater(texte, nom), old = out[ark]
      if (!old || chapitres(t).length > chapitres(old).length) out[ark] = t
    }
  }
  return { albums: Object.fromEntries(Object.entries(out).sort()), manquants: [...manquants] }
}

/* ---------- Lecture de Wikipédia ---------- */

const RECHERCHES = ['"Urban Comics" "contient"', '"Panini" "contient" "comics"', '"Marvel Deluxe"', '"DC Renaissance"', '"DC Rebirth" "Urban"', '"Marvel Omnibus"', '"100% Marvel"',
  '"Urban Comics" "ISBN"', '"Panini Comics" "ISBN"', '"DC Deluxe"', '"DC Essentiels"', '"Urban Comics" "épisodes"', '"Panini Comics" "épisodes"', '"Marvel Now" "Panini"', '"Vertigo Essentiels"', '"DC Infinite" "Urban"',
  '"979-10-391"', '"2-8094"', '"1-0268"', '"2-3657"', '"2-36577"', '"10-268"', '"2-84538"', '"2-7560" "comics" "contient"']
const pause = s => new Promise(ok => setTimeout(ok, s * 1000))

/* Une requête à la fois, en respectant l'attente demandée par Wikipédia quand il refuse. */
async function demander(chemin, params) {
  for (let essai = 1; essai <= 40; essai++) {
    try {
      const r = await fetch(`https://fr.wikipedia.org/w/${chemin}?` + new URLSearchParams(params), { headers: { 'user-agent': 'collection-bd/1.0 (outil de catalogue non commercial)' }, signal: AbortSignal.timeout(30000) })
      if (r.ok) return await r.text()
      if (r.status === 404) return ''
      await pause((+r.headers.get('retry-after') || 1) + 1.5)
    } catch { await pause(4) }
  }
  throw new Error("Wikipédia n'a pas répondu")
}

export async function lireWikipedia() {
  const titres = new Set(), albums = []
  for (const r of RECHERCHES) {
    const q = r.replace(/"[^"]+"/g, m => 'insource:' + m)
    for (let suite = 0; suite < 1000;) {
      const j = JSON.parse(await demander('api.php', { format: 'json', formatversion: 2, action: 'query', list: 'search', srsearch: q, srlimit: 500, sroffset: suite, srprop: '' }))
      if (j.error) { await pause(5); continue }
      for (const x of j.query.search) titres.add(x.title)
      if (!j.continue) break
      suite = j.continue.sroffset
    }
  }
  for (const t of titres) {
    albums.push(...lirePage(t, await demander('index.php', { title: t.replace(/ /g, '_'), action: 'raw' })))
    await pause(1)
  }
  return albums
}

const FICHIER = new URL('../data/chapitres.json', import.meta.url)
/** Réunit deux descriptions d'un même album. Celle qui donne les années passe devant ; rend null si elles n'ont rien en commun. */
export function fusionner(a, b) {
  const annees = t => t.filter(c => /^\d{4}$/.test(c.an)).length
  const [x, y] = [chapitres(a), chapitres(b)].sort((p, q) => annees(q) - annees(p))
  if (!x.some(c => y.some(d => meme(c, d)))) return null
  return resume([...x, ...y.filter(d => !x.some(c => meme(c, d)))])
}

/** Ajoute des contenus au fichier. Rend le nombre de fiches changées. Une description qui contredit la première est ignorée. */
export async function ajouterChapitres(albums) {
  const tout = await readFile(FICHIER, 'utf8').then(x => JSON.parse(x).albums, () => ({}))
  let n = 0
  for (const [k, t] of Object.entries(albums)) {
    const f = tout[k] ? fusionner(tout[k], t) : t
    if (!f) console.log(`${k} : deux contenus différents, le premier est gardé (${tout[k]} / ${t})`)
    else if (f !== tout[k]) { tout[k] = f; n++ }
  }
  await writeFile(FICHIER, '{"source":"Grand Comics Database (https://www.comics.org) et Wikipédia en français (https://fr.wikipedia.org)","licence":"CC BY-SA 4.0","albums":{\n' + Object.keys(tout).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(tout[k])).join(',\n') + '\n}}\n')
  return n
}

// Usage : node outils/chapitres.mjs — relit Wikipédia et complète data/chapitres.json.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { series } = await lire(), { albums, manquants } = rattacher(await lireWikipedia(), series, await lireEditions())
  await ajouterChapitres(albums)
  console.log(`${Object.keys(albums).length} fiches avec leurs chapitres, ${manquants.length} albums absents du catalogue`)
}
