import assert from 'node:assert/strict';
import test from 'node:test';
import {battleTheatre} from './battle-theatres.mjs';
import {hasPartsHull,isCapitalHull} from './capital-hulls.mjs';
import {takeClashCredits} from './clash-aid.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {advanceClashes,requestRouteClash} from './fleet-ops.mjs';
import {npcShipCount} from './fleet-roster.mjs';
import {addPilot,createWorld,tick} from './flight.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {hullRadius} from './formations.mjs';
import {routeClashScale,routeFleetHeadroom} from './route-battle-fleet.mjs';
import {localRouteLanes,routeScene} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {worldRegions} from './world-region.mjs';

const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const waves=world=>world.fleetWaves.filter(wave=>wave.clashId===world.clash.count);

function scene(systemId,year,flags={}){
  const world=createWorld(systemId),region=new Map([[systemId,world]]);
  region.missionGraph={year,flags,resolved:[]};
  worldRegions.set(world,region);
  world.shadowWar=year===2260||year===2261;
  stampWorldWar(world,year,flags,world.shadowWar);
  return world;
}
// Come out of the gate, hear of the battle, and fly to its edge.
function meet(systemId,year,seed){
  const world=seedSimRandom(scene(systemId,year),seed);
  addPilot(world,'one','One');
  const pilot=Object.assign(world.pilots.get('one'),gatePoint(world.gate,0,170,-1850),{docked:false,portId:undefined,yaw:gateYaw(world.gate,Math.PI)});
  world.frontierClock=-500;
  // Sector 14 has room for a battle only between its few passing ships.
  if(systemId==='riftwatch')world.fleetWaves=[];
  // The scene after the first in rotation, as on a second visit.
  advanceClashes(world,0,{});
  world.clash.row=battleTheatre(world).scenes[0];
  if(!requestRouteClash(world,localRouteLanes(world)[0],pilot))return;
  const call=pilot.encounterHail?.text;
  for(let i=0;i<8&&world.clash.phase==='abstract';i++){
    const {center}=world.clash,angle=i*Math.PI/4;
    Object.assign(pilot,{x:center.x+3900*Math.cos(angle),y:center.y,z:center.z+3900*Math.sin(angle)});
    advanceClashes(world,1,{});
  }
  if(world.clash.phase!=='live'||routeClashScale(world,world.clash)?.size!=='warships')return;
  return {world,pilot,call,sides:waves(world)};
}
function battles(systemId,year,wanted=6){
  const found=[];
  for(let seed=1;seed<=60&&found.length<wanted;seed++){const battle=meet(systemId,year,seed);if(battle)found.push(battle);}
  assert.ok(found.length>=wanted,systemId+' '+year+' staged '+found.length);
  return found;
}
const warships=wave=>wave.members.filter(ship=>hasPartsHull(ship.hullId)).map(ship=>ship.hullId);

test('in 2258 Narn and Centauri capital ships meet on the border, each side led by one',()=>{
  for(const systemId of ['ragesh','selari_crossing','gthar_approach','vesari_gate'])for(const {sides,call} of battles(systemId,2258,3)){
    assert.deepEqual(sides.map(wave=>wave.faction).sort(),['centauri','narn']);
    assert.ok(sides.every(wave=>isCapitalHull(wave.members[0].hullId)));
    assert.match(call,/Centauri battleship/);
    assert.match(call,/Narn (?:heavy cruiser|cruisers)/);
  }
});

test('in 2258 EarthForce warships break up raider packs, with destroyers only near Babylon 5 and Sol',()=>{
  const near=new Set(['new_harbor','sol']);
  for(const systemId of ['new_harbor','wayfarer','copper_exchange','riftwatch','meridian_spur','sol']){
    const hulls=new Set();
    for(const {sides,call} of battles(systemId,2258,4)){
      const [pack,earth]=sides;
      assert.deepEqual([pack.faction,earth.faction],['outlaw','earth']);
      assert.deepEqual(warships(pack),[]);
      const [lead,...others]=warships(earth);
      assert.equal(others.length,0);
      hulls.add(lead);
      assert.match(call,/EarthForce (?:cruiser|destroyer) (?:breaking up a raider pack|holding a raider pack off an Earth merchant ship)/);
      assert.match(call,lead==='omega'?/destroyer/:/cruiser/);
    }
    assert.ok([...hulls].every(hull=>hull==='hyperion'||near.has(systemId)&&hull==='omega'),systemId+' '+[...hulls]);
  }
});

