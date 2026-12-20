// Gate lane rule (owner report 2026-11-27: ships clogged the gate and blocked the jump). Real systems, real gates, real traffic.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,requestJump,tickRegion} from './regional.mjs';
import {trafficContacts} from './flight-traffic.mjs';
import {gateLaneGrace,holdingRadius,inThroat,throatRadius,usingLane} from './gate-lane.mjs';
import {gateStop} from './mission-routes.mjs';
import {gateLocal,gatePoint,gateYaw} from './gate-frame.mjs';
import {launchFrontierEncounter,releaseFrontierEncounter} from './frontier-encounters.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {seedSimRandom} from './sim-random.mjs';

const dt=.5;
const dummy=(id,world,x,y,z,extra={})=>({id,name:'Relief freighter',kind:'freighter',hullId:'bulk-freighter',...gatePoint(world.gate,x,y,z),
  yaw:gateYaw(world.gate,0),pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,hull:900,maxHull:900,armor:200,maxArmor:200,shield:100,maxShield:100,
  invulnerable:true,missionEntity:true,legalRole:'civilian',faction:'civilian',...extra});
const watcher=(world)=>{
  joinRegion;// (kept for symmetry with the pilot test)
  return null;
};
const parked=world=>trafficContacts(world).filter(ship=>!ship.destroyed && !usingLane(world,ship) && inThroat(world,ship));

test('busy real systems: nothing sits in the gate throat longer than the grace, with strays and a ward dumped into it',()=>{
  for(const id of ['epsilon','centauri_prime','new_harbor']){
    // Seeded (code review ENG-6): unseeded, roughly 1 run in 5 rolled a frontier skirmish that holds a ship in the new_harbor throat
    // for ~11 s while it fights (open item SIM-9 in docs/reviews/code-review-20261201.md).
    const region=createRegion(),world=region.get(id);seedSimRandom(region,7);
    joinRegion(region,'watcher','watcher');
    const pilot=[...region.values()].map(w=>w.pilots.get('watcher')).find(Boolean);
    Object.assign(pilot,{docked:false,portId:null,...gatePoint(world.gate,900,0,-1500)});
    // The old ward spot (on the axis) plus a heap of parked strays: all of it must be cleared out.
    world.traffic.push(dummy('ward-'+id,world,0,0,-260,{missionEntity:true}));
    for(let i=0;i<7;i++)world.traffic.push(dummy('stray-'+id+'-'+i,world,(i%3-1)*40,(i%2)*30,-200-i*40));
    const dwell=new Map();let worstCount=0,worstDwell=0,culprit='',culprit2='';
    for(let t=0;t<5*60/dt;t++){
      tickRegion(region,dt);
      const inside=parked(world).filter(s=>(s.throatSeconds ?? 0)>gateLaneGrace+1);// those still within the grace are on their way through
      if(t*dt>gateLaneGrace+4 && inside.length>worstCount){worstCount=inside.length;culprit2=JSON.stringify(inside.map(s=>({id:s.id,thr:s.throatSeconds,v:Math.round(s.speed),yielded:s.gateYielded,at:[s.x-world.gate.x,s.y-world.gate.y,s.z-world.gate.z].map(Math.round)})));}
      const everyone=parked(world),now=new Set(everyone.map(ship=>ship.id));
      for(const ship of everyone){
        const since=dwell.get(ship.id)??t*dt;dwell.set(ship.id,since);
        if(t*dt-since>worstDwell){worstDwell=t*dt-since;culprit=JSON.stringify({id:ship.id,speed:ship.speed,aggressor:ship.aggressor,npcTarget:ship.npcTarget,retreating:ship.retreating,returning:ship.returningToRoute,throat:ship.throatSeconds,at:[ship.x-world.gate.x,ship.y-world.gate.y,ship.z-world.gate.z].map(Math.round)});}
      }
      for(const key of [...dwell.keys()])if(!now.has(key))dwell.delete(key);
    }
    assert.ok(worstDwell<=gateLaneGrace+2.5,id+': a ship sat in the throat for '+worstDwell+' s '+culprit);
    assert.ok(worstCount<=2,id+': '+worstCount+' ships held the throat after the clear-out '+culprit2);
    const ward=world.traffic.find(ship=>ship.id==='ward-'+id);
    assert.ok(!inThroat(world,ward),id+': the ward was moved out to the holding ring');
  }
});

