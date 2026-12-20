// Tests of the lethality report (tools/balance/lethality.mjs, lib/lethality.mjs) and of the duel arena it and the calibrator fly in.
import test from 'node:test';
import assert from 'node:assert/strict';
import {decompose,duelLine,missingFields} from './lib/lethality.mjs';
import {parseArgs,modelDuels} from './lethality.mjs';
import {ARENA,runDuel} from './lib/duel.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {worldBodies} from '../../packages/sim/planet-flight.mjs';
import {SYSTEM_RADIUS} from '../../packages/sim/outer-asteroids.mjs';
import {weapons} from '../../packages/sim/flight-content.mjs';

const PULSE='pulseHead_u_m989_fr80_cc160_rg215_ps210_fl195Weapon',RAIL='railgun_u_m1045_ct110_fr240_ps250_rk310Weapon';
const line=(seconds,kills,weapons,extra={})=>({kind:'combat',seconds,kills,died:false,weapons,locks:{attempts:0,completions:0},reactor:{weapons:.4},...extra});

test('decompose: per-class trigger rate, hit rate, damage per hit and dps over the seconds of the fights that used the class',()=>{
  const d=decompose([
    line(10,1,{[PULSE]:{fired:10,hit:4,damage:40,unit:'shot'},[RAIL]:{fired:1,hit:1,damage:100,unit:'shot'}}),
    line(30,0,{[PULSE]:{fired:30,hit:6,damage:60,unit:'shot'}}),
    line(20,1,{})
  ]);
  assert.equal(d.fights,3);assert.equal(d.kills,2);assert.equal(d.oneKillN,2);assert.equal(d.oneKillMedianSeconds,15);assert.equal(d.medianSeconds,20);
  assert.equal(d.classes.pulse.fired,40);assert.equal(d.classes.pulse.firedPerSecond,1);assert.equal(d.classes.pulse.hitRate,.25);assert.equal(d.classes.pulse.damagePerHit,10);
  assert.equal(d.classes.kinetic.dps,10);// 100 damage over the 10 s of the one fight that used it
  assert.ok(Math.abs(d.dealtPerSecond-200/60)<1e-9);
});

test('missing fields: a v7 line without enemies or movement says so; a newer line does not',()=>{
  const old=missingFields([line(5,0,{})]);
  assert.ok(old.some(text=>text.startsWith('enemies')));assert.ok(old.some(text=>text.startsWith('movement')));
  const fresh=missingFields([line(5,0,{},{enemies:[{hull:'salt-jackal',tier:'standard',count:1,killed:1}],movement:{meanRange:600}})]);
  assert.ok(!fresh.some(text=>text.startsWith('enemies')));assert.ok(!fresh.some(text=>text.startsWith('movement')));
  assert.equal(decompose([line(10,0,{},{movement:{meanRange:500}}),line(30,0,{},{movement:{meanRange:900}})]).meanRange,800);
});

test('parseArgs: lists, tiers and numbers are checked',()=>{
  const args=parseArgs(['--ships','a,b','--tiers','skilled','--seeds','3','--no-log']);
  assert.deepEqual(args.ships,['a','b']);assert.deepEqual(args.tiers,['skilled']);assert.equal(args.seeds,3);assert.ok(args.flags['no-log']);
  assert.throws(()=>parseArgs(['--tiers','ace']));assert.throws(()=>parseArgs(['--seeds','0']));assert.throws(()=>parseArgs(['--bogus','1']));
});

test('the duel arena: no planet within reach of any shot, inside the chart boundary',()=>{
  const world=createRegion().get('epsilon'),reach=Math.max(...Object.values(weapons).map(w=>w.range??0))+1900;// the longest weapon range in the catalogue, from the enemy's start 1.9 km off
  for(const body of worldBodies(world)??[]){
    const surface=Math.hypot(ARENA.x-body.x,ARENA.y-body.y,ARENA.z-body.z)-body.radius;
    assert.ok(surface>reach,body.id+' surface '+surface.toFixed(0)+' m from the arena');
  }
  assert.ok(Math.hypot(ARENA.x,ARENA.y,ARENA.z)+5000<SYSTEM_RADIUS,'a dogfight drifting 5 km stays inside the chart boundary');
});

test('a duel line carries the telemetry fight clock and kills; a won duel has a time to kill',{timeout:180000},()=>{
  const result=runDuel({ship:'frazi-retrofit',enemy:'salt-jackal',tier:'green',kind:'skilled',path:'fight',limit:90},1);
  const record=duelLine(result);
  assert.equal(record.won,result.won);
  if(result.won){assert.equal(record.kills,1);assert.ok(record.seconds>0&&record.seconds<=result.seconds+1e-9);}
  assert.ok(Object.keys(record.weapons).length>0,'the model fired');
  // The weapons' hits in the arena are hits on the enemy: no planet behind it adds to them.
  const hits=Object.values(record.weapons).reduce((sum,w)=>sum+w.hit,0);
  assert.ok(hits===0||(result.enemyLeft<1),'hits without damage would be structure hits');
  assert.equal(typeof modelDuels,'function');
});
