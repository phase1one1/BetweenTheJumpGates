// NPC flight performance (owner 2026-11-29): speed, acceleration and turn rates come from the ship, never from a global NPC number;
// behaviours ask for a throttle fraction; the crew tier scales it. Real hulls, the real mover (moveAlertTraffic) and a real contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fleetFits} from './faction-fleet.mjs';
import {moveAlertTraffic,trafficWeapon} from './flight-traffic.mjs';
import {hullPerformance,npcLimits,behaviourThrottle,crewFactors} from './npc-performance.mjs';
import {npcCooldown} from './npc-energy.mjs';
import {addPilot,setInput} from './flight.mjs';
import {contractOpposition} from './combat-rank-scaling.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {stepWaves} from './mission-effects.mjs';
import {tickRegion} from './regional.mjs';
import {definitions as sweepDefinitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';
import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};

const DT=1/30;
function arena({hullId,captainTier='veteran',range=9000}){
  const craft={id:'n',kind:'patrol',faction:'narn',fleetFaction:'narn',hullId,captainTier,x:0,y:0,z:0,yaw:0,pitch:0,vx:0,vy:0,vz:0,
    maxHull:500,hull:500,maxShield:100,shield:100,maxArmor:50,armor:50,aggressor:'p',alertSeconds:60};
  const pilot={id:'p',account:{},x:range,y:0,z:0,vx:0,vy:0,vz:0,hull:1};
  const world={tick:0,pilots:new Map([['p',pilot]]),traffic:[],ambientTraffic:[],raiders:[],sites:[],systemId:'test',fleetWaves:[]};
  return {craft,pilot,world};
}
const fly=(state,seconds)=>{let peak=0;for(let i=0;i<seconds/DT;i++){state.world.tick++;state.craft.alertSeconds=60;moveAlertTraffic(state.world,state.craft,DT);peak=Math.max(peak,state.craft.speed);}return peak;};

test('every NPC hull has finite, ordered performance data, and carries no flat NPC speed',()=>{
  const ids=[...Object.keys(fleetFits),'sentri','frazi','nial','white-star','kestrel'];
  for(const id of ids){
    const p=hullPerformance(id);
    assert.ok(p.speedLimit>50&&p.speedLimit<700&&p.ratedAcceleration>5&&p.yawLimit>.1&&p.pitchLimit>.1,id+' '+JSON.stringify(p));
  }
  assert.equal(hullPerformance('sentri').source,'player hull');
  assert.equal(hullPerformance('starfury').source,'like kestrel');
  assert.equal(hullPerformance('hyperion').source,'npc hull data');
  assert.ok(hullPerformance('omega').speedLimit<hullPerformance('hyperion').speedLimit&&hullPerformance('hyperion').speedLimit<hullPerformance('starfury').speedLimit,'fighters faster than cruisers faster than capitals');
  assert.ok(hullPerformance('omega').yawLimit<hullPerformance('starfury').yawLimit&&hullPerformance('omega').ratedAcceleration<hullPerformance('starfury').ratedAcceleration,'mass slows turning and acceleration');
  for(const profile of Object.values(npcTactics.profiles))assert.equal(profile.speed,undefined);
});

test('a battlecrab closes almost as quickly as a White Star of the same crew tier',()=>{
  const shadow=arena({hullId:'shadow-vessel'}),star=arena({hullId:'white-star'});
  const peak=fly(shadow,8),reference=fly(star,8);
  assert.ok(peak>=reference*.9&&peak<reference,`battlecrab ${peak} vs White Star ${reference}`);
  assert.ok(shadow.craft.x>star.craft.x*.85,'acceleration and steering keep the battlecrab close');
});

