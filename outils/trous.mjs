// Cherche à la BnF, série par série, les tomes qui manquent au milieu ou à la fin d'une série.
// La lecture par éditeur en oublie : petit éditeur absent de la liste, langue non précisée, album sans ISBN, nom de série écrit autrement.
// Usage : node outils/trous.mjs [fichier de fiches déjà lues, une ligne { id, recs } par série]
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { lire, ecrire } from './fichiers.mjs'
import { alleger, ecrireEditions, lireEditions, relier } from './editions.mjs'
import '../bnf.js'
const { norm, key, number } = BNF

const HORS = /integrale?s?\b|coffret|tomes? \d+ (a|et) |\brecueil\b|art ?book|calendrier|agenda|coloriage|\bcahier d|ex libris|poster|tirage de tete|planches originales|album double|\bdouble album|\d+ (albums|histoires) en (1|un)\b/
const POCHE = /^(j ai lu( bd)?|bibliomango|pocket|folio( junior)?|marabout junior|.* en poche|le livre de poche|pocket marabout|dargaud 16 22|16 22)$/
const ROMAN = /^romans?$|^nouvelles?$|^romans? (jeunesse|d aventures?|policiers?)/
const MANGA = /\b(mangas?|manhwa|webtoon|kana|kurokawa|tonkam|pika)\b/
const net = s => String(s ?? '').replace(/\s+/g, ' ').replace(/^[ .:;,[/-]+|[ .:;,\]/-]+$/g, '').trim()

export const maison = p => norm(p).replace(/\b(les|editions?|ed|de|du|la|le|l|d|j|comics|france|benelux|sa|bd)\b/g, ' ').replace(/\s+/g, ' ').trim().split(' ')[0]

/** Nom de série débarrassé de ce que la BnF ajoute ou enlève d'une fiche à l'autre. */
export const court = s => norm(String(s ?? '').replace(/&/g, ' et '))
  .replace(/^((toutes )?les |une |un |la |le |l )?((grandes |nouvelles )?(aventures?|exploits|enquetes?|albums?|collection) )?(complete )?(de la |de l |du |des |de |d )?(les |le |la |l )?(lieutenant |grand vizir )?/, '')
  .replace(/ electronicienne$/, '').replace(/ (et|and) /g, ' ').replace(/ /g, '')


/** Le tome décrit par une fiche pour une série dont on connaît les noms, ou null. */
export function tome(r, noms) {
  // « und », « xxx » et « zxx » : la BnF n'a pas noté la langue, ce n'est pas un album étranger.
  if (!r.lang.some(l => /^(fre|und|xxx|zxx)$/.test(l)) && r.lang.length) return null
  if (r.type.length > 1 && r.type[1] !== 'a') return null
  if (!r.a[0] || r.orig.some(l => /jpn|kor|chi/.test(l))) return null
  const tout = norm([...r.a, ...r.h, ...r.i, ...r.e, ...r.col, ...r.colv].join(' '))
  if (HORS.test(tout) || r.col.some(c => POCHE.test(norm(c))) || r.genre.some(g => ROMAN.test(norm(g))) || MANGA.test(norm([...r.pub, ...r.col, ...r.genre].join(' ')))) return null
  const own = noms.has(court(r.a[0]))
  const essais = [...(own && r.h[0] ? [[r.a[0], r.h[0]]] : []), ...r.st.map((s, i) => [s, r.sv[i]]), ...r.col.map((c, i) => [c, r.colv[i]])]
  const ok = essais.find(([s, v]) => v && noms.has(court(s)) && number(v) > 0 && number(v) < 400)
  if (!ok) return null
  const bd = r.rang.some(x => /^805$|^741\.5/.test(x)) || r.genre.some(g => /bandes? dessin|comics|romans? graphique/i.test(g)) || /scenari|dessin/.test(norm(r.resp.join(' ')))
  const isbn = r.isbn.find(x => x.length === 10 || /^97[89]/.test(x)) || ''
  return { bd, groupe: court(ok[0]) + '|' + maison(r.pub[0] || ''), n: number(ok[1]), t: net(own ? r.i[0] || r.e[0] || '' : r.a[0]), isbn, y: r.year, c: r.created, ark: r.ark }
}

const paires = s => { const k = key(s).replace(/ /g, ''), out = new Set(); for (let i = 0; i < k.length - 1; i++) out.add(k.slice(i, i + 2)); return out }
/** Deux écritures du même titre : « Bwouf allo Bill » et « Bwoufallo Bill ? ». */
export function proche(a, b) {
  const x = key(a), y = key(b)
  if (x === y || (x.length > 5 && y.length > 5 && (x.startsWith(y) || y.startsWith(x)))) return true
  const p = paires(a), q = paires(b), n = [...p].filter(z => q.has(z)).length
  return p.size > 3 && q.size > 3 && 2 * n / (p.size + q.size) > 0.7
}

