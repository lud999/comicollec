/* Ce que montre chaque écran. Seul l'écran affiché est dessiné, et seules les parties qui changent sont remplacées. */
import { $, color, day, esc, fr, iso, norm, plural, today } from './base.js'
import { poser } from './couvertures.js'
import { D, S, followed, has, lusAilleurs, ready, suit, tous, vols } from './etat.js'
import { aCocher, annees, chapitres, choisies, contenu, deja, editions, groupes, nomEdition, possedes, resume, suivie } from './editions.js'
import { lusDe, reperes } from './lecture.js'

const btn = (a, k, t, x = '') => `<button data-a="${a}" data-k="${esc(k)}" ${x}>${t}</button>`
const lien = (i, n) => `#s-${esc(i)}${n && !D.series[i].one ? ':' + n : ''}`
const icone = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`
const PLUS = 'M12 5v14M5 12h14', OK = 'M5 12.5l4.5 4.5L19 7.5', COEUR = 'M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20z', FLECHE = 'M9 5l7 7-7 7', CROIX = 'M6 6l12 12M18 6 6 18'
const tag = (t, c = '') => t ? ` <span class="tag ${c}">${t}</span>` : ''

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

/* Une vignette : la couverture, un bouton rond dans son coin, et une légende. */
const vignette = ({ i, n, href = lien(i, n), titre, sous = '', tags = '', bouton = '', plus = '', classe = '', texte }) => `<div class="vg ${classe}">
  <div class="pochette"><a href="${href}" tabindex="-1" aria-hidden="true">${couv(i, n, texte)}</a>${bouton}</div>
  <a class="leg" href="${href}"><b>${titre}</b><small>${sous}${tags}</small>${n ? `<span class="cache">${ditLu(i, n)}</span>` : ''}</a>${plus}</div>`

/* Le rond « je l'ai » d'un tome. */
const rond = (i, n) => btn('has', i + '|' + n, `<span>${icone(has(i, n) ? OK : PLUS)}</span>`, `class="rond" aria-pressed="${has(i, n)}" aria-label="Je l'ai : ${esc(D.series[i].name)}${D.series[i].one ? '' : ', tome ' + n}"`)

const neuf = v => recent(v) >= iso(new Date(Date.now() - 120 * 864e5))

/* Une série et ses tomes côte à côte, à faire défiler. */
const bande = (i, sous, books) => `<article class="serie"><h2><a href="${lien(i)}">${esc(D.series[i].name)}${icone(FLECHE)}</a></h2><div class="sous">${sous}</div><div class="books">${books}</div></article>`

/* Les onglets en haut de l'écran. */
const GENRES = [['', 'Tout'], ['bd', 'BD'], ['comics', 'Comics']]
const ONGLETS = { etagere: GENRES, acheter: GENRES, catalogue: GENRES, sorties: [['', 'À venir'], ['parus', 'Déjà parus']] }
const TITRES = { etagere: 'Collection', acheter: 'À acheter', sorties: 'Planning', catalogue: 'Recherche' }
const onglet = () => S.seg[S.view] || ''
const duGenre = i => !onglet() || (D.series[i].kind || 'bd') === onglet()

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

/* ---------- Collection ---------- */

const prochaine = i => Object.values(D.out).filter(o => o.s === i && !has(i, o.n)).sort((a, b) => String(a.d).localeCompare(b.d))[0]

function ligneSerie(i) {
  const v = vols(i), got = v.filter(x => has(i, x.n)).length, missing = v.length - got, o = prochaine(i)
  const state = !v.length ? (S.busy.has(i) ? 'Recherche…' : 'En attente') : missing ? plural(missing, 'manquant') : 'À jour'
  const sous = `<span class="bar"><b style="width:${v.length ? got / v.length * 100 : 0}%"></b></span><span>${got} sur ${v.length}</span><span class="pill ${!v.length ? '' : missing ? 'mid' : 'ok'}">${state}</span>${o ? `<span class="next">Tome ${esc(o.n)} le ${esc(fr(o.d, { day: 'numeric', month: 'short' }))}</span>` : ''}`
  return bande(i, sous, v.map(x => vignette({ i, n: x.n, texte: x.t || D.series[i].name, titre: 'Tome ' + x.n, sous: neuf(x) ? '' : esc(x.t || ''), tags: neuf(x) ? tag('Nouveau') : '', bouton: rond(i, x.n), classe: has(i, x.n) ? '' : 'non' })).join(''))
}

const dos = i => vignette({ i, n: 1, titre: esc(D.series[i].name), sous: esc(D.series[i].hint || ''), bouton: rond(i, 1), classe: has(i, 1) ? '' : 'non' })

/* Les tomes lus d'une série qu'on ne suit pas. */
const lusSeuls = i => tous(i).filter(x => has(i, x.n, 'read') || progres(i, x.n)).map(x => vignette({ i, n: x.n, texte: x.t || D.series[i].name, titre: esc(D.series[i].name), sous: D.series[i].one ? 'Histoire complète' : 'Tome ' + x.n })).join('')

function etagere(ids) {
  const q = norm($('qshelf').value)
  $('qshelf').parentElement.hidden = ids.length < 6 && !q
  const seen = ids.filter(i => duGenre(i) && norm(D.series[i].name).includes(q)), one = seen.filter(i => D.series[i].one), many = seen.filter(i => !D.series[i].one)
  const vide = !ready() ? '' : !ids.length
    ? `<div class="empty"><h2>Ta collection est vide</h2><p>Choisis tes séries dans la recherche, puis touche le rond des tomes que tu as déjà.</p><a class="go" href="#catalogue">Chercher une série</a></div>`
    : `<p class="soft">${q ? 'Aucune série suivie ne porte ce nom.' : onglet() === 'bd' ? 'Aucune BD dans ta collection.' : 'Aucun comics dans ta collection.'}</p>`
  const parts = new Map(many.map(i => [i, ligneSerie(i)]))
  for (const i of one) parts.set(i, dos(i))
  const lus = ready() ? lusAilleurs().filter(i => duGenre(i) && norm(D.series[i].name).includes(q)).map(lusSeuls).join('') : ''
  if (lus) parts.set('*lus', `<article><h2>Lus, pas dans ma collection</h2><div class="grille">${lus}</div></article>`)
  rendreListe('shelf', parts, place => (many.map(place).join('') + (one.length ? `<h2>Histoires complètes</h2><div class="grille">${one.map(place).join('')}</div>` : '') || vide) + (lus ? place('*lus') : ''))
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
  const parts = new Map(), index = possedes(), pris = ids.filter(duGenre)
  const manque = (i, n, reste) => vignette({ i, n, ...reste, bouton: rond(i, n), tags: doublon(i, n, index) ? tag('Doublon ?', 'mid') : '' })
  for (const i of pris.filter(i => !D.series[i].one)) {
    const v = vols(i).filter(x => !has(i, x.n)), s = D.series[i]
    if (v.length) parts.set(i, bande(i, plural(v.length, 'tome manquant', 'tomes manquants'), v.map(x => manque(i, x.n, { texte: x.t || s.name, titre: 'Tome ' + x.n, sous: esc(x.t || '') })).join('')))
  }
  const wish = pris.filter(i => D.series[i].one && !has(i, 1))
  if (wish.length) parts.set('*', `<article><h2>Histoires complètes</h2><div class="grille">${wish.map(i => manque(i, 1, { titre: esc(D.series[i].name), sous: esc(D.series[i].hint || '') })).join('')}</div></article>`)
  const vide = ids.length ? '<p class="soft">Rien à acheter ici : tu as tous les tomes parus.</p>' : '<p class="soft">Suis une série pour voir ici les tomes qui te manquent.</p>'
  rendreListe('buy', parts, place => [...parts.keys()].map(place).join('') || vide)
}

/* ---------- Planning ---------- */

/* Des vignettes rangées sous une barre par date. l : [date écrite, vignette], déjà dans l'ordre. */
function parDate(l) {
  const m = new Map()
  for (const [d, html] of l) m.set(d, (m.get(d) || '') + html)
  return [...m].map(([d, html]) => `<section class="jour"><h2>${esc(d)}</h2><div class="grille">${html}</div></section>`).join('')
}

function sorties(ids) {
  const parus = onglet() === 'parus'
  $('avenir').hidden = parus
  $('news').hidden = !parus
  const outs = Object.entries(D.out).filter(([, o]) => D.series[o.s]).sort((a, b) => String(a[1].d).localeCompare(b[1].d))
  rendre('outs', outs.length ? parDate(outs.map(([k, o]) => {
    const past = o.d <= today(), dans = Math.round((day(o.d) - day(today())) / 864e5)
    return [fr(o.d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), vignette({
      i: o.s, n: o.n, href: lien(o.s), texte: o.t || D.series[o.s].name, titre: esc(D.series[o.s].name), sous: `Tome ${esc(o.n)}${o.t ? ', ' + esc(o.t) : ''}`, tags: past ? tag('Paru', 'ok') : tag(dans === 1 ? 'Demain' : `Dans ${dans} jours`),
      plus: `<div class="acts mini">${past ? btn('got', k, "Je l'ai") : ''}${btn('mod', k, 'Modifier')}${btn('rmout', k, 'Supprimer')}</div>`
    })]
  })) : '<p class="soft">Aucune sortie notée.</p>')

  const news = ids.flatMap(i => (D.series[i].vols || []).filter(neuf).map(v => [i, v])).sort((a, b) => recent(b[1]).localeCompare(recent(a[1])))
  rendre('news', news.length ? '<p class="soft">Les tomes de tes séries arrivés à la BnF depuis quatre mois, à la date de leur fiche.</p>' + parDate(news.map(([i, v]) => [fr(recent(v), { day: 'numeric', month: 'long', year: 'numeric' }),
    vignette({ i, n: v.n, texte: v.t || D.series[i].name, titre: esc(D.series[i].name), sous: D.series[i].one ? 'Histoire complète' : `Tome ${v.n}`, bouton: rond(i, v.n) })]))
    : '<p class="soft">Rien de nouveau dans tes séries depuis quatre mois.</p>')

  const sel = $('os'), was = sel.value
  rendre('os', '<option value="">Choisir</option>' + ids.map(i => `<option value="${esc(i)}">${esc(D.series[i].name)}</option>`).join(''))
  sel.value = was
}

/* Au premier import, la date utile est celle de la fiche ; ensuite, celle où l'appli a vu le tome. */
function recent(v) {
  // Un tome repris de Grand Comics Database n'a que son année : il comble un trou, ce n'est pas une nouveauté.
  if (v.gcd) return v.y ? v.y + '-01-01' : ''
  const c = String(v.c || '')
  return /^\d{8}$/.test(c) ? c.slice(0, 4) + '-' + c.slice(4, 6) + '-' + c.slice(6) : String(v.seen || '')
}

/* ---------- Catalogue ---------- */

const attente = i => S.busy.has(i) ? 'Recherche à la BnF…' : 'Tomes pas encore trouvés'

export function catalogue() {
  if (!ready()) return
  const words = norm($('qcat').value).split(/\s+/).filter(Boolean), kind = onglet(), format = $('fo').value, order = $('fs').value, all = D.series, l = []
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
  const une = i => {
    const s = all[i], n = num(i), suivi = suit(i)
    const about = s.one ? 'Histoire complète' : S.busy.has(i) || !n ? attente(i) : plural(n, 'tome')
    return vignette({
      i, n: '', href: lien(i), titre: esc(s.name), sous: [about, s.hint && esc(s.hint)].filter(Boolean).join('<br>'),
      tags: !s.one && rempli(i) ? tag(`${D.own[i].has.length} dans ta collection`, 'ok') : '',
      bouton: s.one ? rond(i, 1) : rempli(i) ? '' : btn(suivi ? 'unfollow' : 'follow', i, `<span>${icone(COEUR)}</span>`, `class="rond coeur" aria-pressed="${suivi}" aria-label="Suivre ${esc(s.name)}"`)
    })
  }
  rendre('cat', (l.length ? `<div class="grille">${l.slice(0, S.shown).map(une).join('')}</div>` : '') + (l.length > S.shown ? btn('more', '', 'Afficher plus', 'class="more"') : ''))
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

/* Une série où des tomes sont cochés : ne plus la suivre les décocherait, ce bouton-là reste donc à l'écart. */
const rempli = i => !!D.own[i]?.has.length

function ficheSerie(i) {
  const s = D.series[i], v = vols(i), mine = suit(i), index = possedes(), got = v.filter(x => has(i, x.n)).length
  const about = !s.vols ? 'Chargement des tomes…' : !s.synced ? attente(i) : `Catalogue du ${esc(fr(s.synced, { day: 'numeric', month: 'long' }))}`
  const tout = v.length && got === v.length
  const act = (rempli(i) ? '' : mine ? btn('unfollow', i, icone(COEUR) + (s.one ? 'Envie' : 'Suivie'), 'class="suivre" aria-pressed="true"') : btn('follow', i, icone(COEUR) + (s.one ? 'Envie' : 'Suivre'), 'class="suivre"'))
    + (mine ? btn('all', i, tout && !s.one ? 'Tout décocher' : icone(tout ? OK : PLUS) + (s.one ? "Je l'ai" : "J'ai tout"), s.one ? `class="ajouter" aria-pressed="${!!tout}"` : tout ? 'class="plain"' : 'class="ajouter"') : '')
  const compte = s.one ? 'Histoire complète' : `${plural(v.length, 'tome')}${mine ? ` <small>dont ${got} dans ta collection</small>` : ''}`

  const panneau = x => `<li class="panneau"><div class="haut"><h3>${s.one ? esc(x.t || s.name) : `Tome ${x.n}${x.t ? ` <span>${esc(x.t)}</span>` : ''}`}</h3>${s.one ? '' : `<a class="fermer" href="${lien(i)}" aria-label="Fermer">${icone(CROIX)}</a>`}</div>
    <small>${[esc(x.y || ''), /^ark:[\w/:.-]+$/.test(x.ark || '') ? `<a href="https://catalogue.bnf.fr/${x.ark}">fiche BnF</a>` : +x.gcd ? `<a href="https://www.comics.org/issue/${+x.gcd}/">fiche Grand Comics Database</a>` : '', x.extra ? 'ajouté à la main' : ''].filter(Boolean).join(', ')}</small>
    <div class="acts">${btn('has', i + '|' + x.n, "Je l'ai", `aria-pressed="${has(i, x.n)}"`)}${btn('read', i + '|' + x.n, 'Lu', `aria-pressed="${has(i, x.n, 'read')}"`)}${x.extra ? btn('rmvol', i + '|' + x.n, 'Supprimer', 'class="plain"') : ''}</div>
    ${details(i, x, index)}</li>`
  const tome = x => {
    const ouvert = S.tome === x.n
    return `<li>${vignette({ i, n: x.n, href: ouvert ? lien(i) : lien(i, x.n), texte: x.t || s.name, titre: 'Tome ' + x.n, sous: esc(x.t || ''), tags: neuf(x) ? tag('Nouveau') : !has(i, x.n) && doublon(i, x.n, index) ? tag('Doublon ?', 'mid') : '', bouton: rond(i, x.n), classe: (mine && !has(i, x.n) ? 'non' : '') + (ouvert ? ' ouvert' : '') })}</li>${ouvert ? panneau(x) : ''}`
  }
  return `<div class="fiche"><div class="fond">${couv(i, '')}${couv(i, '')}</div>
    <div class="infos"><h2 class="grand">${esc(s.name)}</h2><p class="acts">${act}</p>
    <dl>${s.hint ? `<div><dd>${esc(s.hint)}</dd><dt>Auteurs ou éditeur</dt></div>` : ''}<div><dd>${s.kind === 'comics' ? 'Comics en VF' : 'BD franco-belge'}</dd><dt>${about}</dt></div></dl></div></div>
    <p class="total">${compte}</p>${mine && !s.one && v.length ? `<span class="bar"><b style="width:${got / v.length * 100}%"></b></span>` : ''}${choixEdition(i)}
    <ul class="grille tomes">${s.one ? v.map(panneau).join('') : v.map(tome).join('')}</ul><h2>Un tome manque dans la liste ?</h2>`
}

function serie() {
  const i = S.cur
  if (!D.series[i]) return
  rendre('one', ficheSerie(i))
  rendre('oneend', (rempli(i) ? btn('unfollow', i, 'Ne plus suivre cette série', 'class="plain"') : '') + (S.db && !S.db.base[i] ? btn('drop', i, 'Retirer du catalogue', 'class="plain"') : ''))
}

const VUES = { etagere, acheter, sorties, catalogue, serie }
export const ECRANS = ['etagere', 'acheter', 'sorties', 'catalogue']

export function draw() {
  const f = document.activeElement, a = f?.dataset?.a, k = f?.dataset?.k, ids = followed()
  if (ready()) {
    let own = 0, all = 0
    for (const i of ids) for (const v of vols(i)) { all++; if (has(i, v.n)) own++ }
    $('sum').innerHTML = ids.length ? `${plural(own, 'tome')} <small>sur ${all}, dans ${plural(ids.length, 'série suivie', 'séries suivies')}</small>` : ''
  }
  $('titre').textContent = TITRES[S.view] || D.series[S.cur]?.name || ''
  $('seg').hidden = !ONGLETS[S.view]
  rendre('seg', (ONGLETS[S.view] || []).map(([k, t]) => btn('seg', k, t, `aria-pressed="${onglet() === k}"`)).join(''))
  VUES[S.view]?.(ids)
  poser()
  // Un bouton remplacé garde le focus du clavier.
  if (a && !f.isConnected) [...document.querySelectorAll(`[data-a="${a}"]`)].find(e => e.dataset.k === k && e.offsetParent)?.focus({ preventScroll: true })
}
