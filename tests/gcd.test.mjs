import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { lireGcd } from '../outils/gcd.mjs'

test('les reprises d’un album français donnent ses chapitres américains', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gcd-')), f = join(dir, 'x.db'), db = new DatabaseSync(f)
  db.exec(`create table stddata_country(id, code); insert into stddata_country values (1,'us'),(2,'fr');
    create table gcd_series(id, name, year_began, country_id); insert into gcd_series values (1,'Batman',2011,1),(2,'Batman',2012,2);
    create table gcd_issue(id, number, series_id, valid_isbn, sort_code, deleted);
    insert into gcd_issue values (10,'1',1,'',1,0),(11,'2',1,'',2,0),(12,'3',1,'',3,0),(20,'1',2,'9782365770415',1,0);
    create table gcd_story_type(id, name); insert into gcd_story_type values (6,'cover'),(19,'comic story');
    create table gcd_story(id, issue_id, type_id); insert into gcd_story values (100,10,19),(101,11,19),(102,12,6),(200,20,19),(201,20,6);
    create table gcd_reprint(id, origin_id, target_id, origin_issue_id, target_issue_id);
    insert into gcd_reprint values (1,100,200,10,20),(2,101,200,11,20),(3,102,201,12,20);`)
  db.close()
  assert.deepEqual(lireGcd(f), [{ isbn: '9782365770415', texte: 'Batman (2011) #1-2' }])
  await rm(dir, { recursive: true })
})
