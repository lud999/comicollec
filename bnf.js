/* Recherche des tomes d'une série dans le catalogue général de la BnF (service SRU).
   Le même fichier sert à la page (navigateur) et à la mise à jour de nuit (Node). */
globalThis.BNF = (() => {
  const SRU = 'https://catalogue.bnf.fr/api/SRU'
  const PAGE = 100, MAX = 1500
  const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 }

  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim()

  /* Nom de série comparable : sans article ni « les aventures de ». */
  const key = s => norm(s).replace(/^(les |une )?(nouvelles )?aventures? (de |d )/, '')
    .replace(/^(le|la|les|l|the|un|une) /, '').replace(/ and /g, ' et ')

  const text = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

  function number(s) {
    const found = norm(s).match(/\d+/g) || []
    if (found.length) return found.length === 1 ? +found[0] : null
    return ROMAN[norm(s).split(' ').pop()] ?? null
  }

  function parse(xml) {
    return xml.split(/<srw:record>/).slice(1).map(part => {
      const fields = [...part.matchAll(/<mxc:datafield tag="(\d+)"[^>]*>([\s\S]*?)<\/mxc:datafield>/g)].map(f =>
        [f[1], [...f[2].matchAll(/<mxc:subfield code="(.)"[^>]*>([\s\S]*?)<\/mxc:subfield>/g)].map(x => [x[1], text(x[2])])])
      const get = (tags, code) => fields.filter(f => tags.includes(f[0])).flatMap(f => f[1].filter(x => x[0] === code).map(x => x[1]))
      // Le numéro d'une collection reste avec sa collection : « Spirou » puis « J'ai lu, 245 » n'est pas un tome 245 de Spirou.
      const pairs = (tag, code) => fields.filter(f => f[0] === tag).flatMap(f => f[1].filter(x => x[0] === code).map(x => [x[1], f[1].find(y => y[0] === 'v')?.[1] || '']))
      const col = pairs('225', 'a'), st = pairs('461', 't')
      const isbn = get(['010', '073'], 'a').map(x => x.toUpperCase().replace(/[^0-9X]/g, '')).sort((a, b) => (b.length === 13) - (a.length === 13))
      const year = get(['210', '214'], 'd').join(' ').match(/(19|20)\d\d/)?.[0] ?? get(['100'], 'a')[0]?.match(/^\d{8}.((19|20)\d\d)/)?.[1]
      return {
        ark: part.match(/<mxc:record[^>]* id="([^"]+)"/)?.[1] || '',
        type: part.match(/<mxc:leader>\s*(\w+)/)?.[1] || '',
        lang: get(['101'], 'a'), a: get(['200'], 'a'), h: get(['200'], 'h'), i: get(['200'], 'i'), e: get(['200'], 'e'), ed: get(['205'], 'a'),
        col: col.map(x => x[0]), colv: col.map(x => x[1]), st: st.map(x => x[0]), sv: st.map(x => x[1]),
        isbn, year: year ? +year : null,
        orig: get(['101'], 'c'), genre: get(['608'], 'a'), rang: [...get(['686'], 'a'), ...get(['676'], 'a')],
        pub: get(['210', '214'], 'c'), resp: get(['200'], 'f'), names: get(['700', '701', '702'], 'a'),
        who: [...get(['210', '214'], 'c'), ...get(['200'], 'f'), ...get(['200'], 'g'), ...get(['700', '701', '702'], 'a')],
        created: part.match(/name="CreationDate">(\d+)/)?.[1] || ''
      }
    })
  }

  /* Une seule fiche illisible fait échouer toute sa page (« erreur de traitement ») : on relit alors par dix, puis une à une. */
  async function page(query, start, count = PAGE) {
    const url = SRU + '?' + new URLSearchParams({ version: '1.2', operation: 'searchRetrieve', recordSchema: 'unimarcXchange', maximumRecords: count, startRecord: start, query })
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(45000) })
        const xml = await r.text(), total = xml.match(/<srw:numberOfRecords>(\d+)/)
        if (r.ok && total && !xml.includes('<sd:message>')) return { total: +total[1], list: parse(xml) }
        if (/<sd:message>erreur de traitement/i.test(xml)) {
          if (count === 1) return { total: 0, list: [] }
          const out = { total: 0, list: [] }, size = count / 10
          for (let k = 0; k < 10; k++) { const part = await page(query, start + k * size, size); out.total ||= part.total; out.list.push(...part.list) }
          return out
        }
      } catch { /* on réessaie */ }
      await new Promise(ok => setTimeout(ok, 2000 * attempt))
    }
    throw new Error("La BnF n'a pas répondu")
  }

  async function records(query) {
    const first = await page(query, 1), out = first.list
    for (let start = PAGE + 1; start <= Math.min(first.total, MAX); start += PAGE) out.push(...(await page(query, start)).list)
    return out
  }

  /* Le tome décrit par une notice, ou null si elle n'est pas un tome de la série. */
  function volume(r, names, hint) {
    if (!r.lang.includes('fre') || !r.isbn[0] || r.type[1] !== 'a') return null
    if (hint && !hint.split(' ').every(w => norm(r.who.join(' ')).includes(w))) return null
    if (/integrale|coffret|tomes? \d+ (a|et) /.test(norm([...r.a, ...r.h, ...r.i, ...r.e, ...r.colv, ...r.col.filter(c => /les int[ée]grales dupuis/i.test(c))].join(' ')))) return null
    if (/^(j ai lu( bd)?|bibliomango)$/m.test(r.col.map(norm).join('\n'))) return null
    const own = !!r.a[0] && names.has(key(r.a[0]))
    let n = own && r.h[0] ? number(r.h[0]) : null
    if (n === null) { const k = r.st.findIndex((t, i) => r.sv[i] && names.has(key(t))); if (k >= 0) n = number(r.sv[k]) }
    if (n === null) { const k = r.col.findIndex((c, i) => r.colv[i] && names.has(key(c))); if (k >= 0) n = number(r.colv[k]) }
    if (!n || n > 400) return null
    const title = own ? r.i[0] || r.e[0] || '' : r.a[0]
    return { n, t: title.replace(/^[ .]+|[ .]+$/g, ''), isbn: r.isbn[0], y: r.year, c: r.created, ark: r.ark }
  }

  /* Tous les tomes trouvés pour { name, hint, alias }, triés par numéro.
     L'édition la plus ancienne donne la date ; une fiche avec titre complète une fiche sans titre. */
  async function collect(serie) {
    const all = [serie.name, ...(serie.alias || [])], names = new Set(all.map(key)), hint = norm(serie.hint)
    const q = s => String(s).replace(/["\\]/g, ' '), queries = []
    for (const x of all) {
      if (!hint) { queries.push(`bib.title all "${q(x)}"`); continue }
      const who = `(bib.author all "${q(serie.hint)}" or bib.publisher all "${q(serie.hint)}")`
      queries.push(`bib.title all "${q(x)}" and ${who}`, `bib.anywhere all "${q(x)}" and ${who}`)
    }
    const found = new Map()
    for (const list of await Promise.all(queries.map(records))) for (const r of list) {
      const v = volume(r, names, hint), old = v && found.get(v.n)
      if (!v) continue
      if (!old || (v.c || '9') < (old.c || '9')) found.set(v.n, { ...v, t: v.t || old?.t || '' })
      else if (!old.t) old.t = v.t
    }
    return [...found.values()].sort((a, b) => a.n - b.n)
  }

  /* Ajoute les tomes trouvés sans jamais en effacer. */
  function merge(old = [], found, today) {
    const m = new Map(old.map(v => [v.n, v]))
    for (const v of found) m.set(v.n, { ...v, t: v.t || m.get(v.n)?.t || '', seen: m.get(v.n)?.seen || today })
    return [...m.values()].sort((a, b) => a.n - b.n)
  }

  /* Paquet de tomes (00 à ff) où ranger une série. */
  const pack = id => { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return ((h ^ h >>> 13) & 255).toString(16).padStart(2, '0') }

  return { pack, collect, merge, norm, number, key, volume, records }
})()
