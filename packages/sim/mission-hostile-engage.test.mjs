// Owner report 2026-11-28: the rank-scaled raider flagships of an "Intercept Raiders" contract sat still while the pilot shot them.
// Real contract, real rank scaling, real mission spawn path: hostiles of every class must move on a pilot and answer fire from any range.
import test from 'node:test';
import assert from 'node:assert/strict';
import {contractOpposition} from './combat-rank-scaling.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {addPilot,setInput} from './flight.mjs';
import {usableWeaponRange} from './flight-traffic.mjs';
import {sensorRange} from './npc-engagement.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {tickRegion} from './regional.mjs';
import {stepWaves} from './mission-effects.mjs';
import {definitions as sweepDefinitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';

const DT=1/30;
const contracts=[2258,2259,2260,2261,2262].flatMap(year=>[0,1].flatMap(epoch=>generateMissionContracts('rank-test',year,epoch)));
const definition=contracts.find(entry=>entry.id==='contract-intercept-station-0');

// Raiders fly no capitals (owner 2026-12-05), so a capital opposition is a navy strike contract; every other case is the pirate intercept.
function chosen(wantClass,minShips=0){
  const pools=wantClass==='capital'?contracts.filter(entry=>entry.contract.variant==='strike'):[definition];
  for(const candidate of pools)for(let n=0;n<=30;n++){const ships=contractOpposition(candidate,n);if((!wantClass||ships.some(ship=>ship.class===wantClass))&&ships.length>=minShips)return {candidate,level:n};}
  return {};
}
function start(wantClass,{distance,pilotFires=false}){
  const {candidate,level}=chosen(wantClass);
  assert.ok(level!==undefined,'a '+wantClass+' hull is on the ladder');
  const definition=candidate;
  const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.contractLevel=level;
  const definitions=[...sweepDefinitions,definition];
  prepare(region,definition,pilot);
  place(region,pilot,contact.systemId,{portId:contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),ships=()=>findMissionEntities(region,run,'toll-collectors');
  for(const wave of run.waves??[])wave.due=0;stepWaves(region,run);// from level 10 the second wing waits: these checks need the whole group out
  const lead=ships()[0];
  place(region,pilot,contact.systemId,{position:[lead.x,lead.y,lead.z-distance]});
  Object.assign(pilot,{yaw:0,pitch:0,hull:99999,maxHull:99999});
  let seq=0;
  const run20=seconds=>{
    for(let t=0;t<seconds/DT;t++){setInput(world,pilot.id,{seq:++seq,fire:pilotFires});advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);}
  };
  return {ships,pilot,run20,level,region,world,run,definitions};
}
const CAPITALS=['hyperion','tloth','gquan','octurion'];// navy flagships of a strike contract (raiders fly none)
const gap=(ship,pilot)=>Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z);

for(const wantClass of ['capital','medium'])test('a '+wantClass+' raider of an intercept contract closes on a pilot 1 km away and keeps manoeuvring',()=>{
  const {ships,pilot,run20}=start(wantClass,{distance:1000,pilotFires:true});
  const heavy=ships().filter(ship=>ship.hullId!=='salt-jackal'&&ship.hullId!=='starfury'&&ship.hullId!=='frazi'&&ship.hullId!=='sentri');
  assert.ok(heavy.length,'a '+wantClass+' hull spawned');
  const before=heavy.map(ship=>[ship.x,ship.y,ship.z]);run20(10);
  const mid=heavy.map(ship=>[ship.x,ship.y,ship.z]);run20(10);
  heavy.forEach((ship,i)=>{
    if(ship.disabled||ship.destroyed||ship.hull<=0)return;
    assert.ok(Math.hypot(mid[i][0]-before[i][0],mid[i][1]-before[i][1],mid[i][2]-before[i][2])>100,ship.hullId+' moved in the first 10 s');
    assert.ok(Math.hypot(ship.x-mid[i][0],ship.y-mid[i][1],ship.z-mid[i][2])>50,ship.hullId+' kept moving in the next 10 s');
    // Engagement rules (owner 2026-11-29): a non-fighter holds a weapon-range stand-off instead of the old 168 m orbit.
    assert.ok(gap(ship,pilot)<2000,ship.hullId+' closed on the pilot: '+gap(ship,pilot).toFixed(0));
    assert.ok(gap(ship,pilot)>300,ship.hullId+' did not ram or orbit point-blank: '+gap(ship,pilot).toFixed(0));
  });
});

