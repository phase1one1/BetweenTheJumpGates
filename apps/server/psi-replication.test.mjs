// Faction consequences P6: pilotPsi is sent to the owning pilot only, on change only, as words and a coarse band; and the psi state
// (record, hiding, bribe debt, a saved Elite wing with its invulnerable principal) survives the SQLite sortie save.
// The Postgres module stores the same JSON payload; no Postgres server or `pg` package is available on this host.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {attachMissionEngine,pilotPsiFor} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {addPsiHeat,coolPsiHeat,psiRecord,psiHeatOf,updatePsiHiding,readPsi,psiBribe,validatePsiRecord} from '../../packages/sim/psi-heat.mjs';
import {launchPsiWing} from '../../packages/sim/bounty-hunters.mjs';
import {psiShips,advancePsiPursuit} from '../../packages/sim/psi-pursuit.mjs';
import {moveAlertTraffic} from '../../packages/sim/flight-traffic.mjs';

function setup(){
 const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);
 const make=id=>{addPilot(world,id,'Pilot '+id);const p=world.pilots.get(id);p.legalId='seat-'+id;return p;};
 const pilot=make('p'),other=make('q');
 const engine=attachMissionEngine({region,onMessage(){}},[]);
 const project=(who=pilot,systemId='epsilon')=>{const snapshot={systemId};engine.project(who,snapshot);return snapshot;};
 return {region,world,pilot,other,engine,project};
}
const ctx=(year=2258,systemId='epsilon')=>({systemId,year,flags:{}});
const raise=(pilot,amount,label='Test source')=>addPsiHeat(pilot.account,{key:'t',label,amount},ctx());

test('pilotPsi is sent on the first packet, withheld while unchanged, re-sent on a tier change, a source, hiding and after admit',()=>{
 const {pilot,engine,project}=setup();
 const first=project();
 assert.deepEqual([first.pilotPsi.tier,first.pilotPsi.name,first.pilotPsi.band,first.pilotPsi.denial,first.pilotPsi.hiding],[0,'Quiet','0 to 9',null,false]);
 assert.equal(Object.hasOwn(project(),'pilotPsi'),false,'unchanged: no packet');
 raise(pilot,25,'Carrying flagged telepaths or cargo');
 const watch=project().pilotPsi;assert.deepEqual([watch.tier,watch.name,watch.band,watch.sources],[1,'Watch','20 to 29',['Carrying flagged telepaths or cargo']]);
 assert.equal(Object.hasOwn(project(),'pilotPsi'),false);
 // Inside the same band a source change still re-sends (the sources are in the view); a number change inside the band does not.
 raise(pilot,.1,'Carrying flagged telepaths or cargo');assert.equal(Object.hasOwn(project(),'pilotPsi'),false,'a tenth of a point inside the band is not worth a packet');
 raise(pilot,20,'Attacking Psi Corps ships');
 assert.equal(project().pilotPsi.tier,2);
 assert.deepEqual(project(pilot,'narn').pilotPsi.liaison,[],'moving to Narn re-sends with no liaison');
 pilot.account.consequences.psi.hiding={systemId:'new_harbor',untilYear:2258};
 assert.equal(project(pilot,'narn').pilotPsi.hiding,true);
 engine.admit(pilot);assert.ok(project().pilotPsi,'a reconnect clears the cache so the next packet carries the view again');
});

test('the view is words and a coarse band: no exact heat, no ids, no other pilot, denial and fee only when they apply',()=>{
 const {pilot,other,project,region}=setup();
 raise(pilot,72,'Attacking Psi Corps ships');
 const mine=project(pilot),theirs=project(other);
 assert.equal(mine.pilotPsi.tier,3);assert.equal(mine.pilotPsi.band,'70 to 79');
 assert.match(mine.pilotPsi.denial.text,/denied docking at Earth-held ports\. Safe harbours remain: New Harbor, Mokafa\. Babylon 5 opens to you after its secession\./);
 assert.ok(mine.pilotPsi.denial.fine>=200&&mine.pilotPsi.denial.here===true);
 assert.deepEqual([theirs.pilotPsi.tier,theirs.pilotPsi.denial,theirs.pilotPsi.sources],[0,null,[]],'another pilot never receives this view');
 for(const leak of ['seat-','"heat"','72','run','yearSeen','bribeDebt','tierSeen','cooled'])assert.ok(!JSON.stringify(mine.pilotPsi).includes(leak),leak);
 assert.equal(Object.hasOwn(project(pilot),'pilotPsi'),false);assert.equal(Object.hasOwn(project(other),'pilotPsi'),false);
 const rest={...project(pilot)};delete rest.pilotPsi;assert.ok(!JSON.stringify(rest).includes('Safe harbours'));
 // After the canon secession flag Babylon 5 is listed as a safe harbour and the denial is not "here".
 region.missionGraph.flags['canon.b5Secession']=true;
 const after=project().pilotPsi;assert.match(after.denial.text,/Safe harbours remain: Babylon 5, New Harbor, Mokafa\./);assert.doesNotMatch(after.denial.text,/opens to you/);
 // A tier 4 view offers no fine.
 raise(pilot,20);const elite=project().pilotPsi;assert.equal(elite.tier,4);assert.equal(elite.denial.fine,undefined);assert.doesNotMatch(elite.denial.text,/fine of/);
});

