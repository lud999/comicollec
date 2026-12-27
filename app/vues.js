/* Ce que montre chaque écran. Seul l'écran affiché est dessiné, et seules les parties qui changent sont remplacées. */
import { $, color, day, esc, fr, iso, norm, plural, today } from './base.js'
import { poser } from './couvertures.js'
import { D, S, followed, has, lusAilleurs, ready, suit, tous, vols } from './etat.js'
import { aCocher, annees, chapitres, choisies, contenu, deja, editions, groupes, nomEdition, possedes, resume, suivie } from './editions.js'
import { lusDe, reperes } from './lecture.js'

const btn = (a, k, t, x = '') => `<button data-a="${a}" data-k="${esc(k)}" ${x}>${t}</button>`
const link = i => `<h3><a href="#s-${esc(i)}">${esc(D.series[i].name)}</a></h3>`
const board = (kind, title, tag, inside) => `<div class="board ${kind}">${title ? `<h2>${title}</h2>` : ''}<${tag}>${inside}</${tag}></div>`

/* Où en est la lecture d'un tome commencé : { lus, total }, ou null. */
function progres(i, n) {
  if (has(i, n, 'read') || !D.own[i]?.lus?.[n]) return null
  const rep = reperes(aCocher(i, n)), lus = lusDe(D.own[i], n, rep).length
  return lus ? { lus, total: rep.length } : null
}
/* La pastille de lecture posée sur une couverture. */
function pastille(i, n) {
  const p = progres(i, n), t = has(i, n, 'read') ? 'Lu' : p ? p.lus + '/' + p.total : ''
  return t && `<em class="lu">${t}</em>`
}
const ditLu = (i, n) => { const p = progres(i, n); return has(i, n, 'read') ? ', lu' : p ? `, ${plural(p.lus, 'chapitre lu', 'chapitres lus')} sur ${p.total}` : '' }

/* La place d'une couverture : un dos dessiné, que couvertures.js recouvre s'il trouve l'image. n vide : le premier tome. */
const couv = (i, n, texte = D.series[i].name) => `<span class="couv" data-v="${esc(i)}|${n || ''}" style="--c:${color(i)}" aria-hidden="true"><i>${esc(texte)}</i>${n && !D.series[i].one ? `<b>${n}</b>` : ''}${n ? pastille(i, n) : ''}</span>`

/* Remplace le contenu d'un élément s'il a changé. */
const dernier = new Map()
function rendre(id, html) {
  if (dernier.get(id) === html) return
  dernier.set(id, html)
  $(id).innerHTML = html
}

/* Même chose pour une longue liste : parts associe une clé au HTML d'un seul élément, cadre les assemble.
   Tant que les clés ne changent pas, seuls les éléments modifiés sont remplacés. */
const listes = new Map()
function rendreListe(id, parts, cadre) {
  const signe = cadre(k => k + '\n'), old = listes.get(id)
  if (old?.signe === signe) {
    for (const [k, html] of parts) {
      if (old.parts.get(k) === html) continue
      const t = document.createElement('template')
      t.innerHTML = html
      const node = t.content.firstElementChild, was = old.nodes.get(k), x = was.querySelector('.books')?.scrollLeft
      was.replaceWith(node)
      if (x) node.querySelector('.books').scrollLeft = x
      old.nodes.set(k, node)
    }
    old.parts = parts
    return
  }
  $(id).innerHTML = cadre(k => `<template data-place="${esc(k)}"></template>`)
  const nodes = new Map()
  for (const place of $(id).querySelectorAll('template[data-place]')) {
    const t = document.createElement('template')
    t.innerHTML = parts.get(place.dataset.place)
    nodes.set(place.dataset.place, t.content.firstElementChild)
    place.replaceWith(t.content.firstElementChild)
  }
  listes.set(id, { signe, parts, nodes })
}

/* ---------- Étagère ---------- */

