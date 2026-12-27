/* Lien entre l'écran et le compte en ligne : quand synchroniser, et quoi afficher. */
import { $, say } from './base.js'
import { creer, Refus } from './compte.js'
import { CONFIG } from './config.js'
import { S, load, openStore } from './etat.js'
import { draw } from './vues.js'

const compte = creer({ ...CONFIG, store: localStorage, lock: f => navigator.locks ? navigator.locks.request('mesbd', f) : f() })
let attente, encours = null, encore = false

function etat(t) {
  const s = compte.session()
  $('fcon').hidden = !!s
  $('con').hidden = !s
  $('etat').textContent = t || (s ? 'Connecté avec ' + s.email + '.' : 'Connecte-toi pour retrouver la même collection sur tous tes appareils.')
}

/* Après un changement, on attend un peu pour regrouper les clics suivants. */
export function bientot() {
  if (!compte.actif || !compte.session()) return
  clearTimeout(attente)
  attente = setTimeout(synchro, 1500)
}

export function synchro() {
  if (!compte.actif || !S.db || !compte.session()) return
  if (encours) { encore = true; return encours }
  clearTimeout(attente)
  etat('Synchronisation…')
  return encours = (async () => {
    try {
      const r = await compte.synchroniser()
      if (r.changed) {
        await openStore(S.db.base, S.db.date)
        if (S.cur) await load(S.cur)
        draw()
      }
      if (r.again) encore = true
      etat('Collection synchronisée à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '.')
    } catch (e) {
      const refus = e instanceof Refus
      etat(refus ? e.message : 'Pas encore synchronisée : ' + (e instanceof TypeError || e.name === 'TimeoutError' ? 'pas de connexion.' : e.message) + ' Tes changements restent sur cet appareil.')
      if (refus) say(e.message)
    }
    encours = null
    if (encore) { encore = false; bientot() }
  })()
}

export function brancher() {
  $('compte').hidden = !compte.actif
  etat()
  S.apres = bientot
  $('fcon').onsubmit = async e => {
    e.preventDefault()
    $('cb').disabled = true
    etat('Connexion…')
    try {
      await compte.connecter($('cm').value.trim(), $('cp').value)
      e.target.reset()
      etat()
      synchro()
    } catch (x) { etat(x instanceof TypeError ? 'Pas de connexion. Réessaie plus tard.' : x.message) }
    $('cb').disabled = false
  }
  $('syn').onclick = synchro
  $('dec').onclick = () => { compte.deconnecter(); etat(); say('Déconnecté. Ta collection reste sur cet appareil.') }
  addEventListener('online', synchro)
  document.addEventListener('visibilitychange', synchro)
}