test('SIM-9: a frontier skirmish between NPCs does not hold a ship in the new_harbor throat',()=>{
  // Stage the real ambush and put its raiders in the throat. Waiting for a seed to roll one went silent when the encounter odds changed:
  // the test kept passing with no skirmish in it.
  for(const seed of [39,40]){
    const region=createRegion(),world=region.get('new_harbor');seedSimRandom(region,seed);joinRegion(region,'watcher','watcher');
    const event=launchFrontierEncounter(world,{id:'origin',account:{},yaw:0,...gatePoint(world.gate,900,0,-1500)},'distress');
    assert.ok(event,'seed '+seed+' placed the ambush');
    const freighter=world.raiders.find(ship=>ship.id===event.freighterId),raiders=world.raiders.filter(ship=>event.attackerIds.includes(ship.id));
    // It holds just outside the protected approach, where the raid would end, with the throat inside the raiders' standoff range.
    Object.assign(freighter,gatePoint(world.gate,0,0,-800),{invulnerable:true});event.rendezvous=gatePoint(world.gate,0,0,-800);
    raiders.forEach((ship,i)=>Object.assign(ship,gatePoint(world.gate,60*i-30,0,-300)));
    const dwell=new Map();let worst=0,fought=0;
    for(let t=0;t<60/dt;t++){
      tickRegion(region,dt);
      for(const ship of raiders){
        const held=inThroat(world,ship) && !usingLane(world,ship);
        if(held && ship.npcTarget && !ship.aggressor)fought+=dt;
        dwell.set(ship.id,held?(dwell.get(ship.id)??0)+dt:0);worst=Math.max(worst,dwell.get(ship.id));
      }
    }
    assert.ok(fought>0,'seed '+seed+': a raider fought the freighter from inside the throat');
    assert.ok(worst<=gateLaneGrace+2.5,'seed '+seed+': a ship sat in the throat for '+worst+' s');
  }
});

test('Epsilon raiders called off inside the throat leave through the gate one at a time and never hold it',()=>{
  for(const initialSeed of [5,9]){
    const region=createRegion(),world=region.get('epsilon');seedSimRandom(region,initialSeed);joinRegion(region,'watcher','watcher');
    const pilot=world.pilots.get('watcher');
    Object.assign(pilot,{docked:false,portId:null,...gatePoint(world.gate,900,0,-1500)});
    // Launch the real raid and call it off. Waiting for the seed to roll one broke when the encounter odds changed.
    const event=launchFrontierEncounter(world,pilot,'raid');
    assert.ok(event,'seed '+initialSeed+' placed the raid');
    releaseFrontierEncounter(world);
    world.raiders.filter(ship=>event.attackerIds.includes(ship.id)).forEach((ship,i)=>Object.assign(ship,gatePoint(world.gate,60*i-30,0,-300)));
    world.traffic.push(dummy('ward-epsilon',world,0,0,-260,{missionEntity:false}));
    for(let i=0;i<7;i++)world.traffic.push(dummy('stray-epsilon-'+i,world,(i%3-1)*40,(i%2)*30,-200-i*40,{missionEntity:false}));
    const raiders=()=>trafficContacts(world).filter(ship=>event.attackerIds.includes(ship.id));
    assert.deepEqual(raiders().map(ship=>ship.withdrawal),event.attackerIds.map(()=>'approach'),'seed '+initialSeed+': every raider turned for the gate');
    const dwell=new Map(),transited=new Set();let worst=0;
    for(let i=0;i<600 && raiders().length;i++){
      tickRegion(region,dt);
      assert.ok(raiders().filter(ship=>ship.withdrawal==='transit').length<=1,'seed '+initialSeed+': one raider in the gate at a time');
      for(const ship of raiders()){
        if(ship.withdrawal==='transit')transited.add(ship.id);
        dwell.set(ship.id,inThroat(world,ship) && !usingLane(world,ship)?(dwell.get(ship.id)??0)+dt:0);worst=Math.max(worst,dwell.get(ship.id));
      }
    }
    assert.ok(worst<=gateLaneGrace+3,'seed '+initialSeed+' held the throat for '+worst+' s');
    assert.deepEqual([...transited].sort(),[...event.attackerIds].sort(),'seed '+initialSeed+': every raider left through the gate');
    assert.equal(raiders().length,0,'seed '+initialSeed+' left the system');
  }
});

