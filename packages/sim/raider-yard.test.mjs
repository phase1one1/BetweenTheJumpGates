// The case `raider-yard` and its mission The Folding Chair (content/systems/word/cases/raider-yard.mjs, content/missions/raider-yard.mjs),
// through the real catalogue and orders: heard at the three ports, answered right, wrong and late, the proof on the real chart, and the
// flight with real spawns (a pilot who never fires loses Tamarind).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import raiderYard from '../../content/systems/word/cases/raider-yard.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {peekWord} from './word-state.mjs';
import {wordTick} from './venue-word-settle.mjs';
import {whereIs} from './venue-word-where.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {createBot} from './combat-bot.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {seedSimRandom} from './sim-random.mjs';

const ID='side-raider-yard',CASE='raider-yard';
function world(){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const epsilon=region.get('epsilon');addFittedPilot(epsilon,'p0','Pilot 0');const pilot=epsilon.pilots.get('p0');pilot.legalId='seat-0';
  Object.assign(pilot,{docked:true,portId:'station',speed:0});region.missionOnline.add(pilot.legalId);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2258;state.resolved=['ch1-firing-line','ch1-mind-war'];
  const c={region,state,pilot};
  c.move=(systemId,{portId,position=[0,0,0]}={})=>{for(const w of region.values())w.pilots.delete(pilot.id);region.get(systemId).pilots.set(pilot.id,pilot);
    const site=portId&&region.get(systemId).sites.find(s=>s.id===portId);Object.assign(pilot,site?{docked:true,portId,x:site.x,y:site.y,z:site.z}:{docked:false,portId:null,x:position[0],y:position[1],z:position[2]},{speed:0});return c;};
  c.order=fields=>missionOrder(region,pilot,fields,missionDefinitions);
  c.view=()=>missionSystemView(region,pilot,missionDefinitions);
  c.book=()=>c.view().word?.cases?.find(row=>row.id===CASE);
  c.offer=()=>c.view().offers.find(row=>row.id===ID);
  c.hear=(...ids)=>{for(const id of ids){const clue=raiderYard.clues.find(row=>row.id===id),at=whereIs(clue.from);c.move(at.systemId,{portId:at.portId});assert.equal(c.order({action:'wordHear',piece:id}),true,id+': '+state.notice);}return c;};
  c.answer=system=>c.order({action:'wordAnswer',case:CASE,picks:[system]});
  c.leave=()=>{pilot.docked=false;wordTick(region,.1);pilot.docked=true;return c;};
  c.accept=()=>{c.move('wayfarer',{portId:'wayfarer-port'});return c.order({action:'accept',missionId:ID,offerRevision:state.worldRevision});};
  c.choose=(run,choiceId)=>c.order({action:'choose',runId:run.id,runRevision:run.revision,choiceId});
  return c;
}
const clueIds=raiderYard.clues.map(clue=>clue.id);

test('the answer is the only system on the real chart: three jumps from Mokafa and from Krindar, not through Tau Ceti',()=>{
  const distances=(from,closed)=>{const out=new Map([[from,0]]),queue=[from];for(const at of queue)for(const next of neighbors[at])if(next!==closed&&!out.has(next)){out.set(next,out.get(at)+1);queue.push(next);}return out;};
  const [mokafa,krindar]=['copper_exchange','split_crest'].map(id=>whereIs(id==='copper_exchange'?'Bridie Cobb':'Vesk Nor').systemId);
  assert.deepEqual([mokafa,krindar],['copper_exchange','split_crest']);
  const fits=(from,closed)=>{const d=distances(from,closed);return Object.keys(neighbors).filter(id=>d.get(id)===3);};
  const both=(closed)=>fits(mokafa,closed).filter(id=>fits(krindar,closed).includes(id));
  assert.deepEqual(both('wayfarer'),raiderYard.answer.right);
  assert.deepEqual(both(null).sort(),['coriana','riftwatch','selari_crossing'],'without the third clue it is still a gamble');
});

test('heard at three ports, two clues open the answer; right, wrong with a near reply, and late after it',()=>{
  const right=world().hear(...clueIds);
  assert.equal(right.answer('coriana'),true);assert.equal(peekWord(right.pilot.account).cases[CASE].solved,'right');
  assert.equal(right.book().state,'solved');assert.match(right.book().result.text,/Cutter’s back/);

  const wrong=world().hear('red-boats-fuel');
  assert.equal(wrong.answer('coriana'),false,'one clue is not enough');
  wrong.hear('red-boats-tow');assert.equal(wrong.answer('riftwatch'),true);
  assert.equal(peekWord(wrong.pilot.account).cases[CASE].tries,1);assert.match(wrong.book().result.text,/Everybody says Sector 14/);
  assert.equal(wrong.offer()?.eligible??false,false,'no offer yet');
  assert.equal(wrong.answer('coriana'),false,'not again in the same docking');
  wrong.leave();assert.equal(wrong.answer('coriana'),true);
  assert.equal(peekWord(wrong.pilot.account).cases[CASE].solved,'late');assert.match(wrong.book().result.text,/I’d have liked to know it sooner/);
  for(const system of ['farpoint_relay','carthage_reach','selari_crossing','meridian_spur']){const c=world().hear('red-boats-fuel','red-boats-tow');assert.equal(c.answer(system),true,system);assert.ok(c.book().result.text.length>40);}
});