/** Les séries qui partagent leur nom avec une autre du catalogue. */
export function homonymes(series) {
  const m = new Map()
  for (const [id, s] of Object.entries(series)) if (!s.one) { const k = court(s.name); m.has(k) ? m.get(k).push(id) : m.set(k, [id]) }
  return new Set([...m.values()].filter(l => l.length > 1).flat())
}

/** Ajoute à une série les tomes trouvés dans ces fiches. homonyme : une autre série porte le même nom. Ne remplace et n'efface jamais rien. Rend les numéros ajoutés. */
export function combler(serie, recs, today, homonyme = false) {
  const noms = new Set([serie.name, ...(serie.alias || [])].map(court).filter(Boolean)), groupes = new Map()
  const mots = new Set(norm(serie.hint).split(' ').filter(w => w.length > 2)), chez = maison(serie.pub || '')
  for (const r of recs) {
    const v = tome(r, noms)
    if (!v) continue
    // Même auteur ou même éditeur, sinon c'est un homonyme.
    const auteur = r.who.some(w => norm(w).split(' ').some(x => mots.has(x)))
    if (!auteur && maison(r.pub[0] || '') !== chez) continue
    // Sans auteur commun, seul le comics garde son nom de série ; ailleurs, c'est souvent une collection d'éditeur.
    const epoque = v.y && serie.vols.some(x => x.y && Math.abs(x.y - v.y) <= (serie.kind === 'comics' ? 4 : 15))
    v.auteur = auteur ? !homonyme || epoque : !homonyme && serie.kind === 'comics' && v.bd && epoque
    // « Ultimate X-Men » de 2002 et de 2026 : deux séries du même nom ne partagent pas leurs tomes.
    if (homonyme && !v.auteur) continue
    groupes.has(v.groupe) ? groupes.get(v.groupe).push(v) : groupes.set(v.groupe, [v])
  }
  return poser(serie, [...groupes.values()], today)
}

/** Ajoute les tomes de ces listes, une par édition de la série : [{ n, t, isbn, bd, … }]. */
export function poser(serie, listes, today) {
  const par = new Map(serie.vols.map(v => [v.n, v])), max = serie.vols.at(-1).n, ajouts = []
  const connus = serie.vols.filter(v => v.t).map(v => ({ n: v.n, t: v.t }))
  const notes = listes.map(list => {
    const avis = new Map()
    for (const v of list) for (const c of connus) if (c.n === v.n && v.t) avis.set(v.n, avis.get(v.n) || proche(c.t, v.t))
    return { list, avis: [...avis], oui: [...avis.values()].filter(Boolean).length, bd: list.filter(v => v.bd).length }
  }).filter(g => g.bd * 2 >= g.list.length || g.oui > 1).sort((a, b) => b.oui - a.oui)
  // Une réédition peut avoir sa propre numérotation : les tomes voisins doivent porter les mêmes titres des deux côtés.
  const accord = (g, n) => {
    const pres = [...g.avis].sort((a, b) => Math.abs(a[0] - n) - Math.abs(b[0] - n)).slice(0, 6), oui = pres.filter(x => x[1]).length
    return pres.length ? oui * 3 >= pres.length * 2 : null
  }
  const titres = new Set(serie.vols.map(v => v.t && key(v.t)).filter(Boolean)), isbns = new Set(serie.vols.map(v => v.isbn).filter(Boolean))
  for (const g of notes) {
    const nouveaux = new Map()
    for (const v of g.list.sort((a, b) => !a.isbn - !b.isbn || (a.c < b.c ? -1 : 1))) if (!par.has(v.n) && !nouveaux.has(v.n)) nouveaux.set(v.n, v)
    for (const v of [...nouveaux.values()].sort((a, b) => a.n - b.n)) {
      const { bd, groupe, auteur, ...vol } = v
      if ((v.t && titres.has(key(v.t))) || (v.isbn && isbns.has(v.isbn))) continue
      // Au-delà du dernier tome connu, il faut une numérotation déjà confirmée et sans saut.
      const d = accord(g, v.n)
      if (d === false || (!d && !(bd && auteur)) || (!bd && !auteur) || (v.n > max && (!d || g.oui < 2 || !par.has(v.n - 1)))) continue
      par.set(v.n, vol); ajouts.push(v.n)
      serie.vols.push({ ...vol, seen: today })
      if (v.t) titres.add(key(v.t)); if (v.isbn) isbns.add(v.isbn)
    }
  }
  serie.vols.sort((a, b) => a.n - b.n)
  return ajouts
}