test('a raider hit from beyond its sensor range answers instead of waiting',()=>{
  const {ships,pilot,run20}=start('capital',{distance:12000});
  const flagship=ships().find(ship=>CAPITALS.includes(ship.hullId));
  assert.ok(flagship);
  const reach=usableWeaponRange(flagship);
  assert.ok(gap(flagship,pilot)>Math.max(reach,sensorRange(reach)));
  run20(5);
  assert.equal(flagship.speed,0,'untouched and out of range, it still waits for the wing');
  const at=[flagship.x,flagship.y,flagship.z];
  flagship.shield=Math.max(0,flagship.shield-25);flagship.armor=Math.max(0,flagship.armor-25);// a long-range hit
  run20(10);
  assert.ok(gap(flagship,pilot)<Math.hypot(pilot.x-at[0],pilot.y-at[1],pilot.z-at[2])-300,'it closed on the pilot after the hit');
  assert.ok(flagship.aggressor===pilot.id);
});

test('an intercept flagship picks the nearby late member, not the distant first member',()=>{
  const {ships,pilot,run20,region,world,run,definitions}=start('capital',{distance:12000});
  const flagship=ships().find(ship=>CAPITALS.includes(ship.hullId));
  addPilot(world,'late','Late');const late=world.pilots.get('late');late.legalId='seat:late';
  assert.ok(missionOrder(region,late,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},definitions));
  place(region,late,world.systemId,{position:[flagship.x,flagship.y,flagship.z-700]});run20(2);
  assert.equal(flagship.aggressor,late.id);assert.ok(gap(flagship,pilot)>10000);
});

for(const ownerOnline of [true,false])test(`a nonmember draws return fire only after damaging a raider (owner ${ownerOnline?'online':'offline'})`,()=>{
  const {ships,run20,region,world,run}=start('capital',{distance:12000});
  const flagship=ships().find(ship=>CAPITALS.includes(ship.hullId));
  addPilot(world,'visitor','Visitor');const visitor=world.pilots.get('visitor');visitor.legalId='seat:visitor';
  place(region,visitor,world.systemId,{position:[flagship.x,flagship.y,flagship.z-700]});
  Object.assign(visitor,{yaw:0,pitch:0,hull:99999,maxHull:99999});
  if(!ownerOnline)region.missionOnline=new Set([visitor.legalId]);
  const elapsed=run.elapsed;
  run20(2);
  assert.notEqual(flagship.aggressor,visitor.id);
  const membersBefore=structuredClone(run.members);
  let fired=false,hit=false;
  for(let i=0;i<300;i++){
    setInput(world,visitor.id,{seq:i+1,fire:i<45});run20(DT);
    hit ||= flagship.provokedBy===visitor.id;
    fired ||= world.shots.some(shot=>shot.ownerId===flagship.id);
    if(hit&&fired)break;
  }
  assert.ok(hit,'the actual hit provoked the flagship');assert.ok(fired,'the flagship fired back');
  assert.equal(flagship.aggressor,visitor.id);assert.deepEqual(run.members,membersBefore);
  assert.equal(visitor.account.localHeat?.[world.systemId]??0,0,'attacking a pirate adds no local heat');
  if(!ownerOnline){assert.equal(run.paused,true);assert.equal(run.elapsed,elapsed);}
  const port=world.sites.find(site=>site.kind==='port');Object.assign(visitor,{x:port.x,y:port.y,z:port.z});run20(DT);
  assert.notEqual(flagship.aggressor,visitor.id,'port protection clears retaliation');
});
