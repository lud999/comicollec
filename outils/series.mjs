// Range des notices de la BnF en séries de BD et de comics en version française, sans les mangas.
import '../bnf.js'
import { reconnue } from './grandes-series.mjs'
const { norm, key, number } = BNF

const MANGA = /\b(manga|mangas|shonen|shojo|shoujo|seinen|josei|manhwa|webtoon|kana|kurokawa|tonkam|pika|kaze|nobi nobi|ki oon|doki doki|mangetsu|vega|crunchyroll|kbooks|panini manga|soleil manga|glenat manga)\b/
const COMICS = /urban comics|panini|hi comics|bliss|semic|komics initiative|delirium|404 comics|vestron|huginn|black river|lug\b/
const COLLECTION = /^collection\b|\bcollections?$|\bcomics$|deluxe|^dc |^marvel (deluxe|omnibus|now|icons|select|dark|france|100|classic|best|kids|gold|monster|top|heroes|graphic|events|must)|omnibus|^100 marvel|^best comics|^les? (chefs? d oeuvres?|grands?)|^bd |^bandes? dessinees?|^albums?$|^one shot|^hors collection|(^| )integrales?$|^j ai lu|(^| )16 22$|^seize vingt deux$|^gf\b|^points\b|^folio|^bibliocollege|^petits classiques|^classiques|^bibliotheque|^la bibliotheque|^j aime lire$|^lecons inaugurales|^les essentiels$|^bibliomango/
// Des collections qui mêlent plusieurs séries : leur numéro n'est pas celui du tome. Ailleurs (« Max et Lili » dans « Ainsi va la vie »), il l'est souvent.
const MELANGE = /^(j ai lu|bibliomango|kid comics|dargaud 16 22|16 22|telerama bd|tresors de la bande dessinee|tirage de tete|l illustre|idioties|bulles dingues|l harmattan bd|les petits carnets|banco|ciboulette|ma premiere bd|en prise|thriller|les ondines)\b|^$|^collection (delphine|mimolette|karma|espolette|borsalino|bederisoire|lepidoptere)$/
const KIOSQUE = /hachette collections|altaya|eaglemoss/
const HORS = /hachette education|\bbelin\b|magnard|elvifrance/
const SKIP = /integrale?s?\b|coffret|tomes? \d+ (a|et) |\brecueil\b|art ?book|calendrier|agenda|coloriage|catalogue|cahier d|ex libris|poster|\btirage de tete/

const sur = r => r.names.map(n => norm(n)).filter(Boolean)
// Le même éditeur s'écrit de plusieurs façons : « Dargaud », « Dargaud Benelux », « les Éd. Dargaud ».
const MAISON = /dargaud|dupuis|lombard|glenat|delcourt|soleil|casterman|bamboo|vents d ouest|humanoides associes|panini|urban comics|albert rene|lucky comics|fluide glacial|futuropolis|marsu|jungle|paquet|drugstore|emmanuel proust|association/
const maison = p => { const n = norm(p); return n.match(MAISON)?.[0] || n.replace(/^(les )?(editions?|ed) (de la |de l |du |de |des )?/, '') }
const common = list => { const m = new Map(); for (const x of list) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).map(x => x[0]) }
const tidy = s => String(s).replace(/^\[|\]$/g, '').replace(/\s+/g, ' ').replace(/^[ .:;,]+|[ .:;,/]+$/g, '').trim()

