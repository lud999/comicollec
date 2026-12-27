// Range les fiches de la BnF par édition de chaque tome : réédition, collection de poche, édition spéciale, coffret.
// data/editions/ suit le même rangement que data/tomes/ : { id: { ed: { n° : [édition] }, lie: { n° : [[id, n°]] } } }
// Une édition : { k: ark de sa première fiche, l: nom de l'édition, p: éditeur, y: [années], i: [ISBN], t: titre s'il diffère du tome }
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import '../bnf.js'
import { read } from './series.mjs'
import { comics, nettoyer } from './notices.mjs'
const { norm, key, number, pack } = BNF

const dir = new URL('../data/editions/', import.meta.url)
const noms = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'))

export async function lireEditions() {
  return Object.assign({}, ...await Promise.all(noms.map(n => readFile(new URL(n + '.json', dir), 'utf8').then(JSON.parse, () => ({})))))
}
export async function ecrireEditions(editions) {
  await mkdir(dir, { recursive: true })
  const packs = Object.fromEntries(noms.map(n => [n, []]))
  for (const id of Object.keys(editions).sort()) packs[pack(id)].push(JSON.stringify(id) + ':' + JSON.stringify(editions[id]))
  await Promise.all(noms.map(n => writeFile(new URL(n + '.json', dir), '{\n' + packs[n].join(',\n') + '\n}\n')))
}

const net = s => String(s ?? '').replace(/[[\]]/g, '').replace(/\s+/g, ' ').replace(/^[ .:;,]+|[ .:;,/]+$/g, '').trim()
const maison = p => norm(p).replace(/^(les )?(editions?|ed) (de la |de l |du |de |des )?/, '').replace(/ (editions?|ed)$/, '')
const mots = s => new Set(norm(s).split(' ').filter(w => w.length > 2))
const majuscule = s => s && s[0].toUpperCase() + s.slice(1)
/* Mentions qui n'apprennent rien : « 2e éd. », « Nouvelle éd. », « Réimpr. » */
const BANALE = /^(\d+ ?(re|e|eme)? )?((nouv(elle)?|premiere|seconde|reed|reimpr(ession)?|retirage|ed(ition)?|tirage)\.? ?)+(\d{4})?$|^(version|ed(ition)?) (francaise|fr)$/
const LOT = /\btomes? (\d{1,3}) (a|et) (\d{1,3})\b/

/* Le nom d'une édition : sa collection et sa mention d'édition, sans répéter le nom de la série. */
function nommer(r, serie) {
  const propres = new Set([key(serie.name), ...(serie.alias || []).map(key), key(r.a[0]), ...r.st.map(key)])
  const col = r.col.map(c => net(c).replace(/^collection\s+/i, '')).find(c => c && !propres.has(key(c)) && !key(c).startsWith(key(serie.name) + ' '))
  const ed = (r.ed || []).map(net).find(e => e && !BANALE.test(norm(e)))
  return [col && majuscule(col), ed && majuscule(ed.replace(/^[ée]d\. /i, 'Édition '))].filter(Boolean).join(', ')
}

