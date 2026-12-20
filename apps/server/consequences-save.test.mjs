// Faction consequences: the account container survives the SQLite sortie save, and the influence chart is read from the canon envelope.
// (E10, 2026-11-27: missions no longer write influence, so the world keeps no consequence container; save format 5.)
// The Postgres module stores the same JSON payload; no Postgres server is available on this host, so it is not exercised here.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {systemInfluenceFor} from './mission-engine.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {effectiveInfluence,accountConsequences,envelopeBaseline} from '../../packages/sim/consequences.mjs';

test('account.consequences round trips through the SQLite sortie save; the influence chart reads the envelope',()=>{
 const name='consequences-save-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
 let save=openSortieSave(name),region=createRegion();attachRewardLedger(region,Buffer.alloc(32,31));
 const join=id=>{assert.ok(save.join(region,id,key,'Pilot','meridian-courier'));return locate(region,id).pilots.get(id);};
 try{
  let pilot=join('one');
  initializeMissionSystem(region,[]);
  assert.equal(region.missionGraph.consequences,undefined,'the world keeps no per-system consequence container');
  const psi=accountConsequences(pilot.account);psi.psi.heat=12;psi.contacts.example={trust:3,debt:0,flags:{met:true},seenYear:2258,lastRun:'mission-1-saved'};
  const expectedAccount=structuredClone(pilot.account.consequences);
  assert.equal(expectedAccount.debts,undefined,'debts are gone from the account shape');assert.equal(expectedAccount.leanSeen,undefined,'lean discovery is gone from the account shape');
  save.commit(region);save.leave(region,pilot.id);save.close();
  save=openSortieSave(name);region=createRegion();save.restore(region);attachRewardLedger(region,Buffer.alloc(32,31));pilot=join('two');
  assert.deepEqual(pilot.account.consequences,expectedAccount);
  initializeMissionSystem(region,[]);
  assert.deepEqual(effectiveInfluence(region.missionGraph,'gorash'),envelopeBaseline('influence','gorash',2258,{}));
  // Replication: discovered systems only, top shares and controller; never lean or run ids.
  const none=systemInfluenceFor(region,pilot,'epsilon');
  assert.deepEqual(Object.keys(none),['epsilon']);
  pilot.account.portIntel={a:{systemId:'gorash'}};
  const chart=systemInfluenceFor(region,pilot,'epsilon');
  assert.deepEqual(Object.keys(chart),['epsilon','gorash']);
  assert.equal(chart.gorash.top.length,3);assert.equal(chart.gorash.top[0].faction,'centauri');assert.equal(chart.gorash.last,undefined);
  assert.ok(!JSON.stringify(chart).includes('lean')&&!JSON.stringify(chart).includes('mission-1-saved'));
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
