import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.document = { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] }
const { pistes } = await import('../app/couvertures.js')

test('couvertures : l’édition possédée d’abord, jamais un coffret, sans doublon', () => {
  const v = { ark: 'ark:/12148/a', isbn: '9782800100043' }, luxe = { k: 'ark:/12148/b', l: 'Luxe', i: ['2800100133'] }
  const r = pistes(v, [luxe], [{ k: 'ark:/12148/a', i: ['9782800100043'] }, { k: 'ark:/12148/c', l: 'Coffret tomes 1 à 3' }, luxe, { k: 'x"y', i: ['nul'] }])
  assert.deepEqual(r, { arks: ['ark:/12148/b', 'ark:/12148/a'], isbns: ['2800100133', '9782800100043'] })
})

test('couvertures : pas celle d’un album double, dont le numéro désigne un autre contenu, sauf s’il est possédé', () => {
  const v = { ark: 'ark:/12148/a', isbn: '9782800100043' }
  const double = { k: 'ark:/12148/d', l: 'Album double', i: ['9791034730186'] }, titre = { k: 'ark:/12148/t', l: '', t: 'OPA', i: ['9791034730193'] }
  assert.deepEqual(pistes(v, [], [double, titre]), { arks: ['ark:/12148/a'], isbns: ['9782800100043'] })
  assert.equal(pistes(v, [titre], [double, titre]).arks[0], 'ark:/12148/t')
})
