import test from 'node:test'
import assert from 'node:assert/strict'
import * as C from '../app/collection.js'
import * as COMPTE from '../app/compte.js'

const magasin = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }
const own = (has, read = [], extra = []) => ({ has, read, extra })
const col = (o, out = {}, series = {}) => ({ series, own: o, out })

test('un enregistrement abîmé est repris de la dernière copie et mis de côté', () => {
  const s = magasin(); C.write(s, col({ xiii: own([1, 2]) }))
  assert.equal(C.open(s, '2026-01-01').repaired, null)
  s.setItem('mesbd.commun', '{}'); s.setItem('mesbd.own', '{"xiii":{"has":[1,')
  const r = C.open(s, '2026-01-02')
  assert.equal(r.repaired, '2026-01-01')
  assert.deepEqual(r.data.own.xiii.has, [1, 2])
  assert.equal(s.getItem('mesbd.abime.own'), '{"xiii":{"has":[1,')
  assert.equal(s.getItem('mesbd.commun'), null)
  assert.equal(C.open(s, '2026-01-02').repaired, null)
})

test('sans copie, l’enregistrement abîmé reste récupérable', () => {
  const s = magasin({ 'mesbd.own': 'x' }), r = C.open(s, '2026-01-01')
  assert.equal(r.repaired, ''); assert.deepEqual(r.data.own, {}); assert.equal(s.getItem('mesbd.abime.own'), 'x')
})

test('une copie par jour, trois au plus', () => {
  const s = magasin(); C.write(s, col({ xiii: own([1]) }))
  for (const d of ['01', '01', '02', '03', '04']) C.open(s, '2026-01-' + d)
  assert.deepEqual(C.copies(s).map(c => c.date), ['2026-01-04', '2026-01-03', '2026-01-02'])
})

test('fusion : ajouts et retraits des deux côtés', () => {
  const m = C.merge(col({ a: own([1, 2, 3], [1]) }), col({ a: own([1, 3, 4], [1]) }), col({ a: own([1, 2, 3, 5], [1, 2]) }))
  assert.deepEqual(m.own.a, own([1, 3, 4, 5], [1, 2]))
})

test('fusion : une série retirée le reste, sauf si l’autre appareil y a touché', () => {
  const base = col({ a: own([1]), b: own([1]) })
  const m = C.merge(base, col({}), col({ a: own([1]), b: own([1, 2]) }))
  assert.deepEqual(m.own, { b: own([1, 2]) })
})

test('fusion : les champs ajoutés par d’autres écrans sont gardés, tome par tome', () => {
  const x = ed => ({ ...own([1, 2]), ed })
  const m = C.merge(col({ a: x({ 1: 'k', 2: 'k' }) }), col({ a: x({ 1: 'luxe', 2: 'k' }) }), col({ a: x({ 1: 'k', 3: 'poche' }) }))
  assert.deepEqual(m.own.a.ed, { 1: 'luxe', 3: 'poche' })
})

test('une fiche regroupée emporte tomes, ajouts, champs et sorties', () => {
  const d = col({ vieux: { ...own([1, 7], [1], [{ n: 7, t: 'Hors liste' }]), ed: { 1: 'luxe' } }, neuf: own([4]) }, { o1: { s: 'vieux', n: 1, d: '2027-01-01' } })
  assert.equal(C.regroup(d, { vieux: { 1: ['neuf', 11] } }, {}), true)
  assert.deepEqual(d.own, { neuf: { has: [4, 7, 11], read: [11], extra: [{ n: 7, t: 'Hors liste' }], ed: { 11: 'luxe' } } })
  assert.deepEqual(d.out.o1, { s: 'neuf', n: 11, d: '2027-01-01' })
})

