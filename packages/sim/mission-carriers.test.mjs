import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {validateShip} from './ship-invariants.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities,retireMissionEntities,rememberMissionEntities,pruneMissionLeftovers} from './mission-scenarios.mjs';
import {bayPoint} from './carrier-deck.mjs';
import {neighbors} from './galaxy-sortie.mjs';

function scene({gate=false}={}){
  const region=createRegion(),world=region.get('epsilon');
  const definitionSnapshot=missionDefinitions.find(d=>d.id==='ch3-severed-dreams');
  const run={id:'sortie',title:definitionSnapshot.title,stage:'active',node:'secede',definitionSnapshot,members:[],groups:{},receipts:[]};
  const order=effect=>applyMissionEffect(region,{},run,effect,'effect-'+run.receipts.length);
  const spawn=group=>structuredClone(definitionSnapshot.nodes.secede.enter.find(e=>e.type==='spawn'&&e.group===group));
  const parent=spawn('ef-destroyer'),wing=spawn('ef-furies');
  // Deck drills start with the carrier already cleared for combat.
  delete parent.hostileOnRelease;delete parent.hold;
  if(!gate){delete parent.arrival;delete parent.post;parent.position=[2300,8100,4400];parent.hold=true;}
  delete wing.arrival;delete wing.attackGroup;wing.carrierGroup=parent.group;
  order(parent);order(wing);
  const ships=group=>findMissionEntities(region,run,group);
  const fighters=()=>ships(wing.group).filter(ship=>!ship.destroyed);
  const carrier=()=>ships(parent.group)[0];
  const release=()=>order({type:'release',groups:[wing.group],depart:true,recoverGroup:parent.group});
  const launch=()=>order({type:'launchWing',group:wing.group});
  const step=(ticks=1)=>{
    for(let i=0;i<ticks;i++){
      moveMissionEntities(region,run,.1);
      rememberMissionEntities(region,run);
      pruneMissionLeftovers(region,[run],.1);
    }
  };
  const save=()=>{
    Object.assign(run,JSON.parse(JSON.stringify(run)));
    world.traffic=JSON.parse(JSON.stringify(world.traffic));
  };
  return {world,region,run,order,fighters,carrier,release,launch,step,save};
}

test('the Severed Dreams destroyer clears the gate before the first launch and spaces its two fighters',()=>{
  const {step,carrier,fighters,save}=scene({gate:true});
  assert.ok(carrier().missionGateIncoming);
  for(let i=0;i<100&&carrier().missionGateIncoming;i++){step();assert.equal(fighters().length,0);}
  assert.ok(!carrier().missionGateIncoming);
  step();
  const [first]=fighters();
  assert.equal(fighters().length,1);
  const bay=bayPoint(carrier(),first.carrierSlot);
  assert.ok(Math.hypot(first.x-bay.x,first.y-bay.y,first.z-bay.z)<60);
  save();step(20);
  assert.equal(fighters().length,2);
  assert.equal(new Set(fighters().map(ship=>ship.carrierSlot)).size,2);
  for(const fighter of fighters()){
    assert.equal(fighter.carrierId,carrier().id);
    assert.deepEqual(validateShip(fighter),[]);
  }
});

test('only recovered slots relaunch, after service, with a fresh fit and a distinct id',()=>{
  const {run,step,fighters,carrier,release,launch,save}=scene();
  step(50);
  const [lost,survivor]=fighters();
  lost.hull=0;lost.destroyed=true;
  survivor.hull=1;survivor.armor=0;survivor.shield=0;survivor.npcGroups=[{ammo:0,cooldown:100}];
  release();
  for(let i=0;i<250&&fighters().length;i++)step();
  assert.equal(fighters().length,0);
  assert.deepEqual(carrier().carrierDeck.slots.map(s=>s.state),['lost','service']);
  const wing=run.groups['ef-furies'];
  assert.deepEqual(wing.outcomes[survivor.id].exit,{kind:'carrier',target:'ef-destroyer'});
  launch();launch();save();step(5);
  assert.equal(fighters().length,0);
  step(230);
  const [fresh]=fighters();
  assert.equal(fighters().length,1);
  assert.equal(fresh.carrierSlot,survivor.carrierSlot);
  assert.notEqual(fresh.id,survivor.id);
  assert.equal(fresh.hull,fresh.maxHull);
  assert.equal(fresh.armor,fresh.maxArmor);
  assert.equal(fresh.shield,fresh.maxShield);
  assert.equal(fresh.npcGroups,undefined,'old depleted racks are not carried into the next sortie');
  assert.deepEqual(validateShip(fresh),[]);
  assert.equal(run.groups['ef-furies'].outcomes[lost.id].destroyed,true);
  assert.equal(run.groups['ef-furies'].outcomes[survivor.id],undefined);
  launch();step(50);
  assert.equal(fighters().length,1);
});

for(const terminal of [false,true])test('recovery precedes '+(terminal?'mission cleanup':'the carrier gate run'),()=>{
  const {region,run,step,carrier,fighters,order,save}=scene();
  step(45);
  const flying=fighters();
  assert.equal(flying.length,2);
  if(terminal){run.stage='success';retireMissionEntities(region,run);}
  else order({type:'release',groups:['ef-destroyer'],depart:true});
  step(3);
  assert.equal(carrier().missionRecall,'retire');
  save();
  for(let i=0;i<250&&fighters().length;i++){
    assert.ok(!carrier().missionGateRun&&!carrier().missionRetiring);
    step();
  }
  assert.equal(fighters().length,0);
  for(const ship of flying)assert.equal(run.groups['ef-furies'].outcomes[ship.id].exit.kind,'carrier');
  step();assert.ok(carrier().missionRetiring);
});

