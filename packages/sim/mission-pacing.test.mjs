// Mission pacing (mission design plan 9a, "Timings and distances"), over the real content of every definition that declares `chapter`.
// The mission graph is walked from its offer berth along every edge, carrying where the pilot is when each node starts (the staging
// point: the berth of the last dock or landing scene, the last travel or escort point, or the arrival gate of a new system). Rules:
//  - timed or contested travel is at most 2 jumps; every leg is at most 6 minutes in the chapter's expected ship;
//  - a wait is 10-90 s;
//  - a timeout gives at least 1.5 times the expected ship's travel time (for an escort, the ward's own route as well);
//  - a hostile spawn sits 1.5-3 km from its system's gate, near a registered encounter site, or within 3 km of the way of a ship this mission
//    escorts, or has a firing post that close to the pilot, so it comes to them (owner 2026-12-19: escorts fly 8 to 19 km at their own speed, with the attackers placed along it), and at least 800 m from staging;
//  - every objective position is inside the system boundary, and every berth exists.
// Travel time: in-system distance at the ship's measured top speed, plus for each jump the real hyperspace transit time of that leg
// (hyperspace.mjs transitSeconds at the ship's drive rating) and GATE_OVERHEAD seconds of gate approach and staging.
import {caseUses} from './venue-word-core.mjs';
import {moorings} from '../../content/missions/empty-cradles.mjs';
import {raiderYard} from '../../content/missions/raider-yard.mjs';
import {yedorRoof,kilnStreet} from '../../content/missions/ground-missions.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {sanctuary} from '../../content/missions/chapter2.mjs';
import {stagingLine,marsJam,earthGrid,proximaBlockade} from '../../content/missions/chapter4.mjs';
import {corianaFront} from '../../content/missions/coriana.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {setInput} from './flight.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {legMilli,transitSeconds,hyperRatingOfFit} from './hyperspace.mjs';
import {describeLoadout} from './flight-content.mjs';
import {sceneOf,offerOf} from './mission-offers.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {routePace} from './route-pace.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {chapterShips} from './mission-combat-flight.mjs';
import {encounterSegmentDistance,encounterSites,resolveEncounterSite} from './encounter-locations.mjs';
import {zagrosRaid,fallOrbit} from '../../content/missions/chapter5.mjs';
import {deltaGate} from '../../content/missions/no-answer.mjs';
import {landmarkPoint} from './mission-routes.mjs';

