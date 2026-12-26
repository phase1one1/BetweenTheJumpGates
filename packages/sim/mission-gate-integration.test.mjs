import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities,releaseSpentMissionGroups,retireMissionEntities} from './mission-scenarios.mjs';
import {gateLocal,gatePoint} from './gate-frame.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {startWardGateRun} from './ward-gate.mjs';
import {gateApproachDistance} from './jump-timing.mjs';
import {VORTEX_HOLD_SECONDS,vortexView} from './jump-fx.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

test('a held real capital emerges, flies to its post and remains held',()=>{
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');pilot.legalId='seat';pilot.docked=false;
  const run={id:'gate-test',title:'Gate test',stage:'active',node:'work',members:[{id:'seat'}],groups:{},receipts:[],definitionSnapshot:{nodes:{work:{}}}};
  const post=gatePoint(world.gate,0,0,-1000);
  const spawn={type:'spawn',group:'capital',systemId:'epsilon',position:[0,0,0],ships:[{hullId:'gquan',role:'attacker'}],hostile:true,arrival:'gate',hold:true,post:[post.x,post.y,post.z]};
  applyMissionEffect(region,{},run,spawn,'spawn');
  const ship=findMissionEntities(region,run,'capital')[0],start=gateLocal(world.gate,ship).z;
  for(let i=0;i<600;i++)moveMissionEntities(region,run,.1);
  assert.ok(start>0,'begins at the gate funnel');
  assert.equal(ship.missionGateIncoming,undefined,'emergence completed');
  assert.equal(ship.inTransit,undefined);
  assert.ok(!ship.missionPost&&ship.missionAnchored,'reached its post');
  assert.equal(ship.missionHold,true);
  assert.equal(ship.missionHostile,true,'a normal held hostile keeps its existing posture');
  assert.equal(ship.npcTarget,null);
  assert.ok(Math.hypot(ship.x-post.x,ship.y-post.y,ship.z-post.z)<100);
});

test('a staged ship without an authored faction only acquires the default outlaw faction on release',()=>{
  const region=createRegion(),definitionSnapshot=missionDefinitions.find(definition=>definition.id==='ch2-twilight');
  const run={id:'deferred-test',title:definitionSnapshot.title,stage:'active',node:'sanctuaryBattle',
    members:[],groups:{},receipts:[],definitionSnapshot};
  const events=definitionSnapshot.nodes.sanctuaryBattle.events;
  const spawn=structuredClone(events.find(event=>event.id==='warship-entry').effects[0]);
  delete spawn.ships[0].faction;
  applyMissionEffect(region,{},run,spawn,'spawn');
  const [ship]=findMissionEntities(region,run,spawn.group);
  assert.equal(ship.faction,undefined);
  assert.equal(ship.missionHostile,false);
  assert.equal(ship.missionRole,undefined);
  run.groups=JSON.parse(JSON.stringify(run.groups));
  const release=events.find(event=>event.id==='grid-opens').effects[0];
  applyMissionEffect(region,{},run,release,'release');
  assert.equal(ship.faction,'outlaw');
  assert.equal(ship.missionHold,false);
  assert.equal(ship.missionHostile,true);
  assert.equal(ship.missionRole,'target');
});

test('retiring fighters share a gate opening in separated lanes',()=>{
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'pilot','Pilot');world.pilots.get('pilot').legalId='seat';
  const run={id:'gate-test',title:'Gate test',stage:'active',node:'work',members:[{id:'seat'}],groups:{},receipts:[],definitionSnapshot:{nodes:{work:{}}}};
  const start=gatePoint(world.gate,300,60,-1800);
  applyMissionEffect(region,{},run,{type:'spawn',group:'fighters',systemId:'epsilon',position:[start.x,start.y,start.z],ships:[{hullId:'sentri',role:'attacker',count:4}],hostile:true},'spawn');
  const ships=findMissionEntities(region,run,'fighters');
  applyMissionEffect(region,{},run,{type:'release',groups:['fighters'],depart:true},'release');
  for(let i=0;i<900&&!ships.some(ship=>ship.missionGateRun);i++)moveMissionEntities(region,run,.1);
  assert.ok(ships.every(ship=>ship.missionGateRun?.parallel),'one opening starts all four');
  for(let i=0;i<50;i++)moveMissionEntities(region,run,.1);
  assert.ok(ships.every(ship=>ship.missionDeparted),'all four depart');
});

