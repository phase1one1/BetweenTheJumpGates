// Measurement focus (regional.mjs focusSystems) and node snapshots (mission-measure.mjs) on real content through the real entry points.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {playFlown} from './mission-combat-flight.mjs';
import {cloneRegion,measureNode,NODE_ROW_CAVEAT,observedOutcome} from './mission-measure.mjs';
import {seededWorldHook} from './mission-combat-flight.mjs';
import {simRandom,createSeededRandom} from './sim-random.mjs';
import {focusSystems,tickRegion,locate} from './regional.mjs';
import {trafficContacts} from './flight-traffic.mjs';

test('pilot loss leaves the defense pending unless a node outcome has been recorded',()=>{
  const flight={nodeId:'defense',lost:'the pilot was destroyed'};
  const run={stage:'active',node:'defense',history:[{node:'defense'}]};
  assert.deepEqual(observedOutcome(run,flight),{pilotLost:true,missionStage:'active',nodeOutcome:'pending'});
  run.history[0].completed={outcome:'failure',cause:'timeout'};
  assert.deepEqual(observedOutcome(run,flight),{pilotLost:true,missionStage:'active',nodeOutcome:'failure',cause:'timeout'});
});

const firingLine=missionDefinitions.find(entry=>entry.id==='ch1-firing-line');
// The region as the trader escort starts (the pilot docked where the delivery left it, the escort run active).
const atTrader=(options={})=>playFlown(firingLine,{loadout:'frazi-retrofit',human:{seed:1},stopAt:'trader',...options});
const poses=world=>JSON.stringify(trafficContacts(world).map(ship=>[ship.id,ship.x,ship.y,ship.z]));
const busiestFar=(region,awake)=>[...region.values()].filter(world=>!awake.has(world.systemId)&&trafficContacts(world).length).sort((a,b)=>trafficContacts(b).length-trafficContacts(a).length)[0];

test('focus skips a far system but ticks the pilot and every mission system; without it every system ticks',()=>{
  for(const focus of [true,false]){
    const start=atTrader({focus});
    assert.equal(start.stopped,true,'the run reaches the trader node');
    const {region,pilot,run}=start,awake=focusSystems(region);
    const home=locate(region,pilot.id).systemId,missionSystems=Object.values(run().groups).map(group=>group.systemId);
    assert.ok(awake.has(home)&&missionSystems.every(id=>awake.has(id)),'the pilot system and the escort systems are awake');
    const far=busiestFar(region,awake);
    assert.ok(far,'some system far from the fight has traffic');
    const watched=[far,...new Set([home,...missionSystems])].map(id=>typeof id==='string'?region.get(id):id);
    const before=watched.map(world=>({tick:world.tick,poses:poses(world)}));
    for(let step=0;step<30;step++)tickRegion(region,1/30);
    watched.forEach((world,index)=>assert.equal(world.tick,before[index].tick+30,'every clock runs'));
    assert.equal(poses(far)===before[0].poses,focus,focus?'a far system under focus keeps its traffic still':'without focus a far system moves');
    for(const [index,world] of watched.entries())if(index>0&&trafficContacts(world).length)assert.notEqual(poses(world),before[index].poses,world.systemId+' (pilot or mission system) keeps ticking');
  }
});

test('the region copy shares no mutable object with its source, and flying it leaves the source untouched',()=>{
  const start=atTrader(),{region}=cloneRegion(start.region);
  // Every object is walked, frozen ones included: an object found in both is shared, and a shared object must be frozen all the way down.
  const source=new Set(),walk=(value,into)=>{if(value===null||typeof value!=='object'||into.has(value))return;into.add(value);
    if(value instanceof Map)for(const [key,item] of value){walk(key,into);walk(item,into);}else if(value instanceof Set)for(const item of value)walk(item,into);
    for(const key of Object.keys(value))walk(value[key],into);};
  walk(start.region,source);
  const copied=new Set();walk(region,copied);
  assert.ok(copied.size>1000&&copied.size===source.size,'the copy has the same structure');
  const deepFrozen=(value,seen=new Set())=>value===null||typeof value!=='object'||seen.has(value)||(seen.add(value),Object.isFrozen(value)&&!(value instanceof Map)&&!(value instanceof Set)&&Object.keys(value).every(key=>deepFrozen(value[key],seen)));
  for(const value of copied)if(source.has(value))assert.ok(deepFrozen(value),'only deep-frozen content is shared');
  const pilotWorld=locate(start.region,start.pilot.id),fingerprint=()=>poses(pilotWorld)+pilotWorld.tick+JSON.stringify(start.run().groups);
  const was=fingerprint();
  for(let step=0;step<60;step++)tickRegion(region,1/30);
  assert.equal(fingerprint(),was,'ticking the copy does not move the source');
});