const region=createRegion();
const GATE_OVERHEAD=10,MAX_JUMPS=2,MAX_LEG_SECONDS=360,WAIT=[10,90],TIMEOUT_FACTOR=1.5,HOSTILE_GATE=[1500,3000],HOSTILE_STAGING=800;
// A wait of 0 s on a step with branches only sends the run one way or the other: nobody waits there.
const routes=node=>!!node?.branches?.length&&node.objective.type==='wait'&&node.objective.seconds===0;
// A fight against a clock the pilot can see, which ends sooner when it goes badly, is a stand and no wait: up to two minutes.
const stand=(node,item)=>node.clock?.seconds===item.seconds&&!!node.failWhen&&item.seconds<=120;
// Stopping at a place (a wait there with a speed limit, or within 500 m of it) is an arrival: the seconds only show that the ship has stopped.
const stopsThere=item=>item.type==='wait'&&!!item.position&&(item.maxSpeed>0||item.radius<=500);
const waitOutsidePacing=item=>item.type==='wait'&&!(item.until&&item.seconds===0)&&!(stopsThere(item)&&item.seconds<WAIT[0])&&(item.seconds<WAIT[0]||item.seconds>WAIT[1]);
// A wait with an optional fight in it is flown, not waited out.
const foughtWait=node=>['destroy','disable','down'].includes(node.optional?.objective.type);
// A few seconds in which somebody is heard is a line being said, not idle time.
const spokenWait=(node,item)=>item.type==='wait'&&item.seconds<WAIT[0]&&(node.events??[]).some(event=>event.hail&&(event.trigger?.kind??'elapsed')==='elapsed'&&event.after<item.seconds);
const chapters=missionDefinitions.filter(definition=>definition.chapter!==undefined);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const site=(systemId,portId)=>{const s=region.get(systemId).sites.find(entry=>entry.id===portId);return s&&[s.x,s.y,s.z];};
const gateOf=systemId=>{const g=region.get(systemId).gate;return [g.x,g.y,g.z];};
const authoredSites=[sanctuary,corianaFront,stagingLine,marsJam,earthGrid,proximaBlockade,zagrosRaid,fallOrbit,deltaGate,moorings,raiderYard,yedorRoof,kilnStreet];
function atEncounterSite(effect){
  // Authored sites can validate several widely separated offsets and their connecting routes as one formation.
  if(authoredSites.some(site=>site.systemId===effect.systemId&&Object.values(site.points).some(point=>distance(effect.position,point)<1)))return true;
  const world=region.get(effect.systemId);
  for(const site of encounterSites(world)){
    let location;
    try{location=resolveEncounterSite(site,{world});}catch{continue;}
    if(distance(effect.position,location.position)<=750)return true;
  }
  return false;
}
// `lanes`: jumps a mission opens for the pilot on this step (mission-lanes.mjs).
function route(from,to,lanes){
  if(lanes?.some(([a,b])=>a===from&&b===to))return [from,to];
  const previous=new Map([[from,null]]),queue=[from];
  while(queue.length){const at=queue.shift();if(at===to)break;for(const next of neighbors[at]??[])if(!previous.has(next)){previous.set(next,at);queue.push(next);}}
  if(!previous.has(to))return null;
  const path=[to];while(path[0]!==from)path.unshift(previous.get(path[0]));return path;
}
// The ship's measured top speed: one real pilot under full thrust for two seconds of real flight.
function topSpeed(loadout){
  const flying=createRegion(),world=flying.get('epsilon');world.traffic=[];world.ambientTraffic=[];
  addFittedPilot(world,'p','Pacing',loadout);const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:false,portId:null,x:500,y:300,z:-1500,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});
  for(let seq=1;seq<=60;seq++){setInput(world,'p',{seq,thrust:1});tickRegion(flying,1/30);}
  return pilot.speedLimit;
}
const ships=new Map();
function ship(loadout){
  if(!ships.has(loadout))ships.set(loadout,{cruise:topSpeed(loadout),rating:hyperRatingOfFit(describeLoadout(loadout))});
  return ships.get(loadout);
}
// Seconds from one place {systemId, position} to another in a ship.
function travelSeconds(from,to,loadout,lanes){
  const {cruise,rating}=ship(loadout);
  if(from.systemId===to.systemId)return distance(from.position,to.position)/cruise;
  const path=route(from.systemId,to.systemId,lanes);
  let seconds=distance(from.position,gateOf(from.systemId))/cruise+distance(gateOf(to.systemId),to.position)/cruise;
  for(let i=1;i<path.length;i++)seconds+=transitSeconds(legMilli(path[i-1],path[i]),rating)+GATE_OVERHEAD;
  return seconds;
}
const effectsOf=definition=>Object.values(definition.nodes).flatMap(node=>[...(node.enter??[]),...(node.choices??[]).flatMap(c=>c.effects??[]),...(node.branches??[]).flatMap(b=>b.effects??[])]);
const spawnOf=(definition,group)=>effectsOf(definition).find(effect=>effect.type==='spawn'&&effect.group===group);
// The way a ward flies: its start, the stop or waypoint on it (route.stop), its destination.
const wayOf=(from,route)=>[from,...(route.stop?[route.stop.position]:[]),route.destination];
const wayLength=way=>way.slice(1).reduce((sum,point,i)=>sum+distance(way[i],point),0);
// Every way flown in one system by a friendly ship the mission has sent on a route (it may still be flying a leg an earlier node started). A ship on a new leg (reroute) starts where its spawn route ended.
function wardWays(definition,systemId){
  return effectsOf(definition).flatMap(effect=>{
    const spawn=effect.type==='spawn'?effect:spawnOf(definition,effect.group),route=effect.type==='reroute'?effect:effect.route;
    if(!['spawn','transit','reroute'].includes(effect.type)||!route||spawn.hostile||(effect.systemId??spawn.systemId)!==systemId)return [];
    return [wayOf(effect.type==='reroute'?spawn.route.destination:effect.position,route)];
  });
}
// A pilot who is the bait (a node's `lure`) meets the hunters far out, and others may stand between that ground and the gate.
const huntingGround=(definition,effect,fromGate)=>Object.values(definition.nodes).some(node=>(node.enter??[]).some(item=>item.type==='spawn'&&item.systemId===effect.systemId&&node.lure?.groups.includes(item.group)&&distance(item.position,gateOf(item.systemId))>=fromGate));
const alongWard=(definition,effect)=>wardWays(definition,effect.systemId).some(way=>way.slice(1).some((point,i)=>encounterSegmentDistance(effect.position,way[i],point)<=HOSTILE_GATE[1]));
// A ship ordered to a firing post beside the pilot flies there itself: nobody has to go out and find it.
const comesToPilot=(effect,staging)=>!!effect.post&&distance(effect.position,effect.post)<=HOSTILE_GATE[1]&&distance(effect.post,staging)<=HOSTILE_GATE[1];
// A fight around a ship of this mission that stands where it is: the hostiles start beside their mark and within sight of the pilot.
const atStandingWard=(definition,effect,staging)=>{
  const ward=effect.attackGroup&&spawnOf(definition,effect.attackGroup);
  return !!ward&&!ward.hostile&&ward.systemId===effect.systemId&&distance(effect.position,ward.position)<=HOSTILE_GATE[1]&&distance(effect.position,staging)<=HOSTILE_GATE[1];
};
// A quarry held at its start until it bolts for the gate: the pilot chases it from beside them, so neither distance applies.
const quarry=effect=>!!effect.hold&&!!effect.route?.gateDeparture;
// A run under cover without a place of its own ends beside the ship that hides the pilot.
// Where the pilot is after a node: its objective's place, its landing scene berth, or (a comms scene) where it already was.
function placeAfter(definition,id,before){
  const node=definition.nodes[id],item=leafObjectives(node.objective)[0];
  if(['dock','deliver','smuggle','supply'].includes(item.type)&&item.portId)return {systemId:item.systemId,position:site(item.systemId,item.portId),berth:true};
  if(item.type==='travel'||item.type==='smuggle'||item.type==='defend')return {systemId:item.systemId,position:item.position??spawnOf(definition,item.cover.group).position};
  if(stopsThere(item))return {systemId:item.systemId??before.systemId,position:item.position};
  if(item.type==='escort')return {systemId:item.systemId,position:item.destination};
  if(item.type==='destroy'||item.type==='disable'||item.type==='board'){const spawn=spawnOf(definition,item.group);return spawn?{systemId:spawn.systemId,position:spawn.position}:before;}
  if(item.type==='scan'){const spawn=item.group&&spawnOf(definition,item.group);return spawn?{systemId:spawn.systemId,position:spawn.position}:item.position?{systemId:item.systemId,position:item.position}:before;}
  if(item.type==='choice'){const scene=sceneOf(definition,id);return scene.kind==='landing'?{systemId:scene.systemId,position:site(scene.systemId,scene.portId),berth:true}:before;}
  return before;
}
// Every (node, staging point) the graph can reach from the offer berth.
function walk(definition){
  const offer=offerOf(definition),start={systemId:offer.systemId,position:site(offer.systemId,offer.portId),berth:true};
  const seen=new Set(),visits=[],queue=[[definition.start,start]];
  while(queue.length){
    const [id,before]=queue.shift();if(id==='success'||id==='failure')continue;
    const key=id+'@'+before.systemId+':'+before.position.map(Math.round).join(',');if(seen.has(key))continue;seen.add(key);
    // A node in another system is entered through that system's gate.
    const node=definition.nodes[id];visits.push({id,node,before});
    const after=placeAfter(definition,id,before);
    for(const next of [node.onSuccess,node.onFailure,...(node.choices??[]).map(c=>c.next),...(node.branches??[]).map(b=>b.next)].filter(Boolean))queue.push([next,after]);
  }
  return visits;
}
const objectiveTarget=(definition,item)=>{
  if(['dock','deliver','smuggle','supply'].includes(item.type)&&item.portId)return {systemId:item.systemId,position:site(item.systemId,item.portId)};
  if(item.type==='travel'||item.type==='smuggle'||item.type==='defend')return {systemId:item.systemId,position:item.position??spawnOf(definition,item.cover.group).position};
  if(item.type==='escort'){const spawn=spawnOf(definition,item.group);return {systemId:spawn?.systemId??item.systemId,position:spawn?.position??item.destination};}
  if(item.type==='destroy'||item.type==='disable'||item.type==='board'){const spawn=spawnOf(definition,item.group);return spawn&&{systemId:spawn.systemId,position:spawn.position};}
  if(item.type==='scan'){const spawn=item.group&&spawnOf(definition,item.group);return spawn?{systemId:spawn.systemId,position:spawn.position}:item.position&&{systemId:item.systemId,position:item.position};}
  return null;
};
const expectedShip=definition=>chapterShips[definition.chapter][0];
// Quiet, untimed deliveries and transits need no artificial waypoint between physical jumps.
const quietTransit=(node,item)=>node.timeout===undefined&&['deliver','travel','dock'].includes(item.type)&&
  ((node.enterOnArrival!==undefined&&node.enterOnArrival===item.systemId)||!(node.enter??[]).some(effect=>effect.type==='spawn'&&effect.hostile));
