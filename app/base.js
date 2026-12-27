/* Petits outils communs aux écrans. */
import '../bnf.js'

export const $ = id => document.getElementById(id)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')
export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const plural = (n, a, b = a + 's') => n + ' ' + (n > 1 ? b : a)

const pad = n => String(n).padStart(2, '0')
export const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
export const today = () => iso(new Date())
export const day = s => new Date(s + 'T12:00')
export const fr = (s, options) => day(s).toLocaleDateString('fr-FR', options)

const COULEURS = ['#d3221a', '#0b63c5', '#0c7a5b', '#b3410c', '#6a35b0', '#a81559', '#17627a', '#8a5a00', '#33415f']
export const color = s => COULEURS[[...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % COULEURS.length]

export function warn(t) { $('warn').textContent = t; $('warn').hidden = !t }

let timer
export function say(t, undo) {
  const b = $('toast')
  b.hidden = false
  b.firstChild.textContent = t
  b.lastChild.hidden = !undo
  b.lastChild.onclick = () => { b.hidden = true; undo() }
  clearTimeout(timer)
  timer = setTimeout(() => { b.hidden = true }, 6000)
}
