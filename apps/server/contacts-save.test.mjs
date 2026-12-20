// Faction consequences P2: contacts, staged personal effects and the run snapshot survive the SQLite sortie save.
// The Postgres module stores the same JSON payload; no Postgres server or `pg` package is available on this host, so it is not exercised.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {pilotContactsFor} from './mission-engine.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder} from '../../packages/sim/mission-system.mjs';
import {peekAccountConsequences} from '../../packages/sim/consequences.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

const definition={id:'save-contacts',version:1,brief:testBrief,kind:'arc',title:'Remembered',contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Premise.',stakes:'Stakes.',requirements:{},start:'a',rewards:{credits:10},
 nodes:{a:{title:'A',text:'Choose.',objective:{type:'choice'},choices:[{id:'go',label:'Go',consequence:'Remembered.',next:'success',
  effects:[{type:'contact',contactId:'epsilon_dock_chief',trust:20,debt:-6,flag:'covered_a_shift',value:true},{type:'contact',contactId:'epsilon_dock_chief',trust:5},{type:'contact',contactId:'harbor_broker',trust:-12,scope:'crew'}]}]}}};

test('contacts round trip through SQLite, mid-run snapshots are kept, and an account saved before P2 loads with defaults',()=>{
 const name='contacts-save-'+randomBytes(6).toString('hex'),keyA=saveSeatKey(randomBytes(32).toString('hex')),keyB=saveSeatKey(randomBytes(32).toString('hex'));
 let save=openSortieSave(name),region=createRegion();attachRewardLedger(region,Buffer.alloc(32,31));
 const join=(id,key)=>{assert.ok(save.join(region,id,key,'Pilot '+id,'meridian-courier'));return locate(region,id).pilots.get(id);};
 const defs=[definition];
 try{
  let pilot=join('one',keyA);const old=join('two',keyB);
  assert.equal(old.account.consequences,undefined,'a fresh account has no container until first settlement');
  Object.assign(pilot,{docked:true,portId:'station'});
  assert.equal(locate(region,'one').systemId,'epsilon');
  initializeMissionSystem(region,defs);
  assert.equal(missionOrder(region,pilot,{action:'accept',missionId:'save-contacts'},defs),true,region.missionGraph.notice);
  // Mid-run save: the snapshot and the open run are stored.
  save.commit(region);
  const runId=region.missionGraph.runs.at(-1).id;
  assert.equal(missionOrder(region,pilot,{action:'choose',runId,choiceId:'go'},defs),true,region.missionGraph.notice);
  const expected=structuredClone(pilot.account.consequences);
  assert.equal(expected.contacts.epsilon_dock_chief.trust,25);assert.equal(expected.contacts.epsilon_dock_chief.debt,-6);
  assert.equal(expected.contacts.harbor_broker.trust,-12);
  save.commit(region);save.leave(region,'one');save.leave(region,'two');save.close();
  save=openSortieSave(name);region=createRegion();save.restore(region);attachRewardLedger(region,Buffer.alloc(32,31));
  pilot=join('three',keyA);const old2=join('four',keyB);
  assert.deepEqual(pilot.account.consequences,expected);
  const run=region.missionGraph.runs.find(r=>r.id===runId);
  assert.equal(run.stage,'success');assert.equal(run.personal.contacts.epsilon_dock_chief,undefined,'the snapshot taken at accept predates the settlement');
  assert.equal(run.members[0].paid,true);
  const view=pilotContactsFor(region,pilot);
  assert.deepEqual(view.list.map(r=>[r.id,r.band,r.debt]),[['harbor_broker','wary',0],['epsilon_dock_chief','friendly',-1]]);assert.equal(view.unresolved,1);
  // The old account (no container) still loads with defaults and an empty list.
  assert.equal(old2.account.consequences,undefined);
  assert.deepEqual(peekAccountConsequences(old2.account).contacts,{});
  assert.deepEqual(pilotContactsFor(region,old2),{unresolved:0,list:[]});
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