// An explicit landing at the giver can also be an untimed return. Keep the
// six-minute limit and reject mid-mission, contested and timed journeys.
function terminalReturn(definition,node){
  const offer=offerOf(definition);
  return node.requirePresence===true&&node.at?.systemId===offer.systemId&&node.at.portId===offer.portId&&
    node.timeout===undefined&&!node.enter?.length&&!node.events?.length&&!node.branches?.length&&
    node.objective.type==='choice'&&node.choices.every(choice=>['success','failure'].includes(choice.next));
}
// An embarked wing uses its carrier's entry point until the deck opens.
// severed-dreams-battle checks the actual launch from each bay after transit.
function gateEntry(effect,batch){
  if(!effect.carrierGroup)return effect.arrival==='gate';
  const parent=batch.find(row=>row.type==='spawn'&&row.group===effect.carrierGroup);
  return parent?.arrival==='gate'&&parent.hostile===effect.hostile&&parent.systemId===effect.systemId&&
    distance(parent.position,effect.position)<1;
}

test('only a wing embarked on the matching gate carrier shares its entry point',()=>{
  const {enter}=chapters.find(def=>def.id==='ch3-severed-dreams').nodes.secede;
  const wing=enter.find(effect=>effect.carrierGroup);
  assert.ok(gateEntry(wing,enter));
  assert.ok(!gateEntry({...wing,carrierGroup:undefined},enter));
  assert.ok(!gateEntry(wing,[]));
  assert.ok(!gateEntry({...wing,systemId:'new_harbor'},enter));
  assert.ok(!gateEntry({...wing,position:gateOf('epsilon')},enter));
});

