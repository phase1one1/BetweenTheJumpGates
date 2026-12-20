import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion,joinRegion,regionalState,tickRegion} from '../../packages/sim/regional.mjs';
import {buildEncounterTransit} from '../../packages/sim/encounter-transit.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {seasonIncidents} from '../../packages/sim/encounter-seasons.mjs';
import {advanceBountyHunters} from '../../packages/sim/bounty-hunters.mjs';
import {moveAlertTraffic} from '../../packages/sim/flight-traffic.mjs';
import {addLocalMissionTraffic} from '../../packages/sim/fixtures/local-mission-traffic.mjs';
import {attachFlightComms} from './flight-comms.mjs';

function scene(subject='sealed-research'){
  const region=createRegion(),home=region.get('epsilon'),world=region.get('new_harbor');
  joinRegion(region,'p','Rook');
  const pilot=home.pilots.get('p'),account=pilot.account;
  home.pilots.delete('p');world.pilots.set('p',pilot);
  Object.assign(pilot,{x:6500,y:0,z:0,docked:false});
  const theme=seasonIncidents.find(t=>t.id===subject);
  world.campaignYear=theme.year;
  const origin=region.get(theme.systems[0]);
  account.encounterTransit=buildEncounterTransit(origin,pilot,{id:origin.systemId+'-frontier-3',theme});
  const advance=(dt=1)=>advanceBountyHunters(world,dt,moveAlertTraffic,()=>0);
  const messages=[],client={sessionId:'p',send:(type,msg)=>messages.push(msg)};
  let order,fail=false;
  attachFlightComms({region,clients:[client],onMessage:(type,fn)=>{if(type==='hail')order=fn;}},()=>{if(fail)throw Error('checkpoint failed');});
  const hail=(fields={})=>{order(client,{kind:'traffic',id:world.raiders[0].id,...fields});return messages.at(-1);};
  return {region,world,pilot,account,advance,hail,setFail:value=>{fail=value;}};
}

test('a border interception can be surrendered by the carrier only, with checkpoint rollback',()=>{
  const {world,pilot,account,advance,hail,setFail}=scene('border-families');
  const balance=account.credits,hold=occupiedHold(account);
  advance();assert.equal(world.raiders.length,1);
  const ship=world.raiders[0];assert.equal(ship.hullId,'sentri');
  const quote=hail().withdrawalOffer;
  assert.equal(quote.eventId,account.encounterTransit.eventId);
  const command={...quote,action:'surrender-transfer'};
  hail({...command,eventId:'other'});assert.equal(occupiedHold(account),hold);
  Object.assign(pilot,{x:ship.x-351,y:ship.y,z:ship.z});
  assert.match(hail(command).line,/within 350 m/);
  assert.ok(!ship.withdrawal);assert.equal(occupiedHold(account),hold);
  pilot.x=ship.x-350;
  setFail(true);assert.match(hail(command).line,/failed/);
  assert.ok(!ship.withdrawal);assert.equal(occupiedHold(account),hold);
  setFail(false);assert.match(hail(command).line,/handed over/);
  assert.ok(ship.withdrawal);assert.equal(occupiedHold(account),hold-1);
  hail(command);assert.equal(account.credits,balance);assert.equal(account.encounterHistory.length,1);
});

test('paying a recovery flight preserves the manifest, discovery and one landing reward',()=>{
  const {world,account,advance,hail,region,pilot}=scene();
  const balance=account.credits;
  advance();
  const offer=hail().withdrawalOffer;
  hail({...offer,action:'pay-withdrawal'});
  assert.equal(account.credits,balance-offer.price);
  assert.ok(world.raiders[0].withdrawal);
  advance();assert.equal(world.raiders.length,1);
  tickRegion(region,1/30);
  const lot=regionalState(region,'p').pilots.find(p=>p.id==='p').account.encounterTransit;
  assert.ok(lot.clue&&lot.intercepted);
  Object.assign(pilot,{docked:true,portId:'harbor'});
  tickRegion(region,1/30);tickRegion(region,1/30);
  assert.equal(account.encounterTransit,undefined);
  assert.equal(lot.destination.portId,pilot.portId);
  assert.equal(account.credits,balance-offer.price+lot.destination.credits);
});

test('interceptors respect story traffic, replay, protected space, subject and year, and break off',()=>{
  const {region,world,pilot,advance,account}=scene();
  region.trainingReplay=true;advance();region.trainingReplay=false;
  addLocalMissionTraffic(world,pilot,{hull:40});advance();world.traffic.pop();region.missionGraph.runs.pop();
  world.campaignYear++;advance();world.campaignYear--;
  assert.equal(world.raiders.length,0);
  advance();assert.equal(world.raiders.length,1);
  const {x,y,z}=world.gate;Object.assign(pilot,{x,y,z});advance();
  assert.ok(world.raiders[0].withdrawal&&account.encounterTransit);
  const ordinary=scene('league-relief');ordinary.advance();assert.equal(ordinary.world.raiders.length,0);
});
