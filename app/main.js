/* Démarrage de l'appli, boutons et formulaires. */
import { readPart, valid } from './collection.js'
import { $, fr, norm, say, today, warn } from './base.js'
import { D, S, catalogue as lireCatalogue, change, has, load, lookup, openStore, put, ready, replaceAll, toggle, vols } from './etat.js'
import { ECRANS, catalogue, draw } from './vues.js'
import { aCocher, chapitres, choisies, editions, nomEdition } from './editions.js'
import { VIDE, cocher, garder, nombre, oublier, reperes } from './lecture.js'
import { bientot, brancher, synchro } from './synchro.js'

const croissant = (a, b) => a - b
let editing = null

/* Une action par valeur de data-a. i : série (ou sortie), n : tome, o : ce qu'on possède de la série. */
const ACTIONS = {
  /* Déplie les éditions ou les chapitres d'un tome. */
  ouvrir(quoi, n, o, k) { S.ouvert = S.ouvert === k ? '' : k; draw(); document.querySelector('#one form input')?.focus() },
  /* Coche une édition possédée ; le tome suit. */
  ed(i, n, o, k) {
    const e = editions(i, n)[+k.split('|')[2]]
    if (!e) return
    const mine = has(i, n) ? choisies(i, n) : [], on = !mine.some(x => x.k === e.k)
    const l = (on ? [...mine, e] : mine.filter(x => x.k !== e.k)).map(x => ({ k: x.k, l: nomEdition(x) })), ed = { ...o?.ed }
    if (l.length) ed[n] = l; else delete ed[n]
    const w = o || VIDE(), nums = new Set(w.has)
    if (l.length) nums.add(n); else nums.delete(n)
    change('own/' + i, { ...w, has: [...nums].sort(croissant), ed }, `${nomEdition(e)} : ${on ? 'ajoutée' : 'retirée'}`)
  },
  has: (i, n) => toggle(i, n, 'has'),
  read: (i, n) => toggle(i, n, 'read'),
  seg(v) { S.seg[S.view] = v; S.shown = 60; draw(); scrollTo(0, 0) },
  /* Coche un chapitre lu ; k finit par son rang dans la liste. */
  chap(i, n, o, k) {
    const liste = aCocher(i, n), rep = reperes(liste), c = liste[+k.split('|')[2]], r = rep[+k.split('|')[2]]
    if (!c) return
    const avant = o || { ...VIDE(), hors: true }, apres = cocher(avant, n, rep, r)
    change('own/' + i, apres, apres.read.includes(n) ? `${D.series[i].name}${D.series[i].one ? '' : ' ' + n} : lu en entier` : `${c.nom}${c.n && (c.cle ? ' #' : ' ') + c.n} : ${apres.lus?.[n]?.includes(r) ? 'lu' : 'non lu'}`)
  },
  more() { S.shown += 60; catalogue() },
  follow(i, n, o) { const { hors, ...w } = o || VIDE(); change('own/' + i, w, D.series[i].name + ' est dans ta collection'); load(i).then(draw) },
  unfollow(i, n, o) {
    const reste = garder(o)
    change('own/' + i, reste, D.series[i].name + " n'est plus suivie" + (reste?.read.length || reste?.lus ? ', tes lectures restent notées' : ''))
  },
  all(i, n, o) {
    const v = vols(i).map(x => x.n), full = v.every(x => has(i, x))
    change('own/' + i, { ...o, has: full ? [] : v }, full ? 'Tomes décochés' : 'Tous les tomes sont cochés')
  },
  drop(i, n, o) {
    const s = D.series[i]
    location.hash = 'catalogue'
    put('series/' + i, null)
    if (o) put('own/' + i, null)
    say(s.name + ' est retirée du catalogue', () => { put('series/' + i, s); if (o) put('own/' + i, o) })
  },
  rmvol: (i, n, o) => change('own/' + i, { ...oublier(o, n), extra: (o.extra || []).filter(x => x.n !== n), has: o.has.filter(x => x !== n) }, 'Tome ' + n + ' supprimé'),
  rmout: k => change('out/' + k, null, 'Sortie supprimée'),
  mod(k) {
    const x = D.out[k]
    editing = k
    $('dout').open = true
    $('os').value = x.s; $('on').value = x.n; $('od').value = x.d; $('ot').value = x.t || ''; $('oi').value = x.isbn || ''
    $('ob').textContent = 'Enregistrer'
    $('os').focus()
  },
  got(k) {
    const x = D.out[k], w = D.own[x.s]
    if (!w || !ready()) return
    const known = vols(x.s).some(v => v.n === x.n)
    put('own/' + x.s, { ...w, has: [...new Set([...w.has, x.n])].sort(croissant), extra: known ? w.extra || [] : [...w.extra || [], { n: x.n, t: x.t || '', y: +x.d.slice(0, 4) }] })
    put('out/' + k, null)
    say('Tome ' + x.n + ' ajouté à ta collection', () => { put('own/' + x.s, w); put('out/' + k, x) })
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]')
  if (!b) return
  const [i, n] = b.dataset.k.split('|')
  ACTIONS[b.dataset.a]?.(i, +n, D.own[i], b.dataset.k)
})