const prochaine = i => Object.values(D.out).filter(o => o.s === i && !has(i, o.n)).sort((a, b) => String(a.d).localeCompare(b.d))[0]

function ligneSerie(i) {
  const v = vols(i), got = v.filter(x => has(i, x.n)).length, missing = v.length - got, o = prochaine(i)
  const state = !v.length ? (S.busy.has(i) ? 'Recherche…' : 'En attente') : missing ? plural(missing, 'manquant') : 'À jour'
  const books = v.map(x => btn('has', i + '|' + x.n, couv(i, x.n, x.t || D.series[i].name), `aria-pressed="${has(i, x.n)}" aria-label="Tome ${x.n}${x.t ? ', ' + esc(x.t) : ''}${ditLu(i, x.n)}"`)).join('')
  return `<article class="serie" style="--c:${color(i)}"><div class="line">${link(i)}
    <span class="pill ${!v.length ? '' : missing ? 'mid' : 'ok'}">${state}</span>
    <div class="prog"><span class="bar"><b style="width:${v.length ? got / v.length * 100 : 0}%"></b></span>${got} sur ${v.length}</div>
    <span class="next">${o ? `Tome ${esc(o.n)} le ${esc(fr(o.d, { day: 'numeric', month: 'short' }))}` : ''}</span></div>
    <div class="books">${books}</div></article>`
}

const dos = i => `<button data-a="has" data-k="${esc(i)}|1" aria-pressed="${has(i, 1)}" aria-label="${esc(D.series[i].name)}${ditLu(i, 1)}">${couv(i, 1)}</button>`

/* Les tomes lus d'une série qu'on ne suit pas : toucher une couverture ouvre la fiche. */
const lusSeuls = i => tous(i).filter(x => has(i, x.n, 'read') || progres(i, x.n)).map(x => `<a href="#s-${esc(i)}" aria-label="${esc(D.series[i].name)}${D.series[i].one ? '' : ' ' + x.n}${ditLu(i, x.n)}">${couv(i, x.n, D.series[i].name)}</a>`).join('')

function etagere(ids) {
  const q = norm($('qshelf').value)
  $('qshelf').parentElement.hidden = ids.length < 6 && !q
  const seen = ids.filter(i => norm(D.series[i].name).includes(q)), one = seen.filter(i => D.series[i].one), many = seen.filter(i => !D.series[i].one)
  const vide = !ready() ? '' : !ids.length
    ? '<div class="empty"><h2>Ton étagère est vide</h2><p>Choisis tes séries dans le catalogue, puis touche les tomes que tu as déjà.</p><a href="#catalogue">Ouvrir le catalogue</a></div>'
    : '<p>Aucune série suivie ne porte ce nom.</p>'
  const parts = new Map(many.map(i => [i, ligneSerie(i)]))
  for (const i of one) parts.set(i, dos(i))
  const lus = ready() ? lusAilleurs().filter(i => norm(D.series[i].name).includes(q)).map(lusSeuls).join('') : ''
  if (lus) parts.set('*lus', board('lus', 'Lus, pas dans ma collection', 'div', `<article class="serie"><div class="books">${lus}</div></article>`))
  rendreListe('shelf', parts, place => {
    const kinds = [['bd', 'BD franco-belge'], ['comics', 'Comics en VF']].map(([k, title]) => {
      const l = many.filter(i => (D.series[i].kind || 'bd') === k)
      return l.length ? board(k, title, 'div', l.map(place).join('')) : ''
    }).join('')
    const solo = one.length ? board('one', 'Histoires complètes', 'div', `<article class="serie"><div class="books">${one.map(place).join('')}</div></article>`) : ''
    return (kinds + solo || vide) + (lus ? place('*lus') : '')
  })
}

/* ---------- Déjà dans la collection ---------- */

