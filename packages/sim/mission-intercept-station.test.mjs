import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {trainingResponse} from './flight-combat.mjs';
import {trafficWeapon} from './flight-traffic.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {stepBombard} from './station-combat.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';

test('the grid rejects unreachable draw-fire caps and priority orders without a firing post',()=>{
  const def=structuredClone(missionDefinitions.find(d=>d.id==='ch3-severed-dreams'));
  const node=def.nodes.secede;
  const check=()=>validateMissionDefinitions(missionDefinitions.map(d=>d.id===def.id?def:d));
  node.objective.grid.drawFireCap=node.objective.minDamage+1;
  assert.throws(check,/drawFireCap/);
  delete node.objective.grid.drawFireCap;
  const order=node.events.flatMap(e=>e.effects).find(e=>e.priority&&e.type==='bombard');
  order.group='b5-wing';
  assert.throws(check,/priority bombard/);
});

const orders=missionDefinitions.find(d=>d.id==='ch3-severed-dreams').nodes.secede.enter;
const destroyer=orders.find(e=>e.type==='spawn'&&e.group==='ef-destroyer');
const bombard=orders.find(e=>e.type==='bombard'&&e.group===destroyer.group);
const dt=1/30;

function fixture(intercept=true){
  const region=createRegion(),world=region.get('epsilon');
  world.traffic=[];world.ambientTraffic=[];world.targets=[];
  seedSimRandom(world,2);
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:false,x:30000,y:6000,z:30000});
  const run={id:'test',stage:'active',title:'Station',members:[{id:'p'}],groups:{},receipts:[]};
  const apply=(effect,key)=>applyMissionEffect(region,{},run,effect,key);
  // Start at the actual post so transit and the approach do not affect this check.
  const spawn={...destroyer,position:destroyer.post};
  delete spawn.hostileOnRelease;delete spawn.hold;
  delete spawn.arrival;
  if(intercept)spawn.attackPattern='intercept';else delete spawn.attackPattern;
  apply(spawn,'ship');
  apply({...bombard,delay:0},'order');
  const [ship]=findMissionEntities(region,run,spawn.group);
  ship.responseDelay=0;
  const weapon=trafficWeapon(ship);
  const shots=()=>world.shots.filter(s=>s.ownerId===ship.id&&s.weaponId===weapon.id).length;
  const move=()=>moveMissionEntities(region,run,dt);
  const approach=()=>Object.assign(pilot,{x:ship.x,y:ship.y+600,z:ship.z});
  const cease=()=>apply({type:'ceaseFire',groups:[spawn.group]},'stop');
  return {world,run,ship,pilot,shots,move,approach,cease,apply};
}

test('priority groups keep separate station orders through pilot contact, reload and partial stand-down',()=>{
  const c=fixture();
  const second={...destroyer,position:destroyer.post,group:'second'};
  delete second.arrival;
  c.apply(second,'second');
  for(const group of [destroyer.group,second.group,second.group])
    c.apply({...bombard,group,priority:true},'priority-'+group+'-'+c.run.receipts.length);
  c.run.bombard=JSON.parse(JSON.stringify(c.run.bombard));
  assert.equal(c.run.bombard.length,2);
  c.approach();c.move();
  assert.ok(!c.ship.aggressor&&c.shots()>0);
  const fired=c.shots();
  trainingResponse(c.world,dt);
  assert.equal(c.shots(),fired);
  c.cease();
  assert.deepEqual(c.run.bombard.map(o=>o.group),['second']);
  c.apply({type:'ceaseFire',groups:['second']},'final');
  assert.ok(!c.run.bombard);
});

test('an anchored interceptor attacks the station only when unassigned and shares the main gun cycle in both directions',()=>{
  const c=fixture();
  c.move();
  assert.ok(c.ship.missionAnchored&&c.shots()>0);
  const volley=c.shots();
  c.approach();c.move();
  assert.equal(c.ship.aggressor,c.pilot.id);
  trainingResponse(c.world,dt);
  assert.equal(c.shots(),volley,'switching to the pilot does not reset the gun');
  // Stage a ready gun without moving pilot or target.
  c.ship.responseDelay=0;c.run.bombard.cool[c.ship.id]=0;
  c.move();
  assert.equal(c.shots(),volley,'the station yields to a pilot even when ready');
  // Let the crew identify the pilot and turn the main bank from the station.
  for(let i=0;i<300&&c.shots()===volley;i++){
    c.world.tick++;
    c.move();
    assert.equal(c.shots(),volley,'the station continues to yield while turning');
    trainingResponse(c.world,dt);
  }
  assert.ok(c.shots()>volley);
  const afterPilot=c.shots();
  c.pilot.docked=true;c.move();
  assert.ok(!c.ship.aggressor);
  assert.equal(c.shots(),afterPilot,'switching back to the station respects the pilot salvo cooldown');
});

test('cease-fire cancels an existing exchange and respects subsequent station-only orders',()=>{
  for(const intercept of [true,false]){
    const c=fixture(intercept);
    c.apply({type:'stationFire',systemId:'epsilon',portId:'station',group:destroyer.group},'battery');
    c.apply({type:'ceaseFire',groups:['other']},'unrelated');
    assert.ok(c.run.bombard&&c.run.stationFire);
    c.cease();c.move();
    assert.ok(!c.run.bombard&&!c.run.stationFire);
    assert.equal(c.shots(),0);
    c.apply({...bombard,delay:0},'reissue');c.move();
    assert.equal(c.shots()>0,!intercept);
  }
});

test('fallback requires a free anchored ship with no other order or crossing in progress',()=>{
  const {world,run,ship}=fixture();
  const anchored={...ship,missionAnchored:true,missionPost:null};
  for(const guard of ['aggressor','npcTarget','missionHold','missionHoldFire','missionPost','missionRetiring','inTransit','missionGateIncoming','missionGateRun','missionVortex','missionDeparted','missionWithdrawing','missionFleeing','disabled']){
    assert.equal(stepBombard(world,{...run.bombard,cool:{}},[{...anchored,[guard]:true}],dt,{intercept:true}),0,guard);
  }
  assert.equal(stepBombard(world,run.bombard,[{...anchored,missionAnchored:false}],dt,{intercept:true}),0);
});