test('the offer needs a solved case, and Kessa Dorn makes it at Tau Ceti; a missed case adds her warning',()=>{
  const none=world();none.move('wayfarer',{portId:'wayfarer-port'});assert.notEqual(none.offer()?.eligible,true);
  for(const missed of [false,true]){
    const c=world().hear(...clueIds);
    if(missed){assert.equal(c.answer('riftwatch'),true);c.leave();}
    assert.equal(c.answer('coriana'),true);c.move('wayfarer',{portId:'wayfarer-port'});
    assert.equal(c.offer().eligible,true,c.offer().blockedReason);assert.equal(c.offer().resident,'Kessa Dorn');
    assert.ok(c.accept(),c.state.notice);
    assert.equal(/counted four boats/.test(JSON.stringify(c.view().active.voices??[])),missed);
  }
});

// Flies to the signal with real spawns, then either fights with the combat bot or only watches.
function fly({fire,missed=false}){
  const c=world().hear(...clueIds);seedSimRandom(c.region.get('coriana'),1);
  if(missed){c.answer('riftwatch');c.leave();}
  assert.equal(c.answer('coriana'),true);assert.ok(c.accept(),c.state.notice);
  const run=c.state.runs.at(-1);
  assert.ok(c.choose(run,'go'),c.state.notice);assert.equal(run.node,'quiet');
  const quiet=run.definitionSnapshot.nodes.quiet,drive=quiet.objective.position;
  c.move('coriana',{position:[drive[0]-3400,drive[1],drive[2]]});
  const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot]);
  // Hails leave the run's list by the wall clock, so they are collected as they come.
  const heard=new Set(),step=(command={})=>{driver.step([[c.pilot,command]]);for(const hail of run.hailEvents??[])heard.add(hail.text);};
  for(let i=0;i<30*12;i++)step();
  const said=()=>[...heard].join(' | ');
  assert.match(said(),/You’re on my board/);assert.match(said(),/suit radio/);
  assert.equal(findMissionEntities(c.region,run,'guards').length,missed?2:0);
  assert.equal(/asking/.test(said()),missed);
  c.move('coriana',{position:[drive[0]-1200,drive[1],drive[2]]});step();
  assert.equal(run.node,'yard');
  const [tamarind]=findMissionEntities(c.region,run,'tamarind'),boats=findMissionEntities(c.region,run,'boats');
  assert.equal(boats.length,2);
  const bot=createBot();let seconds=0;
  while(run.node==='yard'&&seconds<240){
    c.pilot.hull=c.pilot.maxHull;c.pilot.shield=c.pilot.maxShield;// the flight asks whether the ward survives, not the pilot
    step(fire?bot.step(c.pilot,{hostiles:boats,dt:1/30}):{});seconds+=1/30;
  }
  return {c,run,tamarind,boats,seconds,said};
}

test('a pilot who never fires loses Tamarind in about 70 to 90 seconds after the grace, and a pilot who fights saves her',()=>{
  const idle=fly({fire:false});
  console.log('idle',idle.seconds.toFixed(1),idle.run.node);
  assert.equal(idle.run.node,'lost');assert.ok(idle.seconds>60&&idle.seconds<130,'seconds '+idle.seconds);
  assert.match(idle.said(),/Put holes in the freighter/);assert.match(idle.said(),/engine room/);assert.match(idle.said(),/came through/);assert.match(idle.said(),/cutter at the gate/);
  const fought=fly({fire:true});
  console.log('fought',fought.seconds.toFixed(1),fought.run.node,fought.tamarind.hull,fought.tamarind.maxHull);
  assert.equal(fought.run.node,'home');assert.match(fought.said(),/We had a carrier/);assert.match(fought.said(),/It’s stopped/);
});

test('with a missed case two guards meet the pilot, and the run still reaches the yard; the pay and the fork end it',()=>{
  const met=fly({fire:true,missed:true});
  assert.equal(met.run.node,'home');
  for(const [choiceId,flag] of [['patrol','patrol'],['sold','sold']]){
    const c=world().hear(...clueIds);assert.equal(c.answer('coriana'),true);assert.ok(c.accept());const run=c.state.runs.at(-1);
    assert.ok(c.choose(run,'go'));run.node='home';c.move('wayfarer',{portId:'wayfarer-port'});
    // a fresh arrival: in space first, then docked
    c.move('wayfarer',{position:[0,0,0]});advanceMissionSystem(c.region,.1,missionDefinitions);
    c.move('wayfarer',{portId:'wayfarer-port'});advanceMissionSystem(c.region,.1,missionDefinitions);
    assert.equal(run.node,'chair',c.state.notice);const credits=c.pilot.account.credits;
    assert.ok(c.choose(run,choiceId),c.state.notice);assert.equal(run.stage,'success');
    collectSharedRewards(c.region,run,c.pilot);
    assert.equal(c.state.flags['side.yardBook'],flag);
    assert.equal(c.region.get('meridian_spur').security,2,'Vega is quieter');
    assert.ok(c.pilot.account.credits>=credits+180+(choiceId==='sold'?160:0),'paid '+(c.pilot.account.credits-credits));
  }
});
