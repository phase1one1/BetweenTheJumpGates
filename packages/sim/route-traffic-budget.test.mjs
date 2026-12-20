import assert from 'node:assert/strict';
import test from 'node:test';
import {stampWorldWar} from './faction-war.mjs';
import {reportedClashSeconds,routeBattleFits} from './fleet-ops.mjs';
import {activeFleetContacts,npcShipCount} from './fleet-roster.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {flyUntilClear,placeAtSlot} from './gate-test-support.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {createRegion,locate,plotCourse,tickRegion} from './regional.mjs';
import {routeClashPairs,routeScene} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';

const ventari='kar_desh_belt',wayfarer='wayfarer';
const flags={'canon.ancientsDeparted':true,'canon.earthLiberated':true,'canon.narnFreed':true};
const postwar=region=>{region.missionGraph={year:2261,flags,resolved:['ch4-into-the-fire']};};
const budget=world=>shipBudgetFor(world.systemId,world.warLevel);
const allScenariosFit=world=>{
  const pairs=routeClashPairs(world);
  return pairs.length>0 && pairs.every(pair=>routeBattleFits(world,pair));
};

test('Ventari opens repeated battle windows while full regional convoys keep their normal routes',()=>{
  const region=seedSimRandom(createRegion(),7),world=region.get(ventari);
  const supply=world.fleetWaves.find(wave=>wave.serviceHome===ventari);
  const smuggling=world.fleetWaves.find(wave=>wave.contractId==='smuggling');
  assert.ok(supply && smuggling);
  for(let i=0;i<30;i++){
    assert.ok(npcShipCount(world)<=budget(world));
    tickRegion(region,1);
  }
  assert.equal(world.campaignYear,2258);
  const before=activeFleetContacts(world).map(craft=>craft.id);
  postwar(region);
  tickRegion(region,1);
  assert.equal(world.campaignYear,2261);
  assert.deepEqual(activeFleetContacts(world).map(craft=>craft.id),before);
  assert.equal(allScenariosFit(world),false);

  let open=false,closedAfterOpening=false,reopened=false,returningFreighter=false,oversizedVisitor=false;
  for(let i=0;i<870;i++){
    const space=allScenariosFit(world);
    if(space && closedAfterOpening)reopened=true;
    if(!space && open)closedAfterOpening=true;
    open ||= space;
    assert.ok(npcShipCount(world)<=budget(world),'cap at tick '+world.tick);
    const visible=new Set(activeFleetContacts(world));
    returningFreighter ||= supply.crossings>=2 && supply.members.some(craft=>visible.has(craft) && craft.kind==='freighter');
    oversizedVisitor ||= world.fleetWaves.some(wave=>!wave.standing && wave.crossings>0 &&
      wave.members.filter(craft=>visible.has(craft)).length>budget(world)-4);
    tickRegion(region,1);
  }
  assert.ok(open && closedAfterOpening && reopened,'normal traffic leaves and returns between encounter windows');
  assert.ok(returningFreighter);
  assert.ok(oversizedVisitor);
  assert.ok(smuggling.crossings>0 && smuggling.members.length===3);
});

test('a late gate arrival gets a reported Ventari battle while the fleet cap holds',()=>{
  const region=seedSimRandom(createRegion(),7),source=region.get(wayfarer),world=region.get(ventari);
  for(let i=0;i<30;i++)tickRegion(region,1);
  postwar(region);
  tickRegion(region,1);
  for(let i=0;i<240&&!allScenariosFit(world);i++)tickRegion(region,1);
  assert.ok(allScenariosFit(world));
  world.clash.timer=0;
  tickRegion(region,1);
  assert.equal(world.clash.phase,'abstract');
  const {count,row}=world.clash;
  for(let i=0;i<world.clash.duration&&reportedClashSeconds(world,world.clash)>14;i++)tickRegion(region,1);
  const remaining=reportedClashSeconds(world,world.clash);
  assert.ok(remaining>0 && remaining<=14);// the ship starts on its slot, so the jump takes about 5 s

  addPilot(source,'visitor','Visitor');
  const pilot=source.pilots.get('visitor');
  placeAtSlot(source,pilot);
  region.measureFocus=true;
  assert.ok(plotCourse(source,pilot.id,{destination:ventari}));
  let travelSeconds=0;
  assert.ok(flyUntilClear(region,pilot,{dt:.1,after:()=>{
    travelSeconds+=.1;
    assert.ok(npcShipCount(world)<=budget(world));
  }}));
  assert.equal(locate(region,pilot.id),world);
  assert.ok(remaining-travelSeconds<10,'pilot arrives late in the report window');
  tickRegion(region,.1);
  assert.equal(world.clash.phase,'abstract');
  assert.ok(world.clash.center,'the distant battle publishes its position');
  assert.equal(world.clash.count,count);
  assert.equal(world.clash.row,row);
  assert.ok(plotCourse(world,pilot.id,{destination:ventari,intercept:true}));
  for(let i=0;i<2400 && world.clash.phase==='abstract';i++){
    tickRegion(region,.1);
    assert.ok(npcShipCount(world)<=budget(world));
  }
  assert.equal(world.clash.phase,'live',JSON.stringify({remaining,travelSeconds,last:world.clash.log.at(-1)}));
  assert.equal(world.clash.count,count);
  assert.equal(world.clash.row,row);
  assert.ok(world.clash.elapsed<1);
  assert.ok(npcShipCount(world)<=budget(world));
  const participants=world.fleetWaves.filter(wave=>world.clash.waveIds.includes(wave.id)).flatMap(wave=>wave.members);
  assert.ok(participants.every(craft=>craft.aggressor!==pilot.id));
  if(routeScene(row).cargo)assert.ok(participants.some(craft=>craft.kind==='freighter'));
});

test('Ventari counts already admitted convoy hulls before starting competing encounters',()=>{
  const world=createWorld(ventari);
  stampWorldWar(world,2261,flags,false);
  const convoy=world.fleetWaves.find(wave=>!wave.standing);
  convoy.seconds=-3;
  assert.equal(npcShipCount(world),2);
  assert.equal(npcShipCount(world,{includeIncoming:true}),5);
  assert.equal(allScenariosFit(world),false);
  addPilot(world,'visitor','Visitor');
  const pilot=world.pilots.get('visitor');
  assert.equal(launchFrontierEncounter(world,pilot,'raid',()=>.4),undefined);
  assert.equal(world.frontierEncounter,undefined);
  launchRaider(world,pilot);
  assert.equal(npcShipCount(world,{includeIncoming:true}),budget(world));
  addPilot(world,'second','Second');
  launchRaider(world,world.pilots.get('second'));
  assert.equal(npcShipCount(world,{includeIncoming:true}),budget(world));
});