function album(id) {
  const [i, n] = id.split('|'), s = D.series[i]
  return `<a href="#s-${esc(i)}">${esc(s.name)}${s.one ? '' : ' ' + n}</a>`
}
/* L'avertissement d'un album dont on a déjà des chapitres, ou la même histoire dans une autre édition. */
function doublon(i, n, index) {
  const d = deja(i, n, index), out = []
  if (d.vus) {
    const tout = d.vus === d.total ? (d.total > 1 ? `Les ${d.total} chapitres sont` : 'Ce chapitre est') : `${plural(d.vus, 'chapitre')} sur ${d.total} ${d.vus > 1 ? 'sont' : 'est'}`
    out.push(`${tout} ${d.sur < d.vus ? 'peut-être ' : ''}déjà dans ta collection : ${d.albums.slice(0, 4).map(a => `${album(a.id)} (${esc(resume(a.liste))})`).join(', ')}${d.albums.length > 4 ? '…' : ''}`)
  }
  if (d.histoires.length) out.push(`Même titre et même auteur que ${d.histoires.map(album).join(', ')}, que tu as déjà.`)
  return out.map(t => `<p class="double">${t}</p>`).join('')
}

/* ---------- À acheter ---------- */

function acheter(ids) {
  const parts = new Map(), index = possedes()
  for (const i of ids.filter(i => !D.series[i].one)) {
    const v = vols(i).filter(x => !has(i, x.n)), s = D.series[i]
    if (v.length) parts.set(i, board(s.kind === 'comics' ? 'comics' : '', `${esc(s.name)} <small>${plural(v.length, 'tome')}</small>`, 'ul',
      v.map(x => `<li class="row">${couv(i, x.n, x.t || s.name)}<div><span class="num">${x.n}</span> ${esc(x.t || '')} ${x.y ? `<small>${esc(x.y)}</small>` : ''}${doublon(i, x.n, index)}</div><div class="acts">${btn('has', i + '|' + x.n, "Je l'ai")}</div></li>`).join('')))
  }
  const wish = ids.filter(i => D.series[i].one && !has(i, 1))
  if (wish.length) parts.set('*', board('one', 'Histoires complètes', 'ul', wish.map(i => `<li class="row">${couv(i, 1)}<div>${link(i)}<small>${esc(D.series[i].hint)}</small>${doublon(i, 1, index)}</div><div class="acts">${btn('has', i + '|1', "Je l'ai")}</div></li>`).join('')))
  const vide = ids.length ? '<p>Tu as tous les tomes parus de tes séries.</p>' : '<p class="soft">Suis une série pour voir ici les tomes qui te manquent.</p>'
  rendreListe('buy', parts, place => [...parts.keys()].map(place).join('') || vide)
}

/* ---------- Sorties ---------- */

function sorties(ids) {
  const outs = Object.entries(D.out).filter(([, o]) => D.series[o.s]).sort((a, b) => String(a[1].d).localeCompare(b[1].d))
  rendre('outs', outs.length ? board('', '', 'ul', outs.map(([k, o]) => {
    const past = o.d <= today()
    return `<li class="row out"><div class="date">${esc(fr(o.d, { day: 'numeric', month: 'short' }))}<br><small>${esc(o.d.slice(0, 4))}</small></div>
      <div>${link(o.s)}Tome ${esc(o.n)}${o.t ? ', ' + esc(o.t) : ''}</div>
      <span class="pill ${past ? 'ok' : 'mid'}">${past ? 'Paru' : `Dans ${plural(Math.round((day(o.d) - day(today())) / 864e5), 'jour')}`}</span>
      <div class="acts">${past ? btn('got', k, "Je l'ai", 'class="go"') : ''}${btn('mod', k, 'Modifier')}${btn('rmout', k, 'Supprimer', 'class="plain"')}</div></li>`
  }).join('')) : '<p class="soft">Aucune sortie notée.</p>')

  const since = iso(new Date(Date.now() - 120 * 864e5))
  const news = ids.flatMap(i => (D.series[i].vols || []).filter(v => recent(v) >= since).map(v => [i, v])).sort((a, b) => recent(b[1]).localeCompare(recent(a[1])))
  rendre('news', news.length ? board('comics', '', 'ul', news.map(([i, v]) => `<li class="row">${couv(i, v.n, v.t || D.series[i].name)}<div>${link(i)}Tome ${v.n}${v.t ? ', ' + esc(v.t) : ''}<br><small>Fiche du ${esc(fr(recent(v), { day: 'numeric', month: 'long', year: 'numeric' }))}</small></div><div class="acts">${btn('has', i + '|' + v.n, has(i, v.n) ? 'Dans ma collection' : "Je l'ai", `aria-pressed="${has(i, v.n)}"`)}</div></li>`).join(''))
    : '<p class="soft">Rien de nouveau dans tes séries depuis quatre mois.</p>')

  const sel = $('os'), was = sel.value
  rendre('os', '<option value="">Choisir</option>' + ids.map(i => `<option value="${esc(i)}">${esc(D.series[i].name)}</option>`).join(''))
  sel.value = was
}