/** Une série dont tous les tomes sont déjà dans une autre du même nom et du même auteur disparaît, et la collection suit (moved). */
export function absorber(series, moved) {
  const parNom = new Map(), faits = []
  for (const [id, s] of Object.entries(series)) if (!s.one) { const k = court(s.name); if (k.length > 2) parNom.has(k) ? parNom.get(k).push(id) : parNom.set(k, [id]) }
  const mots = s => new Set(norm(s.hint).split(' ').filter(w => w.length > 2))
  for (const ids of parNom.values()) {
    ids.sort((a, b) => series[b].vols.length - series[a].vols.length)
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = series[ids[i]], b = series[ids[j]]
      if (!a || !b || ![...mots(b)].some(w => mots(a).has(w))) continue
      // Le même tome : même fiche, même ISBN ou même titre, à n'importe quel numéro.
      const but = v => a.vols.find(x => (x.ark && x.ark === v.ark) || (x.isbn && x.isbn === v.isbn)) || (v.t && a.vols.find(x => x.t && proche(x.t, v.t) && x.n === v.n) || v.t && a.vols.find(x => x.t && key(x.t) === key(v.t)))
      const vers = b.vols.map(v => [v.n, but(v)?.n])
      if (vers.some(x => !x[1])) continue
      const report = Object.fromEntries(vers.map(([n, m]) => [n, [ids[i], m]]))
      for (const [vieux, l] of Object.entries(moved)) for (const n in l) if (l[n][0] === ids[j]) moved[vieux][n] = report[l[n][1]] || [ids[i], l[n][1]]
      moved[ids[j]] = report
      a.alias = [...new Set([...(a.alias || []), b.name, ...(b.alias || [])])].filter(n => key(n) !== key(a.name))
      if (!a.alias.length) delete a.alias
      delete series[ids[j]]
      faits.push([ids[j], ids[i]])
    }
  }
  return faits
}

export const troues = series => Object.keys(series).filter(id => !series[id].one && series[id].vols.length < series[id].vols.at(-1).n)

/** Les fiches de la BnF qui citent la série, son auteur ou son éditeur, et l'un des numéros manquants, voisins ou suivants. */
export async function fiches(serie) {
  const q = s => String(s).replace(/["\\]/g, ' ')
  const qui = [...(serie.hint || '').split(',').map(x => x.trim()), maison(serie.pub || '')].filter(x => norm(x).length > 1), m = new Map()
  const pris = new Set(serie.vols.map(v => v.n)), max = serie.vols.at(-1).n, nums = new Set([max + 1, max + 2, max + 3])
  // Les voisins servent à vérifier que la numérotation est bien la même.
  for (let n = 1; n < max; n++) if (!pris.has(n)) for (let k = Math.max(1, n - 2); k <= n + 2; k++) nums.add(k)
  const numeros = nums.size > 40 ? '' : ` and bib.anywhere any "${[...nums].flatMap(n => n < 10 ? [n, '0' + n] : [n]).join(' ')}"`
  const filtre = qui.length ? ` and (${qui.map(x => `bib.anywhere all "${q(x)}"`).join(' or ')})` : ''
  for (const nom of [serie.name, ...(serie.alias || [])].slice(0, 3)) for (const r of await BNF.records(`bib.title all "${q(nom)}"${filtre}${numeros}`)) m.set(r.ark, r)
  return [...m.values()]
}

/** Réunit les séries en double, puis enregistre le catalogue et ses éditions. */
export async function terminer(series, date, moved) {
  for (const [a, b] of absorber(series, moved)) console.log(`${a} rejoint ${b}`)
  const editions = await lireEditions()
  relier(series, editions)
  await ecrire(series, date, moved)
  await ecrireEditions(alleger(editions, series))
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { date, series, moved } = await lire(), today = new Date().toISOString().slice(0, 10)
  const doubles = homonymes(series)
  let tomes = 0, touchees = 0
  const noter = (id, recs) => { const plus = combler(series[id], recs, today, doubles.has(id)); if (plus.length) { tomes += plus.length; touchees++; console.log(`${series[id].name} : ${plus.join(', ')}`) } }
  if (process.argv[2]) for await (const l of createInterface({ input: createReadStream(process.argv[2]) })) { const { id, recs } = JSON.parse(l); if (series[id]) noter(id, recs) }
  else {
    const jobs = troues(series)
    await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const id = jobs.shift(); try { noter(id, await fiches(series[id])) } catch (e) { console.log(`${e.message} : ${id}`) } } }))
  }
  await terminer(series, date, moved)
  console.log(`${tomes} tomes ajoutés dans ${touchees} séries`)
}
