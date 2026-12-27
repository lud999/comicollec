// Contrôle le catalogue avant sa mise en ligne. Une erreur arrête tout : l'appli en ligne reste comme elle était.
// Usage : node outils/verifier.mjs [version git à comparer, HEAD par défaut]
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import '../bnf.js'

const root = new URL('../', import.meta.url), ref = process.argv[2] || 'HEAD', errors = []
const lire = f => readFile(new URL('data/' + f, root), 'utf8').then(JSON.parse)
const index = await lire('catalogue.json'), ids = new Set(index.series.map(s => s[0])), packs = {}
await Promise.all(Array.from({ length: 256 }, async (_, i) => { const n = i.toString(16).padStart(2, '0'); packs[n] = await lire(`tomes/${n}.json`) }))

if (!/^\d{4}-\d\d-\d\d$/.test(index.date)) errors.push('date du catalogue illisible')
if (ids.size !== index.series.length) errors.push('identifiants en double')
for (const [id, name, , , count] of index.series) {
  const vols = packs[BNF.pack(id)][id]?.vols
  if (!name) errors.push(`${id} : série sans nom`)
  if (!vols?.length) { errors.push(`${id} : aucun tome`); continue }
  if (vols.length !== count) errors.push(`${id} : ${count} tomes annoncés, ${vols.length} trouvés`)
  if (vols.some((v, i) => !Number.isInteger(v.n) || v.n < 1 || (i && v.n <= vols[i - 1].n))) errors.push(`${id} : numéros de tomes en désordre`)
}
const { _, ...corrections } = await lire('corrections.json')
for (const [id, list] of Object.entries(corrections)) for (const [n, fixed] of Object.entries(list)) {
  const v = packs[BNF.pack(id)][id]?.vols.find(v => v.n === +n)
  if (fixed ? v?.ark !== fixed[4] : v) errors.push(`${id} ${n} : correction absente`)
}
const stored = Object.values(packs).reduce((a, p) => a + Object.keys(p).length, 0)
if (stored !== ids.size) errors.push(`${ids.size} séries annoncées, ${stored} rangées`)

// Un identifiant disparu ferait perdre les tomes cochés, sauf s'il est reporté dans « moved ».
const before = JSON.parse(execFileSync('git', ['show', `${ref}:data/catalogue.json`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }))
for (const [id] of before.series) if (!ids.has(id) && !index.moved?.[id]) errors.push(`${id} : série disparue sans report`)
for (const id in before.moved) if (!index.moved?.[id] && !ids.has(id)) errors.push(`${id} : report effacé`)

console.log(errors.length ? `${errors.length} erreurs\n${errors.slice(0, 50).join('\n')}` : `Catalogue en ordre : ${ids.size} entrées, ${before.series.length} avant.`)
if (errors.length) process.exitCode = 1