test('a landing choice allows an untimed, uncontested return to the giver only at the end',()=>{
  const definition=chapters.find(def=>def.id==='ranger-long-watch'),node=definition.nodes.jump;
  assert.ok(terminalReturn(definition,node));
  for(const change of [{timeout:180},{at:definition.nodes.arashan.at},{enter:definition.nodes.hold.enter},{choices:[{next:'hold'}]}])
    assert.ok(!terminalReturn(definition,{...node,...change}));
});
// Reviewed Gorash staging: one immediate internal node shares the encounter between the two already-chosen routes.
// The battlecrab starts beyond slicer range and closes on Resolute in about 15 seconds (measured by mission-engagement).
const gorashLaunch=(definition,id)=>definition.id==='ch3-shadow-dancing'&&id==='launchConvoy';
const immediateGorashLaunch=(definition,id,node,item)=>gorashLaunch(definition,id)&&item.type==='wait'&&item.seconds===0&&
  node.onSuccess==='coverCivilians'&&node.branches?.length===1&&node.branches[0].next==='coverSorel';
const gorashBattlecrab=(definition,id,effect,fromGate)=>gorashLaunch(definition,id)&&effect.group==='screen-shadow'&&effect.systemId==='gorash'&&fromGate>=5000&&fromGate<=5100;
// A direct, untimed debrief returns over the same six-jump corridor flown outbound; it adds no waypoint.
const gorashReturn=(definition,id,node,item,before,target,path)=>definition.id==='ch3-shadow-dancing'&&
  ['sorelEscaped','sorelLost','civiliansEscaped','civiliansLost','packageLost'].includes(id)&&node.timeout===undefined&&item.type==='dock'&&item.freshArrival===true&&
  before.systemId==='gorash'&&target.systemId==='epsilon'&&item.portId==='station'&&path.length===7&&
  path.join('/')===[...route('epsilon','gorash')].reverse().join('/');

