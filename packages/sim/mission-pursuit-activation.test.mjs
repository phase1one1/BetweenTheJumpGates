import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot,tick} from './flight.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities,retireMissionEntities} from './mission-scenarios.mjs';

function fixture(presence='far'){
 const region=createRegion(),world=region.get('epsilon');world.traffic=[];world.ambientTraffic=[];world.targets=[];
 addPilot(world,'p','Participant');const pilot=world.pilots.get('p');Object.assign(pilot,{x:presence==='near'?0:8000,y:6000,z:0,docked:presence==='docked'});
 if(presence==='remote'){world.pilots.delete('p');region.get('new_harbor').pilots.set('p',pilot);}
 const run={id:'pursuit-fixture',stage:'active',title:'Pursuit',members:[{id:'p'}],groups:{},receipts:[]};
 const spawn=(group,position,hostile,extra={})=>applyMissionEffect(region,{},run,{type:'spawn',group,systemId:'epsilon',position,ships:[{hullId:hostile?'starfury':'cargo',name:group}],hostile,...extra},group);
 spawn('ward',[0,6000,1000],false,{route:{destination:[0,6000,4000],speed:25}});
 spawn('attackers',[0,6000,1500],true,{attackGroup:'ward'});
 return {region,world,pilot,run,ward:findMissionEntities(region,run,'ward')[0],attacker:findMissionEntities(region,run,'attackers')[0]};
}
const health=s=>s.hull+s.armor+s.shield;
function advance(c,frames){const shots=new Set();for(let i=0;i<frames;i++){moveMissionEntities(c.region,c.run,1/30);tick(c.world,1/30);for(const s of c.world.shots)if(s.ownerId===c.attacker.id)shots.add(s.id);}return shots;}

test('bound attacker damages real ward once the participant is near',()=>{
 const c=fixture('near'),before=health(c.ward),initial=c.attacker.z;
 const shots=advance(c,600);
 assert.notEqual(c.attacker.z,initial,'actual attacker must move');
 assert.ok(shots.size>0,'production attacker must actually fire');
 assert.ok(health(c.ward)<before,'production weapons must damage the bound ward');
});

for(const presence of ['far','docked','remote'])test('bound attacker fires at the ward with participant '+presence,()=>{
 const c=fixture(presence),before=health(c.ward),initial=c.attacker.z;
 const shots=advance(c,600);
 assert.notEqual(c.attacker.z,initial,'actual attacker must move');
 assert.ok(shots.size>0,'an attack order does not require the escort nearby');
 assert.ok(health(c.ward)<before,'real weapons damage the ward');
});

test('all offline clears targeting and movement at update, then resumes on return',()=>{
 const c=fixture('near');advance(c,80);assert.equal(c.attacker.npcTarget,c.ward.id);
 for(let i=0;i<300&&!c.world.shots.some(s=>s.ownerId===c.attacker.id);i++)advance(c,1);
 assert.ok(c.world.shots.some(s=>s.ownerId===c.attacker.id),'exercise a real in-flight shot at pause');
 c.world.pilots.delete('p');const pending=c.world.shots.map(s=>s.id);
 moveMissionEntities(c.region,c.run,1/30);
 assert.equal(c.attacker.npcTarget,null);assert.equal(c.attacker.aggressor,null);assert.deepEqual(c.world.shots.map(s=>s.id),pending);
 const pos=[c.attacker.x,c.attacker.y,c.attacker.z];advance(c,180);const before=health(c.ward);advance(c,180);
 assert.deepEqual([c.attacker.x,c.attacker.y,c.attacker.z],pos);
 assert.ok(health(c.ward)>=before,'paused attackers cannot inflict more damage while shields recharge');
 assert.ok(!c.world.shots.some(s=>s.ownerId===c.attacker.id&&!pending.includes(s.id)),'no new shots while offline');
 c.world.pilots.set('p',c.pilot);advance(c,300);assert.ok(health(c.ward)<before);
});

test('missing or remote bound victim falls back to proximity and ordinary convoy waits',()=>{
 for(const mode of ['missing','remote']){
  const c=fixture();if(mode==='missing')c.world.traffic=c.world.traffic.filter(s=>s!==c.ward);if(mode==='remote')c.run.groups.ward.systemId='new_harbor';
  const start=[c.attacker.x,c.attacker.y,c.attacker.z];c.attacker.npcTarget='stale';advance(c,30);
  assert.deepEqual([c.attacker.x,c.attacker.y,c.attacker.z],start);assert.equal(c.attacker.npcTarget,null);
 }
 const c=fixture(),start=c.ward.z;advance(c,60);assert.equal(c.ward.z,start,'neutral convoy retains nearby-witness requirement');
});