test('a second sortie queued during recall waits for late arrivals and drops casualties',()=>{
  for(const casualty of [false,true]){
    const {step,release,launch,fighters,run}=scene();
    step(42);release();launch();
    assert.deepEqual(run.groups['ef-furies'].pendingLaunch,[0,1]);
    if(casualty)fighters()[1].hull=0;
    step(400);
    assert.equal(run.groups['ef-furies'].pendingLaunch,undefined);
    assert.equal(fighters().filter(s=>s.hull>0).length,casualty?1:2);
  }
});

test('losing the carrier before first launch leaves no phantom target or pending wave',()=>{
  const {run,step,carrier,fighters}=scene();
  carrier().hull=0;step(2);
  const wing=run.groups['ef-furies'];
  assert.equal(wing.skipped,true);
  assert.equal(wing.pendingLaunch,undefined);
  assert.equal(fighters().length,0);
});

test('parent loss cancels the second launch and leaves the survivor a normal retirement route',()=>{
  const {run,step,carrier,fighters,launch}=scene();
  step();
  const [survivor]=fighters();
  carrier().hull=0;carrier().destroyed=true;
  launch();step(20);
  assert.ok(survivor.missionRetiring&&!survivor.missionRecoverGroup&&!survivor.missionDeparted);
  assert.equal(run.groups['ef-furies'].pendingLaunch,undefined);
  assert.equal(fighters().length,1);
});

test('recovery timeout releases a retreating carrier and denies hangar credit',()=>{
  const {step,carrier,fighters,order}=scene();
  step(45);
  const [straggler]=fighters();
  straggler.y+=1e6;
  order({type:'release',groups:['ef-destroyer'],depart:true});
  step(60);
  assert.ok(carrier().missionRecall);
  step(870);
  assert.ok(carrier().missionRetiring);
  assert.equal(straggler.missionRecoverGroup,undefined);
  assert.equal(straggler.missionExit,undefined);
  assert.equal(carrier().carrierDeck.slots[straggler.carrierSlot].state,'lost');
});

test('a damaged carrier recalls both fighters before breaking off, even with the crew offline',()=>{
  const {step,carrier,fighters}=scene();
  step(50);
  carrier().missionWithdrawing=true;
  step(2);assert.ok(carrier().missionRecall&&!carrier().missionVortex);
  for(let i=0;i<250&&fighters().length;i++){
    assert.ok(!carrier().missionVortex);
    step();
  }
  assert.equal(fighters().length,0);
  step();
  assert.equal(carrier().missionVortex.kind,'depart');
});

test('a wing recalled during the stagger leaves unlaunched craft aboard for the next order',()=>{
  const {step,carrier,fighters,release,launch}=scene();
  step();release();step(60);
  assert.equal(fighters().length,0);
  assert.deepEqual(carrier().carrierDeck.slots.map(s=>s.state),['service','ready']);
  launch();step();assert.equal(fighters().length,1);
  step(205);
  assert.equal(fighters().length,2);
  assert.deepEqual(fighters().map(ship=>ship.carrierSlot),[0,1]);
});

test('a continuing carrier takes only recovered fighters and keeps the service clock and losses across systems',()=>{
  const {world,run,step,carrier,fighters,release,launch,order,save}=scene();
  const systemId=neighbors.epsilon[0];
  const hop={type:'transit',group:'ef-destroyer',systemId,position:[2300,8100,4400]};
  step(45);
  assert.throws(()=>order(hop),/Recall the fighters/);
  const [lost,returning]=fighters();
  lost.hull=0;lost.destroyed=true;
  release();step(65);
  assert.equal(fighters().length,0);
  order(hop);save();launch();step(5);
  assert.equal(run.groups['ef-furies'].systemId,systemId);
  assert.equal(run.groups['ef-furies'].outcomes[returning.id].exit,undefined);
  assert.deepEqual(carrier().carrierDeck.slots.map(s=>s.state),['lost','service']);
  assert.ok(!world.traffic.some(ship=>ship.carrierId===carrier().id&&!ship.destroyed));
  assert.equal(fighters().length,0);
  step(210);
  assert.equal(fighters().length,1);
  assert.equal(fighters()[0].carrierSlot,returning.carrierSlot);
  assert.equal(fighters()[0].carrierId,carrier().id);
});

test('a straggler remains a loss when the carrier continues through a gate',()=>{
  const {world,run,step,carrier,fighters,release,order,launch}=scene();
  step(45);
  const [straggler]=fighters();
  straggler.y+=1e6;
  release();step(920);
  assert.equal(carrier().carrierDeck.slots[0].state,'lost');
  order({type:'transit',group:'ef-destroyer',systemId:neighbors.epsilon[0],position:[2300,8100,4400]});
  launch();step(15);
  assert.equal(run.groups['ef-furies'].outcomes[straggler.id].exit.kind,'cleanup');
  assert.ok(!world.traffic.some(ship=>ship.id===straggler.id));
  assert.equal(fighters().length,1);
  assert.equal(fighters()[0].carrierSlot,1);
});