test('the reviewed Gorash pacing exceptions do not admit other waits, spawns or returns',()=>{
  const definition=chapters.find(entry=>entry.id==='ch3-shadow-dancing'),node=definition.nodes.launchConvoy,item=node.objective;
  assert.ok(immediateGorashLaunch(definition,'launchConvoy',node,item));
  assert.equal(immediateGorashLaunch(definition,'launchConvoy',node,{...item,seconds:1}),false);
  const enemy=node.enter.find(effect=>effect.group==='screen-shadow');
  assert.ok(gorashBattlecrab(definition,'launchConvoy',enemy,5035));assert.equal(gorashBattlecrab(definition,'launchConvoy',enemy,5200),false);
  assert.equal(gorashBattlecrab(definition,'launchConvoy',{...enemy,group:'other'},5035),false);
  const end=definition.nodes.civiliansEscaped,from={systemId:'gorash'},to={systemId:'epsilon'},path=route('gorash','epsilon');
  assert.ok(gorashReturn(definition,'civiliansEscaped',end,end.objective,from,to,path));
  const lost=definition.nodes.packageLost;
  assert.ok(gorashReturn(definition,'packageLost',lost,lost.objective,from,to,path));
  assert.equal(gorashReturn(definition,'packageLost',lost,lost.objective,{systemId:'wayfarer'},to,path),false);
  assert.equal(gorashReturn(definition,'packageLost',lost,{...lost.objective,freshArrival:false},from,to,path),false);
  assert.equal(gorashReturn(definition,'civiliansEscaped',{...end,timeout:360},end.objective,from,to,path),false);
  assert.equal(gorashReturn(definition,'other',end,end.objective,from,to,path),false);
});

test('the chase and standing-ward exceptions admit only a held quarry and a fight beside its mark',()=>{
  const chrysalis=chapters.find(entry=>entry.id==='ch1-chrysalis'),cleaners=chrysalis.nodes.clear.enter.find(effect=>effect.group==='io-cleaners');
  const near=chrysalis.nodes.wreckage.enter[0].position;
  assert.ok(atStandingWard(chrysalis,cleaners,near));
  assert.ok(!atStandingWard(chrysalis,{...cleaners,attackGroup:undefined},near));
  assert.ok(!atStandingWard(chrysalis,cleaners,landmarkPoint('sol','gate',{along:-9000})),'out of the pilot’s sight');
  assert.ok(!atStandingWard(chrysalis,{...cleaners,position:landmarkPoint('sol','gate',{along:-9000})},near),'nowhere near its mark');
  const runner=missionDefinitions.find(entry=>entry.id==='side-remembrance').nodes.thieves.enter.find(effect=>effect.group==='runner');
  assert.ok(quarry(runner));
  assert.ok(!quarry({...runner,hold:false}));
  assert.ok(!quarry({...runner,route:{...runner.route,gateDeparture:false}}));
});

test('both ancient fleets enter on opposite sides of the Coriana defence area',()=>{
  const {nodes}=chapters.find(entry=>entry.id==='ch4-into-the-fire');
  const {'vorlon-killer':vorlon,'shadow-killer':shadow}=corianaFront.points,center=vorlon.map((x,i)=>(x+shadow[i])/2);
  const axis=corianaFront.points['vorlon-killer'].map((x,i)=>x-center[i]);
  const dot=position=>axis.reduce((n,x,i)=>n+x*(position[i]-center[i]),0);
  for(const enemy of nodes.convergence.enter.filter(effect=>effect.type==='spawn'&&effect.hostile)){
    assert.ok(atEncounterSite(enemy));
    assert.equal(dot(enemy.position)>0,enemy.ships[0].faction==='vorlon',enemy.group);
  }
});