/* Petit double de Supabase : une ligne, clés rangées autrement comme le fait la vraie base. */
function serveur() {
  const S = { row: null, jeton: 0, refus: false, avant: null }
  const tri = x => Array.isArray(x) ? x.map(tri) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(k => [k, tri(x[k])])) : x
  const rep = (status, data) => new Response(JSON.stringify(data), { status })
  S.fetch = async (url, o) => {
    const u = new URL(url), body = o.body && JSON.parse(o.body)
    if (u.pathname.startsWith('/auth')) {
      if (S.refus || body?.password === 'faux') return rep(400, {})
      return rep(200, { access_token: 'a' + ++S.jeton, refresh_token: 'r' + S.jeton, expires_in: 3600, user: { id: 'u', email: 'x@y.fr' } })
    }
    if (o.headers.Authorization !== 'Bearer a' + S.jeton) return rep(401, {})
    if (o.method === 'GET') return rep(200, S.row ? [S.row] : [])
    if (S.avant) { const f = S.avant; S.avant = null; f() }
    if (o.method === 'POST') { if (S.row) return rep(409, {}); S.row = { version: 1, data: tri(body.data) }; return rep(201, [S.row]) }
    if (u.searchParams.get('version') !== 'eq.' + S.row.version) return rep(200, [])
    S.row = { version: body.version, data: tri(body.data) }; return rep(200, [S.row])
  }
  return S
}
const appareil = async (S, data) => { const store = magasin(); C.write(store, data); const c = COMPTE.creer({ url: 'https://x.test', key: 'k', store, fetch: S.fetch }); await c.connecter('x@y.fr', 'bon'); return { store, c, lit: () => Object.fromEntries(C.PARTS.map(p => [p, C.readPart(store, p)])) } }

test('deux appareils se rejoignent, puis un retrait se propage', async () => {
  const S = serveur(), a = await appareil(S, col({ x: own([1, 2]) })), v = S.jeton
  await a.c.synchroniser()
  const b = await appareil(S, col({ y: own([3]) })); await b.c.synchroniser()
  assert.ok(S.jeton > v)
  await a.c.synchroniser()
  assert.ok(C.same(a.lit(), b.lit())); assert.deepEqual(Object.keys(a.lit().own).sort(), ['x', 'y'])
  C.write(a.store, col({ x: own([1]), y: own([3]) })); await a.c.synchroniser(); await b.c.synchroniser()
  assert.deepEqual(b.lit().own.x.has, [1])
  const n = S.row.version; await a.c.synchroniser(); await b.c.synchroniser()
  assert.equal(S.row.version, n, 'rien à dire, rien à écrire')
})

test('écriture simultanée et clic pendant l’échange : rien n’est perdu', async () => {
  const S = serveur(), a = await appareil(S, col({ x: own([1]) })); await a.c.synchroniser()
  C.write(a.store, col({ x: own([1, 2]) }))
  S.avant = () => { S.row = { version: S.row.version + 1, data: col({ x: own([1, 9]) }) }; C.write(a.store, col({ x: own([1, 2, 3]) })) }
  await a.c.synchroniser(); await a.c.synchroniser()
  assert.deepEqual(a.lit().own.x.has, [1, 2, 3, 9]); assert.deepEqual(S.row.data.own.x.has, [1, 2, 3, 9])
})

test('un appareil effacé ne vide pas la collection en ligne', async () => {
  const S = serveur(), a = await appareil(S, col(Object.fromEntries([...'abcde'].map(k => [k, own([1])])))); await a.c.synchroniser()
  C.write(a.store, C.empty()); await a.c.synchroniser()
  assert.equal(Object.keys(a.lit().own).length, 5)
})

test('mauvais mot de passe et connexion expirée', async () => {
  const S = serveur(), a = await appareil(S, col({ x: own([1]) }))
  await assert.rejects(a.c.connecter('x@y.fr', 'faux'), COMPTE.Refus)
  S.jeton++; S.refus = true
  await assert.rejects(a.c.synchroniser(), COMPTE.Refus)
  assert.equal(a.c.session(), null); assert.deepEqual(a.lit().own.x.has, [1])
})