test('measureNode seeds are independent and deterministic',()=>{
  const options={loadout:'frazi-retrofit',seeds:2,focus:true};
  const once=measureNode(firingLine,'trader',{...options,details:true}),again=measureNode(firingLine,'trader',{...options,details:true}),single=measureNode(firingLine,'trader',{...options,seeds:1});
  assert.equal(once.error,undefined);
  assert.equal(once.runs,2);
  assert.deepEqual([once.method,once.focus,once.captureSeed,once.captureTries],['node',true,1,1],'node rows are labelled');
  assert.match(NODE_ROW_CAVEAT,/not comparable with replay rows/);
  assert.deepEqual(again.flights,once.flights,'the same call gives the same flights');
  const {pressure,seed,...original}=once.flights[0];
  assert.equal(seed,1);
  assert.deepEqual(single.flights[0],original,'observation and seed count leave the original flight unchanged');
  // The raider of 1.1 hunts the trader; the blocker of 2.2 comes for the pilot, so his fire is what the pressure counts.
  const hunted=measureNode(missionDefinitions.find(entry=>entry.id==='ch2-coming-of-shadows'),'escort',{...options,seeds:1,details:true}).flights[0].pressure;
  assert.ok(hunted.targetedSeconds>0&&hunted.directed>0,JSON.stringify(hunted));
  assert.equal(pressure.directed,pressure.contacts+pressure.misses+pressure.pending);
  assert.equal(Object.values(once.outcomes).reduce((n,count)=>n+count,0),once.runs);
  assert.equal(Object.values(once.nodeOutcomes).reduce((n,count)=>n+count,0),once.runs);
  assert.equal(once.pilotLosses,once.flights.filter(f=>f.lost).length);
  assert.ok(once.flights.every(flight=>flight.nodeId==='trader'&&flight.seconds>0&&Number.isFinite(flight.fraction)));
  assert.notDeepEqual(once.flights[0],once.flights[1],'different seeds fly differently');
});

test('the live server never sets the measurement focus',()=>{
  const files=[],walk=dir=>{for(const name of readdirSync(dir)){if(name==='node_modules'||name==='dist'||name.startsWith('.'))continue;const path=join(dir,name);
    if(statSync(path).isDirectory())walk(path);else if(/\.(mjs|js)$/.test(name)&&!/\.test\./.test(name))files.push(path);}};
  walk(fileURLToPath(new URL('../../apps',import.meta.url)));
  assert.ok(files.length>50);
  assert.deepEqual(files.filter(path=>/measureFocus/.test(readFileSync(path,'utf8'))),[]);
});

test('the copy refuses what it cannot copy faithfully: combat worlds, unknown hooks, unknown functions',()=>{
  const fresh=()=>atTrader().region;
  let region=fresh();
  region.hyper.combat={ambush:{world:{systemId:'hyper-test',pilots:new Map(),traffic:[],targets:[],sites:[]}}};
  assert.throws(()=>cloneRegion(region),/live hyperspace combat worlds/);
  region=fresh();region.worldHooks.push(function strayHook(){});
  assert.throws(()=>cloneRegion(region),/unknown world hooks \(strayHook\)/);
  region=fresh();region.get('epsilon').randomPrize=()=>.5;
  assert.throws(()=>cloneRegion(region),/cannot copy the function epsilon\.randomPrize/);
  assert.doesNotThrow(()=>cloneRegion(fresh()),'a plain mission region (reward ledger and adapter included) copies');
});

test('a world registered after the copy draws from the run seed, not the process default',()=>{
  const {region}=cloneRegion(atTrader().region),world={systemId:'hyper-late',pilots:new Map()};
  region.worldHooks.push(seededWorldHook(4242));
  Math.random();// whatever ran before in the process
  for(const hook of region.worldHooks)hook(world);// as regional.mjs registerWorld does for a new combat world
  assert.equal(simRandom(world)(),createSeededRandom(4242,'hyper-late')());
});

test('a capture is steered to a node on the non-default fork; an unreachable node fails at once',()=>{
  const severed=missionDefinitions.find(entry=>entry.id==='ch3-severed-dreams');
  const steered=playFlown(severed,{loadout:'frazi-retrofit',human:{seed:1},stopAt:'destroy'});
  assert.equal(steered.stopped,true);assert.equal(steered.run().node,'destroy');assert.equal(steered.flights.length,0,'no fight flown on the way');
  const orphaned={...severed,nodes:{...severed.nodes,orphan:severed.nodes.destroy}},started=performance.now();
  assert.equal(measureNode(orphaned,'orphan',{seeds:1}).error,'node orphan is not reachable from the start');
  assert.ok(performance.now()-started<1000,'no capture runs are played');
});

test('focus keeps the next node\'s systems and a requested jump destination awake',()=>{
  const quiet=missionDefinitions.find(entry=>entry.id==='ranger-quiet-cargo');
  const start=playFlown(quiet,{loadout:'frazi-retrofit',human:{seed:1},stopAt:'outbound'});
  assert.equal(start.stopped,true);
  const {region,pilot}=start,hop=Object.values(quiet.nodes).flatMap(node=>node.enter??[]).find(effect=>effect.type==='transit').systemId;
  assert.equal(focusSystems(region).has(hop),false,'the gate-hop system is not referenced yet at the first escort');
  start.run().node='raid';// one step before the crossing, whose entry moves the ward through the gate
  assert.ok(focusSystems(region).has(hop),'the next node\'s transit system is awake');
  const far=[...region.keys()].find(id=>!focusSystems(region).has(id));
  pilot.gateStage={destination:far};
  assert.ok(focusSystems(region).has(far),'a jump destination is awake from the request');
});