test('White Stars cross a mission destroyer’s bearing in both directions inside firing range',()=>{
  const {world,craft}=arena({hullId:'white-star',captainTier:'standard'});
  const foe={id:'destroyer',hullId:'omega',x:1900,y:0,z:0,hull:500,invulnerable:true};
  world.traffic.push(foe);
  Object.assign(craft,{missionEntity:true,missionPhase:1,aggressor:null,npcTarget:foe.id});
  const {speedLimit,accel}=npcLimits(craft),{range}=trafficWeapon(craft);
  const passes=new Set();
  for(let i=0;i<18/DT;i++){
    world.tick++;
    const {vx,vy,vz}=craft;
    assert.ok(moveAlertTraffic(world,craft,DT,{closeOnNpc:true,matchVelocity:true}));
    assert.ok(craft.speed<=speedLimit+1e-6);
    assert.ok(Math.hypot(craft.vx-vx,craft.vy-vy,craft.vz-vz)<=accel*DT+1e-6);
    const dx=foe.x-craft.x,dz=foe.z-craft.z;
    const lateral=(craft.vx*dz-craft.vz*dx)/Math.max(1,Math.hypot(dx,dz));
    if(Math.hypot(dx,foe.y-craft.y,dz)<range&&Math.abs(lateral)>speedLimit*.5)passes.add(Math.sign(lateral));
  }
  assert.equal(passes.size,2);
});

test('a capital closes on a distant pilot at its speed limit and never above it',()=>{
  for(const hullId of ['hyperion','tloth','omega']){
    const state=arena({hullId}),limit=hullPerformance(hullId).speedLimit;
    const peak=fly(state,25);
    assert.ok(peak>limit*.97&&peak<=limit*1.001,hullId+' peak '+peak.toFixed(1)+' vs limit '+limit.toFixed(1));
    assert.ok(state.craft.x>0,hullId+' closed on the pilot');
  }
});

test('acceleration is bounded by the hull rating, and the nose turns at the yaw limit rather than snapping',()=>{
  const state=arena({hullId:'hyperion'}),limits=npcLimits(state.craft);
  state.craft.yaw=Math.PI;// facing away from a pilot due east (+x is yaw pi/2)
  moveAlertTraffic(state.world,state.craft,DT);
  assert.ok(state.craft.speed<=limits.accel*DT*1.001+1e-9,'first tick speed '+state.craft.speed);
  const turned=Math.abs(Math.atan2(Math.sin(state.craft.yaw-Math.PI),Math.cos(state.craft.yaw-Math.PI)));
  assert.ok(Math.abs(turned-limits.yaw*DT)<1e-6,'turned '+turned+' vs limit step '+limits.yaw*DT);
  // a half turn takes pi/2 / yaw seconds, not one tick
  let ticks=1;while(Math.abs(Math.atan2(Math.sin(state.craft.yaw-Math.PI/2),Math.cos(state.craft.yaw-Math.PI/2)))>.03&&ticks<3000){moveAlertTraffic(state.world,state.craft,DT);ticks++;}
  assert.ok(Math.abs(ticks*DT-(Math.PI/2)/limits.yaw)<.2,'came round in '+ticks*DT+' s vs '+(Math.PI/2)/limits.yaw);
});

test('a heavy ship turns slower than a fighter, and a fighter slower than the old instant snap',()=>{
  const turn=hullId=>{const s=arena({hullId});s.craft.yaw=Math.PI;moveAlertTraffic(s.world,s.craft,DT);return Math.abs(Math.atan2(Math.sin(s.craft.yaw-Math.PI),Math.cos(s.craft.yaw-Math.PI)))/DT;};
  assert.ok(turn('omega')<turn('hyperion')&&turn('hyperion')<turn('sentri'));
  assert.ok(turn('sentri')<2);
});

test('behaviours ask for throttle fractions: holding the stand-off band is far slower than closing',()=>{
  assert.deepEqual([behaviourThrottle('cruise'),behaviourThrottle('route'),behaviourThrottle('closing'),behaviourThrottle('chase'),behaviourThrottle('standoff'),behaviourThrottle('attackRun'),behaviourThrottle('breakOff')],[.6,.6,1,1,.3,.7,1]);
  const closing=arena({hullId:'hyperion',range:9000}),limit=hullPerformance('hyperion').speedLimit;
  const closingPeak=fly(closing,20);
  const holding=arena({hullId:'hyperion',range:1500});
  fly(holding,60);
  const settled=fly(holding,10);
  assert.ok(settled<limit*.45,'holding stand-off at '+settled.toFixed(0)+' vs limit '+limit.toFixed(0));
  assert.ok(closingPeak>settled*2,'closing '+closingPeak.toFixed(0)+' vs holding '+settled.toFixed(0));
});