test('the pacing sweep covers every chapter definition that has landed',()=>{
  assert.ok(chapters.length>=5,'chapter definitions: '+chapters.map(d=>d.id).join(', '));
  assert.ok(chapters.some(d=>d.chapter===1));
});

// 5.0 is fought on the hull of the berth it starts from: its ships come in through the gate and fly to the station, and the pilot meets them
// there. cheap-seats.test.mjs flies every step of it.
const onTheHull=definition=>definition.id==='ch5-cheap-seats';
// A mission that a solved gossip case opens lies where the case says, and the pilot has just named the place: how far it is was part of the riddle.
const solvedPlace=definition=>caseUses(definition.requirements?.when).length>0;

for(const definition of chapters){
  test('pacing: '+definition.id,t=>{
    const loadout=expectedShip(definition),problems=[],legs=[];
    for(const {id,node,before} of walk(definition)){
      for(const item of leafObjectives(node.objective)){
        // Waits. One that runs beside a fight is the length of the fight, not idle time.
        if(waitOutsidePacing(item)&&!item.until?.eventFired&&!item.until?.heardOut/* it ends on a cue, so it is no idle time */&&!routes(node)&&!node.battle&&!foughtWait(node)&&!spokenWait(node,item)&&!stand(node,item)&&!immediateGorashLaunch(definition,id,node,item))problems.push(id+': wait '+item.seconds+' s outside '+WAIT.join('-')+' s');
        // Positions inside the system boundary.
        for(const point of [item.position,item.destination].filter(Boolean))if(Math.hypot(...point)>=SYSTEM_RADIUS)problems.push(id+': objective point outside the system boundary');
        // A landing scene is a leg too: the pilot must reach its berth for the scene to open.
        const scene=item.type==='choice'?sceneOf(definition,id):null;
        const target=scene?.kind==='landing'?{systemId:scene.systemId,position:site(scene.systemId,scene.portId)}:objectiveTarget(definition,item);if(!target)continue;
        assert.ok(target.position,id+': objective berth exists');
        // Travel legs: jumps and time.
        const path=route(before.systemId,target.systemId,node.lanes);
        if(!path){problems.push(id+': '+target.systemId+' is unreachable from '+before.systemId);continue;}
        const jumps=path.length-1,ward=item.type==='escort'?spawnOf(definition,item.group):null;
        const wardSeconds=ward?.route?wayLength(wayOf(ward.position,ward.route))/routePace(ward.route,ward.ships)+(ward.route.stop?.seconds??0):0;
        const seconds=travelSeconds(before,target,loadout,node.lanes)+wardSeconds;
        legs.push(id+' '+before.systemId+'>'+target.systemId+' '+jumps+' jump(s) '+seconds.toFixed(0)+' s');
        // debriefReturn (owner 2026-12-03): the ride back to the mission giver for an ending card is untimed, so jump and time limits do not apply.
        if(scene?.debrief)continue;
        const arrivalStaged=node.enterOnArrival===target.systemId;
        if(jumps>MAX_JUMPS+(solvedPlace(definition)?1:0)&&!arrivalStaged&&!quietTransit(node,item)&&!terminalReturn(definition,node)&&!gorashReturn(definition,id,node,item,before,target,path))problems.push(id+': leg '+before.systemId+' > '+target.systemId+' is '+jumps+' jumps');
        if(seconds>MAX_LEG_SECONDS)problems.push(id+': leg takes '+seconds.toFixed(0)+' s in '+loadout);
        // Timeouts.
        const timedSeconds=arrivalStaged&&jumps>0?travelSeconds({systemId:target.systemId,position:gateOf(target.systemId)},target,loadout)+wardSeconds:seconds;
        if(node.timeout!==undefined&&node.timeout<TIMEOUT_FACTOR*timedSeconds)problems.push(id+': timeout '+node.timeout+' s is under '+TIMEOUT_FACTOR+' x the '+timedSeconds.toFixed(0)+' s travel time');
      }
      // Hostile spawns entered at this node, or brought in by one of its encounter events: distance from the gate and from the staging point.
      for(const batch of [node.enter??[],...(node.events??[]).map(event=>event.effects??[])])for(const effect of batch)if(effect.type==='spawn'&&effect.hostile&&!effect.near/* it appears at a set distance from a ship the pilot is at */&&!onTheHull(definition)){
        const fromGate=distance(effect.position,gateOf(effect.systemId));
        // A gate entrance stages its group at the aperture. A firing post is
        // a destination and can also be reached from an ordinary local spawn.
        const gateArrival=gateEntry(effect,batch);
        const staging=before.systemId===effect.systemId?before.position:gateOf(effect.systemId);
        if(gateArrival?fromGate>400:fromGate<HOSTILE_GATE[0] || (fromGate>HOSTILE_GATE[1]&&!atEncounterSite(effect)&&!alongWard(definition,effect)&&!comesToPilot(effect,staging)&&!quarry(effect)&&!atStandingWard(definition,effect,staging)&&!huntingGround(definition,effect,fromGate)&&!gorashBattlecrab(definition,id,effect,fromGate)))problems.push(id+': hostile '+effect.group+' is '+fromGate.toFixed(0)+' m from the gate and outside its placement envelope');
        const fromStaging=distance(effect.position,staging);
        if(fromStaging<HOSTILE_STAGING&&effect.arrival!=='gate'&&!quarry(effect))problems.push(id+': hostile '+effect.group+' is '+fromStaging.toFixed(0)+' m from the staging point');
        legs.push(id+' hostile '+effect.group+' '+fromGate.toFixed(0)+' m from gate, '+fromStaging.toFixed(0)+' m from staging');
      }
    }
    t.diagnostic(legs.join(' | '));
    assert.deepEqual(problems,[],definition.id);
  });
}

