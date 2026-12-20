// Faction consequences P3: granted zones and staged access rows survive the SQLite sortie save, and an account saved before P3 loads with defaults.
// The Postgres module stores the same JSON payload; no Postgres server or `pg` package is available on this host, so it is not exercised.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {pilotAccessFor} from './mission-engine.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {peekAccountConsequences,zoneIdsFor} from '../../packages/sim/consequences.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

const definition={id:'save-access',version:1,brief:testBrief,kind:'arc',title:'Doors',contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Premise.',stakes:'Stakes.',requirements:{},start:'a',rewards:{credits:10},
 nodes:{a:{title:'A',text:'Choose.',objective:{type:'choice'},choices:[{id:'go',label:'Go',consequence:'Doors open.',next:'success',
  effects:[{type:'access',stationId:'epsilon',zone:'command',grant:true},{type:'access',stationId:'epsilon',zone:'downBelow',grant:true},{type:'access',stationId:'narn',zone:'cells',grant:true}]}]}}};

test('access round trips through SQLite, the staged row is saved mid-run, and an account saved before P3 loads with defaults',()=>{
 const name='access-save-'+randomBytes(6).toString('hex'),keyA=saveSeatKey(randomBytes(32).toString('hex')),keyB=saveSeatKey(randomBytes(32).toString('hex'));
 let save=openSortieSave(name),region=createRegion();attachRewardLedger(region,Buffer.alloc(32,41));
 const join=(id,key)=>{assert.ok(save.join(region,id,key,'Pilot '+id,'meridian-courier'));return locate(region,id).pilots.get(id);};
 const defs=[definition];
 try{
  let pilot=join('one',keyA);const old=join('two',keyB);
  assert.equal(old.account.consequences,undefined);
  Object.assign(pilot,{docked:true,portId:'station'});
  initializeMissionSystem(region,defs);
  assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'save-access'},defs),true,region.missionGraph.notice);
  save.commit(region);
  const runId=region.missionGraph.runs.at(-1).id;
  assert.equal(missionOrder(region,pilot,{action:'choose',runId,choiceId:'go'},defs),true,region.missionGraph.notice);
  const expected=structuredClone(pilot.account.consequences);
  assert.deepEqual(expected.access,{epsilon:['downBelow','blue','command'],narn:['cells']});
  pilot.account.localHeat={epsilon:2};
  save.commit(region);save.leave(region,'one');save.leave(region,'two');save.close();
  save=openSortieSave(name);region=createRegion();save.restore(region);attachRewardLedger(region,Buffer.alloc(32,41));
  pilot=join('three',keyA);const old2=join('four',keyB);
  assert.deepEqual(pilot.account.consequences,expected);
  assert.equal(region.missionGraph.runs.find(r=>r.id===runId).stage,'success');
  const view=pilotAccessFor(region,pilot,'epsilon'),zone=id=>view.stations.find(s=>s.stationId==='epsilon').zones.find(z=>z.id===id);
  assert.deepEqual([zone('downBelow').status,zone('blue').status,zone('command').status],['granted','closed','closed'],'the warrant that was saved still closes the clearance zones; grants are intact');
  assert.deepEqual(zoneIdsFor(pilot.account,'station',locate(region,'three')),['downBelow'],'closed clearance zones add nothing to the shelf while the warrant stands');
  assert.equal(pilotAccessFor(region,pilot,'epsilon').stations.some(s=>s.stationId==='narn'&&s.zones.find(z=>z.id==='cells').status==='granted'),true);
  // The old account (no container) still loads: only the default zone, no zone ids.
  assert.equal(old2.account.consequences,undefined);
  assert.deepEqual(peekAccountConsequences(old2.account).access,{});
  const oldView=pilotAccessFor(region,old2,'epsilon');
  assert.deepEqual(oldView.stations.map(s=>[s.stationId,s.zones.filter(z=>z.status==='granted').map(z=>z.id)]),[['epsilon',['red']]]);
  assert.equal(zoneIdsFor(old2.account,'station',null),null);
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
