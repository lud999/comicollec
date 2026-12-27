import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { CONFIG } from '../app/config.js'

const root = new URL('../', import.meta.url), lire = f => readFile(new URL(f, root), 'utf8')
const page = await lire('index.html')

/* Tous les fichiers dont la page a besoin, en suivant les « import » et les url() du style. */
async function besoins() {
  const seen = new Set(), todo = [...page.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^":]+)"/g)].map(m => m[1])
  while (todo.length) {
    const f = todo.pop()
    if (seen.has(f)) continue
    seen.add(f)
    if (!/\.(js|css)$/.test(f)) continue
    const code = await lire(f), links = f.endsWith('.js') ? /^(?:import|export)\b[^'\n]*'(\.[^']+)'/gm : /url\(([^)]+)\)/g
    for (const [, x] of code.matchAll(links)) todo.push(new URL(x, new URL(f, 'http://x/')).pathname.slice(1))
  }
  return [...seen]
}

test('le code se lit sans erreur', async () => {
  for (const f of [...await besoins(), 'sw.js'].filter(f => f.endsWith('.js'))) execFileSync(process.execPath, ['--check', new URL(f, root).pathname])
})

test('chaque fichier de la page existe, est mis en ligne et gardé hors ligne', async () => {
  const copie = (await lire('.github/workflows/maj.yml')).match(/cp -r (.*) site\//)[1].split(' ')
  const garde = [...(await lire('sw.js')).match(/FICHIERS = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1])
  assert.ok(copie.includes('sw.js'))
  for (const f of new Set([...await besoins(), ...garde.filter(f => f !== './')])) {
    await access(new URL(f, root))
    assert.ok(copie.includes(f) || copie.includes(f.split('/')[0]), f + ' manque dans maj.yml')
    assert.ok(garde.includes(f), f + ' manque dans sw.js')
  }
})

test('chaque identifiant utilisé par le code existe dans la page', async () => {
  for (const f of (await besoins()).filter(f => f.startsWith('app/') && f.endsWith('.js'))) {
    for (const [, id] of (await lire(f)).matchAll(/\$\('([^']+)'\)/g)) assert.ok(page.includes(`id="${id}"`) || id === 'v-', `${f} : ${id}`)
  }
})

test('aucune clé secrète dans la configuration', () => assert.match(CONFIG.key, /^(sb_publishable_\S+)?$/))