// Two ships with their own drives and a cruiser, leaving the way they came, in a real mission's first flight.
const armySpawn={type:'spawn',group:'army-leaving',systemId:'silent_spire',position:[1220,118,951],hostile:false,formation:'line',
  ships:[{hullId:'white-star',name:'White Star',role:'support',count:2,invulnerable:true,faction:'minbari'},{hullId:'sharlin',name:'Minbari war cruiser',role:'support',invulnerable:true,faction:'minbari'}],
  route:{destination:[1848,0,2365],speed:40}};
const shadowDancing=structuredClone(missionDefinitions.find(def=>def.id==='ch3-shadow-dancing'));
shadowDancing.nodes.field.enter=[armySpawn];
const crew=(region,definitionSnapshot,node,systemId)=>{
  const world=region.get(systemId);
  addPilot(world,'pilot','Pilot');
  Object.assign(world.pilots.get('pilot'),{legalId:'seat',docked:false});
  return {id:'departure-test',title:'Departure test',stage:'active',node,members:[{id:'seat'}],groups:{},receipts:[],definitionSnapshot};
};

test('automatic arrivals split by hull and two held waves share one rotated local gate without stacking',()=>{
  const region=createRegion(),world=region.get('epsilon'),run=crew(region,shadowDancing,'field','epsilon');
  const spawn={...armySpawn,systemId:world.systemId,arrival:'auto',hold:true,route:undefined,
    ships:[...armySpawn.ships,{hullId:'omega',role:'support',count:2}]};
  applyMissionEffect(region,{},run,spawn,'mixed');
  applyMissionEffect(region,{},run,{...spawn,group:'wing',arrival:'gate',ships:[{hullId:'starfury',role:'support',count:3}]},'wing');
  const mixed=findMissionEntities(region,run,spawn.group),independent=mixed.filter(s=>s.hullId!=='omega');
  const queue=[...mixed.filter(s=>s.hullId==='omega'),...findMissionEntities(region,run,'wing')];
  assert.ok(independent.length===3&&independent.every(s=>s.missionVortex?.kind==='arrive'&&!s.missionGateIncoming));
  assert.ok(queue.length===5&&queue.every(s=>s.missionGateIncoming?.phase==='waiting'&&!s.missionVortex));
  const snapshot=()=>trafficSnapshot(world).filter(row=>queue.some(s=>s.id===row.id));
  world.fleetGateBlocked=true;
  for(let i=0;i<45;i++)moveMissionEntities(region,run,.1);
  assert.deepEqual(snapshot(),[]);
  assert.ok(independent.every(s=>!s.inTransit&&!s.missionVortex&&s.missionHold));
  world.fleetGateBlocked=false;
  const order=new Set();
  for(let i=0;i<250&&queue.some(s=>s.inTransit);i++){
    moveMissionEntities(region,run,.1);
    const active=queue.filter(s=>s.missionGateIncoming&&s.missionGateIncoming.phase!=='waiting');
    assert.ok(active.length<=1,'one aperture across groups');
    if(active[0]?.missionGateIncoming.phase==='emerge'&&!order.has(active[0].id)){
      assert.ok(gateLocal(world.gate,active[0]).z>0,'starts inside the local gate');
      assert.equal(snapshot().find(r=>r.id===active[0].id)?.phase,'arriving');
      order.add(active[0].id);
    }
  }
  assert.deepEqual([...order],queue.map(s=>s.id));
  for(const [i,ship] of queue.entries()){
    assert.ok(!ship.inTransit&&!ship.missionVortex&&gateLocal(world.gate,ship).z<0);
    for(const other of queue.slice(i+1)){
      assert.ok(Math.hypot(ship.x-other.x,ship.y-other.y,ship.z-other.z)>hullBound(shipBoxes(ship))+hullBound(shipBoxes(other)));
    }
  }
});

