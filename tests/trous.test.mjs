import test from 'node:test'
import assert from 'node:assert/strict'
import { absorber, combler, court, proche } from '../outils/trous.mjs'
import { croiser, numero } from '../outils/gcd-tomes.mjs'

const fiche = (serie, n, titre, plus = {}) => ({ ark: 'ark:/12148/cb' + n + titre.length, type: 'nam', lang: ['fre'], a: [titre], h: [], i: [], e: [], ed: [], col: [serie], colv: [String(n)], st: [serie], sv: [String(n)],
  isbn: ['978280010' + String(1000 + n)], year: 1980, orig: [], genre: [], rang: ['805'], pub: ['Dupuis'], resp: [], names: ['Leloup'], who: ['Dupuis', 'Leloup'], created: '19900101', ...plus })
const vol = (n, t, isbn = '') => ({ n, t, isbn, y: 1980, c: '19900101', ark: 'a' + n + t })
const yoko = () => ({ name: 'Yoko Tsuno', hint: 'Leloup', pub: 'Dupuis', kind: 'bd', vols: [vol(1, "Le trio de l'étrange"), vol(2, "L'orgue du diable"), vol(5, "Message pour l'éternité")] })

test('un trou se comble malgré un autre nom de série, une langue non notée ou un ISBN absent', () => {
  const s = yoko()
  const plus = combler(s, [fiche('Yoko Tsuno électronicienne', 3, 'La forge de Vulcain'), fiche('Yoko Tsuno', 4, 'Aventures électroniques', { lang: ['und'], isbn: [] })], '2026-12-28')
  assert.deepEqual(plus, [3, 4])
  assert.deepEqual(s.vols.map(v => v.n), [1, 2, 3, 4, 5])
})

test("une réédition numérotée autrement, une intégrale, un homonyme et un roman ne comblent rien", () => {
  const s = yoko()
  const decale = ['La forge de Vulcain', "Message pour l'éternité", 'Autre titre'].map((t, i) => fiche('Yoko Tsuno', [1, 2, 3][i], t, { pub: ['Hachette collections'], who: ['Leloup'] }))
  assert.deepEqual(combler(s, decale, 'x'), [])
  assert.deepEqual(combler(s, [fiche('Yoko Tsuno', 3, "L'intégrale")], 'x'), [])
  assert.deepEqual(combler(s, [fiche('Yoko Tsuno', 3, 'La forge', { pub: ['Ailleurs'], who: ['Ailleurs', 'Durand'] })], 'x'), [])
  assert.deepEqual(combler(s, [fiche('Yoko Tsuno', 3, 'La forge', { genre: ['Romans'] })], 'x'), [])
})

test('un titre déjà rangé ailleurs dans la série ne revient pas sous un autre numéro', () => {
  assert.deepEqual(combler(yoko(), [fiche('Yoko Tsuno', 4, "L'orgue du diable")], 'x'), [])
})

test('une série en double rejoint la bonne, et les anciens reports suivent', () => {
  const series = { yoko: yoko(), double: { name: 'Yoko Tsuno électronicienne', hint: 'Leloup', pub: 'Dupuis', kind: 'bd', vols: [vol(1, "Message pour l'éternité"), vol(2, "L'orgue du diable")] } }
  const moved = { vieux: { 3: ['double', 1] } }
  assert.deepEqual(absorber(series, moved), [['double', 'yoko']])
  assert.deepEqual(moved, { vieux: { 3: ['yoko', 5] }, double: { 1: ['yoko', 5], 2: ['yoko', 2] } })
  assert.deepEqual(series.yoko.alias, ['Yoko Tsuno électronicienne'])
})

test('noms et titres écrits autrement', () => {
  assert.equal(court('Les aventures de Buck Danny'), court('Buck Danny'))
  assert.ok(proche('Bwouf allo Bill', 'Bwoufallo Bill ?'))
  assert.ok(!proche('Billets de Bill', 'Strip-cocker'))
})

test('Grand Comics Database comble les trous, sans les numéros doubles ni les hors-série', () => {
  assert.deepEqual(numero('4 - Le titre'), { n: 4, t: 'Le titre' })
  assert.deepEqual(numero('[7]'), { n: 7, t: '' })
  for (const x of ['HS 1', '3/4', '[nn]', '']) assert.equal(numero(x), null)
  const series = { yoko: yoko() }
  const g = pub => [{ id: '9', name: 'Yoko Tsuno', pub, auteurs: [], numeros: [{ id: 1, n: 2, t: "L'orgue du diable", isbn: '', y: 1973 }, { id: 2, n: 3, t: 'La forge de Vulcain', isbn: '2800103353', y: 1973 }, { id: 3, n: 6, t: 'Les trois soleils', isbn: '', y: 1976 }] }]
  assert.deepEqual(croiser(series, g('Inconnu'), 'x'), {})
  assert.deepEqual(croiser(series, g('Dupuis'), 'x'), { yoko: [3] })
  assert.equal(series.yoko.vols.find(v => v.n === 3).gcd, 2)
})
