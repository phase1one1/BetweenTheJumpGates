// A pilot fighting a mission hostile at Babylon 5 (neutral) must not turn an armed ambient fleet wave or the station patrol on
// itself with a stray round. Real content: the real Epsilon world, the real generated intercept contract and the real combat model.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,setInput} from './flight.mjs';
import {tickRegion,locate} from './regional.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {reactToAttack,strayHitFraction} from './flight-traffic.mjs';
import {definitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';

const DT=1/30;
function stage(){
  const region=newRegion(),definition=definitions.find(def=>def.id==='contract-intercept-station-0'),world=region.get('epsilon');
  addPilot(world,'ace','Ace','aurora-standard');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=100000;
  prepare(region,definition,pilot);
  place(region,pilot,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions));
  for(let i=0;i<300;i++){advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);}
  // An armed ambient wave: Epsilon is an allied hub, so its own Centauri wave can roll a lone unarmed freighter (lawful hub roll).
  const wave=world.fleetWaves.find(group=>!group.standing&&group.members.some(member=>member.kind==='escort'&&member.maxHull>0));
  assert.ok(wave,'no armed ambient wave at Epsilon');
  const craft=wave.members.find(member=>member.kind==='escort'&&member.maxHull>0);
  Object.assign(pilot,{docked:false,portId:null,x:craft.x+250,y:craft.y,z:craft.z,speed:0,hull:pilot.maxHull*40,armor:pilot.maxArmor*40,shield:pilot.maxShield*40,maxHull:pilot.maxHull*40,maxArmor:pilot.maxArmor*40,maxShield:pilot.maxShield*40});
  return {region,world,pilot,wave,craft};
}
const run=(region,world,seconds)=>{for(let t=0;t<seconds;t+=DT){setInput(world,'ace',{seq:Math.round(t/DT)+1});advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);}};
const ambient=world=>world.fleetWaves.flatMap(wave=>wave.members.map(member=>({wave,member}))).filter(({member})=>!member.missionEntity);

test('a stray hit on an armed ambient fleet ship at Epsilon leaves its wave and the patrols in cruise',()=>{
  const {region,world,pilot,wave,craft}=stage();
  const full=craft.maxHull+(craft.maxArmor??0)+(craft.maxShield??0);
  craft.shield=Math.max(0,(craft.shield??0)-full*strayHitFraction*.4);
  const ward=world.fleetWaves.flatMap(group=>group.members).filter(member=>member.kind==='freighter');
  const hostile=[...world.traffic,...(world.raiders??[]),...world.targets].find(ship=>ship.missionEntity&&ship.missionHostile&&!ship.destroyed);
  assert.ok(hostile,'the contract spawned no mission hostile');
  hostile.aggressor='ace';hostile.alertSeconds=3600;// the duel: the mission hostile is on the pilot
  reactToAttack(world,craft,pilot);
  run(region,world,45);
  assert.equal(wave.stance,'cruise');
  for(const {wave:group,member} of ambient(world))assert.notEqual(member.aggressor,'ace',member.id+' ('+group.faction+') turned on the pilot');
  const hurtBy=new Set((pilot.damageLog??[]).map(entry=>entry.attackerId));
  for(const {member} of ambient(world))assert.ok(!hurtBy.has(member.id),member.id+' damaged the pilot');
  for(const freighter of ward)assert.ok(!freighter.destroyed);
});

test('sustained fire on the same ship still provokes the wave and the patrols (control)',()=>{
  const {region,world,pilot,wave,craft}=stage();
  const full=craft.maxHull+(craft.maxArmor??0)+(craft.maxShield??0);
  craft.shield=0;craft.armor=0;craft.hull=Math.max(1,craft.hull-full*strayHitFraction*1.2);
  reactToAttack(world,craft,pilot,full*strayHitFraction*1.2);
  run(region,world,3);
  assert.ok(wave.members.some(member=>member.aggressor==='ace'),'the wave did not answer sustained fire');
  assert.equal(locate(region,'ace'),world);
});
