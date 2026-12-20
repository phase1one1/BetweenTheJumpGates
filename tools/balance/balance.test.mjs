// Smoke test for the balance harness: one quick duel (real ships, real combat model) must produce every metric field the report relies on.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runDuel} from './lib/duel.mjs';
import {buildJobs} from './run.mjs';
import {summarize} from './lib/stats.mjs';

const FIELDS=['won','cause','seconds','hullLeft','shieldLeft','totalLeft','minHull','minTotal','nearDeath','firstContact','fightSeconds','kills','ttkMean','ttk',
  'dealtTotal','takenTotal','dealtByWeapon','dealtByEnemy','takenByWeapon','takenByEnemy','fired','hitByWeapon','shotsFired','shotsHit','hitRate',
  'ammoCarried','ammoSpent','ammoDry','wardHullLost','wardLostEnemy','wardLostFriendly','wardsDestroyed','friendlyHits'];

test('one quick duel has every metric field',()=>{
  const run=runDuel({ship:'aurora-standard',enemy:'frazi',limit:60,kind:'average'},1);
  for(const field of FIELDS)assert.ok(field in run,'missing field '+field);
  assert.equal(typeof run.won,'boolean');
  assert.ok(run.seconds>0&&run.seconds<=60);
  assert.ok(run.shotsFired>0,'the pilot fired');
  assert.ok(run.minHull>=0&&run.minHull<=1);
});

test('the duel matrix covers every ship against every ladder hull',()=>{
  const jobs=buildJobs('duels',{seeds:1}),keys=new Set(jobs.map(job=>job.row.key));
  assert.ok(keys.size>=300,'rows '+keys.size);// three skills
  assert.ok(keys.has('meridian-courier vs starfury [average]'));
  assert.ok(keys.has('meridian-courier vs starfury [novice]')&&keys.has('meridian-courier vs starfury [skilled]'));
  assert.equal(buildJobs('duels',{quick:true}).filter(job=>job.row.key==='meridian-courier vs starfury [average]').length,20,'n is 20 per row, also with --quick');
});

test('summarize gives mean median p10 p90 and n',()=>{
  const s=summarize([1,2,3,4,5,null,NaN]);
  assert.equal(s.n,5);assert.equal(s.mean,3);assert.equal(s.median,3);assert.equal(s.p10,1.4);assert.equal(s.p90,4.6);
});