test('the crew tier scales throttle, turn and gun cooldown',()=>{
  const speeds={},turns={};
  for(const captainTier of ['green','standard','veteran','elite']){
    const state=arena({hullId:'tloth',captainTier});
    state.craft.yaw=Math.PI;moveAlertTraffic(state.world,state.craft,DT);
    turns[captainTier]=Math.abs(Math.atan2(Math.sin(state.craft.yaw-Math.PI),Math.cos(state.craft.yaw-Math.PI)))/DT;
    speeds[captainTier]=fly(state,30);
  }
  const limit=hullPerformance('tloth').speedLimit;
  assert.ok(Math.abs(speeds.green/limit-.8)<.02&&Math.abs(speeds.standard/limit-.9)<.02&&speeds.veteran/limit>.98&&speeds.elite/limit>.98,JSON.stringify(speeds));
  assert.ok(turns.green<turns.standard&&turns.standard<turns.veteran,JSON.stringify(turns));
  const cooldown=tier=>npcCooldown({hullId:'hyperion',captainTier:tier},{cooldown:1.2});
  assert.ok(Math.abs(cooldown('veteran')/cooldown('standard')-.92)<1e-9&&Math.abs(cooldown('elite')/cooldown('standard')-.85)<1e-9);
  assert.equal(crewFactors({captainTier:'green'}).throttle,.8);
});

// ---- an engaged mission hostile does not give up (real contract, real mission mover) ----
const contracts=[2258,2259,2260,2261,2262].flatMap(year=>[0,1].flatMap(epoch=>generateMissionContracts('rank-test',year,epoch)));
// Raiders fly no capitals (owner 2026-12-05): the capital flagship comes from a navy strike contract, as in npc-contract-engagement.test.mjs.
const intercept=contracts.find(entry=>entry.id==='contract-intercept-station-0');
const withCapital=(entry,n)=>contractOpposition(entry,n).some(ship=>ship.class==='capital');
const definition=contracts.filter(entry=>entry.contract.variant==='strike').find(entry=>Array.from({length:31},(_,n)=>n).some(n=>withCapital(entry,n)))??intercept;
test('a mission hostile that has engaged keeps chasing a pilot who flies far past its chase range',()=>{
  const level=Array.from({length:31},(_,n)=>n).find(n=>withCapital(definition,n));
  const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.contractLevel=level;
  const definitions=[...sweepDefinitions,definition];
  prepare(region,definition,pilot);
  place(region,pilot,contact.systemId,{portId:contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1),ships=()=>findMissionEntities(region,run,'toll-collectors');
  for(const wave of run.waves??[])wave.due=0;stepWaves(region,run);// from level 10 the second wing waits in run.waves: release it
  const capitals=contractOpposition(definition,level).filter(ship=>ship.class==='capital').map(ship=>ship.hullId);
  const flagship=ships().find(ship=>capitals.includes(ship.hullId));
  assert.ok(flagship);
  place(region,pilot,contact.systemId,{position:[flagship.x,flagship.y,flagship.z-1500]});
  Object.assign(pilot,{yaw:0,pitch:0,hull:99999,maxHull:99999});
  let seq=0;
  const run20=seconds=>{for(let t=0;t<seconds/DT;t++){setInput(world,pilot.id,{seq:++seq,fire:false});advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);}};
  run20(6);
  assert.ok(flagship.missionEngaged,'inside its weapon reach it latched engaged');
  place(region,pilot,contact.systemId,{position:[flagship.x,flagship.y,flagship.z-22000]});// far past any chase range
  const gap=()=>Math.hypot(flagship.x-pilot.x,flagship.y-pilot.y,flagship.z-pilot.z);
  run20(1);const before=gap();
  run20(20);
  assert.ok(flagship.speed>hullPerformance(flagship.hullId).speedLimit*.5,'still flying at '+flagship.speed.toFixed(0));
  assert.ok(gap()<before-1500,'it closed the gap: '+before.toFixed(0)+' -> '+gap().toFixed(0));
});
