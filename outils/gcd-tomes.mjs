// Complète le catalogue avec Grand Comics Database (CC BY-SA 4.0).
// 1. Les ISBN que GCD connaît et pas nous sont demandés à la BnF, qui dit si c'est un manga et donne auteur, titre et couverture.
// 2. Les tomes que seule GCD connaît bouchent ensuite les trous des séries.
// Usage : node outils/gcd-tomes.mjs dossier [fichier de fiches BnF déjà lues, une par ligne]
// Le dossier contient fr-series.tsv, fr-numeros.tsv et fr-auteurs.tsv, extraits de l'export SQLite.
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { lire } from './fichiers.mjs'
import { upsert } from './series.mjs'
import { completer, ecrireEditions, harmoniser, lireEditions, ranger } from './editions.mjs'
import { court, homonymes, maison, poser, terminer } from './trous.mjs'
import '../bnf.js'
const { norm, key } = BNF

/** Numéro et titre d'un album GCD : « 4 », « 4 - Le Titre » ou « [4] ». Les hors-série et les doubles sont laissés. */
export function numero(number, title = '') {
  const m = String(number).trim().match(/^\[?(\d{1,3})\]?(?:\s*[-–:]\s*(.+))?$/)
  return m && +m[1] > 0 && +m[1] < 400 ? { n: +m[1], t: (title || m[2] || '').replace(/\s+/g, ' ').trim() } : null
}

const isbn = s => String(s || '').toUpperCase().replace(/[^0-9X]/g, '').match(/^(97[89]\d{10}|\d{9}[\dX])$/)?.[0] || ''
/** ISBN sans préfixe ni clé, pour comparer un ISBN à 10 chiffres et un à 13. */
const coeur = s => s.length === 13 ? s.slice(3, 12) : s.slice(0, 9)

/** Complète series avec les séries GCD : [{ id, name, pub, auteurs, numeros: [{ id, n, t, isbn, y }] }]. Rend { id: [n°] }. */
export function croiser(series, gcd, today) {
  const parNom = new Map(), ajouts = {}, doubles = homonymes(series)
  for (const g of gcd) { const k = court(g.name); if (k) parNom.has(k) ? parNom.get(k).push(g) : parNom.set(k, [g]) }
  for (const [id, s] of Object.entries(series)) {
    if (s.one) continue
    const mots = new Set(norm(s.hint).split(' ').filter(w => w.length > 2)), chez = maison(s.pub || ''), connus = new Set(s.vols.map(v => v.isbn && coeur(v.isbn)).filter(Boolean))
    const annees = s.vols.map(v => v.y).filter(Boolean), debut = Math.min(...annees) - 6, fin = Math.max(...annees) + 8
    const listes = [...new Set([s.name, ...(s.alias || [])].map(court))].flatMap(k => parNom.get(k) || [])
      .filter(g => g.numeros.some(v => v.isbn && connus.has(coeur(v.isbn))) || (maison(g.pub) === chez && !doubles.has(id)) || g.auteurs.some(a => norm(a).split(' ').some(w => mots.has(w))))
      .map(g => g.numeros
      // Un numéro nu, sans titre ni ISBN, vient souvent d'un magazine du même nom ; de même un comics d'une autre époque.
      .filter(v => (v.isbn || v.t) && (s.kind !== 'comics' || (v.y >= debut && v.y <= fin)))
      .map(v => {
        // Le même ISBN prouve que c'est le même tome, même quand un des deux titres manque.
        const ici = v.isbn && s.vols.find(x => x.isbn && coeur(x.isbn) === coeur(v.isbn))
        return { n: v.n, t: ici?.t || v.t, isbn: v.isbn, y: v.y, c: '', ark: '', gcd: v.id, bd: true, auteur: true }
      }))
    const plus = poser(s, listes, today)
    if (plus.length) ajouts[id] = plus
  }
  return ajouts
}

export async function lireGcd(dossier) {
  const tsv = async f => (await readFile(join(dossier, f), 'utf8').catch(() => '')).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(l => l.split('\t'))
  const m = new Map()
  for (const [id, name, , , , pub] of await tsv('fr-series.tsv')) if (/^\d+$/.test(id)) m.set(id, { id, name, pub: pub || '', auteurs: [], numeros: [], isbns: [] })
  for (const [id, sid, number, , title, code, date, , variante] of await tsv('fr-numeros.tsv')) {
    const x = numero(number, title)
    if (isbn(code)) m.get(sid)?.isbns.push(isbn(code))
    if (x && m.has(sid) && !(+variante > 0)) m.get(sid).numeros.push({ id: +id, ...x, isbn: isbn(code), y: +String(date).slice(0, 4) || null })
  }
  for (const [sid, nom] of await tsv('fr-auteurs.tsv')) m.get(sid)?.auteurs.push(nom)
  return [...m.values()].filter(g => g.numeros.length || g.isbns.length)
}

