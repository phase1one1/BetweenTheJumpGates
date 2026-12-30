import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {kilnStreet,yedorRoof} from '../../content/missions/ground-missions.mjs';
import {chapterShips} from './mission-combat-flight.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {missionOrder} from './mission-system.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {newRegion,order,place,prepare} from './mission-autoplay-support.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {createBot} from './combat-bot.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {applyHit} from './combat-strike.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {districtState} from './ground-districts.mjs';

// The two missions over a landing site, from the real definitions: one step at a time, with the real flight.
function open(id,start,{flags={},at}={}){
  const real=missionDefinitions.find(def=>def.id===id),def={...structuredClone(real),requirements:{}};delete def.policyVersion;
  const region=newRegion(),home=region.get(def.contact.systemId),run=()=>region.missionGraph.runs.at(-1);seedSimRandom(region,7);
  addFittedPilot(home,'ace','Ace',chapterShips[real.chapter][0]);const pilot=home.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
  prepare(region,real,pilot);Object.assign(region.missionGraph.flags,flags);place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:region.missionGraph.worldRevision},[def]),region.missionGraph.notice);
  const driver=createFlightDriver(region,[def],[pilot]);
  const game={region,pilot,run,driver,ships:group=>findMissionEntities(region,run(),group),state:(port,district)=>districtState(region.missionGraph,port,district),
    choose:choiceId=>assert.ok(order(region,pilot,{action:'choose',choiceId},run()),region.missionGraph.notice),
    fly(seconds,command,until){for(const end=driver.seconds+seconds;driver.seconds<end&&run().stage==='active'&&!until?.();)driver.step([[pilot,typeof command==='function'?command():command]]);},
    // Held still at `point`, as a pilot with the brakes on.
    hover(seconds,point,until){game.fly(seconds,()=>{Object.assign(pilot,{x:point[0],y:point[1],z:point[2],vx:0,vy:0,vz:0,speed:0,hull:pilot.maxHull});return {brake:true};},until);}};
  game.choose('go');place(region,pilot,at.systemId,{position:at.point});game.hover(3,at.point,()=>run().node===start);assert.equal(run().node,start);
  return game;
}
const street=()=>open('side-kiln-street','street',{at:{systemId:kilnStreet.systemId,point:kilnStreet.points.marker}}),roof=()=>open('side-yedor-roof','roof',{at:{systemId:yedorRoof.systemId,point:yedorRoof.points.roof}});
const whole=ship=>ship.hull===ship.maxHull&&ship.armor===ship.maxArmor&&!ship.destroyed;

test('side-kiln-street: a pilot who waits for the lamp shoots the mast down from the street, and every house stands',()=>{
  const game=street();game.choose('wait');game.hover(45,kilnStreet.points.marker,()=>game.run().node==='mast');assert.equal(game.run().node,'mast');
  assert.equal(game.ships('lamp').length,1,'the lamp is lit');assert.equal(game.ships('patrol').length,2,'the patrol is in the air');
  const shown=trafficSnapshot(game.region.get('narn')).find(row=>row.id===game.ships('mast')[0].id);assert.equal(shown.missionRole,'target');assert.ok(!shown.stoodDown,'the screen marks it as something to shoot');
  const bot=createBot();game.fly(90,()=>bot.step(game.pilot,{hostiles:game.ships('mast'),dt:1/30}),()=>game.run().node!=='mast');
  assert.equal(game.run().node,'voices',JSON.stringify(game.ships('mast').map(s=>[s.hull,s.armor])));assert.ok(game.ships('homes').every(whole));
});
test('side-kiln-street: one hit on a house ends it, and nobody lights a lamp for a pilot who does not wait',()=>{
  const game=street();game.choose('fire');game.hover(1,kilnStreet.points.marker);assert.equal(game.ships('lamp').length,0);assert.equal(game.ships('patrol').length,0);
  applyHit(game.ships('homes')[0],{...fleetWeapons.sharlinNeutron,damage:40},0,null,{world:game.region.get('narn'),attackerId:game.pilot.id});
  game.hover(1,kilnStreet.points.marker);assert.equal(game.run().node,'lostHouse');
});
test('side-yedor-roof: by the list, 22 come up and the warriors come too; the hall burns while the run is on and is a ruin after it',()=>{
  const game=roof(),{points}=yedorRoof;assert.equal(game.state('minbar-surface','healing'),'burning');
  game.choose('list');game.hover(30,points.roof);const held=game.run().holdSeconds;assert.equal(game.ships('flyers').length,0);
  game.hover(4,[points.roof[0]+400,points.roof[1]+400,points.roof[2]]);assert.equal(game.run().holdSeconds,held,'the lift waits while the ship is away');
  game.hover(60,points.roof,()=>game.run().node==='home');assert.equal(game.run().node,'home');assert.equal(game.run().counters.aboard.value,22);assert.equal(game.ships('flyers').length,3);
  assert.ok(game.pilot.account.missionCargo,'the people are aboard');place(game.region,game.pilot,'minbar',{portId:'minbar-port'});game.driver.step([[game.pilot,{}]]);game.driver.step([[game.pilot,{}]]);
  assert.equal(game.run().node,'closeList');game.choose('done');game.driver.step([[game.pilot,{}]]);game.driver.step([[game.pilot,{}]]);
  assert.equal(game.region.missionGraph.runs.at(-1)?.stage??'success','success');assert.equal(game.state('minbar-surface','healing'),'ruined');
});
test('side-yedor-roof: the quick way saves 29 with no flyers; a ship lost on the climb loses the people',()=>{
  const game=roof();game.choose('quick');game.hover(54,yedorRoof.points.roof,()=>game.run().node==='home');
  assert.equal(game.run().node,'home');assert.equal(game.run().counters.aboard.value,29);assert.equal(game.ships('flyers').length,0);
  delete game.pilot.account.missionCargo;game.driver.step([[game.pilot,{}]]);assert.equal(game.run().node,'lostClimb');
});
test('side-yedor-roof: a pilot who leaves the roof loses it',()=>{
  const game=roof();game.choose('quick');game.hover(172,[0,9000,0],()=>game.run().node==='lostRoof');assert.equal(game.run().node,'lostRoof');
});
