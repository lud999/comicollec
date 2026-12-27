/* Compte en ligne (Supabase) : connexion et synchronisation de la collection entre appareils.
   L'appareil garde toujours sa copie complète ; sans réseau, tout continue et la synchronisation attend. */
globalThis.COMPTE = (() => {
  const C = globalThis.COLLECTION
  class Refus extends Error {} // la connexion n'est plus valable : il faut se reconnecter

  function creer({ url, key, store, fetch = globalThis.fetch.bind(globalThis), lock = f => f(), now = Date.now }) {
    url = String(url || '').replace(/\/+$/, '')
    const json = k => { try { return JSON.parse(store.getItem(k)) } catch { return null } }
    const session = () => json('mesbd.session')
    const keep = s => store.setItem('mesbd.session', JSON.stringify({ access: s.access_token, refresh: s.refresh_token, until: now() + s.expires_in * 1000, user: s.user.id, email: s.user.email }))

    async function call(path, { method = 'GET', body, token, headers } = {}) {
      const r = await fetch(url + path, {
        method, cache: 'no-store', signal: AbortSignal.timeout(20000), body: body && JSON.stringify(body),
        headers: { apikey: key, 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }), ...headers }
      })
      return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) }
    }

    async function connecter(email, password) {
      const r = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })
      if (r.status === 400) throw new Refus('Adresse ou mot de passe incorrect.')
      if (!r.ok) throw new Error('Le compte en ligne ne répond pas. Réessaie plus tard.')
      keep(r.data)
    }
    function deconnecter() {
      const s = session()
      store.removeItem('mesbd.session')
      if (s) call('/auth/v1/logout?scope=local', { method: 'POST', token: s.access }).catch(() => {})
    }

    async function jeton(force) {
      const s = session()
      if (!s) throw new Refus('Tu n’es pas connecté.')
      if (!force && s.until - now() > 60000) return s
      const r = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh } })
      if ([400, 401, 403].includes(r.status)) { store.removeItem('mesbd.session'); throw new Refus('Ta connexion a expiré. Reconnecte-toi.') }
      if (!r.ok) throw new Error('Le compte en ligne ne répond pas.')
      // Déconnexion demandée pendant l'attente : elle l'emporte.
      if (session()?.refresh !== s.refresh) throw new Refus('Tu n’es pas connecté.')
      keep(r.data)
      return session()
    }

    const local = () => { const d = {}; for (const p of C.PARTS) if (!(d[p] = C.readPart(store, p))) throw new Error('Enregistrement abîmé sur cet appareil.'); return d }

    async function passe() {
      let s = await jeton()
      const table = async (query, options) => {
        let r = await call('/rest/v1/collections' + query, { ...options, token: s.access })
        if (r.status === 401) { s = await jeton(true); r = await call('/rest/v1/collections' + query, { ...options, token: s.access }) }
        return r
      }
      for (let essai = 0; essai < 4; essai++) {
        const got = await table('?select=version,data')
        if (!got.ok || !Array.isArray(got.data)) throw new Error('La collection en ligne ne répond pas.')
        const row = got.data[0]
        if (row && !C.valid(row.data)) throw new Error('La collection en ligne est illisible.')
        const before = local(), known = json('mesbd.commun')
        let base = row && known?.user === s.user && C.valid(known.data) ? known.data : C.empty()
        // Un appareil soudain vide est un appareil effacé, pas une collection à supprimer.
        if (C.isEmpty(before) && Object.keys(base.own).length > 3) base = C.empty()
        const merged = row ? C.merge(base, before, row.data) : before

        if (!row || !C.same(merged, row.data)) {
          const headers = { Prefer: 'return=representation' }
          const put = row
            ? await table('?version=eq.' + row.version, { method: 'PATCH', headers, body: { data: merged, version: row.version + 1, updated_at: new Date(now()).toISOString() } })
            : await table('', { method: 'POST', headers, body: { data: merged } })
          if (put.status === 409 || (put.ok && !put.data?.length)) continue // un autre appareil vient d'écrire
          if (!put.ok) throw new Error('La collection en ligne n’a pas pu être mise à jour.')
        }
        // Des tomes ont pu être cochés pendant l'échange : ils sont repris par-dessus.
        const present = local(), final = C.merge(before, present, merged), changed = !C.same(final, present)
        if (changed) C.write(store, final)
        store.setItem('mesbd.commun', JSON.stringify({ user: s.user, data: merged }))
        return { changed, again: !C.same(final, merged) }
      }
      throw new Error('Trop de changements en même temps. Nouvel essai bientôt.')
    }

    return { actif: !!(url && key), session, connecter, deconnecter, synchroniser: () => lock(passe) }
  }

  return { creer, Refus }
})()