/* Au premier import, la date utile est celle de la fiche ; ensuite, celle où l'appli a vu le tome. */
function recent(v) {
  const c = String(v.c || '')
  return /^\d{8}$/.test(c) ? c.slice(0, 4) + '-' + c.slice(4, 6) + '-' + c.slice(6) : String(v.seen || '')
}

/* ---------- Catalogue ---------- */

const attente = i => S.busy.has(i) ? 'Recherche à la BnF…' : 'Tomes pas encore trouvés'

export function catalogue() {
  if (!ready()) return
  const words = norm($('qcat').value).split(/\s+/).filter(Boolean), kind = $('fk').value, format = $('fo').value, order = $('fs').value, all = D.series, l = []
  for (const i in all) {
    const s = all[i]
    if ((kind && (s.kind || 'bd') !== kind) || (format === 's' && s.one) || (format === 'o' && !s.one)) continue
    s.key ||= norm(s.name + ' ' + (s.hint || ''))
    if (words.every(w => s.key.includes(w))) l.push(i)
  }
  const first = words.join(' '), lead = i => first && all[i].key.startsWith(first) ? 0 : 1, num = i => all[i].vols?.length || all[i].n || 0
  const by = order === 'c' ? (a, b) => String(all[b].c || '').localeCompare(all[a].c || '') : order === 'n' ? (a, b) => num(b) - num(a) : () => 0
  l.sort((a, b) => lead(a) - lead(b) || by(a, b) || (all[a].key < all[b].key ? -1 : 1))
  $('catn').textContent = l.length ? l.length.toLocaleString('fr-FR') + (l.length > 1 ? ' résultats' : ' résultat') : 'Rien à ce nom dans le catalogue. Tu peux ajouter la série ci-dessous.'
  const row = i => {
    const s = all[i], n = num(i)
    const about = [s.one ? 'Histoire complète' : S.busy.has(i) ? attente(i) : n ? plural(n, 'tome paru', 'tomes parus') : attente(i), s.kind === 'comics' ? 'comics' : 'BD', s.hint && esc(s.hint)].filter(Boolean).join(', ')
    const act = s.one ? btn('has', i + '|1', "Je l'ai", `aria-pressed="${has(i, 1)}"`) : suit(i) ? btn('unfollow', i, 'Suivie', 'aria-pressed="true"') : btn('follow', i, 'Suivre')
    return `<li class="row">${couv(i, '')}<div>${link(i)}<small>${about}</small></div><div class="acts">${act}</div></li>`
  }
  rendre('cat', (l.length ? board('', '', 'ul', l.slice(0, S.shown).map(row).join('')) : '') + (l.length > S.shown ? btn('more', '', 'Afficher plus', 'class="more"') : ''))
  poser()
}

/* ---------- Fiche d'une série ---------- */