test('the docked fee is replicated for the berth only, and the liaison appears in the hail list at Earth-held ports at tier 1 or more',()=>{
 const {region,world,pilot}=setup();
 raise(pilot,45);
 Object.assign(pilot,{docked:true,portId:'station'});
 assert.deepEqual(pilotPsiFor(region,pilot,'epsilon').fee,{portId:'station',multiplier:1.25});
 assert.deepEqual(pilotPsiFor(region,pilot,'epsilon').liaison.map(l=>l.portId),['station','surface'].filter(id=>world.sites.some(s=>s.id===id&&s.kind==='port')));
 pilot.docked=false;assert.equal(pilotPsiFor(region,pilot,'epsilon').fee,null,'no fee in flight');
 coolPsiHeat(pilot.account,40);assert.equal(pilotPsiFor(region,pilot,'epsilon').liaison.length,0,'tier 0: no liaison entry');
});

test('psi state, hiding, a bribe debt flag and a saved Elite wing round trip through SQLite; an old account loads with defaults',()=>{
 const name='psi-save-'+randomBytes(6).toString('hex'),keyA=saveSeatKey(randomBytes(32).toString('hex')),keyB=saveSeatKey(randomBytes(32).toString('hex'));
 let save=openSortieSave(name),region=createRegion();attachRewardLedger(region,Buffer.alloc(32,43));
 const join=(id,key)=>{assert.ok(save.join(region,id,key,'Pilot '+id,'meridian-courier'));return locate(region,id).pilots.get(id);};
 try{
  let pilot=join('one',keyA);const old=join('two',keyB);
  initializeMissionSystem(region,[]);region.missionGraph.year=2260;
  const world=locate(region,'one');
  Object.assign(pilot,{docked:false,x:12000,y:0,z:9000});
  addPsiHeat(pilot.account,{key:'t',label:'Attacking Psi Corps ships',amount:60},ctx(2260));
  psiBribe(pilot.account,{pilotKey:'one',year:2260,systemId:'epsilon',flags:{}});
  updatePsiHiding(pilot.account,{systemId:'narn',docked:false,year:2260});
  psiRecord(pilot.account).bribeDebt=true;
  addPsiHeat(pilot.account,{key:'t',label:'Source two',amount:40,authored:true},ctx(2260));
  assert.ok(psiHeatOf(pilot.account)>=80);
  advancePsiPursuit(world,1,moveAlertTraffic,()=>0);
  const wing=psiShips(world);assert.equal(wing.length,4);
  const expected=structuredClone(pilot.account.consequences),ids=wing.map(s=>s.id);
  assert.deepEqual(validatePsiRecord(expected.psi),[]);
  save.commit(region);save.leave(region,'one');save.leave(region,'two');save.close();
  save=openSortieSave(name);region=createRegion();save.restore(region);attachRewardLedger(region,Buffer.alloc(32,43));
  pilot=join('three',keyA);const old2=join('four',keyB);
  assert.deepEqual(pilot.account.consequences,expected);
  assert.equal(readPsi(pilot.account).bribeDebt,true);assert.ok(readPsi(pilot.account).hailed.principal,'the principal had already hailed: it does not hail again after a load');
  const restored=locate(region,'three').raiders.filter(s=>s.psiCorps);
  assert.deepEqual(restored.map(s=>s.id),ids);
  const principal=restored.find(s=>s.psiPrincipal);assert.ok(principal.invulnerable&&principal.boardable===false&&principal.principalSeconds>0);
  assert.ok(restored.filter(s=>!s.psiPrincipal).every(s=>!s.invulnerable&&s.creditStock>=120),'escorts stay killable and carry loot');
  assert.equal(old2.account.consequences,undefined);assert.equal(readPsi(old2.account).heat,0);
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
