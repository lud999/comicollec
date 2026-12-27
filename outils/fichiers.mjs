// Lecture et écriture du catalogue : un index léger, et les tomes rangés en 256 paquets.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import '../bnf.js'

const dir = new URL('../data/', import.meta.url)
const names = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'))
const json = f => readFile(new URL(f, dir), 'utf8').then(JSON.parse)

export async function lire() {
  const index = await json('catalogue.json'), packs = Object.assign({}, ...await Promise.all(names.map(n => json(`tomes/${n}.json`))))
  const series = {}
  for (const [id, name, hint, t] of index.series) series[id] = { name, hint, kind: t & 1 ? 'comics' : 'bd', ...(t & 2 ? { one: true } : {}), ...packs[id] }
  return { date: index.date, series, moved: index.moved || {} }
}

/** Remet les tomes vérifiés à la main (data/corrections.json), quoi que la BnF ait donné entre-temps. */
export function corriger(series, corrections, today) {
  for (const [id, list] of Object.entries(corrections)) {
    const s = series[id]
    if (!s) continue
    for (const [n, fixed] of Object.entries(list)) {
      const old = s.vols.find(v => v.n === +n)
      s.vols = s.vols.filter(v => v !== old)
      if (fixed) { const [t, isbn, y, c, ark] = fixed; s.vols.push({ n: +n, t, isbn, y, c, ark, seen: old?.seen || today }) }
    }
    s.vols.sort((a, b) => a.n - b.n)
  }
}

/** moved : { ancien id: { n° de tome: [id actuel, n°] } }, pour les collections qui suivent encore l'ancien id. */
export async function ecrire(series, date, moved = {}) {
  corriger(series, await json('corrections.json'), date)
  await mkdir(new URL('tomes/', dir), { recursive: true })
  const packs = Object.fromEntries(names.map(n => [n, {}])), ids = Object.keys(series).sort()
  const index = ids.map(id => {
    const { name, hint, kind, one, pub, alias, vols } = series[id]
    packs[BNF.pack(id)][id] = { ...(pub ? { pub } : {}), ...(alias ? { alias } : {}), vols }
    return JSON.stringify([id, name, hint || '', (kind === 'comics' ? 1 : 0) + (one ? 2 : 0), vols.length, vols.reduce((a, v) => v.c > a ? v.c : a, '')])
  })
  await writeFile(new URL('catalogue.json', dir), `{"date":"${date}","moved":${JSON.stringify(moved)},"series":[\n${index.join(',\n')}\n]}\n`)
  // Une série par ligne, pour que les changements restent lisibles dans l'historique.
  await Promise.all(names.map(n => writeFile(new URL(`tomes/${n}.json`, dir), '{\n' + Object.entries(packs[n]).map(([id, s]) => JSON.stringify(id) + ':' + JSON.stringify(s)).join(',\n') + '\n}\n')))
}
