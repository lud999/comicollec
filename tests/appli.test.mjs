import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const lire = f => readFile(new URL('../' + f, import.meta.url), 'utf8')
const page = await lire('index.html')

test('le code de la page se lit sans erreur', () => {
  for (const [, code] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(code))
})

test('chaque fichier demandé par la page est mis en ligne', async () => {
  const copie = (await lire('.github/workflows/maj.yml')).match(/cp -r (.*) site\//)[1].split(' ')
  for (const [, f] of page.matchAll(/<script src="([^"]+)"/g)) assert.ok(copie.includes(f), f + ' manque dans maj.yml')
})

test('aucune clé secrète dans la configuration', async () => {
  const c = await lire('config.js'), key = c.match(/key: '([^']*)'/)[1]
  assert.match(key, /^(sb_publishable_\S+)?$/)
})
