import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,tick,snapshot} from './flight.mjs';
import {captureShipStarts} from './flight-collisions.mjs';
import {driveSockets,plumeLength} from './drive-plume.mjs';
import {fleetFits} from './fleet-roster.mjs';
import {stepHeatHazards} from './heat-hazards.mjs';
import {startTestDuel} from './pilot-duels.fixture.mjs';
import {destroyShip} from './ship-destruction.mjs';
import {createDrone} from './flight-combat.mjs';
import {hotWreckLobes,flameBubble} from './wreck-fireballs.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {weapons} from './flight-content.mjs';
import {launchFrame} from './combat-vectors.mjs';

const frame=1/30;
const field={x:5400,y:1300,z:0};
const health=ship=>ship.shield+ship.armor+ship.hull;
function stage(){
  const world=createWorld();
  Object.assign(world,{targets:[],traffic:[],sites:[],flyPilot:()=>{}});
  return world;
}
function pilotAt(world,id,pose){
  addPilot(world,id,id,'meridian-courier');
  const pilot=world.pilots.get(id);
  Object.assign(pilot,pose);
  return pilot;
}
function capital(world,pose=field,id='narn',hullId='gquan'){
  const fit=fleetFits[hullId];
  const ship={...pose,id,name:fit.name,hullId,kind:'escort',yaw:0,pitch:0,roll:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield};
  world.traffic.push(ship);
  return ship;
}
function advance(world,count,dt=frame){for(let i=0;i<count;i++)tick(world,dt);}
function step(world,dt,move){
  const starts=captureShipStarts(world,world.traffic);
  ++world.tick;
  move(dt);
  stepHeatHazards(world,world.targets,world.traffic,starts,dt);
}
function firstFireball(event,age,index=0){
  const lobe=hotWreckLobes(event,shipBoxes(event))[index];
  const {travel}=flameBubble(event,lobe,age);
  const center=launchFrame(event,lobe.vent);
  const dir=lobe.capital?launchFrame({x:0,y:0,z:0,yaw:event.yaw,pitch:event.pitch,roll:event.roll},lobe.dir):{x:lobe.dir[0],y:lobe.dir[1],z:lobe.dir[2]};
  const drift=event.blastClass==='capital'?age:0;
  return {x:center.x+dir.x*travel+event.vx*drift,y:center.y+dir.y*travel+event.vy*drift,z:center.z+dir.z*travel+event.vz*drift};
}

test('a moving G’Quan’s three engine cones burn a Meridian in flight without filling the spaces between their tips',()=>{
  const world=stage(),ship=capital(world);
  ship.from={...field};ship.to={...field,z:980};ship.progress=0;
  const sockets=driveSockets('gquan')[0];
  const victims=sockets.map(([x,y,z],i)=>pilotAt(world,'pilot'+i,{x:ship.x+x,y:ship.y+y,z:ship.z+z-38}));
  const miss=pilotAt(world,'miss',{x:ship.x,y:ship.y-5,z:ship.z-163});
  world.flyPilot=p=>{p.z=ship.z-163;};
  advance(world,30);
  for(const pilot of victims){
    assert.ok(pilot.shield<pilot.maxShield-30,pilot.id);
    assert.equal(pilot.damageLog?.at(-1).kind,'hazard');
    assert.equal(pilot.damageLog?.at(-1).attacker,ship.name);
  }
  assert.equal(miss.shield,miss.maxShield);
  assert.equal(ship.hull,ship.maxHull);
});

test('swept exhaust catches a fast end-to-end crossing and respects the taper, stern, and disabled state',()=>{
  const world=stage(),ship=capital(world),[x,y,z]=driveSockets('gquan')[0][0];
  ship.yaw=Math.PI/2;
  const near=launchFrame(ship,[x,y,z-34]),past=launchFrame(ship,[x,y,z-plumeLength(9.76042781,.9,0,false)-2]);
  const fast=pilotAt(world,'fast',{...near,z:near.z-8}),miss=pilotAt(world,'past',past);
  for(let i=0;i<30;i++)step(world,frame,dt=>{
    for(const s of [ship,fast,miss])s.x+=90*dt;
  });
  assert.equal(fast.shield,fast.maxShield);
  step(world,frame,dt=>{
    for(const s of [ship,fast,miss])s.x+=90*dt;
    fast.z+=16;
  });
  assert.ok(fast.shield<fast.maxShield);
  assert.equal(miss.shield,miss.maxShield);
  ship.disabled=true;
  const before=fast.shield;
  step(world,frame,dt=>{ship.x+=90*dt;fast.x+=90*dt;fast.z-=8;});
  assert.equal(fast.shield,before);
});