/* Un lot (« Coffret tomes 1 à 3 », « L'intégrale, tomes 1 et 2 ») : ses numéros et le nom de la série, ou null. */
function lot(r) {
  if (!r.lang.includes('fre') || r.type[1] !== 'a' || !r.a[0]) return null
  const tout = norm([...r.a, ...r.h, ...r.i, ...r.e, ...r.colv].join(' ')), m = tout.match(LOT)
  if (!m || +m[3] <= +m[1] || +m[3] - m[1] > 15) return null
  const quoi = /coffret|etui/.test(tout + norm((r.ed || []).join(' '))) ? 'Coffret' : /integrale/.test(tout) ? 'Intégrale' : 'Recueil'
  const debut = net(r.a[0]).split(/[,:;(]|\b(?:tomes?|int[ée]grale|coffret)\b/i).map(net).filter(Boolean)
  return { nums: Array.from({ length: m[3] - m[1] + 1 }, (_, k) => +m[1] + k), noms: [...r.st, r.a[0], debut[0]].filter(Boolean), nom: `${quoi} tomes ${m[1]} à ${m[3]}` }
}

/* Ce qui sert à rapprocher une notice d'une série, et à la noter comme édition d'un tome. */
function outillage(series, editions) {
  const auteurs = r => new Set(r.names.flatMap(n => [...mots(n)]))
  const proche = (id, r) => {
    const s = series[id], h = mots(s.hint), a = auteurs(r)
    if ([...h].some(w => a.has(w))) return 2
    const p = maison(r.pub[0] || '')
    return p && (maison(s.pub || '') === p || (h.size && [...mots(p)].some(w => h.has(w)))) || !h.size ? 1 : 0
  }
  const choisir = (ids, r, min = 1) => (ids || []).map(id => [id, proche(id, r)]).filter(x => x[1] >= min).sort((a, b) => b[1] - a[1] || series[b[0]].vols.length - series[a[0]].vols.length)[0]?.[0]
  const bilan = { changes: 0 }

  const poser = (id, n, r, nom, titre) => {
    const s = series[id], tome = s.vols.find(v => v.n === n)
    if (!tome) return
    const isbn = r.isbn.find(x => x.length === 13) || r.isbn[0] || '', p = net(r.pub[0]).replace(/^(?:les )?[ée]d(?:itions?|\.)\s+/i, ''), t = titre && key(titre) !== key(tome.t || '') && tome.t ? majuscule(net(titre)) : ''
    const liste = ((editions[id] ||= {}).ed ||= {})[n] ||= [], y = r.year ? [r.year] : []
    // La fiche du catalogue compte aussi, même si elle n'est pas parmi les notices lues.
    if (!liste.length && tome.ark && tome.ark !== r.ark) liste.push({ k: tome.ark, l: '', p: '', y: tome.y ? [tome.y] : [], i: tome.isbn ? [tome.isbn] : [] })
    const old = liste.find(e => e.k === r.ark || (norm(e.l) === norm(nom) && maison(e.p) === maison(p) && key(e.t || '') === key(t)))
    if (!old) { liste.push({ k: r.ark, l: nom, p: majuscule(p), y, i: isbn ? [isbn] : [], ...(t ? { t } : {}) }); bilan.changes++ }
    else {
      const avant = JSON.stringify(old)
      if (old.k === r.ark) Object.assign(old, { l: nom || old.l, p: majuscule(p) || old.p })
      if (isbn && !old.i.includes(isbn)) old.i.push(isbn)
      if (y[0] && !old.y.includes(y[0])) old.y = [...old.y, y[0]].sort()
      if (JSON.stringify(old) !== avant) bilan.changes++
    }
    liste.sort((a, b) => (a.y[0] || 9999) - (b.y[0] || 9999))
  }
  return { proche, choisir, poser, bilan }
}

/** Range des notices dans editions, sans jamais en effacer. Rend le nombre de tomes modifiés. */
export function ranger(notices, series, editions) {
  const parNom = new Map(), parIsbn = new Map(), parTitre = new Map()
  const mettre = (m, k, x) => { if (k) m.has(k) ? m.get(k).push(x) : m.set(k, [x]) }
  for (const [id, s] of Object.entries(series)) {
    for (const k of new Set([s.name, ...(s.alias || [])].map(key))) mettre(parNom, k, id)
    for (const v of s.vols || []) { if (v.isbn) parIsbn.set(v.isbn, [id, v.n]); if (v.t) mettre(parTitre, key(v.t), [id, v.n]) }
    // Un titre propre à une édition compte aussi, s'il ne désigne qu'un tome.
    for (const [n, l] of Object.entries(editions[id]?.ed || {})) for (const e of l) if (e.t && !parTitre.get(key(e.t))?.some(x => x[0] === id)) mettre(parTitre, key(e.t), [id, +n])
  }
  const { proche, choisir, poser, bilan } = outillage(series, editions)

  for (const r of [...notices].map(nettoyer).sort((a, b) => a.created < b.created ? -1 : 1)) {
    const l = lot(r)
    if (l) {
      const id = choisir(l.noms.flatMap(n => parNom.get(key(n)) || []).filter(i => !series[i].one), r, 2)
      if (id) for (const n of l.nums) poser(id, n, r, l.nom, '')
      continue
    }
    const x = read(r)
    if (!x) continue
    let but = x.isbn && parIsbn.get(x.isbn)
    const titre = x.title || ''
    if (!but && x.n) { const id = choisir((parNom.get(key(x.name)) || []).filter(i => !series[i].one), r); if (id) but = [id, x.n] }
    if (!but && !x.n) {
      // Album sans numéro : réédition d'un tome connu par son titre, ou d'une histoire complète.
      const titres = [titre, x.alone && r.e[0], x.alone && r.i[0], x.alone && x.name].filter(Boolean).map(key)
      for (const t of titres) {
        const c = (parTitre.get(t) || []).filter(([id]) => proche(id, r) === 2 && (t.length > 5) && (t !== key(x.name) || !parNom.get(t)?.some(i => series[i].one && proche(i, r) === 2)))
        if (new Set(c.map(y => y[0])).size === 1) { but = c[0]; break }
      }
      if (!but) { const id = choisir((parNom.get(key(x.alone ? x.name : `${x.name}, ${titre}`)) || []).filter(i => series[i].one), r, 2); if (id) but = [id, 1] }
    }
    if (but) poser(but[0], but[1], r, nommer(r, series[but[0]]), titre)
  }
  return bilan.changes
}

/** Relie les albums de deux entrées du catalogue qui racontent la même histoire : même titre et même auteur. */
export function relier(series, editions) {
  const titres = new Map()
  for (const e of Object.values(editions)) delete e.lie
  for (const [id, s] of Object.entries(series)) for (const v of s.vols) {
    const t = key(s.one ? s.name : v.t || '')
    // Un titre court ou « Tome 2 » ne prouve rien.
    if (t.length < 6 || /^(tome|volume|livre|chapitre|partie|integrale|episode)\b/.test(t)) continue
    titres.has(t) ? titres.get(t).push([id, v.n]) : titres.set(t, [[id, v.n]])
  }
  let n = 0
  for (const l of titres.values()) {
    if (l.length < 2 || l.length > 6) continue
    for (const [id, a] of l) {
      const h = mots(series[id].hint), autres = l.filter(([j]) => j !== id && [...mots(series[j].hint)].some(w => h.has(w)))
      if (autres.length) { ((editions[id] ||= {}).lie ||= {})[a] = autres; n++ }
    }
  }
  return n
}

/** Retire les tomes disparus du catalogue et ceux qui n'ont qu'une édition sans nom : l'appli les connaît déjà. */
export function alleger(editions, series) {
  const out = {}
  for (const [id, e] of Object.entries(editions)) {
    if (!series[id]) continue
    const nums = new Set(series[id].vols.map(v => String(v.n)))
    const ed = Object.fromEntries(Object.entries(e.ed || {}).filter(([n, l]) => nums.has(n) && (l.length > 1 || l[0].l || l[0].i.length > 1)))
    if (Object.keys(ed).length || e.lie) out[id] = { ...(Object.keys(ed).length ? { ed } : {}), ...(e.lie ? { lie: e.lie } : {}) }
  }
  return out
}

const COMICS = /urban comics|panini|marvel france|hi comics|bliss|semic|komics initiative|delirium|404 comics|vestron|huginn|black river|\blug\b/
const MANGA = /\bmangas?\b|all of us are dead|shonen|shojo|seinen|panini kids/
const AUTRE = /art ?book|calendrier|agenda|coloriage|catalogue|cahier d|ex libris|poster|\bguide\b|encyclopedie|\bromans?\b|\bjeux?\b|stickers|autocollant|activites|magazine|\bcoffret\b|tomes? \d+ (a|et) \d/

// Des collections qui ne nomment pas une série.
const marques = /^(marvel|dc|disney|hi ?comics|star wars|ki graphik|les bd de l ete)$/

/* La même collection s'écrit de plusieurs façons : « 100 % Marvel » et « 100% MARVEL », « Omnibus » et « Marvel omnibus » chez Panini. */
const cleCollection = (nom, p) => { const k = norm(nom).replace(/ /g, '').replace('mavel', 'marvel').replace('mervel', 'marvel'); return k === 'omnibus' && /panini/i.test(p) ? 'marvelomnibus' : k }

/** Donne un seul nom à chaque collection : l'écriture la plus fréquente, sans les titres tout en capitales. */
export function harmoniser(editions) {
  const toutes = Object.values(editions).flatMap(e => Object.values(e.ed || {}).flat()).filter(e => e.l), compte = new Map()
  const couper = e => { const k = e.l.indexOf(', '); return k < 0 ? [e.l, ''] : [e.l.slice(0, k), e.l.slice(k)] }
  for (const e of toutes) {
    const [nom] = couper(e), k = cleCollection(nom, e.p), m = compte.get(k) || compte.set(k, new Map()).get(k)
    m.set(nom, (m.get(nom) || 0) + (nom === nom.toUpperCase() && /[A-Z]{4}/.test(nom) ? 0.001 : 1))
  }
  const choix = new Map([...compte].map(([k, m]) => [k, [...m].filter(([n]) => k !== 'marvelomnibus' || norm(n) === 'marvel omnibus').sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0]]))
  for (const e of toutes) { const [nom, suite] = couper(e); e.l = (choix.get(cleCollection(nom, e.p)) || nom) + suite }
}