test('no theatre stages Narn and Centauri ships in Earth or neutral space before the war, and Babylon 5 stays out of it',()=>{
  for(const systemId of Object.keys(systemProfiles)){
    const theatre=battleTheatre(scene(systemId,2258));
    if(!theatre)continue;
    for(const id of theatre.scenes){
      const {a,b}=routeScene(id);
      if([a,b].includes('narn'))assert.ok(['centauri','narn'].includes(systemProfiles[systemId].culture),systemId+' '+id);
      assert.ok([a,b].every(side=>!['minbari','vorlon','shadow'].includes(side)),systemId+' '+id);
    }
  }
  for(const year of [2258,2259,2260,2261,2262])for(let seed=1;seed<=12;seed++){
    assert.equal(battleTheatre(scene('epsilon',year)).sizes,undefined);
    assert.equal(meet('epsilon',year,seed),undefined);
  }
});

test('a warship battle opens away from the pilot and protected space, inside the ship budget, and leaves a bystander alone',()=>{
  for(const systemId of ['riftwatch','wayfarer','ragesh','selari_crossing'])for(const {world,pilot,sides} of battles(systemId,2258,2)){
    const ships=sides.flatMap(wave=>wave.members);
    for(const ship of ships){
      assert.ok(range(ship,pilot)>=3000);
      assert.ok(encounterPositionClear(world,ship,Math.max(120,hullRadius(ship.hullId))));
      assert.ok(world.sites.filter(site=>['port','gate'].includes(site.kind)).every(site=>range(site,ship)>site.radius+650));
    }
    assert.equal(routeFleetHeadroom(world),0);
    for(let i=0;i<300;i++){
      tick(world,.1);
      assert.ok(npcShipCount(world,{includeIncoming:true})<=shipBudgetFor(world.systemId,world.warLevel));
    }
    assert.ok(waves(world).flatMap(wave=>wave.members).every(ship=>ship.aggressor!==pilot.id));
  }
});

test('the battle ends by itself with both warships free to leave',()=>{
  const [{world,pilot}]=battles('ragesh',2258,1),{center}=world.clash;
  assert.ok(world.clash.duration<=220);
  Object.assign(pilot,{x:center.x,y:center.y+3500,z:center.z,vx:0,vy:0,vz:0});
  assert.deepEqual(takeClashCredits(world.clash),[],'watching earns nothing');
  advanceClashes(world,world.clash.duration,{});
  assert.ok(world.clash.endedAt!=null);
  assert.ok(waves(world).flatMap(wave=>wave.members).filter(ship=>!ship.destroyed).every(ship=>ship.retreating));
});

test('no battle starts while hunters are after a pilot',()=>{
  const world=seedSimRandom(scene('ragesh',2258),1),lane=localRouteLanes(world)[0];
  addPilot(world,'one','One');
  const pilot=Object.assign(world.pilots.get('one'),gatePoint(world.gate,0,170,-1850),{docked:false,portId:undefined});
  const hunter={id:'hunter',standingHunterFaction:'narn',aggressor:pilot.id,hull:10,x:0,y:9000,z:0};
  world.raiders=[hunter];
  assert.equal(requestRouteClash(world,lane,pilot),false);
  hunter.withdrawal='approach';
  assert.equal(requestRouteClash(world,lane,pilot),true);
});

test('later chapters bring capital ships to the border and the lanes that chapter uses',()=>{
  for(const [systemId,year] of [['vesari_gate',2259],['gthar_approach',2259],['new_harbor',2259],['wayfarer',2260],['copper_exchange',2260]])
    for(const {sides} of battles(systemId,year,2))
      assert.ok(sides.some(wave=>wave.members.some(ship=>hasPartsHull(ship.hullId)||ship.hullId==='shadow-vessel')),systemId+' '+year);
});