/* Le choix de l'édition suivie, s'il y en a plusieurs. */
function choixEdition(i) {
  const g = groupes(i), s = suivie(i)
  if (g.length < 2) return ''
  return `<label class="find">Mon édition<select data-c="suit" data-k="${esc(i)}"><option value="">Toutes les éditions</option>${g.map(x => `<option value="${esc(x.nom)}"${x.nom === s ? ' selected' : ''}>${esc(x.nom)} (${plural(x.nums.length, 'tome')})</option>`).join('')}</select></label>`
}

/* Les chapitres d'un tome, à cocher un par un, rangés par série américaine. */
function chapitresLus(k, liste, rep, lus) {
  const groupes = new Map()
  liste.forEach((c, m) => {
    const nom = c.nom + (c.an ? ` (${c.an})` : c.vol ? ` vol. ${c.vol}` : ''), titre = c.cle && c.n ? nom : ''
    if (!groupes.has(titre)) groupes.set(titre, [])
    groupes.get(titre).push(`<li>${btn('chap', k + '|' + m, esc(titre ? '#' + c.n : c.n || nom), `aria-pressed="${lus.includes(rep[m])}" aria-label="${esc(nom + (c.n && ' ' + c.n))}, lu"`)}</li>`)
  })
  return `<div class="chaps"><p class="soft">Touche les chapitres que tu as lus.</p>${[...groupes].map(([t, l]) => `${t ? `<p>${esc(t)}</p>` : ''}<ul class="eds">${l.join('')}</ul>`).join('')}</div>`
}

/* Ce qui distingue un album : ses éditions et, pour un comics, ses chapitres. */
function details(i, x, index) {
  const s = D.series[i], k = i + '|' + x.n, eds = editions(i, x.n), mes = choisies(i, x.n), c = contenu(i, x.n), liste = aCocher(i, x.n), rep = reperes(liste), lus = lusDe(D.own[i], x.n, rep)
  const out = []
  if (has(i, x.n) && mes.length) out.push(`<small>${mes.length > 1 ? 'Tes éditions' : 'Ton édition'} : ${mes.map(e => esc(nomEdition(e))).join(' ; ')}</small>`)
  if (c.texte) out.push(`<small>Contient ${esc(resume(chapitres(c.texte)))}</small>`)
  if (c.choisir) out.push(`<small>${has(i, x.n) ? 'Indique ton édition' : 'Choisis une édition'} pour connaître ses chapitres.</small>`)
  out.push(doublon(i, x.n, index))
  const boutons = []
  if (eds.length > 1) boutons.push(btn('ouvrir', 'ed|' + k, plural(eds.length, 'édition'), `class="plain" aria-expanded="${S.ouvert === 'ed|' + k}"`))
  if (liste.length > 1) boutons.unshift(btn('ouvrir', 'lu|' + k, lus.length ? `${plural(lus.length, 'chapitre lu', 'chapitres lus')} sur ${liste.length}` : 'Cocher les chapitres lus', `class="plain" aria-expanded="${S.ouvert === 'lu|' + k}"`))
  if (s.kind === 'comics') boutons.push(btn('ouvrir', 'ch|' + k, c.texte || D.own[i]?.nb?.[x.n] ? 'Corriger les chapitres' : 'Noter les chapitres', `class="plain" aria-expanded="${S.ouvert === 'ch|' + k}"`))
  if (boutons.length) out.push(`<div class="acts plus">${boutons.join('')}</div>`)
  if (S.ouvert === 'lu|' + k && liste.length > 1) out.push(chapitresLus(k, liste, rep, lus))
  if (S.ouvert === 'ed|' + k) out.push(`<p class="soft">Touche celles que tu as.</p><ul class="eds">${eds.map((e, m) => `<li><button data-a="ed" data-k="${esc(k)}|${m}" aria-pressed="${has(i, x.n) && mes.some(y => y.k === e.k)}">${esc(nomEdition(e))}${e.t ? `, « ${esc(e.t)} »` : ''} <small>${esc([e.l && e.p, annees(e)].filter(Boolean).join(', '))}</small></button></li>`).join('')}</ul>`)
  if (S.ouvert === 'ch|' + k) out.push(`<form data-f="ch" data-k="${esc(k)}"><label>Chapitres écrits dans l'album, ou seulement leur nombre<input name="ch" maxlength="600" value="${esc(!c.main && D.own[i]?.nb?.[x.n] || c.texte)}" placeholder="Batman (2011) #1-7, ou 7"></label><button class="go">Enregistrer</button></form>`)
  return out.join('')
}

