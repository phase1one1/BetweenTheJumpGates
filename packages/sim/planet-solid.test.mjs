// Planets are solid (owner 2026-12-03): ships cannot pass through the globe, weapons stop at its surface, NPCs steer round it and do
// not fire into it. Real hulls, real weapons, the real world tick; the planet is the one from planet-flight.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,setInput,tick} from './flight.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {trafficWeapon,trafficContacts} from './flight-traffic.mjs';
import {flyToward} from './npc-performance.mjs';
import {closestContact} from './combat-strike.mjs';
import {planetBlocks,planetBody,planetDetour,planetSolid,planetWall} from './planet-flight.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {seedSimRandom} from './sim-random.mjs';

const DT=1/30,SHELL=planetBody.radius+planetBody.clearance;
const centre=planetBody,dist=p=>Math.hypot(p.x-centre.x,p.y-centre.y,p.z-centre.z);
// A point on the shell at `degrees` round the planet from the +x side, in the x-z plane through its centre.
const onShell=(degrees,altitude=planetBody.clearance)=>{const a=degrees*Math.PI/180,r=planetBody.radius+altitude;return {x:centre.x+r*Math.cos(a),y:centre.y,z:centre.z+r*Math.sin(a)};};
const aim=(from,to)=>{const d=[to.x-from.x,to.y-from.y,to.z-from.z],l=Math.hypot(...d);return {yaw:Math.atan2(d[0],d[2]),pitch:Math.asin(d[1]/l)};};

function arena(){
  const world=createWorld('epsilon');seedSimRandom(world,2026);world.testMode=true;world.targets=[];world.traffic=[];world.ambientTraffic=[];
  return world;
}
function npcAt(world,hullId,at,extra={}){
  const fit=fleetFits[hullId];
  const npc={id:'npc-'+hullId,name:hullId,kind:'raider',hullId,...at,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,responseDelay:0,...extra};
  commissionCaptain(npc,'pirate',undefined,'standard','epsilon');
  world.traffic.push(npc);
  return npc;
}
function pilotAt(world,at){
  addPilot(world,'p','Pilot','white-star-ranger');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:false,portId:null,...at,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,legalId:'seat:p'});
  return pilot;
}

test('geometry: the wall, the line test and the tangent waypoint',()=>{
  const world=arena();
  const near=onShell(0,2000),far=onShell(180,2000),axis={x:-1,y:0,z:0};
  const wall=planetWall(world,near,axis,1e6);
  assert.ok(Math.abs(wall-2000)<1e-6,'enters at the surface');
  assert.equal(planetWall(world,near,{x:1,y:0,z:0},1e6),null,'moving away');
  assert.equal(planetWall(world,near,axis,wall-1),null,'too short to reach');
  assert.ok(planetBlocks(world,near,far));
  assert.ok(!planetBlocks(world,near,onShell(10,2000)));
  const detour=planetDetour(near,far);
  assert.ok(detour && dist(detour)>=SHELL+160,'a waypoint outside the shell');
  assert.ok(!planetBlocks(world,near,detour),'the leg to the waypoint is clear');
  assert.equal(planetDetour(near,onShell(10,2000)),null,'no detour when the line is clear');
  assert.ok(planetSolid(world));
  assert.ok(!planetSolid({combatSpace:true}) && !planetSolid({hyper:true}));
  assert.equal(planetWall({combatSpace:true},near,axis,1e6),null,'an ambush space has no planet');
});

test('a ship told to fly to a point behind the planet goes round it and arrives',()=>{
  for(const hullId of ['omega','vorchan','starfury']){
    const craft={id:'t',hullId,...onShell(0,1500),vx:0,vy:0,vz:0,yaw:0,pitch:0};
    const goal=onShell(180,1500),destination=[goal.x,goal.y,goal.z];
    let arrived=false,tooClose=Infinity;
    for(let t=0;t<900/DT && !arrived;t++){
      flyToward(craft,destination,Infinity,DT,{avoidPlanet:true});
      tooClose=Math.min(tooClose,dist(craft));
      arrived=Math.hypot(craft.x-goal.x,craft.y-goal.y,craft.z-goal.z)<150;
    }
    assert.ok(arrived,hullId+' arrives');
    assert.ok(tooClose>planetBody.radius+planetBody.clearance,hullId+' never entered the shell: '+tooClose);
  }
});

test('a hunter on the far side flies round the planet to the pilot and is never inside the shell',()=>{
  for(const hullId of ['omega','vorchan','starfury']){
    const world=arena(),pilot=pilotAt(world,onShell(0,600));
    pilot.shield=pilot.armor=1e6;pilot.hull=pilot.maxHull=1e6;
    const npc=npcAt(world,hullId,onShell(70,600),{aggressor:'p',alertSeconds:3600});
    let nearest=Infinity,worst=Infinity;
    for(let t=0;t<240/DT;t++){
      setInput(world,'p',{seq:t+1,thrust:0});tick(world,DT);
      worst=Math.min(worst,dist(npc));
      nearest=Math.min(nearest,Math.hypot(npc.x-pilot.x,npc.y-pilot.y,npc.z-pilot.z));
    }
    assert.ok(worst>=SHELL-1e-6,hullId+' stayed out of the shell: '+worst);
    assert.ok(nearest<3200,hullId+' closed to its stand-off band round the planet: '+nearest);
  }
});