test('a disabled bound victim is no longer an active combat target',()=>{
 const c=fixture();c.ward.disabled=true;advance(c,1);assert.equal(c.attacker.npcTarget,null);
});

test('legacy orders close on and hit a moving ward, including after retarget',()=>{
 const c=fixture('near');
 Object.assign(c.attacker,{z:6500,missionCombatMovement:false,missionHoldFire:true});
 c.ward.missionJoined=true;
 const start=Math.hypot(c.attacker.x-c.ward.x,c.attacker.y-c.ward.y,c.attacker.z-c.ward.z),wardStart=c.ward.z,before=health(c.ward);
 const shots=advance(c,1500);
 assert.ok(c.ward.z>wardStart+100,'the real routed target moved');
 assert.ok(Math.hypot(c.attacker.x-c.ward.x,c.attacker.y-c.ward.y,c.attacker.z-c.ward.z)<start-500,'the attacker closed from range');
 assert.ok(shots.size>0,'the attacker fired a production weapon');
 assert.ok(health(c.ward)<before,'a real shot damaged the moving target');
 applyMissionEffect(c.region,{},c.run,{type:'spawn',group:'second',systemId:'epsilon',position:[0,6000,2000],ships:[{hullId:'cargo',name:'Second'}],hostile:false},'second');
 const second=findMissionEntities(c.region,c.run,'second')[0];
 c.run.groups=JSON.parse(JSON.stringify(c.run.groups));
 applyMissionEffect(c.region,{},c.run,{type:'retarget',group:'attackers',attackGroup:'second',combatMovement:false},'switch');
 moveMissionEntities(c.region,c.run,1/30);
 assert.equal(c.attacker.npcTarget,second.id);assert.equal(c.attacker.missionHoldFire,false);
});

test('friendly support pursues its ordered foe without waiting for the wing',()=>{
 const c=fixture('far');
 applyMissionEffect(c.region,{},c.run,{type:'spawn',group:'support',systemId:'epsilon',position:[0,6000,5500],ships:[{hullId:'starfury',name:'Support'}],hostile:false,attackGroup:'attackers'},'support');
 const support=findMissionEntities(c.region,c.run,'support')[0],start=Math.abs(support.z-c.attacker.z);
 const shots=new Set();
 for(let i=0;i<1200;i++){moveMissionEntities(c.region,c.run,1/30);tick(c.world,1/30);for(const shot of c.world.shots)if(shot.ownerId===support.id)shots.add(shot.id);}
 assert.ok(Math.abs(support.z-c.attacker.z)<start-500,'support closed on its target');
 assert.ok(shots.size>0,'support fired');
});

test('explicit staging holds all fire until arrival and a finite grace, without restarting on retarget',()=>{
 const c=fixture('far');c.world.traffic=c.world.traffic.filter(ship=>ship!==c.attacker);delete c.run.groups.attackers;
 applyMissionEffect(c.region,{},c.run,{type:'spawn',group:'attackers2',systemId:'epsilon',position:[0,6000,1500],ships:[{hullId:'starfury',name:'Attacker'}],hostile:true,attackGroup:'ward',escortGraceSeconds:8},'attackers2');
 c.attacker=findMissionEntities(c.region,c.run,'attackers2')[0];const before=health(c.ward);
 assert.equal(advance(c,600).size,0);assert.equal(health(c.ward),before);
 assert.equal(c.attacker.missionEscortStaging.arrived,false);
 Object.assign(c.pilot,{x:c.ward.x,y:c.ward.y,z:c.ward.z});
 assert.equal(advance(c,210).size,0);assert.equal(health(c.ward),before);
 assert.equal(c.attacker.missionEscortStaging.arrived,true);
 advance(c,300);assert.equal(c.attacker.missionEscortStaging,undefined);assert.ok(health(c.ward)<before);
 applyMissionEffect(c.region,{},c.run,{type:'spawn',group:'second',systemId:'epsilon',position:[0,6000,2000],ships:[{hullId:'cargo',name:'Second'}],hostile:false},'second');
 applyMissionEffect(c.region,{},c.run,{type:'retarget',group:'attackers2',attackGroup:'second'},'switch');
 moveMissionEntities(c.region,c.run,1/30);assert.equal(c.attacker.missionHoldFire,false);assert.equal(c.attacker.missionEscortStaging,undefined);
});

