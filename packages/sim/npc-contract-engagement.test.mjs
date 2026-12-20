// NPC combat (owner 2026-11-29): contract hostiles use the shared engagement rules. Real contract, real rank scaling, real mission spawn path,
// real tick: sensor wake at 3.6-4 km (not the old flat 2.5 km), a weapon-range stand-off for capitals and frigates (not the 168 m orbit),
// and wing roles in a group of three or more.
import test from 'node:test';
import assert from 'node:assert/strict';
import {contractOpposition} from './combat-rank-scaling.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {addPilot,setInput} from './flight.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {tickRegion} from './regional.mjs';
import {stepWaves} from './mission-effects.mjs';
import {SENSOR_RANGE_MAX,SENSOR_RANGE_MIN} from './npc-engagement.mjs';
import {WING_MIN,assignWingRoles} from './npc-wing.mjs';
import {isFighterClass} from './npc-strafe.mjs';
import {definitions as sweepDefinitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';

const DT=1/30;
const contracts=[2258,2259,2260,2261,2262].flatMap(year=>[0,1].flatMap(epoch=>generateMissionContracts('rank-test',year,epoch)));
// Raiders alone, in the issuing system: with freighters to rob, the leader would go for those instead of the pilot.
const raids=contracts.filter(entry=>entry.contract.variant==='intercept'&&entry.contract.jumps===0&&!entry.rewards.perSurvivor);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// Raiders fly no capitals (owner 2026-12-05), so a capital opposition is a navy strike contract; every other case is the pirate intercept.
function chosen(wantClass,minShips=0){
  const pools=wantClass==='capital'?contracts.filter(entry=>entry.contract.variant==='strike'):raids;
  for(const candidate of pools)for(let n=0;n<=30;n++){const ships=contractOpposition(candidate,n);if((!wantClass||ships.some(ship=>ship.class===wantClass))&&ships.length>=minShips)return {candidate,level:n};}
  return {};
}
function start({wantClass,minShips=0,distance}){
  const {candidate,level}=chosen(wantClass,minShips);
  assert.ok(level!==undefined,'a level with '+(wantClass??'any')+' hull and '+minShips+' ships is on the ladder');
  const definition=candidate;
  const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.contractLevel=level;
  const definitions=[...sweepDefinitions,definition];
  prepare(region,definition,pilot);
  place(region,pilot,contact.systemId,{portId:contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),ships=()=>findMissionEntities(region,run,'toll-collectors');
  if(minShips)for(const wave of run.waves??[])wave.due=0;stepWaves(region,run);// from level 10 the second wing is released first: the wing roles need the whole group
  const lead=ships()[0];
  place(region,pilot,contact.systemId,{position:[lead.x,lead.y,lead.z-distance]});
  Object.assign(pilot,{yaw:0,pitch:0,hull:99999,maxHull:99999,shield:99999,maxShield:99999});
  let seq=0;
  const run20=seconds=>{for(let t=0;t<seconds/DT;t++){setInput(world,pilot.id,{seq:++seq,fire:false});advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);}};
  return {ships,pilot,run20,world};
}
const moved=(ship,from)=>Math.hypot(ship.x-from[0],ship.y-from[1],ship.z-from[2]);

test('a contract hostile wakes inside its sensor range (3.6-4 km), well past the old 2.5 km, and idles beyond it',()=>{
  const near=start({distance:3300});
  const nearFlag=near.ships()[0];
  assert.ok(gap(nearFlag,near.pilot)>2600,'start gap '+gap(nearFlag,near.pilot).toFixed(0)+' is outside the old wake radius');
  assert.ok(gap(nearFlag,near.pilot)<SENSOR_RANGE_MIN,'and inside the sensor range');
  const at=[nearFlag.x,nearFlag.y,nearFlag.z];
  near.run20(6);
  assert.ok(moved(nearFlag,at)>100,'the hostile left its post and closed: '+moved(nearFlag,at).toFixed(0));
  assert.equal(nearFlag.aggressor,near.pilot.id);

  const far=start({distance:SENSOR_RANGE_MAX+1500});
  const farFlag=far.ships()[0],home=[farFlag.x,farFlag.y,farFlag.z];
  far.run20(6);
  assert.equal(moved(farFlag,home),0,'beyond sensor range an untouched hostile waits for the wing');
});

test('an awake hostile chases a pilot who backs off, and closes at the boosted pace outside its weapon range',()=>{
  const {ships,pilot,run20}=start({distance:3300});
  const lead=ships()[0];
  run20(4);
  pilot.x=lead.x;pilot.y=lead.y;pilot.z=lead.z-6000;pilot.vx=pilot.vy=pilot.vz=0;// kites out to 6 km: past sensor range, inside chase range
  const before=gap(lead,pilot);
  run20(10);
  assert.ok(gap(lead,pilot)<before-300,'the hostile kept closing on a kiting pilot: '+before.toFixed(0)+' to '+gap(lead,pilot).toFixed(0));
});

test('a capital or frigate flagship holds a weapon-range stand-off instead of the 168 m orbit',()=>{
  const {ships,pilot,run20}=start({wantClass:'capital',distance:1000});
  const heavy=ships().filter(ship=>!isFighterClass(ship));
  assert.ok(heavy.length,'a non-fighter hull spawned');
  let closest=Infinity;
  for(let i=0;i<20;i++){run20(1);for(const ship of heavy)if(!ship.destroyed&&!ship.disabled)closest=Math.min(closest,gap(ship,pilot));}
  for(const ship of heavy){
    if(ship.destroyed||ship.disabled||ship.hull<=0)continue;
    const range=gap(ship,pilot);
    assert.ok(range>400&&range<1700,ship.hullId+' holds a stand-off of '+range.toFixed(0)+' m');
  }
  assert.ok(closest>300,'no heavy hull came within '+closest.toFixed(0)+' m of the pilot');
});

test('a hostile group of three or more takes wing roles: one anchor, one presser, flankers on opposite sides',()=>{
  const {ships,pilot,run20}=start({minShips:WING_MIN,distance:3300});
  assert.ok(ships().length>=WING_MIN,'a real contract group of '+ships().length);
  run20(2);
  const crew=ships().filter(ship=>!ship.destroyed&&ship.hull>0);
  const roles=crew.map(ship=>ship.wingRole);
  assert.equal(roles.filter(role=>role==='anchor').length,1);
  assert.equal(roles.filter(role=>role==='press').length,1);
  const flankers=crew.filter(ship=>ship.wingRole==='flank');
  assert.ok(flankers.length>=1);
  const anchor=crew.find(ship=>ship.wingRole==='anchor');
  assert.ok(crew.every(ship=>ship===anchor||(ship.maxHull+ship.maxArmor+ship.maxShield)<=(anchor.maxHull+anchor.maxArmor+anchor.maxShield)),'the anchor is the strongest ship');
  assert.ok(anchor.wingStandoff>1,'the anchor holds a longer stand-off');
  // No intercept contract brings a second flanker, so add a fourth ship.
  const four=[...crew.slice(0,3),{...crew[0],id:'fourth'}];
  assignWingRoles(four,[pilot]);
  const sides=four.filter(ship=>ship.wingRole==='flank').map(ship=>ship.wingSide);
  assert.equal(sides.length,2);assert.equal(sides[0],-sides[1],'flankers take opposite sides');
  // Pure function: below the minimum no roles stay assigned.
  const pair=crew.slice(0,2);
  assignWingRoles(pair,[pilot]);
  assert.ok(pair.every(ship=>ship.wingRole===undefined&&ship.wingSide===undefined&&ship.wingStandoff===undefined));
});
