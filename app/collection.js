/* La collection enregistrée sur l'appareil : lecture prudente, copies de secours, fusion entre appareils.
   Trois parties : series (ajoutées à la main), own (tomes possédés et lus), out (sorties notées).
   Le même fichier sert à la page et aux tests (Node). */
const PARTS = ['series', 'own', 'out'], COPIES = 3
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x)
const CHECK = { series: s => typeof s.name === 'string', own: o => Array.isArray(o.has), out: () => true }
const validPart = (part, d) => isObj(d) && Object.values(d).every(x => isObj(x) && CHECK[part](x))
const valid = d => isObj(d) && PARTS.every(p => validPart(p, d[p]))
const empty = () => ({ series: {}, own: {}, out: {} })
const isEmpty = d => PARTS.every(p => !Object.keys(d[p]).length)

/* Texte identique pour deux contenus égaux, quel que soit l'ordre des clés (la base en ligne le change). */
const canon = x => Array.isArray(x) ? '[' + x.map(canon).join() + ']'
  : isObj(x) ? '{' + Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join() + '}'
    : JSON.stringify(x ?? null)
const same = (a, b) => canon(a) === canon(b)

/* Contenu d'une partie, {} si rien n'est enregistré, null si l'enregistrement est abîmé. */
function readPart(store, part) {
  const raw = store.getItem('mesbd.' + part)
  if (raw === null) return {}
  try { const d = JSON.parse(raw); return validPart(part, d) ? d : null } catch { return null }
}
const write = (store, d) => { for (const p of PARTS) store.setItem('mesbd.' + p, JSON.stringify(d[p])) }

function copies(store) {
  try { const l = JSON.parse(store.getItem('mesbd.copies')); return Array.isArray(l) ? l.filter(c => isObj(c) && valid(c.data)) : [] } catch { return [] }
}

/* Ouvre la collection. Une partie abîmée est mise de côté puis reprise de la dernière copie.
   Rend { data, repaired } ; repaired : null, ou la date de la copie reprise ('' s'il n'y en avait pas). */
function open(store, today) {
  const data = empty(), list = copies(store)
  let repaired = null
  for (const p of PARTS) {
    const d = readPart(store, p)
    if (d) { data[p] = d; continue }
    const copy = list[0]
    store.setItem('mesbd.abime.' + p, store.getItem('mesbd.' + p))
    data[p] = copy ? copy.data[p] : {}
    store.setItem('mesbd.' + p, JSON.stringify(data[p]))
    repaired = copy?.date || ''
  }
  // Sans point commun fiable, la prochaine synchronisation doit tout réunir et ne rien effacer.
  if (repaired !== null) store.removeItem('mesbd.commun')
  else if (!isEmpty(data) && list[0]?.date !== today) {
    try { store.setItem('mesbd.copies', JSON.stringify([{ date: today, data }, ...list].slice(0, COPIES))) } catch { /* plus de place : la collection passe avant ses copies */ }
  }
  return { data, repaired }
}

/* Fusion à trois : base est le dernier état commun, a l'appareil, b l'autre version. */
function mergeList(base = [], a = [], b = [], id = x => x) {
  const m = l => new Map(l.map(x => [id(x), x])), B = m(base), A = m(a), R = m(b), out = []
  for (const k of new Set([...A.keys(), ...R.keys()])) {
    if (A.has(k) && R.has(k)) out.push(same(A.get(k), B.get(k)) ? R.get(k) : A.get(k))
    else if (!B.has(k)) out.push(A.has(k) ? A.get(k) : R.get(k))
  }
  return out.sort((x, y) => id(x) - id(y))
}
/* Les autres champs d'une entrée. Un objet rangé par numéro de tome est fusionné tome par tome. */
function mergeField(base, a, b) {
  if (same(a, b) || same(b, base)) return a
  if (same(a, base)) return b
  if (!isObj(a) || !isObj(b)) return a ?? b
  const B = isObj(base) ? base : {}, out = {}
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const v = same(b[k], B[k]) ? a[k] : same(a[k], B[k]) ? b[k] : a[k] ?? b[k]
    if (v !== undefined) out[k] = v
  }
  return out
}
/* Les chapitres lus : cochés sur deux appareils, ils s'ajoutent, même dans un même tome. */
function mergeLus(base, a, b) {
  const out = {}
  for (const n of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    const l = mergeList(base?.[n], a?.[n], b?.[n])
    if (l.length) out[n] = l
  }
  return Object.keys(out).length ? out : undefined
}
function mergeDoc(part, base, a, b) {
  if (same(a, b) || same(b, base)) return a
  if (same(a, base)) return b
  // Supprimé d'un côté, modifié de l'autre : on garde.
  if (!a || !b) return a || b
  if (part !== 'own') return a
  const other = {}
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!['has', 'read', 'extra'].includes(k)) { const v = (k === 'lus' ? mergeLus : mergeField)(base?.[k], a[k], b[k]); if (v !== undefined) other[k] = v }
  // Suivie sur un appareil, seulement lue sur l'autre : elle est suivie.
  if (!a.hors || !b.hors) delete other.hors
  return { ...other, has: mergeList(base?.has, a.has, b.has), read: mergeList(base?.read, a.read, b.read), extra: mergeList(base?.extra, a.extra, b.extra, x => x.n) }
}
function merge(base, a, b) {
  const out = empty()
  for (const p of PARTS) for (const k of new Set([...Object.keys(a[p]), ...Object.keys(b[p])])) {
    const own = (d, k) => Object.hasOwn(d, k) ? d[k] : undefined
    const d = mergeDoc(p, own(base[p], k), own(a[p], k), own(b[p], k))
    if (d) out[p][k] = d
  }
  return out
}

/* Reporte sur la bonne série les tomes d'une fiche regroupée depuis. moved : { ancien id: { n°: [id actuel, n°] } }.
   Un tome sans report garde son numéro dans la première série indiquée. Rend vrai si quelque chose a changé. */
function regroup(d, moved, known) {
  let hit = false
  for (const [old, to] of Object.entries(moved)) {
    const o = Object.hasOwn(d.own, old) && d.own[old], first = Object.values(to)[0]?.[0]
    if (!o || known[old] || !first) continue
    hit = true
    const goal = n => to[n] || [first, +n], into = id => d.own[id] ||= { has: [], read: [], extra: [], ...o.hors && { hors: true } }
    into(first)
    for (const k of ['has', 'read']) for (const n of o[k] || []) { const [id, m] = goal(n), x = into(id); if (!(x[k] ||= []).includes(m)) x[k] = [...x[k], m].sort((a, b) => a - b) }
    for (const v of o.extra || []) { const [id, m] = goal(v.n), x = into(id); if (!(x.extra ||= []).some(y => y.n === m)) x.extra = [...x.extra, { ...v, n: m }] }
    for (const k of Object.keys(o)) if (!['has', 'read', 'extra'].includes(k) && isObj(o[k])) for (const n in o[k]) { const [id, m] = goal(n), x = into(id), v = k === 'lus' && x.lus?.[m] ? [...new Set([...x.lus[m], ...o.lus[n]])] : x[k]?.[m] ?? o[k][n]; x[k] = { ...x[k], [m]: v } }
    if (!o.hors) for (const id of new Set([first, ...Object.values(to).map(x => x[0])])) if (d.own[id]) delete d.own[id].hors
    for (const s of Object.values(d.out)) if (s.s === old) [s.s, s.n] = goal(s.n)
    delete d.own[old]
  }
  return hit
}

export { regroup, PARTS, valid, validPart, empty, isEmpty, same, readPart, write, copies, open, merge }