// escortWaitSeconds: the hold ends by itself after the longest wait, and a hit before anyone has arrived does not end it.
function waiting(wait){
 const c=fixture('far');c.world.traffic=c.world.traffic.filter(ship=>ship!==c.attacker);delete c.run.groups.attackers;
 applyMissionEffect(c.region,{},c.run,{type:'spawn',group:'waiting',systemId:'epsilon',position:[0,6000,1500],ships:[{hullId:'starfury',name:'Attacker'}],hostile:true,attackGroup:'ward',escortGraceSeconds:4,escortWaitSeconds:wait},'waiting');
 c.attacker=findMissionEntities(c.region,c.run,'waiting')[0];return c;
}
test('a hold with a longest wait ends without a pilot, and survives a save',()=>{
 const c=waiting(10),before=health(c.ward);
 assert.equal(advance(c,240).size,0);assert.equal(health(c.ward),before);
 Object.assign(c.attacker,JSON.parse(JSON.stringify(c.attacker)));
 assert.ok(c.attacker.missionEscortStaging.wait>0&&c.attacker.missionEscortStaging.wait<10);
 advance(c,600);assert.equal(c.attacker.missionEscortStaging,undefined);assert.ok(health(c.ward)<before,'nobody came: the ward is shot at');
});
test('a hold with a longest wait: arrival starts the short grace, long before the wait is over',()=>{
 const c=waiting(300),before=health(c.ward);advance(c,60);
 Object.assign(c.pilot,{x:c.ward.x,y:c.ward.y,z:c.ward.z});
 assert.equal(advance(c,90).size,0);assert.equal(health(c.ward),before);
 advance(c,400);assert.equal(c.attacker.missionEscortStaging,undefined);assert.ok(health(c.ward)<before);
});

test('a saved legacy hold resumes once, but a saved rebind never adopts it',()=>{
 for(const rebound of [false,true]){
  const c=fixture('far');Object.assign(c.attacker,{missionHoldFire:true,missionEscortSeen:false,missionAge:0,responseDelay:8,...(rebound&&{missionCombatMovement:true})});
  Object.assign(c.attacker,JSON.parse(JSON.stringify(c.attacker)));moveMissionEntities(c.region,c.run,1/30);
  assert.equal(!!c.attacker.missionEscortStaging,!rebound);
  assert.equal(c.attacker.missionHoldFire,!rebound);
  assert.equal(c.attacker.responseDelay,rebound?0:8,'drop the old retarget delay along with its hold');
 }
});

test('retarget cancels even an active explicit staging hold',()=>{
 const c=fixture('far');c.attacker.missionEscortStaging={arrived:false,remaining:8};moveMissionEntities(c.region,c.run,1/30);assert.equal(c.attacker.missionHoldFire,true);
 applyMissionEffect(c.region,{},c.run,{type:'spawn',group:'second',systemId:'epsilon',position:[0,6000,2000],ships:[{hullId:'cargo',name:'Second'}],hostile:false},'second');
 applyMissionEffect(c.region,{},c.run,{type:'retarget',group:'attackers',attackGroup:'second'},'switch');
 moveMissionEntities(c.region,c.run,1/30);assert.equal(c.attacker.missionHoldFire,false);assert.equal(c.attacker.missionEscortStaging,undefined);
});

test('a retarget with its own grace holds fire on the new ward until a pilot has been near it that long',()=>{
 const c=fixture('far');
 applyMissionEffect(c.region,{},c.run,{type:'spawn',group:'second',systemId:'epsilon',position:[0,6000,2000],ships:[{hullId:'cargo',name:'Second'}],hostile:false},'second');
 applyMissionEffect(c.region,{},c.run,{type:'retarget',group:'attackers',attackGroup:'second',escortGraceSeconds:8},'switch');
 const second=findMissionEntities(c.region,c.run,'second')[0],before=health(second);
 Object.assign(c.pilot,{docked:false,x:second.x,y:second.y,z:second.z});
 advance(c,210);assert.equal(health(second),before);
 advance(c,600);assert.ok(health(second)<before);
});

test('missing victim falls back to a nearby flying participant',()=>{
 const c=fixture();c.world.traffic=c.world.traffic.filter(s=>s!==c.ward);Object.assign(c.pilot,{docked:false,x:0,y:6000,z:1700});
 advance(c,1);assert.equal(c.attacker.aggressor,c.pilot.id);assert.equal(c.attacker.npcTarget,null);
});

test('disabled attackers do not pursue; retired attackers clear targeting and do not regain it',()=>{
 const c=fixture();c.attacker.disabled=true;const x=c.attacker.x,z=c.attacker.z;advance(c,60);assert.equal(c.attacker.x,x);assert.equal(c.attacker.z,z);assert.equal(c.attacker.npcTarget,undefined);
 c.attacker.disabled=false;advance(c,1);assert.equal(c.attacker.npcTarget,c.ward.id);retireMissionEntities(c.region,c.run);c.run.stage='success';advance(c,60);
 assert.equal(c.attacker.npcTarget,null);assert.equal(c.attacker.missionHostile,false);
});
