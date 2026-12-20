import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,interactionPoint,setInput,tick} from './flight.mjs';
import {createRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {dockClearanceHail,standingDockDenied} from './dock-clearance.mjs';

function approach(world=createWorld('sol'),id='p'){
  addPilot(world,id,id);
  const pilot=world.pilots.get(id),site=world.sites.find(s=>s.kind==='port');
  const {x,y,z}=interactionPoint(site);
  Object.assign(pilot,{x,y,z:z+350});
  Object.assign(pilot.account,{credits:500,missionStanding:{earth:-60,narn:-60}});
  const hail=(order={kind:'port',id:site.id},commit)=>dockClearanceHail(world,pilot,order,commit);
  function interact(){
    for(const interact of [true,false]){
      setInput(world,pilot.id,{seq:pilot.seq+1,interact});
      tick(world,1/TICK_HZ);
    }
  }
  return {world,pilot,site,hail,interact,denied:()=>standingDockDenied(world,pilot,site.id)};
}

test('enemy dock attempt, two refused offers, guaranteed payment and single landing',()=>{
  const {world,pilot,hail,interact,denied}=approach();
  interact();
  assert.equal(pilot.docked,false);
  assert.match(pilot.account.lawNotice,/Hail the port/);
  seedSimRandom(world,7);
  let commits=0,offer=hail().dockBribe;
  for(const [price,chance] of [[100,50],[200,75],[400,100]]){
    assert.equal(denied(),true);
    assert.equal(pilot.account.credits,500);
    assert.deepEqual([offer.price,offer.chance],[price,chance]);
    const result=hail(offer,()=>commits++);
    assert.match(hail(offer).line,/unavailable/);
    offer=result.dockBribe;
  }
  assert.equal(commits,1);
  assert.equal(pilot.account.credits,100);
  assert.equal(pilot.account.missionStanding.earth,-60);
  assert.equal(denied(),false);
  assert.equal(hail(),null);
  interact();
  assert.equal(pilot.docked,true);
  interact();
  assert.equal(pilot.docked,false);
  assert.equal(denied(),true);
});

test('free hails, stale orders, wrong pilot, bad tier and closure cannot spend or reroll',()=>{
  const {world,pilot,hail,denied}=approach(),other=approach(world,'second');
  seedSimRandom(world,1);
  const stale=hail().dockBribe,offer=hail().dockBribe;
  for(const invalid of [stale,{...offer,id:'station'},{...offer,tier:3},{...offer,token:null}])assert.match(hail(invalid).line,/unavailable/);
  assert.match(other.hail(offer).line,/unavailable/);
  pilot.z+=30000;
  world.dockingClosed=true;
  assert.equal(hail(),null);
  assert.match(hail(offer).line,/unavailable/);
  world.dockingClosed=false;
  world.tick+=TICK_HZ*121;
  assert.match(hail(offer).line,/unavailable/);
  assert.equal(hail(hail().dockBribe).dockBribe.tier,2);
  assert.equal(pilot.account.credits,500);
  assert.equal(denied(),true);
  assert.equal(other.denied(),true);
  const retry=hail().dockBribe;
  assert.equal(retry.price,200);
  hail({...retry,price:1,chance:1});
  assert.equal(pilot.account.credits,300);
  assert.equal(denied(),false);
  assert.equal(other.denied(),true);
});

test('insufficient funds or a failed checkpoint cannot grant clearance, a jump ends a visit',()=>{
  const {world,pilot,hail,denied}=approach();
  pilot.account.credits=90;
  seedSimRandom(world,0);
  assert.match(hail(hail().dockBribe).line,/need 100/);
  pilot.account.credits=500;
  assert.match(hail(hail().dockBribe,()=>{throw Error('disk');}).line,/could not be recorded/);
  assert.equal(pilot.account.credits,500);
  assert.equal(denied(),true);
  seedSimRandom(world,0);
  hail(hail().dockBribe);
  assert.equal(pilot.account.credits,400);
  assert.equal(denied(),false);
  pilot.jump={phase:'charging'};
  tick(world,1/TICK_HZ);
  pilot.jump=null;
  assert.equal(denied(),true);
});

test('forecast respects controlling navy, neutral refuges, training and current story landing for members only',()=>{
  const region=createRegion(),graph=initializeMissionSystem(region,missionDefinitions);
  const {pilot}=approach(region.get('sol'));
  const blocked=(system,id)=>standingDockDenied(region.get(system),pilot,id);
  assert.equal(blocked('epsilon','station'),false);
  assert.equal(blocked('new_harbor','harbor'),false);
  pilot.account.missionStanding.earth=-59;
  assert.equal(blocked('sol','sol-port'),false);
  assert.equal(blocked('narn','narn-port'),true);
  region.trainingReplay=true;
  assert.equal(blocked('narn','narn-port'),false);
  region.trainingReplay=false;
  const def=missionDefinitions.find(d=>d.id==='ch2-coming-of-shadows');
  const run={stage:'active',members:[{id:'other'}],node:'platform',definitionSnapshot:def};
  graph.runs.push(run);
  assert.equal(blocked('narn','narn-port'),true);
  run.members.push({id:pilot.id});
  assert.equal(blocked('narn','narn-port'),false);
  run.node='berths';
  assert.equal(blocked('narn','narn-port'),false);
  run.definitionSnapshot={...def,kind:'contract'};
  assert.equal(blocked('narn','narn-port'),true);
});

test('Psi Corps denial takes precedence, even after a quote',()=>{
  const region=createRegion();
  initializeMissionSystem(region,missionDefinitions);
  const {pilot,hail,interact}=approach(region.get('sol'));
  const offer=hail().dockBribe;
  pilot.account.consequences={psi:{heat:100}};
  assert.match(hail(offer).line,/Psi Corps/);
  assert.equal(hail().dockBribe,undefined);
  interact();
  assert.equal(pilot.docked,false);
  assert.match(pilot.account.lawNotice,/Psi Corps/);
  assert.equal(pilot.account.credits,500);
});