/** Les ISBN de GCD qui ne sont ni un tome du catalogue, ni une de ses éditions. */
export function inconnus(series, editions, gcd) {
  const pris = new Set()
  for (const s of Object.values(series)) for (const v of s.vols) if (v.isbn) pris.add(coeur(v.isbn))
  for (const e of Object.values(editions)) for (const l of Object.values(e.ed || {})) for (const x of l) for (const i of x.i) pris.add(coeur(i))
  const out = new Map()
  for (const g of gcd) for (const i of g.isbns) if (!pris.has(coeur(i))) out.set(coeur(i), i)
  return [...out.values()]
}

const ASIE = /\b(kana|kami|akata|taifu|tonkam|pika|ki oon|kurokawa|kaze|black box|doki doki|mana books|omake|asuka|komikku|mangetsu|meian|noeve|isan|ototo|kbooks|sakka|asiatika|tokebi|samji|booken|h2t|hana|idp|boys love|crunchyroll|lezard noir|imho|naban|nobi nobi|vega|chattochatto|kotodama|made in|panini manga|xiao pan|kotoji|urban china|fei|cambourakis manga)\b/
/** Les fiches qui ne sont pas des mangas. Un tome sans langue d'origine suit les autres tomes de sa série. */
export function sansMangas(fiches) {
  const nom = r => court(r.st[0] || r.a[0]), asie = new Set(fiches.filter(r => r.orig.some(l => /jpn|kor|chi/.test(l))).map(nom))
  return fiches.filter(r => !asie.has(nom(r)) && !ASIE.test(norm([...r.pub, ...r.col].join(' '))))
}

/** Range des fiches de la BnF dans le catalogue, sans toucher aux tomes déjà là. Rend les identifiants des séries modifiées. */
export function ajouter(series, fiches, today) {
  const avant = new Map(Object.entries(series).map(([id, s]) => [id, new Map(s.vols.map(v => [v.n, { ...v }]))]))
  const changes = upsert(series, [...fiches].sort((a, b) => a.created < b.created ? -1 : 1), today)
  for (const id of changes) for (const [n, v] of avant.get(id) || []) {
    const s = series[id], k = s.vols.findIndex(x => x.n === n)
    s.vols[k] = { ...v, t: v.t || (s.vols[k].isbn === v.isbn ? s.vols[k].t : '') }
  }
  return changes
}

async function demander(isbns) {
  const lots = [], out = new Map()
  for (let i = 0; i < isbns.length; i += 40) lots.push(isbns.slice(i, i + 40))
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (lots.length) { const l = lots.shift(); try { for (const r of await BNF.records(`bib.isbn any "${l.join(' ')}"`)) out.set(r.ark, r) } catch (e) { console.log(`${e.message} : ${l.length} ISBN`) } }
  }))
  return [...out.values()]
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { date, series, moved } = await lire(), today = new Date().toISOString().slice(0, 10)
  const gcd = await lireGcd(process.argv[2]), editions = await lireEditions(), taille = () => Object.values(series).reduce((a, s) => a + s.vols.length, 0), debut = [Object.keys(series).length, taille()]
  const lues = process.argv[3] ? (await readFile(process.argv[3], 'utf8')).split('\n').filter(Boolean).map(l => JSON.parse(l)) : await demander(inconnus(series, editions, gcd))
  const fiches = sansMangas([...new Map(lues.map(r => [r.ark, r])).values()])
  ajouter(series, fiches, today)
  ranger(fiches, series, editions)
  completer(fiches, series, editions)
  harmoniser(editions)
  await ecrireEditions(editions)
  console.log(`${fiches.length} fiches BnF : ${Object.keys(series).length - debut[0]} entrées et ${taille() - debut[1]} tomes en plus`)
  const ajouts = croiser(series, gcd, today)
  for (const [id, l] of Object.entries(ajouts)) console.log(`${series[id].name} : ${l.join(', ')}`)
  await terminer(series, date, moved)
  console.log(`${Object.values(ajouts).flat().length} tomes ajoutés dans ${Object.keys(ajouts).length} séries`)
}
