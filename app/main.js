/* Démarrage de l'appli, boutons et formulaires. */
import { readPart, valid } from './collection.js'
import { $, fr, norm, say, today, warn } from './base.js'
import { D, S, catalogue as lireCatalogue, change, followed, has, load, lookup, openStore, put, ready, replaceAll, toggle, vols } from './etat.js'
import { ECRANS, catalogue, draw } from './vues.js'
import { bientot, brancher, synchro } from './synchro.js'

const VIDE = () => ({ has: [], read: [], extra: [] }), croissant = (a, b) => a - b
let editing = null

/* Une action par valeur de data-a. i : série (ou sortie), n : tome, o : ce qu'on possède de la série. */
const ACTIONS = {
  has: (i, n) => toggle(i, n, 'has'),
  read: (i, n) => toggle(i, n, 'read'),
  more() { S.shown += 60; catalogue() },
  follow(i) { change('own/' + i, VIDE(), D.series[i].name + ' est sur ton étagère'); load(i).then(draw) },
  unfollow: i => change('own/' + i, null, D.series[i].name + " n'est plus suivie"),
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
  rmvol: (i, n, o) => change('own/' + i, { ...o, extra: (o.extra || []).filter(x => x.n !== n), has: o.has.filter(x => x !== n), read: (o.read || []).filter(x => x !== n) }, 'Tome ' + n + ' supprimé'),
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
  ACTIONS[b.dataset.a]?.(i, +n, D.own[i])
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
for (const id of ['fk', 'fo', 'fs']) $(id).onchange = () => { S.shown = 60; catalogue() }

function go() {
  const h = location.hash.slice(1), v = h.startsWith('s-') ? 'serie' : ECRANS.includes(h) ? h : 'etagere'
  S.cur = v === 'serie' ? h.slice(2) : ''
  S.view = v
  if (v !== 'catalogue') S.shown = 60
  for (const x of [...ECRANS, 'serie']) $('v-' + x).hidden = x !== v
  for (const a of document.querySelectorAll('nav a')) if (a.hash === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current')
  draw()
  scrollTo(0, 0)
  if (S.cur && S.db) load(S.cur).then(draw)
}
addEventListener('hashchange', go)

/* Un autre onglet a modifié la collection. */
addEventListener('storage', e => {
  const part = e.key?.startsWith('mesbd.') && e.key.slice(6)
  if (!S.db || !['own', 'out'].includes(part)) return
  const d = readPart(localStorage, part)
  if (!d) return
  D[part] = S.db.mine[part] = d
  Promise.all(followed().map(load)).then(draw)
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
synchro()
if (Object.keys(base).length) for (const i of Object.keys(D.own)) if (D.series[i] && !base[i] && D.series[i].synced !== today()) await lookup(i)