/** Une notice utilisable, ou null. mark : la BnF la classe clairement en bande dessinée. */
export function read(r) {
  if (!r.lang.includes('fre') || r.type[1] !== 'a' || !r.a[0]) return null
  if (r.orig.some(l => /jpn|kor|chi/.test(l))) return null
  // Manuels scolaires et livres sur la BD.
  if (HORS.test(norm(r.pub.join(' ')))) return null
  if (/\bmangas?\b|(?<!\ben (\w+ )?)\bbandes? dessinees?\b/.test(norm(r.a[0]))) return null
  // Albums en breton, que la BnF note comme français.
  if (/bannou heol/.test(norm(r.pub.join(' ')))) return null
  if (MANGA.test(norm([...r.pub, ...r.col, ...r.genre].join(' ')))) return null
  if (SKIP.test(norm([...r.a, ...r.h, ...r.i, ...r.e, ...r.colv].join(' ')))) return null
  // Les poches J'ai lu et BiblioMango reprennent des séries avec leur propre numérotation.
  if (/^(j ai lu( bd)?|bibliomango)$/m.test(r.col.map(norm).join('\n'))) return null
  // Les intégrales Dupuis portent le nom de la série, avec leur propre numérotation.
  if (/\bles integrales dupuis\b/.test(norm(r.col.join(' ')))) return null
  const mark = r.rang.some(x => /^805$|^741\.5/.test(x)) || r.genre.some(g => /bandes? dessin|comics|romans? graphique/i.test(g)) || /scenari|dessin/.test(norm(r.resp.join(' ')))
  const base = { r, mark, isbn: KIOSQUE.test(norm(r.pub.join(' '))) ? '' : r.isbn.find(x => x.length === 10 || /^97[89]/.test(x)) || '', who: sur(r), pub: maison(r.pub[0]), comics: COMICS.test(norm(r.pub.join(' '))) || r.genre.some(g => /^comics/i.test(g)) }
  const grande = mark && reconnue(r)
  if (grande) return { ...base, ...grande, sure: true }
  const k = r.st.findIndex(t => t && !/^\[/.test(t)), n461 = k >= 0 && r.sv[k] ? number(r.sv[k]) : null
  if (k >= 0) {
    const name = tidy(r.st[k]), own = key(r.a[0]) === key(name)
    const n = n461 ?? (own && r.h[0] ? number(r.h[0]) : null) ?? r.col.reduce((a, c, i) => a ?? (r.colv[i] && (key(c) === key(name) || !MELANGE.test(norm(c))) ? number(r.colv[i]) : null), null)
    if (n && n < 400) return { ...base, name, n, sure: true, title: own ? r.i[0] || r.e[0] || '' : r.a[0] }
    if (!own) return { ...base, name, n: null, title: r.a[0] }
  }
  if (r.h[0]) { const n = number(r.h[0]); if (n && n < 400) return { ...base, name: tidy(r.a[0]), n, sure: true, title: r.i[0] || r.e[0] || '' } }
  const c = r.col.findIndex((x, i) => r.colv[i] && !COLLECTION.test(norm(x)))
  if (c >= 0) { const n = number(r.colv[c]); if (n && n < 400) return { ...base, name: tidy(r.col[c]), n, sure: false, title: r.a[0] } }
  return { ...base, name: tidy(r.a[0]), n: null, alone: true, title: '' }
}

const slug = s => norm(s).replace(/ /g, '-').slice(0, 60).replace(/-$/, '')
const vol = x => ({ n: x.n || 1, t: tidy(x.title), isbn: x.isbn, y: x.r.year, c: x.r.created, ark: x.r.ark })

/** Ajoute des notices au catalogue { id: { name, hint, kind, one?, vols } } et rend les identifiants modifiés. */
export function upsert(series, notices, today) {
  const byKey = new Map(), changed = new Set(), isbns = new Map(), titles = new Map()
  const note = (id, v) => { if (v.isbn) isbns.set(v.isbn, id); if (v.t) { const t = key(v.t); titles.has(t) ? titles.get(t).add(id) : titles.set(t, new Set([id])) } }
  for (const [id, s] of Object.entries(series)) {
    for (const k of new Set([s.name, ...(s.alias || [])].map(key))) byKey.has(k) ? byKey.get(k).push(id) : byKey.set(k, [id])
    for (const v of s.vols || []) note(id, v)
  }
  const add = (id, v) => {
    const s = series[id], i = (s.vols ||= []).findIndex(x => x.n === v.n), old = s.vols[i]
    note(id, v)
    if (!old) { s.vols.push({ ...v, seen: today }); s.vols.sort((a, b) => a.n - b.n); changed.add(id); return }
    // L'édition la plus ancienne reste ; une fiche avec titre complète une fiche sans titre.
    const best = (v.c || '9') < (old.c || '9') ? { ...v, seen: old.seen } : { ...old }
    if (!best.t) best.t = old.t || v.t
    if (JSON.stringify(best) !== JSON.stringify(old)) { s.vols[i] = best; changed.add(id) }
  }
  const people = s => new Set(norm(s.hint).split(' ').filter(w => w.length > 2))
  const fits = (id, who, pub) => { const s = series[id], p = people(s); return !p.size || who.some(w => w.split(' ').some(x => p.has(x))) || pub.some(x => x && maison(s.pub || '') === x) || pub.some(x => p.has(x.split(' ')[0])) }

  // 1. Les tomes numérotés, regroupés par nom puis par auteur ou éditeur commun.
  const groups = new Map(), rest = [], anciens = []
  // Un album d'une collection d'éditeur : gardé seul, sous son propre titre, si la BnF le classe bien en bande dessinée.
  const seul = x => { if (x.r.rang.some(c => /^805$|^741\.5$/.test(c)) || x.r.genre.some(g => /bandes? dessin|comics|romans? graphique/i.test(g))) rest.push({ ...x, name: tidy(x.r.a[0]), n: null, alone: true, title: '' }) }
  for (const r of notices) { const x = read(r); if (!x) continue; if (!x.isbn) { if (x.n) anciens.push(x); continue } if (!x.n) { rest.push(x); continue } const k = key(x.name); if (k) groups.has(k) ? groups.get(k).push(x) : groups.set(k, [x]) }
  for (const [k, list] of groups) {
    const clusters = []
    for (const x of list.sort((a, b) => (b.sure ? 1 : 0) - (a.sure ? 1 : 0))) {
      const hit = clusters.filter(c => c.pub.has(x.pub) || x.who.some(w => c.who.has(w)))
      const into = hit[0] || clusters[clusters.push({ pub: new Set(), who: new Set(), all: [] }) - 1]
      for (const c of hit.slice(1)) { c.all.forEach(y => into.all.push(y)); c.pub.forEach(y => into.pub.add(y)); c.who.forEach(y => into.who.add(y)); clusters.splice(clusters.indexOf(c), 1) }
      into.all.push(x); into.pub.add(x.pub); x.who.forEach(w => into.who.add(w))
    }
    for (const c of clusters.sort((a, b) => b.all.length - a.all.length)) {
      const who = [...c.who], pub = [...c.pub]
      let id = (byKey.get(k) || []).find(i => !series[i].one && fits(i, who, pub))
      if (!id) {
        const marked = c.all.filter(x => x.mark).length
        if (!marked || marked * 4 < c.all.length) continue
        if (!c.all.some(x => x.sure)) {
          // Une collection d'éditeur numérotée n'est pas une série : il faut un auteur commun.
          const top = common(c.all.flatMap(x => [...new Set(x.who)]))[0]
          if (!top || c.all.filter(x => x.who.includes(top)).length * 2 < c.all.length || (c.all.length === 1 && c.all[0].n > 15)) { c.all.forEach(seul); continue }
        }
        const name = common(c.all.map(x => x.name))[0], authors = common(c.all.flatMap(x => x.r.names.slice(0, 3))).slice(0, 2)
        id = slug(name); if (!id) continue
        if (series[id]) id = slug(name + ' ' + (authors[0] || pub[0]))
        if (series[id]) id = slug(name + ' ' + (authors[0] || '') + ' ' + pub[0])
        if (series[id]) continue
        const eng = c.all.filter(x => x.comics || (x.r.orig.includes('eng') && !/dargaud|dupuis|lombard|casterman/.test(x.pub))).length
        series[id] = { name, hint: authors.join(', '), pub: tidy(common(c.all.map(x => x.r.pub[0] || ''))[0] || ''), kind: eng * 2 > c.all.length ? 'comics' : 'bd', vols: [] }
        byKey.has(k) ? byKey.get(k).push(id) : byKey.set(k, [id])
      }
      for (const x of c.all) add(id, vol(x))
    }
  }

  // Les albums sans ISBN, anciens ou vendus en kiosque, ne servent qu'à combler les trous d'une série déjà connue.
  for (const x of anciens) {
    const t = key(x.title), k = key(x.name.replace(/^collection /i, ''))
    const id = (byKey.get(k) || []).find(i => !series[i].one && fits(i, x.who, [x.pub])), vols = series[id]?.vols
    if (!vols || !t || x.n >= vols.at(-1).n || vols.some(v => v.n === x.n || key(v.t || '') === t)) continue
    add(id, vol(x))
  }

  // 2. Les albums sans numéro : déjà connus, tome d'une série, ou histoires complètes.
  for (const x of rest) {
    if (isbns.has(x.isbn)) continue
    const k = key(x.alone ? x.name : x.title)
    if (!k) continue
    if ([...(titles.get(k) || [])].some(i => fits(i, x.who, [x.pub]))) continue
    if ((byKey.get(k) || []).some(i => fits(i, x.who, [x.pub]))) continue
    if (!x.mark || !x.who.length) continue
    const name = tidy(x.alone ? x.name : `${x.name}, ${x.title}`)
    let id = slug(name); if (!id) continue
    if (series[id]) id = slug(name + ' ' + x.who[0]); if (series[id]) continue
    series[id] = { name, hint: common(x.r.names.slice(0, 3)).slice(0, 2).join(', '), pub: tidy(x.r.pub[0] || ''), kind: x.comics || x.r.orig.includes('eng') ? 'comics' : 'bd', one: true, vols: [] }
    byKey.has(k) ? byKey.get(k).push(id) : byKey.set(k, [id])
    add(id, vol({ ...x, n: 1, title: '' }))
  }
  return changed
}

const court = s => norm(s.replace(/&/g, ' et ')).replace(/ et /g, ' ').replace(/^((toutes )?les |une |un |l )?((grandes |nouvelles )?(aventures?|exploits|enquetes?|album) )(de la |de l |du |des |de |d )(lieutenant |grand vizir )?/, '').replace(/^(le |la |les |l |lieutenant )/, '').replace(/ electronicienne$/, '').replace(/ /g, '')

/** Réunit les séries d'un même auteur dont le nom ne diffère que par « Les aventures de… », si aucun numéro ne se contredit. */
export function reunir(series) {
  const groups = new Map(), moved = {}
  for (const [id, s] of Object.entries(series)) if (!s.one) { const k = court(s.name); if (k.length > 2) groups.has(k) ? groups.get(k).push(id) : groups.set(k, [id]) }
  const mots = s => new Set(norm(s.hint).split(' ').filter(w => w.length > 2))
  for (const ids of groups.values()) {
    ids.sort((a, b) => series[b].vols.length - series[a].vols.length)
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = series[ids[i]], b = series[ids[j]]
      if (!a || !b) continue
      if (![...mots(b)].some(w => mots(a).has(w)) && !(a.pub && maison(a.pub) === maison(b.pub || ''))) continue
      const by = new Map(a.vols.map(v => [v.n, v]))
      const same = (v, w) => v.isbn === w.isbn || (!v.t !== !w.t) || (v.t && key(v.t) === key(w.t))
      const titres = new Set(a.vols.map(v => v.t && key(v.t)).filter(Boolean))
      if (b.vols.some(v => by.has(v.n) ? !same(v, by.get(v.n)) : v.t && titres.has(key(v.t)))) continue
      for (const v of b.vols) if (!by.has(v.n)) a.vols.push(v); else if (!by.get(v.n).t) Object.assign(by.get(v.n), v)
      a.vols.sort((x, y) => x.n - y.n)
      a.alias = [...new Set([...(a.alias || []), b.name, ...(b.alias || [])])].filter(n => key(n) !== key(a.name))
      if (!a.alias.length) delete a.alias
      moved[ids[j]] = Object.fromEntries(b.vols.map(v => [v.n, [ids[i], v.n]]))
      delete series[ids[j]]
    }
  }
  return moved
}
