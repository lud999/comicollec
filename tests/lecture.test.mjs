import test from 'node:test'
import assert from 'node:assert/strict'
import * as C from '../app/collection.js'
import { chapitres } from '../app/doublons.js'
import { VIDE, cocher, garder, lire, lusDe, nombre, numerotes, ranger, reperes } from '../app/lecture.js'

const rep = reperes(chapitres('Batman (2011) #1-3'))

test('cocher tous les chapitres rend le tome lu, en décocher un le rend commencé', () => {
  let o = cocher(cocher(VIDE(), 2, rep, rep[0]), 2, rep, rep[1])
  assert.deepEqual([o.read, lusDe(o, 2, rep)], [[], rep.slice(0, 2)])
  o = cocher(o, 2, rep, rep[2])
  assert.deepEqual(o, { ...VIDE(), read: [2] })
  assert.deepEqual(lusDe(o, 2, rep), rep)
  o = cocher(o, 2, rep, rep[0])
  assert.deepEqual([o.read, o.lus], [[], { 2: rep.slice(1) }])
  assert.deepEqual(lire(o, 2, true), { ...VIDE(), read: [2] })
})

test('corriger l’année d’une liste garde les chapitres lus, deux séries du même nom restent distinctes', () => {
  const o = cocher(VIDE(), 1, rep, rep[1])
  assert.equal(lusDe(o, 1, reperes(chapitres('Batman vol. 2 #1-5'))).length, 1)
  assert.equal(new Set(reperes(chapitres('Aquaman (2011) #1 ; Aquaman (2016) #1'))).size, 2)
})

test('un nombre de chapitres suffit', () => {
  assert.deepEqual(['6', '6 chapitres', '0', '999', 'Batman #6', ''].map(nombre), [6, 6, 0, 0, 0, 0])
  assert.equal(new Set(reperes(numerotes(6))).size, 6)
})

test('lu sans posséder : la série n’est pas suivie, et l’entrée part avec la dernière lecture', () => {
  const o = lire({ ...VIDE(), hors: true }, 3, true)
  assert.equal(ranger(o), o)
  assert.equal(ranger({ ...o, has: [3] }).hors, undefined)
  assert.equal(ranger(lire(o, 3, false)), null)
  assert.deepEqual(garder({ has: [1, 3], read: [3], extra: [] }), o)
  assert.equal(garder({ has: [1], read: [], extra: [] }), null)
})

const col = own => ({ series: {}, own, out: {} })

test('fusion : les chapitres lus sur deux appareils s’ajoutent, un chapitre décoché le reste', () => {
  const x = l => col({ a: { ...VIDE(), lus: { 1: l } } })
  assert.deepEqual(C.merge(x(['b|1', 'b|2']), x(['b|2', 'b|3']), x(['b|1', 'b|2', 'b|4'])).own.a.lus[1].sort(), ['b|2', 'b|3', 'b|4'])
})

test('fusion : une série suivie sur un appareil et seulement lue sur l’autre est suivie', () => {
  const m = C.merge(C.empty(), col({ a: { ...VIDE(), read: [1], hors: true } }), col({ a: { ...VIDE(), has: [2] } }))
  assert.deepEqual(m.own.a, { ...VIDE(), has: [2], read: [1] })
})

test('une fiche regroupée emporte les lectures sans faire suivre la série', () => {
  const d = col({ vieux: { ...VIDE(), lus: { 1: ['b|1'] }, hors: true } })
  C.regroup(d, { vieux: { 1: ['neuf', 4] } }, {})
  assert.deepEqual(d.own, { neuf: { ...VIDE(), lus: { 4: ['b|1'] }, hors: true } })
  const e = col({ vieux: { ...VIDE(), has: [1], lus: { 1: ['b|1'] } }, neuf: { ...VIDE(), lus: { 4: ['b|2'] }, hors: true } })
  C.regroup(e, { vieux: { 1: ['neuf', 4] } }, {})
  assert.deepEqual(e.own.neuf, { ...VIDE(), has: [4], lus: { 4: ['b|2', 'b|1'] } })
})