/** Ajoute les comics que le rangement par séries laisse de côté : intégrales (« Iron Man, l'intégrale 1982-1983 »)
    et histoires dont le titre reprend le nom d'une série (« X-Men, Inferno »). Chacun devient une histoire complète,
    ou un tome si la BnF lui donne un numéro.
    connus : ISBN dont on sait déjà que ce sont des comics. Rend les identifiants ajoutés. */
export function completer(notices, series, editions, connus = new Set()) {
  const pris = new Set(), ajoutes = [], titres = new Map()
  for (const [id, s] of Object.entries(series)) {
    for (const v of s.vols) { if (v.isbn) pris.add(v.isbn); if (v.t && s.kind === 'comics') titres.set(key(s.name) + '|' + key(v.t), [id, v.n]) }
    for (const [n, l] of Object.entries(editions[id]?.ed || {})) for (const e of l) { e.i.forEach(i => pris.add(i)); if (e.t) titres.set(key(s.name) + '|' + key(e.t), [id, +n]) }
  }
  const { choisir, poser } = outillage(series, editions), parNom = new Map(), slug = s => norm(s).replace(/ /g, '-').slice(0, 60).replace(/-$/, '')
  const retenir = id => { const k = key(series[id].name); parNom.has(k) ? parNom.get(k).push(id) : parNom.set(k, [id]) }
  for (const id of Object.keys(series)) if (series[id].kind === 'comics') retenir(id)
  const suivies = new Set([...parNom].filter(([, ids]) => ids.some(i => !series[i].one)).map(([k]) => k))
  for (const r of [...notices].map(nettoyer).sort((a, b) => a.created < b.created ? -1 : 1)) {
    const isbn = r.isbn.find(x => x.length === 13) || r.isbn[0]
    if (!isbn || r.isbn.some(i => pris.has(i)) || !r.lang.includes('fre') || r.type[1] !== 'a' || !r.a[0] || !COMICS.test(norm(r.pub.join(' ')))) continue
    const tout = norm([...r.a, ...r.h, ...r.i, ...r.e, ...r.colv, ...r.col, ...r.genre, ...r.pub].join(' '))
    if (AUTRE.test(tout) || MANGA.test(tout) || r.names.includes('Buronson') || r.orig.some(l => /jpn|kor|chi/.test(l))) continue
    const bd = r.rang.some(x => /^805$|^741\.5/.test(x)) || r.genre.some(g => /comics|bandes? dessin/i.test(g)) || /scenari|dessin/.test(norm(r.resp.join(' ')))
    if (!bd && !r.isbn.some(i => connus.has(i)) && !comics(r, suivies)) continue
    // « Le poing rouge » dans la collection « Daredevil » : on nomme la série d'abord.
    const cadre = r.col.map(net).find(c => /^star wars, l[ée]gendes$/i.test(c) || (suivies.has(key(c)) && !marques.test(norm(c)))), propre = net(r.a[0])
    const nom = cadre && !key(propre).includes(key(cadre)) && !(key(cadre).startsWith('star wars') && key(propre).startsWith('star wars')) ? `${cadre}, ${propre}` : propre
    const integrale = /integrale/.test(tout), num = r.h.map(net).filter(h => h && !/integrale/i.test(norm(h))).join(' ')
    const suite = [...r.i, ...r.e].map(net).filter(x => x && !/^l?\W*int[ée]grale$/i.test(x) && key(x) !== key(nom))
    const compte = [...new Set(r.names.map(net))].slice(0, 2).join(', '), vol = (n, t) => ({ n, t, isbn, y: r.year, c: r.created, ark: r.ark })
    const creer = (nom, extra, v) => {
      let id = slug(nom)
      if (series[id]) id = slug(nom.slice(0, 45) + ' ' + (r.names[0] || r.year || ''))
      if (series[id]) id = slug(nom.slice(0, 40) + ' ' + (r.names[0] || '') + ' ' + (r.year || ''))
      if (!id || series[id]) return
      series[id] = { name: nom, hint: compte, pub: net(r.pub[0]), kind: 'comics', ...extra, vols: [v] }
      retenir(id); r.isbn.forEach(i => pris.add(i)); ajoutes.push(id)
      return id
    }
    const joindre = (id, n, t) => { poser(id, n, r, nommer(r, series[id]), t); r.isbn.forEach(i => pris.add(i)) }
    const connu = [[cadre, propre], ...suite.map(x => [nom, x])].map(([a, b]) => a && titres.get(key(a) + '|' + key(b))).find(Boolean)
    if (connu && !integrale) { if (choisir([connu[0]], r, r.names.length ? 2 : 1)) joindre(...connu, ''); continue }
    // Un album numéroté dont la série ou le tome manque : il complète la série du même auteur, ou en commence une.
    if (num && !integrale) {
      const n = number(num), t = majuscule(suite[0] || '')
      if (!n || n > 400) continue
      // Sans auteur, on ne rejoint une série que s'il n'y en a qu'une de ce nom.
      const memes = (parNom.get(key(nom)) || []).filter(i => !series[i].one), sansAuteur = !r.names.length || (cadre && /^star wars/i.test(cadre))
      if (sansAuteur && (memes.length > 1 || (!memes.length && !cadre))) continue
      const id = choisir(memes, r, sansAuteur ? 1 : 2)
      if (!id) { if (bd || comics(r)) creer(nom, {}, vol(n, t)) }
      else if (series[id].vols.some(v => v.n === n)) joindre(id, n, t)
      else { series[id].vols.push(vol(n, t)); series[id].vols.sort((a, b) => a.n - b.n); r.isbn.forEach(i => pris.add(i)); ajoutes.push(id) }
      continue
    }
    const details = suite.map(x => x.replace(/^l['’]int[ée]grale[ ,:]*/i, '')).filter(Boolean)
    let titre = [nom, integrale && !/int[ée]grale/i.test(nom) ? "l'intégrale" + (num ? ' ' + num.replace(/tome ?(?=\d)/i, 'tome ') : '') : '', ...details.slice(0, 1).map(majuscule)].filter(Boolean).join(', ')
    if (details.some(d => titres.has(key(nom) + '|' + key(d)))) continue
    const seul = t => (parNom.get(key(t)) || []).filter(i => series[i].one)
    if (seul(titre).length || (!details.length && !integrale && parNom.has(key(titre)))) {
      // Même titre et même auteur : une autre édition. Un titre sans détail (« Daredevil ») peut cacher un autre album : on le nomme par sa collection et son auteur.
      const meme = choisir(seul(titre), r, r.names.length ? 2 : 1)
      if (meme && (details.length || integrale)) { joindre(meme, 1, ''); continue }
      if (details.length || integrale) continue
      const omnibus = r.col.some(c => /omnibus/i.test(c)), auteur = r.names[0] && net(r.names[0])
      if ((meme && !omnibus) || (!omnibus && !auteur)) continue
      titre = [nom + (omnibus ? ', omnibus' : ''), auteur].filter(Boolean).join(' par ')
      const autre = choisir(seul(titre), r, r.names.length ? 2 : 1)
      if (autre) { joindre(autre, 1, ''); continue }
    }
    creer(titre, { one: true }, vol(1, ''))
  }
  return ajoutes
}
