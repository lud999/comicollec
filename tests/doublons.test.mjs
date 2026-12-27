import test from 'node:test'
import assert from 'node:assert/strict'
import { chapitres, comparer, indexer, meme, resume } from '../app/doublons.js'

const court = t => resume(chapitres(t))

test('un contenu se lit comme il est écrit dans les albums', () => {
  assert.equal(chapitres('Batman (2011) #1-7').length, 7)
  assert.equal(court('Contient les épisodes US Batman (2011) #1-7, Annual #1 ; Detective Comics #27'), 'Batman (2011) #1-7 ; Batman Annual (2011) #1 ; Detective Comics #27')
  assert.equal(court('Batman vol. 2 n° 1 à 7'), 'Batman vol. 2 #1-7')
  assert.equal(court('Amazing Spider-Man 1-5, 8 et 10'), 'Amazing Spider-Man #1-5, #8, #10')
  assert.equal(court('Batman & Robin #1-3 & Nightwing #4'), 'Batman & Robin #1-3 ; Nightwing #4')
  assert.equal(court('52 #1-3'), '52 #1-3')
  assert.equal(court('X-Men 2099 #1'), 'X-Men 2099 #1')
  assert.equal(court('Batman: The Killing Joke'), 'Batman: The Killing Joke')
  assert.equal(court('Batman #1.MU'), 'Batman #1.MU')
  assert.deepEqual(chapitres(''), [])
})

test('une plage à l’envers ou démesurée ne remplit pas la liste', () => {
  assert.equal(chapitres('Batman #7-1').length, 2)
  assert.equal(chapitres('Batman #1-9999').length, 2)
})

test('la même série se reconnaît, deux séries du même nom se distinguent', () => {
  const un = t => chapitres(t)[0]
  assert.equal(meme(un('The Avengers (2012) #1'), un('Avengers (2012) #1')), true)
  assert.equal(meme(un('Batman (2011) #1'), un('Batman (2016) #1')), false)
  assert.equal(meme(un('Batman vol. 2 #1'), un('Batman (2011) #1')), 'peut-être')
  assert.equal(meme(un('Batman #1'), un('Batman (2011) #1')), 'peut-être')
  assert.equal(meme(un('Batman #1'), un('Batman #2')), false)
  assert.equal(meme(un('Aquaman #1'), un('Aquaman #1')), 'peut-être')
  assert.equal(meme(un('Aquaman (New 52) #1'), un('Aquaman (Rebirth) #1')), false)
  assert.equal(meme(un('Aquaman (New 52) #1'), un('Aquaman (2011) #1')), 'peut-être')
})

test('les chapitres déjà possédés sont comptés une seule fois, sans l’album lui-même', () => {
  const index = indexer([{ id: 'a|1', texte: 'Batman (2011) #1-7' }, { id: 'b|1', texte: 'Batman (2011) #5-8' }, { id: 'c|1', texte: 'Batman (2011) #5' }])
  const r = comparer('b|1', 'Batman (2011) #5-8', index)
  assert.equal(r.total, 4)
  assert.equal(r.vus, 3)
  assert.equal(r.sur, 3)
  assert.deepEqual(r.albums.map(a => [a.id, resume(a.liste)]), [['a|1', 'Batman (2011) #5-7'], ['c|1', 'Batman (2011) #5']])
})
