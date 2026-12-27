// Remet d'aplomb les notices de comics récentes : Panini y mêle titre, tome, collection et mention d'édition,
// et la BnF ne les classe pas toujours en bande dessinée.
import '../bnf.js'
const { norm, key } = BNF

const PANINI = /^panini (comics|france)\b|^marvel panini/
const SPECIALISTE = /^(hi ?comics|vestron|bliss|komics initiative)\b/
const COLLECTION = /omnibus|\bdeluxe$|^100 (marvel|star wars|fusion|vertigo|wildstorm)|must have|^marvel$|^marvel (classic|poche|epic|verse|now|next gen|icons|absolute|gold|dark|monster|graphic)|epic collection|^web of heroes|^star wars legendes|^autres comics$|^best of marvel/
const ROMAN = /\broman\b|\bmagazine\b|\bstickers?\b|coloriage|\bart du film\b|world of warcraft|^kids$/

const net = s => String(s ?? '').replace(/\s+/g, ' ').replace(/^[ .:;,/-]+|[ .:;,/-]+$/g, '').trim()

/** Une copie de la notice où l'omnibus est une collection, et le numéro sorti du titre. Les autres notices sont rendues telles quelles. */
export function nettoyer(r) {
  const pub = norm(r.pub[0] || '')
  if (!r.a[0] || !(PANINI.test(pub) || SPECIALISTE.test(pub))) return r
  const n = { ...r, a: [...r.a], h: [...r.h], i: [...r.i], e: [...r.e], col: [...r.col], colv: [...r.colv], ed: [...(r.ed || [])] }
  // La BnF perd parfois le « œ » de Panini : « L'Sil », « sSurs ».
  let a = n.a[0].replace(/(?<=['’])Sil\b/g, 'œil').replace(/\bsSur/g, 'sœur').replace(/\s*-?\s*compte ferm[ée]\s*$/i, '')
  // « Uncanny Avengers T04 : Union imparfaite (Edition collector) »
  a = a.replace(/\s*\(([^)]*(?:[ée]dition|variant|collector|compte ferm)[^)]*)\)/ig, (_, m) => { if (!/^nouvelle/i.test(m) && !/compte/i.test(m)) n.ed.push(m); return '' })
  const m = a.match(/^(.{2,}?),? (?:T|tome |vol\. ?|volume )(\d{1,3})\b(.*)$/i)
  if (m && (!n.h.length || +(n.h[0].match(/\d+/)?.[0] ?? 0) === +m[2])) { a = m[1]; n.h = [m[2]]; if (net(m[3])) n.i.unshift(net(m[3])) }
  if (PANINI.test(pub)) {
    const omni = s => /\bomnibus\b/i.test(s)
    if (omni(a) || [...n.i, ...n.e, ...n.h].some(omni)) {
      const sans = s => net(s.replace(/\b(marvel )?omnibus\b/i, ''))
      n.i = n.i.map(sans).filter(Boolean); n.e = n.e.map(sans).filter(Boolean); n.h = n.h.map(sans).filter(Boolean)
      a = sans(a)
      // « Omnibus, vol. 1 » dans la collection « The new Avengers » : la série est dans la collection.
      if (!a) { const k = n.col.findIndex(c => !COLLECTION.test(norm(c))); if (k >= 0) { a = net(n.col[k]); n.col.splice(k, 1); n.colv.splice(k, 1) } else a = n.a[0] }
      if (!n.col.some(omni)) { n.col.push('Marvel omnibus'); n.colv.push('') }
    }
  }
  n.a[0] = net(a) || r.a[0]
  return n
}

/** Un comics à coup sûr, même si la BnF ne le classe pas. noms : clés des séries de comics déjà connues. */
export function comics(r, noms = new Set()) {
  const pub = norm(r.pub[0] || ''), tout = norm([...r.a, ...r.i, ...r.e, ...r.col].join(' '))
  if (ROMAN.test(tout) || r.col.some(c => ROMAN.test(norm(c)))) return false
  if (SPECIALISTE.test(pub)) return r.names.length > 0
  if (!PANINI.test(pub)) return false
  if (r.col.some(c => COLLECTION.test(norm(c)))) return true
  // Sans collection parlante : un auteur, et un titre ou une collection qui porte le nom d'une série de comics.
  return r.names.length > 0 && [r.a[0], r.a[0].split(/[,:]/)[0], ...r.col].some(x => noms.has(key(x)))
}