test('held engine heat matches a strong beam and gives equivalent exposure at 30 and 60 Hz',()=>{
  function run(hz){
    const world=stage(),ship=capital(world),[x,y,z]=driveSockets('gquan')[0][0];
    const victim=pilotAt(world,'pilot',{x:ship.x+x,y:ship.y+y,z:ship.z+z-24});
    const starting=health(victim);
    for(let i=0;i<hz;i++)step(world,1/hz,dt=>{ship.z+=90*dt;victim.z+=90*dt;});
    return starting-health(victim);
  }
  const at30=run(30),at60=run(60),beam=weapons.rangerNeutron;
  assert.ok(at30>beam.damage/beam.beamSeconds*.7 && at30<beam.damage/beam.beamSeconds*1.4,`${at30} raw exposed health loss`);
  assert.ok(Math.abs(at30-at60)<1,`${at30} versus ${at60}`);
});

test('a reversing hull heats from the rendered bow pair and a masked hull emits no hazard',()=>{
  const world=stage(),ship=capital(world,field,'cruiser','hyperion'),[x,y,z]=driveSockets('hyperion')[1][0];
  const victim=pilotAt(world,'pilot',{x:ship.x+x,y:ship.y+y,z:ship.z+z+4});
  const behind=pilotAt(world,'behind',{x:ship.x+x,y:ship.y+y,z:ship.z-20});
  const reversing=dt=>{for(const contact of [ship,victim,behind])contact.z-=45*dt;};
  for(let i=0;i<20;i++)step(world,frame,reversing);
  assert.ok(victim.shield<victim.maxShield);
  assert.equal(behind.shield,behind.maxShield);
  const before=victim.shield;
  ship.shrouded=true;
  step(world,frame,reversing);
  assert.equal(victim.shield,before);
});

test('player exhaust observes duels and protects docked, jumping, safe-space, neutral and NPC ships',()=>{
  const world=stage(),source=pilotAt(world,'source',field),[x,y,z]=driveSockets('meridian')[0][0];
  source.drivePlume=1;
  const inside={x:source.x+x,y:source.y+y,z:source.z+z-4};
  const victim=pilotAt(world,'duelist',inside),wing=pilotAt(world,'wing',inside);
  const npc=capital(world,inside,'civilian','hyperion');
  startTestDuel(world,source,victim);
  const move=()=>{};
  for(let i=0;i<10;i++)step(world,frame,move);
  assert.ok(victim.shield<victim.maxShield);
  assert.equal(wing.shield,wing.maxShield);
  assert.equal(npc.shield,npc.maxShield);
  const before=health(victim);
  for(const protection of [{docked:true},{jump:{phase:'departing'}},{trainingRecoverySeconds:1}]){
    Object.assign(victim,protection);
    step(world,frame,move);
    for(const key of Object.keys(protection))delete victim[key];
  }
  world.sites.push({...inside,kind:'port',radius:30});
  step(world,frame,move);
  assert.equal(health(victim),before);
  assert.equal(source.shield,source.maxShield);
});

test('one detonation followed by flame heat damages a new arrival, but never replays its pressure front',()=>{
  const world=stage(),wreck=capital(world);
  wreck.vz=40;
  destroyShip(world,wreck,null);
  const event=world.impacts[0];
  const sheltered=pilotAt(world,'outside-plasma',{...field,y:field.y-480});
  advance(world,89);
  assert.equal(event.detonated,false);
  const before=health(sheltered);
  advance(world,1);
  assert.equal(event.detonated,true);
  const after=health(sheltered);
  assert.ok(after<before);
  const entrant=pilotAt(world,'entrant',firstFireball(event,.35));
  advance(world,17);
  assert.ok(entrant.shield<entrant.maxShield);
  assert.equal(entrant.damageLog?.at(-1).weapon,'Burning wreckage');
  assert.equal(health(sheltered),after);
  assert.equal(sheltered.damageLog.length,1);
  advance(world,61);
  assert.ok(snapshot(world).impacts.some(hit=>hit.id===event.id),'arrivals can see an active capital heat event past the normal afterglow');
  advance(world,90);
  assert.ok(!snapshot(world).impacts.some(hit=>hit.id===event.id));
  const late=pilotAt(world,'late',firstFireball(event,3,19));
  advance(world,15);
  assert.equal(late.shield,late.maxShield);
});

