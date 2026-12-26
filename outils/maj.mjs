// Met à jour data/series.json depuis la BnF. Usage : node outils/maj.mjs [identifiant de série…]
import { readFile, writeFile, appendFile } from 'node:fs/promises'
import '../bnf.js'

const file = new URL('../data/series.json', import.meta.url)
const series = JSON.parse(await readFile(file, 'utf8'))
const only = process.argv.slice(2), today = new Date().toISOString().slice(0, 10)
const ids = Object.keys(series).filter(id => !only.length || only.includes(id))
const news = [], failed = []

async function update(id) {
  const s = series[id]
  try {
    const before = new Set((s.vols || []).map(v => v.n)), first = !s.synced
    s.vols = BNF.merge(s.vols, await BNF.collect(s), today)
    s.synced = today
    const fresh = s.vols.filter(v => !before.has(v.n)).map(v => v.n)
    if (fresh.length && !first) news.push(`${s.name} : tome ${fresh.join(', ')}`)
    const last = s.vols.at(-1)?.n || 0, gaps = Array.from({ length: last }, (_, i) => i + 1).filter(n => !s.vols.some(v => v.n === n))
    console.log(`${s.name} : ${s.vols.length} tomes${gaps.length ? `, absents ${gaps.join(', ')}` : ''}`)
  } catch (e) { failed.push(s.name); console.log(`${s.name} : ${e.message}`) }
}
// Trois séries à la fois, pour ménager le service de la BnF.
await Promise.all([0, 1, 2].map(async () => { while (ids.length) await update(ids.shift()) }))

await writeFile(file, JSON.stringify(series, null, 1) + '\n')
const report = `Nouveaux tomes : ${news.join(' ; ') || 'aucun'}\n\nSéries en échec : ${failed.join(', ') || 'aucune'}\n`
console.log('\n' + report)
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report)
if (failed.length > Object.keys(series).length / 2) process.exitCode = 1