test('release during an automatic arrival finishes the crossing before opening a departure',()=>{
  const region=createRegion(),run=crew(region,shadowDancing,'field',armySpawn.systemId);
  applyMissionEffect(region,{},run,{...armySpawn,arrival:'auto'},'army');
  const ships=findMissionEntities(region,run,armySpawn.group);
  moveMissionEntities(region,run,1.7);
  applyMissionEffect(region,{},run,{type:'release',groups:[armySpawn.group],depart:true},'depart');
  moveMissionEntities(region,run,.1);
  assert.ok(ships.every(s=>s.inTransit&&s.missionVortex?.kind==='arrive'));
  for(let i=0;i<80;i++){
    moveMissionEntities(region,run,.1);
    assert.ok(ships.every(s=>!s.missionGateApproach&&!s.missionGateRun));
  }
  assert.ok(ships.every(s=>s.missionDeparted&&!s.inTransit));
  for(const ship of ships)assert.deepEqual(run.groups[ship.missionGroup].outcomes[ship.id].exit,{kind:'jump'});
});

test('an explicit local gate arrival takes precedence, then departure uses hull capability after cleanup',()=>{
  const region=createRegion(),run=crew(region,shadowDancing,'field',armySpawn.systemId);
  applyMissionEffect(region,{},run,{...armySpawn,arrival:'gate',ships:[armySpawn.ships[1],{hullId:'omega',role:'support'}]},'army');
  const [sharlin,omega]=findMissionEntities(region,run,armySpawn.group);
  for(let i=0;i<15;i++)moveMissionEntities(region,run,.1);
  assert.ok(sharlin.missionGateArrive&&omega.missionGateIncoming.phase==='waiting');
  applyMissionEffect(region,{},run,{type:'release',groups:[armySpawn.group],depart:true},'depart');
  run.stage='success';retireMissionEntities(region,run);
  moveMissionEntities(region,run,.1);
  assert.ok(sharlin.missionGateArrive&&!sharlin.missionVortex,'gate crossing is never interrupted');
  for(let i=0;i<1200&&!omega.missionGateRun;i++)moveMissionEntities(region,run,.1);
  assert.ok(sharlin.missionDeparted&&!sharlin.missionGateRun);
  assert.ok(omega.missionGateRun&&!omega.missionVortex);
  for(let i=0;i<50;i++)moveMissionEntities(region,run,.1);
  assert.ok(omega.missionDeparted);
});

for(const [label,order] of [
  ['scene cleanup',(region,run)=>{run.node='drift';releaseSpentMissionGroups(region,run,shadowDancing);}],
  ['authored release',(region,run)=>applyMissionEffect(region,{},run,{type:'release',groups:['army-leaving'],depart:true},'release')],
  ['terminal cleanup',(region,run)=>{run.stage='success';retireMissionEntities(region,run);}]
]){
  test(label+' opens separate jump points for White Stars and Sharlin in the same fleet',()=>{
    const region=createRegion(),run=crew(region,shadowDancing,'field',armySpawn.systemId);
    applyMissionEffect(region,{},run,armySpawn,'army');
    const ships=findMissionEntities(region,run,'army-leaving'),whiteStars=ships.filter(ship=>ship.hullId==='white-star');
    const [sharlin]=ships.filter(ship=>ship.hullId==='sharlin');
    assert.equal(whiteStars.length,2);assert.ok(sharlin);
    releaseSpentMissionGroups(region,run,shadowDancing);
    assert.ok(ships.every(ship=>!ship.missionRetiring&&!ship.missionVortex),'the current scene still owns the fleet');
    order(region,run);moveMissionEntities(region,run,.1);
    assert.ok(whiteStars.every(ship=>vortexView(ship)?.kind==='depart'&&!ship.destroyed&&!ship.missionGateRun),'the White Stars open individual apertures and are still visible');
    assert.ok(sharlin.missionRetiring&&vortexView(sharlin)?.kind==='depart'&&!sharlin.destroyed);
    const position=whiteStars.map(ship=>[ship.x,ship.y,ship.z]);
    moveMissionEntities(region,run,2);
    assert.notDeepEqual(whiteStars.map(ship=>[ship.x,ship.y,ship.z]),position);
    assert.ok(whiteStars.every(ship=>!ship.missionDeparted),'the hulls are visible while they enter');
    moveMissionEntities(region,run,VORTEX_HOLD_SECONDS);
    assert.ok(whiteStars.every(ship=>ship.missionDeparted&&ship.despawned),'completed jumps are departures');
    assert.ok(sharlin.missionDeparted&&sharlin.despawned&&!sharlin.missionGateRun);
  });
}

