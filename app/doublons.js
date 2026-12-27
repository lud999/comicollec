/* Chapitres contenus dans les albums de comics, et recherche de ceux qu'on possède déjà dans un autre album.
   Un contenu s'écrit comme au dos des albums : « Batman (2011) #1-7, Annual #1 ; Detective Comics #27 ».
   Le même fichier sert à la page et aux tests (Node). */
const simple = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '')

/* Époques de DC : chacune recommence ses séries au numéro 1. */
const EPOQUE = /\(\s*(New 52|Rebirth|Infinite Frontier)\s*\)/

/* « Batman (2011) » ou « Batman vol. 2 » : le nom d'un côté, l'année ou le volume de l'autre. */
function serie(texte) {
  let nom = texte.trim(), an = '', vol = ''
  nom = nom.replace(/\(?\s*\b(?:vol(?:ume)?\b\.?|v)\s*(\d{1,2})\b\s*\)?/i, (_, v) => { vol = String(+v); return ' ' })
  nom = nom.replace(/\(\s*((?:19|20)\d\d)(?:\s*[-–]\s*(?:(?:19|20)\d\d)?)?\s*\)/, (_, a) => { an = a; return ' ' })
  nom = nom.replace(EPOQUE, (_, e) => { an = e; return ' ' })
  nom = nom.replace(/\s+/g, ' ').replace(/^[\s,:;.+&-]+|[\s,:;.+&(-]+$/g, '').trim()
  return { nom, cle: simple(nom), an, vol }
}

const DEBUT = /^\s*(?:(?:cet album |ce tome |ce volume )?(?:contient|contenu|reprend|r[ée]unit)\b\s*(?:vo\b)?\s*:?\s*)?(?:(?:les |des )?(?:[ée]pisodes|num[ée]ros|chapitres)\s*(?:us|vo|am[ée]ricains)?\s*(?:de |d'|:)?\s*)?/i
const NUMERO = /^(.*?)(?:#|\bn[°ºo]s?\s*|\s)\s*(\d{1,4}(?:\.\w{1,3})?)(?:\s*(?:-|–|—|à|to\b)\s*#?(\d{1,4}))?(?=\s*(?:$|[;,/+&]|\bet\b|\band\b))/i
const SUITE = /^\s*(?:[,/+&]|\bet\b|\band\b)?\s*/i
const LONGUEUR = 300

/* La liste des chapitres d'un texte : { nom, cle, an, vol, n }. n vaut '' pour un récit sans numéro. */
export function chapitres(texte) {
  const out = []
  for (const morceau of String(texte ?? '').replace(DEBUT, '').split(/[;\n]/)) {
    let reste = morceau.trim(), base = null
    while (reste) {
      // Un numéro qui suit directement une virgule continue la série d'avant.
      const seul = reste.match(/^#?\s*(\d{1,4}(?:\.\w{1,3})?)(?:\s*(?:-|–|—|à|to\b)\s*#?(\d{1,4}))?(?=\s*(?:$|[,/+&]|\bet\b|\band\b))/i)
      const m = seul && base ? [seul[0], '', seul[1], seul[2]] : reste.match(NUMERO)
      if (!m) {
        const s = serie(reste)
        if (s.cle) out.push({ ...s, n: '' })
        break
      }
      let s = serie(m[1])
      // « Annual #1 » seul se rapporte à la série citée juste avant.
      if (!s.cle) s = base
      else if (base && /^(annual|special)$/.test(s.cle)) s = { nom: base.nom + ' ' + s.nom, cle: base.cle + ' ' + s.cle, an: s.an || base.an, vol: s.vol || base.vol }
      else base = s
      if (s) {
        const de = m[2], a = m[3] === undefined ? null : +m[3]
        if (a === null || a < +de || a - de > LONGUEUR) { out.push({ ...s, n: de.replace(/^0+(?=\d)/, '') }); if (a !== null) out.push({ ...s, n: String(a) }) }
        else for (let n = Math.trunc(+de); n <= a; n++) out.push({ ...s, n: String(n) })
      }
      reste = reste.slice(m[0].length).replace(SUITE, '')
    }
  }
  return out
}

/* true : le même chapitre ; 'peut-être' : rien ne dit de quel volume de la série il s'agit ; false : un autre.
   Beaucoup de séries américaines recommencent au numéro 1 : deux « Aquaman #1 » ne sont pas forcément le même. */
export function meme(a, b) {
  if (a.cle !== b.cle || a.n !== b.n) return false
  if (a.an && b.an) return a.an === b.an || (/\D/.test(a.an) !== /\D/.test(b.an) && 'peut-être')
  if (a.vol && b.vol) return a.vol === b.vol
  return 'peut-être'
}

/* Les chapitres de tous les albums possédés, rangés pour une recherche rapide. albums : [{ id, texte }] */
export function indexer(albums) {
  const index = new Map()
  for (const { id, texte } of albums) for (const c of chapitres(texte)) {
    const k = c.cle + '|' + c.n
    if (!index.has(k)) index.set(k, [])
    index.get(k).push({ ...c, id })
  }
  return index
}

/* Ce qu'un album partage avec les autres : { total, vus, sur, albums: [{ id, sur, liste }] }.
   vus : chapitres présents ailleurs ; sur : ceux dont on est certain. */
export function comparer(id, texte, index) {
  const liste = chapitres(texte), autres = new Map()
  let vus = 0, sur = 0
  for (const c of liste) {
    let etat = false
    for (const x of index.get(c.cle + '|' + c.n) || []) {
      const m = x.id !== id && meme(c, x)
      if (!m) continue
      if (etat !== true) etat = m
      const a = autres.get(x.id) || { id: x.id, sur: true, liste: [] }
      if (m !== true) a.sur = false
      if (!a.liste.includes(c)) a.liste.push(c)
      autres.set(x.id, a)
    }
    if (etat) vus++
    if (etat === true) sur++
  }
  return { total: liste.length, vus, sur, albums: [...autres.values()].sort((a, b) => b.liste.length - a.liste.length) }
}

/* Écrit une liste de chapitres en court : « Batman (2011) #1-7, #9 ; Detective Comics #27 ». */
export function resume(liste) {
  const groupes = new Map()
  for (const c of liste) {
    const k = c.nom + (c.an ? ` (${c.an})` : c.vol ? ` vol. ${c.vol}` : '')
    if (!groupes.has(k)) groupes.set(k, [])
    groupes.get(k).push(c.n)
  }
  return [...groupes].map(([nom, ns]) => {
    const suites = []
    for (const n of ns.filter(Boolean)) {
      const s = suites.at(-1)
      if (s && /^\d+$/.test(n) && +n === +s[1] + 1) s[1] = n; else suites.push([n, n])
    }
    return suites.length ? nom + ' ' + suites.map(([a, b]) => '#' + a + (a === b ? '' : '-' + b)).join(', ') : nom
  }).join(' ; ')
}