test('the pacing rules catch a bad leg, wait, timeout and spawn (fixture copies of real content)',()=>{
  const real=structuredClone(missionDefinitions.find(d=>d.id==='ch1-firing-line'));
  const check=definition=>{const problems=[];for(const {id,node,before} of walk(definition)){
    for(const item of leafObjectives(node.objective)){if(waitOutsidePacing(item))problems.push('wait');const target=objectiveTarget(definition,item);if(!target)continue;
      const path=route(before.systemId,target.systemId);if(path.length-1>MAX_JUMPS&&!quietTransit(node,item))problems.push('jumps');const s=travelSeconds(before,target,'meridian-courier');if(node.timeout!==undefined&&node.timeout<TIMEOUT_FACTOR*s)problems.push('timeout');}
    for(const effect of [...node.enter??[],...(node.events??[]).flatMap(event=>event.effects??[])])if(effect.type==='spawn'&&effect.hostile){const g=distance(effect.position,gateOf(effect.systemId));if(g<HOSTILE_GATE[0]||g>HOSTILE_GATE[1]&&!alongWard(definition,effect))problems.push('spawn');}}
    return problems;};
  assert.deepEqual(check(real),[]);
  const far=structuredClone(real);far.nodes.governor.objective.systemId='riftwatch';far.nodes.governor.objective.portId='riftwatch-port';far.nodes.report.at={systemId:'riftwatch',portId:'riftwatch-port'};
  assert.ok(check(far).includes('jumps'),'Epsilon to Riftwatch is three jumps');
  const quiet={objective:{type:'deliver'}};assert.ok(quietTransit(quiet,quiet.objective),'an untimed delivery may cross more than two jumps');
  quiet.timeout=900;assert.ok(!quietTransit(quiet,quiet.objective),'a timed delivery retains the jump limit');
  delete quiet.timeout;quiet.enter=[{type:'spawn',hostile:true}];assert.ok(!quietTransit(quiet,quiet.objective),'a contested delivery retains the jump limit');
  const rushed=structuredClone(real);rushed.nodes.trader.timeout=30;assert.ok(check(rushed).includes('timeout'));
  const close=structuredClone(real),raiders=close.nodes.trader.events.flatMap(event=>event.effects).find(effect=>effect.group==='lane-jackals');
  raiders.position=landmarkPoint(raiders.systemId,'gate',{along:-400});assert.ok(check(close).includes('spawn'));
  raiders.position=landmarkPoint(raiders.systemId,'gate',{along:-9000});assert.ok(check(close).includes('spawn'),'nowhere near the ship it attacks');
});