/* L'édition suivie pour toute une série. */
document.addEventListener('change', e => {
  const c = e.target.closest('[data-c=suit]')
  if (!c) return
  const i = c.dataset.k, { suit, ...o } = D.own[i] || VIDE(), nom = c.value
  change('own/' + i, nom ? { ...o, suit: nom } : o, nom ? `Tu suis l'édition ${nom}` : 'Toutes les éditions sont affichées')
})

/* Les chapitres notés à la main : leur liste, ou seulement leur nombre. */
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-f=ch]')
  if (!f) return
  e.preventDefault()
  const [i, n] = f.dataset.k.split('|'), t = f.elements.ch.value.trim(), o = D.own[i] || { ...VIDE(), hors: true }, ch = { ...o.ch }, nb = { ...o.nb }, x = nombre(t), m = x || chapitres(t).length
  delete ch[n]
  delete nb[n]
  if (x) nb[n] = x; else if (t) ch[n] = t
  S.ouvert = m > 1 ? 'lu|' + i + '|' + n : ''
  change('own/' + i, { ...o, ch, nb }, t ? `${m} ${m > 1 ? 'chapitres notés' : 'chapitre noté'}` : 'Chapitres effacés')
})

const formulaire = (id, f) => { $(id).onsubmit = e => { e.preventDefault(); if (!ready()) return say('Ta collection se charge encore.'); f(e.target) } }

formulaire('fout', form => {
  const id = editing || 'o' + Date.now().toString(36)
  change('out/' + id, { s: $('os').value, n: +$('on').value, d: $('od').value, t: $('ot').value.trim(), isbn: $('oi').value.replace(/[^0-9Xx]/g, '') })
  say(editing ? 'Sortie modifiée' : 'Sortie ajoutée')
  editing = null
  $('ob').textContent = 'Ajouter la sortie'
  form.reset()
})

formulaire('fser', form => {
  const name = $('sn').value.trim(), id = norm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
  if (!id) return
  if (D.series[id]) { location.hash = 's-' + id; return say('Cette série est déjà au catalogue') }
  put('series/' + id, { name, hint: $('sh').value.trim(), kind: $('sk').value })
  put('own/' + id, VIDE())
  say('Recherche de ' + name + ' à la BnF…')
  form.reset()
  lookup(id)
})

formulaire('fvol', form => {
  const i = S.cur, n = +$('vn').value, o = D.own[i] || VIDE()
  if (vols(i).some(v => v.n === n)) return say('Le tome ' + n + ' est déjà dans la liste')
  change('own/' + i, { ...o, extra: [...o.extra || [], { n, t: $('vt').value.trim() }], has: [...o.has, n].sort(croissant) }, 'Tome ' + n + ' ajouté à ta collection')
  form.reset()
})

