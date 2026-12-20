import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {seedSimRandom} from './sim-random.mjs';

// Exercise the actual Earthforce fighters, away from the gate, station and
// planet. Keep the spawn independent of the episode's current transit cues.
const story=missionDefinitions.find(d=>d.id==='ch3-severed-dreams');
const furies=story.nodes.secede.enter.find(e=>e.group==='ef-furies');
const ward=story.nodes.cutter.enter.find(e=>e.group==='clinic-shuttle');
const position=[0,6000,1600];
function fixture(options={}){
  const region=createRegion(),world=region.get('epsilon');
  seedSimRandom(world,3);
  world.traffic=[];world.ambientTraffic=[];world.targets=[];
  const run={id:'interception',stage:'active',title:'Intercept',policyVersion:2,members:[],groups:{},receipts:[]};
  region.missionOnline=new Set();
  function pilot(id,x,member=true){
    addPilot(world,id,id);
    const p=world.pilots.get(id);
    Object.assign(p,{x,y:6000,z:2000,docked:false,legalId:'seat-'+id});
    if(member){run.members.push({id:p.legalId});region.missionOnline.add(p.legalId);}
    return p;
  }
  const first=pilot('first',50);
  pilot('outsider',0,false).z=1600;
  const effect=(item,key)=>applyMissionEffect(region,{},run,item,key);
  effect({...ward,position:[0,6000,1000]},'ward');
  function spawn(group,overrides={}){
    const item={...furies,group,position,attackGroup:ward.group,attackPattern:'intercept',...overrides};
    delete item.arrival;
    delete item.carrierGroup;
    if(!item.attackGroup)delete item.attackGroup;
    effect(item,group);
    return findMissionEntities(region,run,group);
  }
  const ships=spawn('screen',options);
  const move=()=>moveMissionEntities(region,run,1/30);
  return {region,world,run,first,ships,pilot,effect,spawn,move,ward:findMissionEntities(region,run,ward.group)[0]};
}

test('ward-bound interceptors engage an idle pilot through the normal movement and firing path',()=>{
  const c=fixture();
  let directed=false;
  for(let i=0;i<150&&!directed;i++){
    c.move();tickRegion(c.region,1/30);
    directed=c.world.shots.some(shot=>shot.npcTrafficVictim===c.first.id&&c.ships.some(ship=>ship.id===shot.ownerId));
  }
  assert.ok(directed);
  assert.ok(c.ships.every(s=>s.aggressor===c.first.id&&!s.npcTarget));
});

test('split assignments across independent waves persist on near ties and rebalance after leave and return',()=>{
  const single={ships:[furies.ships[0]]};
  const c=fixture(single),[a]=c.ships,[b]=c.spawn('other',{...single,attackGroup:null});
  const second=c.pilot('second',300);
  c.move();
  assert.deepEqual([a.aggressor,b.aggressor],[c.first.id,second.id]);
  c.run.groups=JSON.parse(JSON.stringify(c.run.groups));
  second.x=0;c.move();
  assert.deepEqual([a.aggressor,b.aggressor],[c.first.id,second.id]);
  c.region.missionOnline.delete(c.first.legalId);c.move();
  assert.deepEqual([a.aggressor,b.aggressor],[second.id,second.id]);
  c.region.missionOnline.add(c.first.legalId);c.move();
  assert.deepEqual(new Set([a.aggressor,b.aggressor]),new Set([c.first.id,second.id]));
  second.disabled=true;c.first.docked=true;c.move();
  assert.equal(a.npcTarget,c.ward.id);
  assert.ok(!b.aggressor&&!b.npcTarget);
});

test('a recent shooter takes priority over a nearer pilot, never a protected or absent pilot',()=>{
  const c=fixture(),[ship]=c.ships,second=c.pilot('second',900);
  c.move();assert.equal(ship.aggressor,c.first.id);
  ship.hull-=1;
  c.world.impacts.push({ownerId:second.id,targetId:ship.id,tick:c.world.tick});
  c.move();assert.equal(ship.aggressor,second.id);
  Object.assign(second,{x:c.world.gate.x,y:c.world.gate.y,z:c.world.gate.z});
  c.move();assert.equal(ship.aggressor,c.first.id);
  c.first.jump={};c.move();assert.equal(ship.npcTarget,c.ward.id);
});

test('bound interceptors honor ward grace, holds, ceasefire and retirement',()=>{
  const c=fixture({hold:true,escortGraceSeconds:5}),[ship]=c.ships;
  c.move();assert.ok(!ship.aggressor&&!ship.npcTarget);
  c.first.x=30000;
  c.effect({type:'release',groups:['screen']},'release');
  c.move();assert.equal(ship.npcTarget,c.ward.id);assert.equal(ship.missionHoldFire,true);
  c.first.x=50;c.move();assert.equal(ship.aggressor,c.first.id);
  c.effect({type:'ceaseFire',groups:['screen']},'cease');
  c.move();assert.ok(!ship.aggressor&&!ship.npcTarget&&ship.missionHoldFire);
  c.effect({type:'release',groups:['screen'],depart:true},'leave');
  c.move();assert.ok(!ship.aggressor&&!ship.npcTarget&&!ship.missionHostile);
});

test('interceptors at a firing post or anchor stay fixed and ignore pilots outside weapon reach',()=>{
  for(const order of [{anchored:true},{post:position}]){
    const c=fixture({...order,ships:[furies.ships[0]]}),[ship]=c.ships;
    c.move();assert.ok(ship.missionAnchored);
    const origin=[ship.x,ship.y,ship.z];
    assert.equal(ship.aggressor,c.first.id);
    c.first.x=30000;c.move();
    assert.equal(ship.npcTarget,c.ward.id);
    assert.deepEqual([ship.x,ship.y,ship.z],origin);
  }
});