test('legacy retiring White Stars can open their own points, including crippled ships, while an active gate crossing finishes',()=>{
  const region=createRegion(),world=region.get(armySpawn.systemId),run=crew(region,shadowDancing,'drift',armySpawn.systemId);
  run.stage='success';
  applyMissionEffect(region,{},run,armySpawn,'army');
  const [limping,crossing]=findMissionEntities(region,run,'army-leaving').filter(ship=>ship.hullId==='white-star');
  const gateRoute={destination:[world.gate.x,world.gate.y,world.gate.z],speed:75};
  for(const ship of [limping,crossing])Object.assign(ship,{missionRetiring:true,missionRoute:structuredClone(gateRoute),crippled:true,missionHoldFire:true});
  startWardGateRun(crossing,.2);
  moveMissionEntities(region,run,.25);
  assert.ok(limping.missionVortex?.kind==='depart'&&!limping.missionDeparted,'old crippled retirement opens a new point');
  assert.ok(crossing.missionGateRun.elapsed>.2&&!crossing.missionVortex,'the in-progress gate crossing stays on the gate');
  moveMissionEntities(region,run,VORTEX_HOLD_SECONDS+1);
  assert.ok(limping.missionDeparted&&crossing.missionDeparted,'both visible exits finish');
});

test('generic route departures and combat break-offs open White Star jump points before recording escape',()=>{
  const region=createRegion(),run=crew(region,shadowDancing,'field',armySpawn.systemId);
  const shipSpec={hullId:'white-star',role:'support'};
  const position=armySpawn.position;
  const route={destination:[position[0],position[1],position[2]-600],speed:60,independent:true,departs:true};
  applyMissionEffect(region,{},run,{...armySpawn,group:'routed',ships:[shipSpec],position,route},'routed');
  applyMissionEffect(region,{},run,{...armySpawn,group:'runner',ships:[{...shipSpec,role:'attacker'}],hostile:true,route:undefined},'runner');
  const [routed]=findMissionEntities(region,run,'routed'),[runner]=findMissionEntities(region,run,'runner');
  Object.assign(runner,{missionFlees:true,hull:runner.maxHull*.1});
  moveMissionEntities(region,run,.1);
  assert.ok(!routed.missionArrived&&!routed.missionVortex,'the routed ship first flies to its destination');
  assert.ok(runner.missionVortex?.kind==='depart'&&!runner.escaped&&!runner.destroyed,'the runner stays in play until it crosses');
  for(let i=0;i<1500&&!routed.missionVortex;i++)moveMissionEntities(region,run,.1);
  assert.ok(routed.missionArrived&&routed.missionVortex?.kind==='depart'&&!routed.destroyed,'the route endpoint opens the point and does not delete the ship');
  moveMissionEntities(region,run,VORTEX_HOLD_SECONDS);
  assert.ok(routed.missionDeparted&&!routed.escaped);
  assert.ok(runner.missionDeparted&&runner.escaped&&run.escapedLeader);
  assert.equal(run.escaped,1,'only the runner counts as an escape');
});

test('an old President escort opens its own jump point once staged, or finishes a crossing already underway',()=>{
  const def=missionDefinitions.find(entry=>entry.id==='ch5-fall');
  const spawn=structuredClone(def.nodes.escort.enter.find(effect=>effect.group==='whitestar'));
  spawn.route={destination:spawn.route.destination,speed:40,independent:true,gateDeparture:true};
  for(const alreadyCrossing of [false,true]){
    const region=createRegion(),world=region.get(spawn.systemId),run=crew(region,def,'escort',spawn.systemId);
    applyMissionEffect(region,{},run,spawn,'president');
    const [ship]=findMissionEntities(region,run,spawn.group),point=gatePoint(world.gate,0,0,-gateApproachDistance);
    Object.assign(ship,point,{missionGateApproach:{phase:'stage'}});
    if(alreadyCrossing)startWardGateRun(ship,.3);
    moveMissionEntities(region,run,.1);
    if(alreadyCrossing)assert.ok(ship.missionGateRun&&!ship.missionVortex,'an existing gate crossing keeps its clock');
    else assert.ok(ship.missionVortex?.kind==='depart'&&!ship.missionGateRun,'staged ships open a local point');
    moveMissionEntities(region,run,5);
    assert.ok(ship.missionDeparted,'either route records a physical departure');
  }
});
