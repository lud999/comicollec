// Mise à jour de nuit : lit les fiches créées ou corrigées récemment à la BnF et complète le catalogue.
// Usage : node outils/maj.mjs [nombre de jours à relire]
import { appendFile } from 'node:fs/promises'
import { lire, ecrire } from './fichiers.mjs'
import { upsert } from './series.mjs'
import { absorber, combler, fiches, homonymes, troues } from './trous.mjs'
import { alleger, completer, ecrireEditions, harmoniser, lireEditions, ranger, relier } from './editions.mjs'

const EDITEURS = ['dargaud', 'dupuis', 'lombard', 'glénat', 'delcourt', 'soleil', 'casterman', 'bamboo', "vents d'ouest", 'humanoïdes associés',
  'ankama', 'albert rené', 'blake et mortimer', 'lucky comics', 'fluide glacial', 'futuropolis', 'cornélius', 'kennes', 'jungle', 'paquet',
  'zéphyr', 'akileos', 'boîte à bulles', 'pastèque', 'rue de sèvres', 'petit à petit', 'clair de lune', 'daniel maghen', 'allary', 'charivari',
  'même pas mal', '6 pieds sous terre', 'mosquito', 'oxymore', 'drakoo', 'steinkis', 'denoël graphic', 'bd kids', 'joker', 'sandawe',
  'urban comics', 'panini', 'hi comics', 'bliss', 'vestron', '404 comics', 'black river', 'komics initiative', 'delirium', 'atlantic bd',
  'caurette', 'grand angle', 'hachette comics', 'gallimard', 'sarbacane', 'albin michel', 'robinson', 'marabout', 'huginn muninn', 'triomphe', 'plein vent', 'calligram', 'cmi publishing']
// Séries à trous relues chaque nuit, à tour de rôle.
const TROUS = 60

const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10).replaceAll('-', '')
const today = new Date().toISOString().slice(0, 10)
const { date, series, moved } = await lire()
// On relit depuis la dernière mise à jour, avec une semaine de marge.
const back = +process.argv[2] || Math.min(60, Math.round((Date.parse(today) - Date.parse(date)) / 864e5) + 7)

const jobs = [], notices = new Map(), failed = []
for (let i = 0; i < EDITEURS.length; i += 8) {
  const who = EDITEURS.slice(i, i + 8).map(e => `bib.publisher all "${e}"`).join(' or ')
  jobs.push(`bib.creationdate>="${day(back)}" and (${who})`, `bib.lastmodificationdate>="${day(Math.min(back, 9))}" and (${who})`)
}
// Les BD des autres éditeurs, reconnues à la mention « bande dessinée ».
jobs.push(`bib.creationdate>="${day(back)}" and bib.anywhere all "bande dessinée"`)
const total = jobs.length
// Trois recherches à la fois, pour ménager le service de la BnF.
await Promise.all([0, 1, 2].map(async () => {
  while (jobs.length) {
    const q = jobs.shift()
    try { for (const r of await BNF.records(q)) notices.set(r.ark, r) } catch (e) { failed.push(q); console.log(`${e.message} : ${q}`) }
  }
}))

const before = Object.fromEntries(Object.entries(series).map(([id, s]) => [id, new Set(s.vols.map(v => v.n))]))
const changed = upsert(series, [...notices.values()].sort((a, b) => a.created < b.created ? -1 : 1), today)
const editions = await lireEditions(), nouvelles = ranger(notices.values(), series, editions)
for (const id of completer([...notices.values()], series, editions)) changed.add(id)
// Quelques séries à trous sont cherchées par leur nom : une fiche peut avoir été corrigée, ou nous avoir échappé.
const trous = troues(series).sort(), tour = Math.floor(Date.now() / 864e5) * TROUS % (trous.length || 1), ce_soir = trous.slice(tour, tour + TROUS), bouches = [], doubles = homonymes(series)
await Promise.all([0, 1, 2].map(async () => {
  while (ce_soir.length) {
    const id = ce_soir.shift()
    try { const plus = combler(series[id], await fiches(series[id]), today, doubles.has(id)); if (plus.length) { changed.add(id); bouches.push(id) } } catch (e) { console.log(`${e.message} : ${id}`) }
  }
}))
absorber(series, moved)
ranger(notices.values(), series, editions)
harmoniser(editions)
relier(series, editions)
const fresh = [...changed].filter(id => series[id] && !before[id]), more = [...changed].filter(id => series[id] && before[id] && series[id].vols.length > before[id].size)
const list = ids => ids.slice(0, 200).map(id => `- ${series[id].name}${series[id].one ? '' : ` : tome ${series[id].vols.map(v => v.n).filter(n => !before[id]?.has(n)).join(', ')}`}`).join('\n') || '- aucun'
// Sans réponse complète, la date reste la même : la nuit suivante relira les jours manqués.
await ecrire(series, failed.length ? date : today, moved)
await ecrireEditions(alleger(editions, series))
const report = `${notices.size} fiches lues sur ${back} jours, ${failed.length} recherches en échec sur ${total}, ${nouvelles} éditions ajoutées ou complétées, ${bouches.length} séries à trous complétées\n\nNouveaux tomes\n${list(more)}\n\nNouvelles entrées\n${list(fresh)}\n`
console.log(report)
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report)
if (failed.length > total / 2) process.exitCode = 1
