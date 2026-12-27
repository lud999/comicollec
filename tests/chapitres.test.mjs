import test from 'node:test'
import assert from 'node:assert/strict'
import { fusionner, lirePage } from '../outils/chapitres.mjs'

test('une liste : la série de la page prend le volume de son titre de partie', () => {
  const code = `'''Série 3 : The New 52'''
* 2. ''La République de demain (Night of the Owls).'' Contient ''Nightwing'' {{n°|8}}''-''12 ''+'' {{n°|0}}, 2013{{ISBN|978-2-3657-7270-9|4=|7=}}
* 3. ''Hécatombe''. Contient ''Nightwing'' {{n°|13}}''-''18 ''+ Batman 2'' {{n°|17}}, 2013{{ISBN|978-2-3657-7361-4|4=|7=}}`
  assert.deepEqual(lirePage('Nightwing (DC Comics)', code), [
    { isbn: '9782365772709', texte: 'Nightwing vol. 3 #8-12, #0' },
    { isbn: '9782365773614', texte: 'Nightwing vol. 3 #13-18 ; Batman vol. 2 #17' }])
})

test('un tableau : le contenu vient de sa colonne', () => {
  const code = `{| class="wikitable"
! style="width:25%;" |Titre
! style="width:25%;" |Episodes V.O. contenus
! style="width:25%;" |Date de publication
! style="width:25%;" |ISBN
|-
|''She-Hulk'' : ''La fille Gamma''.
|''She-Hulk'' vol. 1 n<sup>os</sup> 1-12,
''She-Hulk'' vol. 2 n<sup>os</sup> 1-5.
|10 août 2022
|979-10-391-0530-9
|}`
  assert.deepEqual(lirePage('Miss Hulk', code), [{ isbn: '9791039105309', texte: 'She-Hulk vol. 1 #1-12 ; She-Hulk vol. 2 #1-5' }])
})

test('un ISBN faux ou une phrase sans numéro ne donnent rien', () => {
  assert.deepEqual(lirePage('X', "* Contient ''X'' {{n°|1}} {{ISBN|978-2-3657-7270-8}}"), [])
  assert.deepEqual(lirePage('X', "* Contient toute la saga {{ISBN|978-2-3657-7270-9}}"), [])
})

test('deux sources se complètent, et l’année passe devant', () => {
  assert.equal(fusionner('Aquaman #1-4 ; Swamp Thing #32', 'Aquaman (2011) #1-3'), 'Aquaman (2011) #1-3 ; Aquaman #4 ; Swamp Thing #32')
  assert.equal(fusionner('Batman #489-497', '100 Bullets (1999) #84-88'), null)
})
