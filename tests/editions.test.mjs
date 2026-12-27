import test from 'node:test'
import assert from 'node:assert/strict'
import { alleger, completer, harmoniser, ranger, relier } from '../outils/editions.mjs'
import { comics, nettoyer } from '../outils/notices.mjs'

const fiche = x => ({ ark: 'ark:/1/' + x.isbn, type: 'nam', created: '2012', lang: ['fre'], a: [], h: [], i: [], e: [], ed: [], col: [], colv: [], st: [], sv: [], isbn: [], year: 2012, orig: [], genre: [], rang: ['805'], pub: ['Urban comics'], resp: [], names: ['Snyder'], ...x, ...{ isbn: [x.isbn] } })
const base = () => ({
  batman: { name: 'Batman', hint: 'Snyder', kind: 'comics', pub: 'Urban comics', vols: [{ n: 1, t: 'La cour des hiboux', isbn: '9782365770415', ark: 'ark:/1/9782365770415', y: 2012 }, { n: 2, t: 'La nuit des hiboux', isbn: '9782365772068', ark: 'ark:/1/9782365772068', y: 2013 }] },
  autre: { name: 'La cour des hiboux', hint: 'Snyder', kind: 'comics', one: true, vols: [{ n: 1, t: '', isbn: '9791026812838', ark: 'ark:/1/9791026812838', y: 2017 }] }
})

test('les rééditions d’un tome sont distinguées par leur collection', () => {
  const series = base(), ed = {}
  ranger([
    fiche({ isbn: '9782365770415', a: ['La cour des hiboux'], st: ['Batman'], sv: ['1'], col: ['Batman', 'DC renaissance'], colv: ['1'] }),
    fiche({ isbn: '9791026820963', a: ['Batman'], e: ['la cour des hiboux'], h: ['Tome 1'], st: ['Batman'], sv: ['1'], col: ['Urban comics nomad'], created: '2022', year: 2022 })
  ], series, ed)
  assert.deepEqual(ed.batman.ed[1].map(e => [e.l, e.y[0]]), [['DC renaissance', 2012], ['Urban comics nomad', 2022]])
})

test('une fiche relue ne crée pas de doublon', () => {
  const series = base(), ed = {}, l = [fiche({ isbn: '9782365770415', a: ['La cour des hiboux'], st: ['Batman'], sv: ['1'], col: ['DC renaissance'] })]
  ranger(l, series, ed)
  assert.equal(ranger(l, series, ed), 0)
  assert.equal(ed.batman.ed[1].length, 1)
})

test('un auteur et un éditeur différents ne sont pas une édition de la série', () => {
  const series = base(), ed = {}
  ranger([fiche({ isbn: '9782800100000', a: ['Batman'], h: ['1'], names: ['Durand'], pub: ['Autre maison'] })], series, ed)
  assert.equal(ed.batman, undefined)
})

test('un coffret compte pour chacun de ses tomes', () => {
  const series = base(), ed = {}
  ranger([fiche({ isbn: '9791026899999', a: ['Batman'], e: ['coffret tomes 1 à 2'] })], series, ed)
  assert.ok(ed.batman.ed[2].some(e => e.l === 'Coffret tomes 1 à 2'))
})

test('la même histoire sous deux entrées est reliée, et les tomes disparus sont retirés', () => {
  const series = base(), ed = { disparue: { ed: { 1: [{ k: 'x', l: 'y', y: [], i: [] }] } } }
  relier(series, ed)
  assert.deepEqual(ed.batman.lie[1], [['autre', 1]])
  assert.equal(alleger(ed, series).disparue, undefined)
})

test('une intégrale et une histoire au nom d’une série deviennent des histoires complètes', () => {
  const series = base(), ids = completer([
    fiche({ isbn: '9782809478082', a: ['Conan le Barbare'], h: ['1'], i: ['1970-1971'], e: ["l'intégrale"], pub: ['Panini comics'], names: ['Thomas'] }),
    fiche({ isbn: '9791039110792', a: ['Batman'], e: ['inferno'] }),
    fiche({ isbn: '9791026812839', a: ['Batman'], e: ['la cour des hiboux'] }),
    fiche({ isbn: '9782809499999', a: ['Batman'], e: ['le guide'] })
  ], series, {})
  assert.deepEqual(ids.map(i => series[i].name), ["Conan le Barbare, l'intégrale 1, 1970-1971", 'Batman, Inferno'])
  assert.ok(ids.every(i => series[i].one && series[i].kind === 'comics'))
})

test('une collection écrite de plusieurs façons n’en fait qu’une', () => {
  const e = (l, p = 'Panini comics') => ({ k: l, l, p, y: [], i: [] })
  const ed = { usm: { ed: { 1: [e('Marvel omnibus')], 2: [e('MARVEL OMNIBUS')], 3: [e('Omnibus')], 4: [e('Omnibus, Édition collector')], 5: [e('Omnibus', 'Dargaud')] } } }
  harmoniser(ed)
  assert.deepEqual(Object.values(ed.usm.ed).map(l => l[0].l), ['Marvel omnibus', 'Marvel omnibus', 'Marvel omnibus', 'Marvel omnibus, Édition collector', 'Omnibus'])
})

test('un omnibus que la BnF ne classe pas en bande dessinée est reconnu', () => {
  const p = { pub: ['Panini France'], rang: [] }
  const r = nettoyer(fiche({ isbn: '9791039114622', a: ['Omnibus'], h: ['Vol. 1'], col: ['The new avengers'], colv: [''], ...p }))
  assert.deepEqual([r.a[0], r.h[0], r.col], ['The new avengers', 'Vol. 1', ['Marvel omnibus']])
  assert.ok(comics(r))
  assert.ok(!comics(nettoyer(fiche({ isbn: '9791039120807', a: ['No coincidence'], e: ['un roman Cyberpunk 2077'], ...p }))))
})

test('des omnibus au même titre et d’auteurs différents restent distincts', () => {
  const series = { dd: { name: 'Daredevil', hint: 'Mack', kind: 'comics', one: true, pub: 'Panini comics', vols: [{ n: 1, t: '', isbn: '1' }] } }, ed = {}
  const f = (isbn, nom, x) => fiche({ isbn, a: ['Daredevil'], col: ['Omnibus'], colv: [''], pub: ['Panini comics'], names: [nom], ...x })
  const l = [f('9782809408737', 'Miller'), f('9791039123761', 'Miller', { created: '2024', year: 2024 }), f('9791039132114', 'Nocenti', { created: '2025' })]
  const ids = completer(l, series, ed)
  assert.deepEqual(ids.map(i => series[i].name), ['Daredevil, omnibus par Miller', 'Daredevil, omnibus par Nocenti'])
  assert.equal(completer(l, series, ed).length, 0)
})
