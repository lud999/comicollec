// Complète data/chapitres.json avec le fichier de Grand Comics Database (comics.org, licence CC BY-SA 4.0, à citer avec un lien).
// Le fichier se télécharge avec un compte gratuit, au format SQLite ; il ne doit pas entrer dans le dépôt.
// Usage : node outils/gcd.mjs chemin/du/fichier.db (ou .json : les mêmes lignes, déjà extraites)
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { resume } from '../app/doublons.js'
import { ajouterChapitres, rattacher, treize } from './chapitres.mjs'
import { lireEditions } from './editions.mjs'
import { lire } from './fichiers.mjs'

/* Une ligne par numéro américain repris dans un album français : { album, isbn, serie, an, n }. */
function reprises(chemin) {
  const db = new DatabaseSync(chemin, { readOnly: true })
  const tables = new Set(db.prepare("select name from sqlite_master where type = 'table'").all().map(t => t.name))
  for (const t of ['gcd_issue', 'gcd_series', 'gcd_story', 'gcd_reprint']) if (!tables.has(t)) throw new Error(`Table ${t} absente : le format du fichier a changé`)
  const pays = tables.has('stddata_country') ? "select id from stddata_country where code = 'fr'" : "select id from gcd_country where code = 'fr'"
  // Une reprise relie deux récits, ou un récit et un numéro entier. Seules les bandes dessinées comptent, pas les couvertures.
  return db.prepare(`
    select distinct a.id as album, a.valid_isbn as isbn, s.name as serie, s.year_began as an, o.number as n, o.sort_code as ordre, s.id as sid
    from gcd_reprint r
    left join gcd_story rt on rt.id = r.target_id
    left join gcd_story ro on ro.id = r.origin_id
    join gcd_issue a on a.id = coalesce(rt.issue_id, r.target_issue_id)
    join gcd_series f on f.id = a.series_id
    join gcd_issue o on o.id = coalesce(ro.issue_id, r.origin_issue_id)
    join gcd_series s on s.id = o.series_id
    left join gcd_story_type tt on tt.id = coalesce(ro.type_id, rt.type_id)
    where f.country_id in (${pays}) and s.country_id not in (${pays})
      and coalesce(a.valid_isbn, '') <> '' and a.deleted = 0 and o.deleted = 0
      and (tt.name is null or tt.name = 'comic story')
    order by a.id, s.id, o.sort_code`).all()
}

/* ISBN mal attribués dans GCD : celui de « Batman Knightfall 1 » y désigne un tome de 100 Bullets. */
const FAUX = new Set(['9782365770767'])

/** Les albums français du fichier, avec les numéros américains dont ils reprennent un récit : [{ isbn, texte }]. */
export function lireGcd(chemin) {
  const albums = new Map()
  for (const l of chemin.endsWith('.json') ? JSON.parse(readFileSync(chemin, 'utf8')) : reprises(chemin)) {
    if (!/^\d+(\.\w+)?$/.test(l.n)) continue
    if (!albums.has(l.album)) albums.set(l.album, { isbn: l.isbn, liste: [] })
    albums.get(l.album).liste.push({ nom: l.serie.replace(/[;#]/g, ' ').replace(/\s+/g, ' ').trim(), an: String(l.an), vol: '', n: l.n })
  }
  return [...albums.values()].map(a => ({ isbn: treize(a.isbn.toUpperCase().replace(/[^0-9X]/g, '')), texte: resume(a.liste) })).filter(a => !FAUX.has(a.isbn))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { series } = await lire(), lus = lireGcd(process.argv[2]), { albums, manquants } = rattacher(lus, series, await lireEditions())
  const n = await ajouterChapitres(albums)
  console.log(`${lus.length} albums français lus, ${Object.keys(albums).length} fiches reconnues, ${n} ajoutées ou complétées, ${manquants.length} albums absents du catalogue`)
}