test('a swept light-wreck crossing hits between samples and flame dwell agrees at 30 and 60 Hz',()=>{
  function start(hz){
    const world=stage(),wreck=capital(world,field,'small','frazi');
    const dt=1/hz;
    destroyShip(world,wreck,null);
    const event=world.impacts[0];
    assert.equal(event.blastClass,'light');
    advance(world,3*hz,dt);
    assert.ok(event.detonated);
    return {world,dt,event};
  }
  const {world,dt,event}=start(30),center=firstFireball(event,.4);
  advance(world,12);
  const crossing=pilotAt(world,'crossing',{...center,x:center.x-65});
  const witness=pilotAt(world,'miss',{...center,x:center.x+68});
  world.flyPilot=pilot=>{if(pilot===crossing)pilot.x=center.x+65;};
  tick(world,dt);
  assert.ok(crossing.shield<crossing.maxShield);
  assert.equal(witness.shield,witness.maxShield);
  function dwell(hz){
    const {world,dt,event}=start(hz);
    const pilot=pilotAt(world,'pilot',firstFireball(event,.35));
    advance(world,hz/2,dt);
    return pilot.maxShield-pilot.shield;
  }
  const at30=dwell(30),at60=dwell(60);
  assert.ok(at30>0);
  assert.ok(Math.abs(at30-at60)<1,`${at30} versus ${at60}`);
});

test('anonymous heat keeps mission guards and never credits a player kill',()=>{
  const world=stage(),source=capital(world),[x,y,z]=driveSockets('gquan')[0][0];
  const make=(id,fields)=>({id,name:id,x:source.x+x,y:source.y+y,z:source.z+z-24,kind:'escort',hullId:'frazi',hull:5,maxHull:100,armor:0,shield:0,maxShield:0,...fields});
  const pilot=pilotAt(world,'viewer',{...field,x:field.x+1000});
  const objective=make('derelict',{missionDerelict:true,disabled:true});
  const canon=make('canon',{invulnerable:true});
  const guarded=make('ward',{friendGuard:true});
  const exposed=make('exposed',{canDisable:false});
  world.traffic.push(objective,canon,guarded,exposed);
  const before=structuredClone(pilot.account.combatRecord);
  for(let i=0;i<15;i++)step(world,frame,dt=>{for(const ship of world.traffic)ship.z+=90*dt;});
  assert.ok(exposed.destroyed);
  assert.equal(exposed.finisherId,undefined);
  assert.equal(world.impacts.at(-1).ownerId,null);
  for(const ship of [objective,canon,guarded])assert.equal(ship.hull,5);
  assert.deepEqual(pilot.account.combatRecord,before);
});

test('cosmetic wrecks stay harmless and a player-caused wreck cannot damage a bystander',()=>{
  for(const cosmetic of [false,true]){
    const world=stage();
    const owner=pilotAt(world,'owner',{...field,x:field.x+1200});
    const wreck={...createDrone('small','Drone wreck',field.x,field.y,field.z,100,8),hullId:'frazi',hull:0,hp:0};
    destroyShip(world,wreck,owner.id,undefined,{cosmetic});
    const event=world.impacts[0];
    advance(world,90);
    const at=firstFireball(event,.35);
    const bystander=pilotAt(world,'wing',at);
    Object.assign(owner,at);
    advance(world,17);
    assert.equal(bystander.shield,bystander.maxShield);
    if(cosmetic)assert.equal(owner.shield,owner.maxShield);
    else assert.ok(owner.shield<owner.maxShield);
  }
});