test('an NPC holds fire when the planet is in the line of fire, and fires when it is clear',()=>{
  const shots=(degrees)=>{
    const world=arena(),pilot=pilotAt(world,onShell(0,78));
    pilot.shield=pilot.armor=1e6;pilot.hull=pilot.maxHull=1e6;
    const npc=npcAt(world,'omega',onShell(degrees,78),{aggressor:'p',alertSeconds:3600});
    const range=Math.hypot(npc.x-pilot.x,npc.y-pilot.y,npc.z-pilot.z);
    assert.ok(range<trafficWeapon(npc).range,'in weapon range ('+Math.round(range)+' m)');
    const seen=new Set();
    for(let t=0;t<20/DT;t++){
      Object.assign(npc,{...onShell(degrees,78),vx:0,vy:0,vz:0,alertSeconds:3600,aggressor:'p'});
      setInput(world,'p',{seq:t+1,thrust:0});tick(world,DT);
      for(const s of world.shots)if(s.ownerId===npc.id)seen.add(s.id);
    }
    return {fired:seen.size,blocked:planetBlocks(world,npc,pilot)};
  };
  const behind=shots(30),clear=shots(12);
  assert.ok(behind.blocked && !clear.blocked,'geometry: 30 degrees round is behind the limb, 12 is not');
  assert.equal(behind.fired,0,'no shot into the planet');
  assert.ok(clear.fired>0,'a clear line still draws fire');
});

test('the pilot cannot hit a ship behind the planet, and still hits one in the clear',()=>{
  const outcome=(degrees)=>{
    const world=arena(),pilot=pilotAt(world,onShell(0,78));
    const npc=npcAt(world,'omega',onShell(degrees,78),{});
    const total=ship=>ship.hull+ship.armor+ship.shield;
    const before=total(npc);let wallImpacts=0;
    for(let t=0;t<12/DT;t++){
      Object.assign(npc,{...onShell(degrees,78),vx:0,vy:0,vz:0,aggressor:null,npcTarget:null,alertSeconds:0,disabled:false});
      Object.assign(pilot,aim(pilot,npc),{vx:0,vy:0,vz:0,x:onShell(0,78).x,y:onShell(0,78).y,z:onShell(0,78).z});
      setInput(world,'p',{seq:t+1,thrust:0,fire:true,kinetic:true});tick(world,DT);
      pilot.capacitor=pilot.maxCapacitor??pilot.capacitor;
      wallImpacts+=world.impacts.filter(i=>i.tick===world.tick&&i.layer==='structure'&&!i.targetId).length;
    }
    return {lost:before-total(npc),wallImpacts,fired:world.serial};
  };
  const behind=outcome(30),clear=outcome(8);
  assert.equal(behind.lost,0,'nothing behind the planet is damaged');
  assert.ok(behind.wallImpacts>0,'rounds end in an impact at the surface');
  assert.ok(clear.lost>0,'a clear line still hits');
});

test('hitscan and beam contacts stop at the surface: closestContact reports the wall, not the ship behind it',()=>{
  const world=arena(),from=onShell(0,2000);
  const target={id:'behind',kind:'raider',hullId:'omega',...onShell(180,2000),vx:0,vy:0,vz:0,yaw:0,pitch:0,hull:100,maxHull:100};
  world.targets.push(target);
  const axis={x:-1,y:0,z:0},weapon={radius:1};
  const hit=closestContact(world,from,axis,20000,weapon);
  assert.equal(hit.target,undefined);
  assert.ok(Math.abs(hit.range-2000)<1e-6,'range ends at the surface '+hit.range);
  const clear=closestContact(world,from,{x:1,y:0,z:0},20000,weapon);
  assert.ok(clear.range>2000,'a line away from the planet is not walled: '+clear.range);
});

test('real traffic: no NPC ends a tick inside the planet shell in any system',()=>{
  const region=createRegion();
  for(let t=0;t<240;t++){
    tickRegion(region,DT);
    for(const [id,world] of region){
      if(!planetSolid(world))continue;
      for(const ship of [...world.targets,...trafficContacts(world)]){
        if(ship.destroyed||ship.docked||ship.inTransit||!Number.isFinite(ship.x))continue;
        assert.ok(dist(ship)>=SHELL-1e-3,id+' '+ship.id+' inside the shell at tick '+t+': '+dist(ship));
      }
    }
  }
});