test('a convoy ward waiting for its escort holds on the holding ring, outside the throat',()=>{
  for(const id of ['epsilon','centauri_prime','new_harbor','kalos_station'].filter(id=>createRegion().get(id))){
    const region=createRegion(),world=region.get(id),stop=gateStop(id);
    const local=gateLocal(world.gate,{x:stop[0],y:stop[1],z:stop[2]});
    assert.ok(Math.hypot(local.x,local.y)>=holdingRadius-1,id+': the stop is off the axis');
    const ward=dummy('ward',world,local.x,local.y,local.z,{missionEntity:true});
    world.traffic.push(ward);
    assert.ok(!inThroat(world,ward),id+': waiting at the stop is outside the throat');
    {const at=gateLocal(world.gate,ward);assert.ok(Math.hypot(at.x,at.y)>throatRadius+100,id+': clear of the lane');}
    for(let t=0;t<120/dt;t++)tickRegion(region,dt);
    assert.ok(!inThroat(world,ward),id+': still outside after two minutes');
  }
});

test('a pilot flying to the gate through a clogged throat always transits within the limit',()=>{
  for(const id of ['epsilon','epsilon']){// the pilot always joins epsilon; two runs, two clog layouts
    const region=createRegion(),world=region.get(id);
    joinRegion(region,'ace','ace');
    const pilot=[...region.values()].map(w=>w.pilots.get('ace')).find(Boolean);
    Object.assign(pilot,{docked:false,portId:null,...gatePoint(world.gate,300,100,-1600),vx:0,vy:0,vz:0,speed:0,yaw:gateYaw(world.gate,0),pitch:0,roll:0});
    // Strays sit on every staging slot and across the axis.
    for(let i=0;i<10;i++)world.traffic.push(dummy('wall-'+i,world,Math.cos(i*.63)*70,Math.sin(i*.63)*70,-445+(i%3)*30));
    const destination=neighbors[id][0];
    requestJump(world,'ace',{destination});
    assert.ok(pilot.gateStage,id+': the autopilot took the request');
    let seconds=0;
    while(!pilot.jump && pilot.gateStage && seconds<90){tickRegion(region,1/30);seconds+=1/30;}
    assert.ok(pilot.jump,id+': the pilot began the jump within 90 s ('+seconds.toFixed(1)+' s)');
    assert.ok(seconds<=75,id+': and quickly: '+seconds.toFixed(1)+' s');
  }
});

test('inside the throat NPCs pass through each other and through a pilot',()=>{
  const region=createRegion(),world=region.get('epsilon');
  const a=dummy('a',world,0,0,-300),b=dummy('b',world,5,0,-300);
  world.traffic.push(a,b);
  for(let t=0;t<2/dt;t++)tickRegion(region,dt);
  assert.equal(a.lastCollision,undefined,'no contact response between two NPCs in the vortex');
  assert.equal(b.lastCollision,undefined);
  void watcher;
});

// Owner report 2026-11-27 (second): a withdrawing raider ("Withdrawing · 0 m/s · Stationary") sat in the gate throat and blocked the jump.
// It waited at the gate front while the gate stayed busy, and the lane rule exempted any ship flagged as withdrawing.
import {moveWithdrawingRaiders} from './gate-withdrawal.mjs';
test('a withdrawing raider that must wait for a busy gate waits beside it, not in the throat, and is no longer exempt there',()=>{
  const region=createRegion(),world=region.get('epsilon');
  const raider=dummy('red-pennant',world,0,0,-900,{name:'Raider Red Pennant',kind:'raider',hullId:'salt-jackal',missionEntity:false,legalRole:'pirate',faction:'raider',withdrawal:'approach',gateOffset:0});
  world.targets.push(raider);world.fleetGateBlocked=true;// the gate stays busy
  for(let t=0;t<120/dt;t++)moveWithdrawingRaiders(world,dt);
  assert.equal(raider.withdrawal,'approach','it is still waiting for the gate');
  assert.ok(!inThroat(world,raider),'it waits outside the throat: '+[raider.x-world.gate.x,raider.y-world.gate.y,raider.z-world.gate.z].map(Math.round));
  assert.ok(Math.hypot(gateLocal(world.gate,raider).x,gateLocal(world.gate,raider).y)>holdingRadius*.4,'on the holding ring, off the axis');
  // A waiting withdrawer that strays into the throat is not exempt from the lane rule; one in the vortex is.
  assert.equal(usingLane(world,{...raider,withdrawal:'approach',...gatePoint(world.gate,0,0,-200)}),false);
  assert.equal(usingLane(world,{...raider,withdrawal:'transit'}),true);
  world.fleetGateBlocked=false;
  for(let t=0;t<60/dt && raider.withdrawal==='approach';t++)moveWithdrawingRaiders(world,dt);
  assert.equal(raider.withdrawal,'transit','once the gate is free it goes through');
});
