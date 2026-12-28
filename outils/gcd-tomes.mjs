// Comble les trous du catalogue avec Grand Comics Database (CC BY-SA 4.0), quand la BnF n'a pas le tome.
// Usage : node outils/gcd-tomes.mjs dossier   (fr-series.tsv, fr-numeros.tsv et fr-auteurs.tsv, extraits de l'export SQLite)
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { lire } from './fichiers.mjs'
import { court, maison, poser, terminer } from './trous.mjs'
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
  const parNom = new Map(), ajouts = {}
  for (const g of gcd) { const k = court(g.name); if (k) parNom.has(k) ? parNom.get(k).push(g) : parNom.set(k, [g]) }
  for (const [id, s] of Object.entries(series)) {
    if (s.one) continue
    const mots = new Set(norm(s.hint).split(' ').filter(w => w.length > 2)), chez = maison(s.pub || ''), connus = new Set(s.vols.map(v => v.isbn && coeur(v.isbn)).filter(Boolean))
    const listes = [...new Set([s.name, ...(s.alias || [])].map(court))].flatMap(k => parNom.get(k) || [])
      .filter(g => g.numeros.some(v => v.isbn && connus.has(coeur(v.isbn))) || maison(g.pub) === chez || g.auteurs.some(a => norm(a).split(' ').some(w => mots.has(w))))
      .map(g => g.numeros.map(v => {
        // Le même ISBN prouve que c'est le même tome, même quand un des deux titres manque.
        const ici = v.isbn && s.vols.find(x => x.isbn && coeur(x.isbn) === coeur(v.isbn))
        return { n: v.n, t: ici && ici.n === v.n ? ici.t || v.t : v.t, isbn: v.isbn, y: v.y, c: '', ark: '', gcd: v.id, bd: true, auteur: true }
      }))
    const plus = poser(s, listes, today)
    if (plus.length) ajouts[id] = plus
  }
  return ajouts
}

export async function lireGcd(dossier) {
  const tsv = async f => (await readFile(join(dossier, f), 'utf8').catch(() => '')).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(l => l.split('\t'))
  const m = new Map()
  for (const [id, name, , , , pub] of await tsv('fr-series.tsv')) if (/^\d+$/.test(id)) m.set(id, { id, name, pub: pub || '', auteurs: [], numeros: [] })
  for (const [id, sid, number, , title, code, date, , variante] of await tsv('fr-numeros.tsv')) {
    const x = numero(number, title)
    if (x && m.has(sid) && !(+variante > 0)) m.get(sid).numeros.push({ id: +id, ...x, isbn: isbn(code), y: +String(date).slice(0, 4) || null })
  }
  for (const [sid, nom] of await tsv('fr-auteurs.tsv')) m.get(sid)?.auteurs.push(nom)
  return [...m.values()].filter(g => g.numeros.length)
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { date, series, moved } = await lire(), today = new Date().toISOString().slice(0, 10)
  const ajouts = croiser(series, await lireGcd(process.argv[2]), today)
  for (const [id, l] of Object.entries(ajouts)) console.log(`${series[id].name} : ${l.join(', ')}`)
  await terminer(series, date, moved)
  console.log(`${Object.values(ajouts).flat().length} tomes ajoutés dans ${Object.keys(ajouts).length} séries`)
}
