import assert from 'node:assert/strict';
import test from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {applyMissionEffect} from './mission-effects.mjs';
import {createRegion} from './regional.mjs';
import {clearFleetSpawn,fleetVelocity} from './fleet-clearance.mjs';
import {hullDistance,hullExtents,compoundSweep} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {formationSlots,hullRadius,clearanceFactor,driftMargin} from './formations.mjs';
import {stationBodies} from './station-bodies.mjs';
import {launchNext,beginLaunch,bayPoint,deckFor} from './carrier-deck.mjs';
import {flyToward} from './npc-performance.mjs';
import {firstBeltAsteroid} from './outer-asteroids.mjs';

const def=missionDefinitions.find(d=>d.id==='ch3-severed-dreams');
const relief=def.nodes.secede.events.find(e=>e.id==='jump-points').effects.filter(e=>e.type==='spawn');
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const hull=(hullId,pose)=>({hullId,kind:'escort',id:hullId,x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,pitch:0,roll:0,hull:100,...pose});

test('rotated fins contribute their entire transverse span and mixed ships have room to bank',()=>{
  const fin={x:10,y:20,z:0,hx:1,hy:2,hz:30,pitch:Math.PI/2};
  const e=hullExtents([fin]);
  assert.ok(Math.abs(e.y-50)<1e-8&&Math.abs(e.z-2)<1e-8);
  assert.ok(Math.abs(e.transverse-Math.hypot(11,50))<1e-8);
  assert.ok(Math.abs(e.radius-Math.hypot(11,50,2))<1e-8);
  const ships=['sharlin','omega','white-star','starfury','hyperion','gquan'];
  for(const shape of ['wedge','screen','echelon','line']){
    const slots=formationSlots(ships,shape);
    for(const [i,a] of slots.entries())for(const [j,b] of slots.entries())if(i<j){
      const clearance=clearanceFactor*(hullRadius(ships[i])+hullRadius(ships[j]))+driftMargin;
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.t-b.t)+1e-8>=clearance);
    }
  }
});

test('Severed Dreams relief preserves clear slots and moves obstructed exits before opening',()=>{
  const region=createRegion(),world=region.get('epsilon');
  const station=stationBodies(world).find(b=>b.id==='station');
  const run={id:'relief',title:def.title,stage:'active',node:'secede',definitionSnapshot:def,members:[],groups:{},receipts:[]};
  const spawn=(effect)=>applyMissionEffect(region,{},run,effect,'spawn-'+effect.group);
  const exits=()=>world.traffic.filter(s=>s.missionRun===run.id).map(s=>{
    const [x,y,z]=s.missionVortex.anchor.map((v,i)=>2*v-[s.x,s.y,s.z][i]);
    return {...s,x,y,z};
  });
  for(const group of relief)spawn(group);
  assert.equal(exits().length,relief.length);
  const first=exits()[0];
  assert.equal(first.x,relief[0].position[0]-35);
  assert.equal(first.z,relief[0].position[2]);
  spawn({...relief[1],group:'blocked',position:[station.x+35,station.y,station.z]});
  spawn({...relief[1],group:'duplicate'});
  const all=exits();
  for(const [i,a] of all.entries()){
    assert.ok(hullDistance(station,a,station.boxes)>hullRadius(a.hullId));
    for(const b of all.slice(i+1))assert.ok(range(a,b)>hullRadius(a.hullId)+hullRadius(b.hullId));
  }
});

test('a real belt obstacle changes the spawn and the course without changing the authored destination',()=>{
  const world=createRegion().get('epsilon'),rock=firstBeltAsteroid(world);
  const ship=hull('omega',{x:rock.x,y:rock.y,z:rock.z});
  clearFleetSpawn(world,ship);
  assert.ok(range(ship,rock)>rock.radius+hullRadius(ship.hullId));
  Object.assign(ship,{x:rock.x-500,y:rock.y,z:rock.z});
  const v=fleetVelocity(world,ship,{x:150,y:0,z:0});
  assert.ok(Math.hypot(v.y,v.z)>1);
  assert.ok(Math.hypot(v.x,v.y,v.z)<=150.0001);
});

test('a cruiser routes around the Babylon 5 drum and rejoins its course',()=>{
  const world=createRegion().get('epsilon'),station=stationBodies(world).find(b=>b.id==='station');
  const ship=hull('hyperion',{x:station.x-900,y:station.y,z:station.z,yaw:Math.PI/2});
  const destination=[station.x+900,station.y,station.z],boxes=shipBoxes(ship);
  for(let i=0;i<600;i++){
    const before={...ship};
    if(flyToward(ship,destination,100,.1,{world})<10)return;
    assert.equal(compoundSweep(before,ship,boxes,station,station,station.boxes),null);
  }
  assert.fail('the cruiser stalled by the station');
});

test('a blocked launch corridor leaves its slot available until the obstruction moves',()=>{
  const world=createRegion().get('epsilon'),parent=hull('omega',{x:0,y:9000,z:1000});
  const bay=bayPoint(parent,0);
  const block=hull('sharlin',{...bay,x:bay.x-90});
  world.traffic.push(parent,block);
  const make=(index,p,hullId)=>index===0?beginLaunch(parent,hull(hullId),p):null;
  assert.equal(launchNext(parent,make,world),null);
  assert.equal(deckFor(parent).slots[0].state,'ready');
  block.y+=1000;
  assert.equal(launchNext(parent,make,world).carrierSlot,0);
});