function ficheSerie(i) {
  const s = D.series[i], v = vols(i), mine = suit(i), index = possedes()
  const about = !s.vols ? 'Chargement des tomes…' : !s.synced ? attente(i)
    : `${s.hint ? esc(s.hint) + ', ' : ''}${s.one ? 'histoire complète' : plural(v.length, 'tome paru', 'tomes parus')}, catalogue du ${esc(fr(s.synced, { day: 'numeric', month: 'long' }))}`
  const act = mine
    ? btn('all', i, v.length && v.every(x => has(i, x.n)) ? 'Tout décocher' : s.one ? "Je l'ai" : "J'ai tous les tomes")
    : btn('follow', i, s.one ? 'Ajouter à mes envies' : 'Suivre cette série', 'class="go"')
  const row = x => `<li class="row">${couv(i, x.n, x.t || s.name)}<div><span class="num">${x.n}</span> ${esc(x.t || '')}
    <small>${esc(x.y || '')}${/^ark:[\w/:.-]+$/.test(x.ark || '') ? ` <a href="https://catalogue.bnf.fr/${x.ark}">fiche BnF</a>` : ''}${x.extra ? ' ajouté à la main' : ''}</small>${details(i, x, index)}</div>
    <div class="acts">${x.extra ? btn('rmvol', i + '|' + x.n, 'Supprimer', 'class="plain"') : ''}${btn('has', i + '|' + x.n, "Je l'ai", `aria-pressed="${has(i, x.n)}"`)}${btn('read', i + '|' + x.n, 'Lu', `aria-pressed="${has(i, x.n, 'read')}"`)}</div></li>`
  return `<h2>${esc(s.name)}</h2><p class="soft">${about}</p><p class="acts">${act}</p>${choixEdition(i)}${board(s.kind === 'comics' ? 'comics' : '', '', 'ul', v.map(row).join(''))}<h2>Un tome manque dans la liste ?</h2>`
}

function serie() {
  const i = S.cur
  if (!D.series[i]) return
  rendre('one', ficheSerie(i))
  rendre('oneend', (suit(i) ? btn('unfollow', i, 'Ne plus suivre cette série', 'class="plain"') : '') + (S.db && !S.db.base[i] ? btn('drop', i, 'Retirer du catalogue', 'class="plain"') : ''))
}

const VUES = { etagere, acheter, sorties, catalogue, serie }
export const ECRANS = ['etagere', 'acheter', 'sorties', 'catalogue']

export function draw() {
  const f = document.activeElement, a = f?.dataset?.a, k = f?.dataset?.k, ids = followed()
  if (ready()) {
    let own = 0, all = 0
    for (const i of ids) for (const v of vols(i)) { all++; if (has(i, v.n)) own++ }
    $('sum').textContent = ids.length ? `${plural(own, 'tome')} sur ${all} dans ${plural(ids.length, 'série suivie', 'séries suivies')}` : 'Aucune série suivie pour le moment'
  }
  VUES[S.view]?.(ids)
  poser()
  // Un bouton remplacé garde le focus du clavier.
  if (a && !f.isConnected) [...document.querySelectorAll(`[data-a="${a}"]`)].find(e => e.dataset.k === k && e.offsetParent)?.focus({ preventScroll: true })
}