/* ---------- Copies dans un fichier ---------- */

$('exp').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ appli: 'mes-bd', version: 1, date: today(), series: S.db.mine.series, own: D.own, out: D.out })], { type: 'application/json' }))
  a.download = 'ma-collection-' + today() + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
$('imp').onclick = () => $('file').click()
$('file').onchange = async e => {
  const f = e.target.files[0]
  e.target.value = ''
  if (!f) return
  try {
    const d = JSON.parse(await f.text())
    if (d.appli !== 'mes-bd' || !valid(d)) throw 0
    const old = structuredClone(S.db.mine), use = async x => { replaceAll(x); await openStore(S.db.base, S.db.date); draw(); bientot() }
    await use(d)
    say('Collection du ' + (/^\d{4}-\d\d-\d\d$/.test(d.date) ? fr(d.date, { day: 'numeric', month: 'long' }) : 'fichier') + ' reprise', () => use(old))
  } catch { say("Ce fichier n'est pas une sauvegarde de l'appli.") }
}

/* ---------- Recherche et navigation ---------- */

let typing
const plusTard = f => { clearTimeout(typing); typing = setTimeout(f, 120) }
$('qshelf').oninput = () => plusTard(draw)
$('qcat').oninput = () => plusTard(() => { S.shown = 60; catalogue() })
for (const id of ['fo', 'fs']) $(id).onchange = () => { S.shown = 60; catalogue() }

/* « #s-asterix » ouvre une série, « #s-asterix:4 » y ouvre aussi le tome 4. */
function go() {
  const h = location.hash.slice(1), v = h.startsWith('s-') ? 'serie' : ECRANS.includes(h) ? h : 'etagere'
  const [cur, tome] = v === 'serie' ? h.slice(2).split(':') : ['', ''], reste = v === 'serie' && cur === S.cur
  S.cur = cur
  S.tome = +tome || 0
  S.view = v
  S.ouvert = ''
  if (v !== 'catalogue' && v !== 'serie') S.shown = 60
  if (v !== 'serie') $('retour').hash = v
  $('retour').hidden = v !== 'serie'
  for (const x of [...ECRANS, 'serie']) $('v-' + x).hidden = x !== v
  for (const a of document.querySelectorAll('nav a:not(.marque)')) if (a.hash === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current')
  draw()
  if (!reste) scrollTo(0, 0)
  if (S.cur && S.db) load(S.cur).then(draw).then(voirTome); else voirTome()
}
/* Amène à l'écran le tome que l'on vient d'ouvrir. */
function voirTome() { if (S.tome) document.querySelector('.panneau')?.scrollIntoView({ block: 'nearest' }) }
addEventListener('hashchange', go)

/* Un autre onglet a modifié la collection. */
addEventListener('storage', e => {
  const part = e.key?.startsWith('mesbd.') && e.key.slice(6)
  if (!S.db || !['own', 'out'].includes(part)) return
  const d = readPart(localStorage, part)
  if (!d) return
  D[part] = S.db.mine[part] = d
  Promise.all(Object.keys(D.own).map(i => load(i))).then(draw)
})

/* ---------- Démarrage ---------- */

go()
brancher()
navigator.serviceWorker?.register('sw.js').catch(() => {})
const slow = setTimeout(() => warn('Le catalogue met du temps à arriver. Vérifie ta connexion.'), 10000)
let base = {}, date = today()
try { ({ base, date } = await lireCatalogue()); warn('') } catch { warn("Le catalogue n'a pas pu être chargé. Vérifie ta connexion, puis recharge la page.") }
clearTimeout(slow)
await openStore(base, date)
if (S.alerte) warn(S.alerte)
$('save').hidden = false
navigator.storage?.persist?.().catch(() => {})
if (S.cur) await load(S.cur)
draw()
voirTome()
synchro()
if (Object.keys(base).length) for (const i of Object.keys(D.own)) if (D.series[i] && !base[i] && D.series[i].synced !== today()) await lookup(i)
