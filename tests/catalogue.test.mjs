import test from 'node:test'
import assert from 'node:assert/strict'
import '../bnf.js'
import { corriger } from '../outils/fichiers.mjs'
import { read, upsert } from '../outils/series.mjs'

const notice = x => ({ ark: x.a[0], type: 'nam', lang: ['fre'], h: [], i: [], e: [], col: [], colv: [], st: [], sv: [], isbn: ['9782000000' + Math.abs(x.a[0].length * 37 % 900 + 100)], year: 2000, orig: [], genre: ['Bandes dessinées'], rang: ['805'], pub: ['Dupuis'], resp: [], names: ['Franquin'], who: ['Dupuis', 'Franquin'], created: '20000101', ...x })

test('le numéro d’une collection de poche ne devient pas un numéro de tome', async () => {
  const champ = (tag, ...sub) => `<mxc:datafield tag="${tag}" ind1=" " ind2=" ">${sub.map(([c, t]) => `<mxc:subfield code="${c}">${t}</mxc:subfield>`).join('')}</mxc:datafield>`
  const xml = `<srw:numberOfRecords>1</srw:numberOfRecords><srw:record><mxc:record id="ark:/12148/x"><mxc:leader>     nam</mxc:leader>${champ('010', ['a', '2-277-33245-1'])}${champ('101', ['a', 'fre'])}${champ('200', ['a', 'Le gorille a bonne mine'], ['f', 'dessin Franquin'])}${champ('210', ['c', "J'ai lu"], ['d', '1990'])}${champ('225', ['a', 'Les Aventures de Spirou et Fantasio.'])}${champ('225', ['a', "J'ai lu"], ['v', '245'])}${champ('461', ['t', 'Les Aventures de Spirou et Fantasio.'])}</mxc:record></srw:record>`
  const vrai = globalThis.fetch
  globalThis.fetch = async () => new Response(xml)
  try {
    const [r] = await BNF.records('x')
    assert.deepEqual([r.col, r.colv], [['Les Aventures de Spirou et Fantasio.', "J'ai lu"], ['', '245']])
    assert.equal(read(r), null)
    assert.equal(BNF.volume(r, new Set([BNF.key('Spirou et Fantasio')]), ''), null)
  } finally { globalThis.fetch = vrai }
})

test('une collection d’éditeur donne des albums seuls, pas une série', () => {
  const s = {}
  upsert(s, [notice({ a: ['Un album'], col: ['Studio'], colv: ['18'] })], '2026-01-01')
  assert.deepEqual(Object.entries(s).map(([id, x]) => [id, x.one, x.vols[0].n]), [['un-album', true, 1]])
})

test('une vraie série numérotée reste une série', () => {
  const s = {}
  upsert(s, [notice({ a: ['Le repaire'], st: ['Spirou'], sv: ['9'] }), notice({ a: ['La mauvaise tête bis'], st: ['Spirou'], sv: ['8'] })], '2026-01-01')
  assert.deepEqual(s.spirou.vols.map(v => v.n), [8, 9])
})

test('une correction faite à la main l’emporte sur la BnF', () => {
  const s = { x: { vols: [{ n: 1, t: 'Faux', seen: '2025-01-01' }, { n: 2, t: 'À retirer' }] } }
  corriger(s, { x: { 1: ['Vrai', '1', 1950, '', 'ark'], 2: null }, absent: { 1: null } }, '2026-01-01')
  assert.deepEqual(s.x.vols, [{ n: 1, t: 'Vrai', isbn: '1', y: 1950, c: '', ark: 'ark', seen: '2025-01-01' }])
})
