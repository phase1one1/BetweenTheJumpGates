import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {test} from 'node:test';
import content from '../../content/systems/hyperspace.json' with {type:'json'};
import launch from '../../content/systems/launch40.json' with {type:'json'};
import {cancelCourse,createRegion,dropOutOfHyperspace,joinRegion,locate,pilotPlace,pilotSystemId,plotCourse,regionalState,requestJump,setWingJumpReady,tickRegion} from './regional.mjs';
import {describeLoadout,replacementFit} from './flight-content.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {pilotReservedSystems,tickPlayerJumps} from './gate-pilot-transit.mjs';
import {clearInput,removePilot,systemNames} from './flight.mjs';
import {customsArrival} from './customs-checkpoint.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {fleetGateBusy} from './faction-fleet.mjs';
import {MILLI,createInstance,driveRatingOf,edgeKey,effectiveRating,exportMember,hullTrimOf,hyperFactorsOfFit,hyperRatingOfFit,hyperspaceProblems,inHyper,recoverDeparted,exportRegionHyper,
  launchEdgeKeys,routeLengthMilli,secondsPerLane,stepMember,transitSeconds,validateHyperspace} from './hyperspace.mjs';

const step=1/30;
const copy=value=>structuredClone(value);

// --- P0: content and validator -----------------------------------------------------------------------

test('the lane content is valid, covers all 46 launch40 edges, keeps core legs near 1 LU and frontier legs at 2 LU or more',()=>{
  assert.deepEqual(hyperspaceProblems(),[]);
  assert.doesNotThrow(()=>validateHyperspace());
  const keys=launchEdgeKeys();
  assert.equal(keys.length,46);// 44 plus coriana:meridian_spur and coriana:zagros (chapter 4-5 field settlement)
  assert.deepEqual(Object.keys(content.edges).sort(),[...keys].sort());
  const frontier=new Set(content.frontierSystems);
  const core=[],outer=[];
  for(const [key,edge] of Object.entries(content.edges)){
    const [a,b]=key.split(':');
    (frontier.has(a)||frontier.has(b)?outer:core).push(edge.lengthLu);
  }
  assert.ok(outer.length>=5 && outer.every(length=>length>=2.0),'frontier legs are 2.0 or more');
  assert.ok(core.every(length=>length<=1.6),'core legs stay short');
  const mean=core.reduce((a,b)=>a+b,0)/core.length;
  assert.ok(mean>0.95 && mean<1.2,'core legs average about one lane unit, got '+mean.toFixed(2));
  // The live gate graph never uses a link the lane chart lacks, so no live leg falls back to the default length.
  const known=new Set(keys);
  for(const [from,list] of Object.entries(neighbors))for(const to of list)assert.ok(known.has(edgeKey(from,to)),'live link '+from+' to '+to+' is in launch40');
});

test('the validator rejects missing, out of range, unsorted, unknown and mis-banded edges',()=>{
  const bad=change=>{const data=copy(content);change(data);return hyperspaceProblems(data);};
  assert.ok(bad(data=>delete data.edges['epsilon:new_harbor']).some(p=>/no length/.test(p)));
  assert.ok(bad(data=>data.edges['epsilon:new_harbor'].lengthLu=0.2).some(p=>/outside/.test(p)));
  assert.ok(bad(data=>data.edges['epsilon:new_harbor'].lengthLu=2.5).some(p=>/outside/.test(p)));
  assert.ok(bad(data=>data.edges['epsilon:new_harbor'].lengthLu=1.9).some(p=>/core leg/.test(p)));
  assert.ok(bad(data=>data.edges['sigma_957:zhadum'].lengthLu=1.2).some(p=>/frontier leg/.test(p)));
  assert.ok(bad(data=>data.edges['new_harbor:epsilon']={lengthLu:1}).some(p=>/not a sorted launch40 edge/.test(p)));
  assert.ok(bad(data=>data.edges['epsilon:sol']={lengthLu:1}).some(p=>/not a sorted launch40 edge/.test(p)));
  assert.ok(bad(data=>data.edges['epsilon:new_harbor'].bendDeg=200).some(p=>/bend/.test(p)));
  assert.ok(bad(data=>data.edges['epsilon:new_harbor'].hazard='fog').some(p=>/hazard/.test(p)));
  assert.ok(bad(data=>data.nodes.nowhere={beacon:'relay'}).some(p=>/not in launch40/.test(p)));
  assert.ok(bad(data=>data.edges['epsilon:new_harbor'].lengthLu=1.0004).some(p=>/multiple/.test(p)));
  assert.ok(bad(data=>data.secondsPerLane=0).some(p=>/secondsPerLane/.test(p)));
  // A launch graph that is split in two is reported as disconnected.
  const split=copy(launch);split.edges=split.edges.filter(([a,b])=>!((a===1||a===13||a===35)&&(b===2||b===9||b===14)||a===2&&b===35||a===9&&b===13||a===3&&b===14));
  assert.ok(hyperspaceProblems(content,split).some(p=>/not connected/.test(p)));
});

// --- P0: ratings, trim, formula, the three sample routes --------------------------------------------------

test('drive outfits carry hyperRating and rolled quality adds half the speed bonus',()=>{
  const base=describeLoadout('meridian-courier');
  assert.equal(hyperRatingOfFit(base),1);
  const rating=id=>hyperRatingOfFit(replacementFit(base,id));
  assert.equal(rating('courierDrive'),1.5);
  assert.equal(rating('houseDrive'),2);
  assert.equal(rating('phaseDrive'),3);
  assert.equal(driveRatingOf({hyperRating:2.5}),2.5);
  assert.equal(driveRatingOf({jumpHops:3}),1,'a drive with no hyperRating gets the starter rating');
  assert.equal(driveRatingOf(undefined),1);
  // Blue Shift Express (+0.14 speed) lifts the Courier to 1.605, Imperial Dispatch Eight (+0.18) the House drive to 2.18.
  assert.ok(Math.abs(rating('courierDrive_u')-1.605)<1e-9,'unique Courier '+rating('courierDrive_u'));
  assert.ok(Math.abs(rating('houseDrive_u')-2.18)<1e-9,'unique House '+rating('houseDrive_u'));
  assert.ok(rating('courierDrive_r1')>rating('courierDrive') && rating('courierDrive_r1')<rating('courierDrive_u'));
});

test('hull trim is the square root of top speed over 250 and may be authored per hull',()=>{
  const trim=id=>hyperFactorsOfFit(describeLoadout(id)).trim;
  assert.ok(Math.abs(trim('meridian-courier')-1)<1e-9);
  assert.ok(Math.abs(trim('frontier-hauler')-Math.sqrt(210/250))<1e-9);
  assert.ok(Math.abs(trim('kestrel-interceptor')-Math.sqrt(290/250))<1e-9);
  assert.ok(Math.abs(trim('frontier-hauler')-0.92)<0.01 && Math.abs(trim('kestrel-interceptor')-1.08)<0.01,'matches the contract table');
  assert.equal(hullTrimOf({hyperTrim:.8,drive:{driveSupportedSpeedMps:999}}),.8);
  assert.equal(hullTrimOf(undefined),1);
});

test('transit time is max(10 s, LU * 8.5 / rating) and the 10 s floor is applied once through the rating (trips are half the length of the first build)',()=>{
  assert.equal(secondsPerLane,8.5);
  assert.equal(transitSeconds(1000,1),10,'a short trip is floored');
  assert.equal(transitSeconds(3600,1),30.6);
  assert.ok(Math.abs(transitSeconds(3600,3)-10.2)<1e-9);
  assert.equal(transitSeconds(1000,3),10);
  assert.ok(Math.abs(effectiveRating(1000,3)-8.5/10)<1e-12,'capped so the same integer arithmetic stops on 20 s');
  assert.equal(effectiveRating(6900,1),1);
});

test('the contract sample routes come out of the planner with the contract lengths and times',()=>{
  const region=createRegion();
  const samples=[
    {from:'epsilon',to:'centauri_prime',path:['epsilon','vesari_gate','selari_crossing','centauri_prime'],lu:3.6,times:[31,20,15,10]},
    {from:'new_harbor',to:'narn',path:['new_harbor','wayfarer','kar_desh_belt','gthar_approach','narn'],lu:4.5,times:[38,26,19,13]},
    {from:'new_harbor',to:'minbar',path:['new_harbor','wayfarer','riftwatch','silent_spire','teshar_gate','luminous_reach','minbar'],lu:6.9,times:[59,39,29,20]},
  ];
  for(const sample of samples){
    const id='p-'+sample.to;
    joinRegion(region,id,id);
    const world=region.get('epsilon'),pilot=world.pilots.get(id);
    world.pilots.delete(id);region.get(sample.from).pilots.set(id,pilot);
    assert.equal(plotCourse(region.get(sample.from),id,{destination:sample.to}),true);
    assert.deepEqual(pilot.course.path,sample.path,sample.to+' takes the shortest lane route');
    const milli=routeLengthMilli(sample.path);
    assert.equal(milli,Math.round(sample.lu*MILLI));
    const times=[1,1.5,2,3].map(rating=>Math.round(transitSeconds(milli,rating)));
    assert.deepEqual(times,sample.times,sample.to+' times for the four drives');
  }
  // Hull effect on New Harbor to Narn: Frontier and Kestrel, within a second of the contract table.
  const narn=routeLengthMilli(samples[1].path);
  const near=(rating,seconds)=>assert.ok(Math.abs(transitSeconds(narn,rating)-seconds)<1.01,rating+' vs '+seconds);
  const frontier=hyperFactorsOfFit(describeLoadout('frontier-hauler')).trim,kestrel=hyperFactorsOfFit(describeLoadout('kestrel-interceptor')).trim;
  [41.5,27.5,21,14].forEach((seconds,i)=>near([1,1.5,2,3][i]*frontier,seconds));
  [35.5,23.5,17.5,12].forEach((seconds,i)=>near([1,1.5,2,3][i]*kestrel,seconds));
});

test('a route is chosen by lane length, never by hop count, and a tie goes to the same path every time',()=>{
  const region=createRegion();
  joinRegion(region,'a','a');
  const world=region.get('epsilon'),pilot=world.pilots.get('a');
  // Epsilon to Meridian Spur: via New Harbor 2.1 LU against via Vesari Gate 2.3 LU, both two hops.
  plotCourse(world,'a',{destination:'meridian_spur'});
  assert.deepEqual(pilot.course.path,['epsilon','new_harbor','meridian_spur']);
  const again=copy(pilot.course.path);
  cancelCourse(world,'a');
  plotCourse(world,'a',{destination:'meridian_spur'});
  assert.deepEqual(pilot.course.path,again);
});

// --- P1: progress is integer and deterministic -------------------------------------------------------

function laneInstance(route,rating=1){
  const region=new Map();
  const pilot={id:'x',jump:{phase:'hyperspace'}};
  const instance=createInstance(region,{batch:'b',route,entries:[{pilot,rating}],tick:0});
  return {region,pilot,instance};
}

test('progress is an integer in milli lane units, replays identically, and ignores steering input',()=>{
  const route=['new_harbor','wayfarer','kar_desh_belt','gthar_approach','narn'];
  function run(noise){
    const {pilot,instance}=laneInstance(route,1.5);
    const trace=[];let exit;
    for(let tick=1;tick<=5000;tick++){
      pilot.input=noise?{turn:Math.sin(tick*1.7),thrust:Math.cos(tick)}:undefined;
      const events=stepMember(instance,pilot.hyper,step);
      assert.ok(Number.isInteger(pilot.hyper.s));
      for(const event of events){trace.push([tick,event.type,event.index]);if(event.type==='exit')exit=tick;}
      if(exit)break;
    }
    return {trace,exit,s:pilot.hyper.s,total:instance.totalMilli};
  }
  const a=run(false),b=run(true),c=run(false);
  assert.deepEqual(a,b,'input does not change progress in P1');
  assert.deepEqual(a,c);
  assert.equal(a.s,a.total);
  assert.deepEqual(a.trace.map(([,type,index])=>type+index),['node1','node2','node3','exit4']);
  assert.ok(Math.abs(a.exit/30-transitSeconds(4500,1.5))<=step*1.5,'exit at '+a.exit/30+' s');
  // 5000 ticks of the longest sample route finish well inside the 200 ms budget.
  // The best of three, so another program on the PC cannot fail it.
  const times=[1,2,3].map(()=>{
    const {pilot,instance}=laneInstance(['new_harbor','wayfarer','riftwatch','silent_spire','teshar_gate','luminous_reach','minbar'],1),started=performance.now();
    for(let tick=0;tick<5000;tick++)stepMember(instance,pilot.hyper,step);
    const took=performance.now()-started;
    assert.equal(pilot.hyper.state,'exiting');
    return took;
  });
  assert.ok(Math.min(...times)<200,times.map(ms=>ms.toFixed(0)).join(', ')+' ms');
});

test('the floor holds the exit to 10 s even for the Veil drive on a short route',()=>{
  const {pilot,instance}=laneInstance(['epsilon','new_harbor','wayfarer'],3);
  let ticks=0,done=false;
  while(!done && ticks<2000){ticks++;done=stepMember(instance,pilot.hyper,step).some(event=>event.type==='exit');}
  assert.ok(Math.abs(ticks/30-10)<=step*1.5,'floor '+ticks/30);
});

// --- P1: in the world --------------------------------------------------------------------------------

function setup(ids,fits={}) {
  const region=createRegion(),source=region.get('epsilon');
  for(const id of ids)joinRegion(region,id,id,fits[id]);
  // No NPC fleet visits: a busy gate would add a hold at the exit and blur the timing under test.
  tickRegion(region,step);for(const world of region.values())world.fleetWaves=[];
  const pilot=id=>source.pilots.get(id) ?? [...region.values()].map(w=>w.pilots.get(id)).find(Boolean);
  const until=(predicate,seconds=120)=>{
    for(let i=0;i<seconds/step;i++){if(predicate())return i;tickRegion(region,step);}
    assert.fail('not reached within '+seconds+' s');
  };
  const toLane=(id,destination)=>{
    const ship=pilot(id);
    assert.equal(plotCourse(source,id,{destination}),true);
    placeAtSlot(source,ship);
    ship.gateStage.staged=true;
    until(()=>inHyper(ship),30);
    return ship;
  };
  return {region,source,pilot,until,toLane};
}
const sorted=(...values)=>values.sort();

test('a course of two or more hops rides a lane: node events at each system, exit only at the destination',()=>{
  const {region,source,until,toLane}=setup(['ship']);
  const ship=toLane('ship','centauri_prime');
  assert.equal(ship.jump.phase,'hyperspace');
  assert.equal(locate(region,'ship'),source,'the world it left still holds the record');
  assert.deepEqual(pilotPlace(region,ship),{kind:'hyper',instance:ship.hyper.instance,near:'epsilon',nextNode:'vesari_gate',legIndex:0});
  assert.equal(pilotSystemId(region,ship),null);
  const messages=[];let enteredAt;
  const entryTick=source.tick;
  while(ship.jump && locate(region,'ship')===source){
    tickRegion(region,step);
    if(ship.jumpMessage && messages.at(-1)!==ship.jumpMessage)messages.push(ship.jumpMessage);
    enteredAt??=entryTick;
  }
  assert.ok(messages.some(text=>/Passing Beta Hydri/.test(text)));
  assert.ok(messages.some(text=>/Passing Delta Pavonis/.test(text)));
  assert.equal(locate(region,'ship').systemId,'centauri_prime');
  assert.equal(ship.hyper,undefined,'hyperspace state is gone on exit');
  assert.deepEqual(Object.keys(region.hyper.instances),[],'an empty instance is dropped');
  until(()=>!ship.jump);
  assert.equal(ship.course,null,'the course ends on arrival');
  assert.match(ship.jumpMessage,/Course complete|Arrived/);
  assert.ok(enteredAt!==undefined);
});

test('time in the lane matches the formula for the drive: 31 s on the starter, 20 s on a Courier drive',()=>{
  for(const [fitId,expected] of [[undefined,30.6],[replacementFit(describeLoadout(),'courierDrive').id,20.4]]){
    const {region,source,pilot,toLane}=setup(['ship'],{ship:fitId});
    const ship=toLane('ship','centauri_prime');
    const started=source.tick;
    let ticks=0;
    while(inHyper(ship) && ticks<5000){tickRegion(region,step);ticks++;}
    assert.ok(Math.abs(ticks*step-expected)<=expected*.1,'took '+(ticks*step).toFixed(2)+' s, expected '+expected);
    assert.ok(started>0 && pilot('ship'));
  }
});

test('a single hop keeps the instant gate swap and never enters hyperspace',()=>{
  const {region,source,until,pilot}=setup(['ship']);
  const ship=pilot('ship');
  placeAtSlot(source,ship);
  requestJump(source,'ship',{destination:'new_harbor'});
  let sawHyper=false;
  until(()=>{sawHyper||=inHyper(ship);return locate(region,'ship').systemId==='new_harbor';});
  assert.equal(sawHyper,false);
  assert.equal(ship.jump.phase,'arriving');
  assert.deepEqual(Object.keys(region.hyper.instances),[]);
});

test('dropping out leaves at the next system, never mid-leg, and ends the course',()=>{
  const {region,source,until,toLane}=setup(['ship']);
  const ship=toLane('ship','centauri_prime');
  until(()=>ship.hyper.s>1200);
  assert.equal(ship.hyper.node,1,'past Beta Hydri');
  assert.equal(dropOutOfHyperspace(source,'ship'),true);
  assert.equal(ship.hyper.dropAt,2);
  assert.equal(ship.course,null);
  assert.equal(dropOutOfHyperspace(source,'ship'),true,'asking again keeps the same node');
  const view=regionalState(region,'ship').hyper;
  assert.equal(view.exit.id,'selari_crossing');assert.equal(view.dropping,true);
  until(()=>locate(region,'ship')!==source);
  assert.equal(locate(region,'ship').systemId,'selari_crossing');
  until(()=>!ship.jump);
  assert.equal(ship.course,null);
  assert.match(ship.jumpMessage,/Arrived in/);
  assert.equal(ship.hyper,undefined);
});

test('cancel course on the lane drops out at the next node; there is nothing to drop on the last leg',()=>{
  const {region,source,until,toLane}=setup(['ship']);
  const ship=toLane('ship','centauri_prime');
  assert.equal(cancelCourse(source,'ship'),true);
  assert.equal(ship.hyper.dropAt,1);
  until(()=>locate(region,'ship')!==source);
  assert.equal(locate(region,'ship').systemId,'vesari_gate');
  const second=setup(['ship']);
  const last=second.toLane('ship','centauri_prime');
  second.until(()=>last.hyper.node===2);
  assert.equal(dropOutOfHyperspace(second.source,'ship'),false,'the next node is the destination already');
  assert.equal(last.hyper.dropAt,null);
  assert.equal(regionalState(second.region,'ship').hyper.canDropOut,false);
});

test('gate reservations: the origin is free the moment the ship is on the lane, the destination is held from 4 s out',()=>{
  const {region,source,until,toLane}=setup(['ship']);
  const ship=toLane('ship','centauri_prime');
  tickRegion(region,step);
  assert.deepEqual([...pilotReservedSystems(region)],[],'neither gate is reserved mid-lane');
  assert.equal(source.fleetGateBlocked,false);
  until(()=>ship.jump.remaining<=3.95);
  assert.deepEqual([...pilotReservedSystems(region)],['centauri_prime']);
  tickRegion(region,step);
  assert.equal(region.get('centauri_prime').fleetGateBlocked,true,'NPC fleets defer to the arrival');
  until(()=>!ship.jump);
  assert.deepEqual([...pilotReservedSystems(region)],[]);
});

test('a busy destination gate holds the ship at the exit node for at most 10 s',()=>{
  const {region,source,toLane}=setup(['ship']);
  const ship=toLane('ship','centauri_prime');
  // Drive the transit directly with a gate that reports busy forever.
  const hooks={gateBusy:()=>true,resolvePath:(r,home,pilot,jump)=>jump.path.map(id=>r.get(id)),clearInput,customsArrival,systemNames};
  const messages=new Set();
  let heldFor=0,ticks=0;
  while(locate(region,'ship')===source && ticks++<30*200){
    tickPlayerJumps(region,step,hooks);
    if(ship.hyper?.state==='holding'){heldFor+=step;messages.add(ship.jumpMessage);}
  }
  assert.equal(locate(region,'ship').systemId,'centauri_prime','placed in the next free lane regardless');
  assert.ok(heldFor>9.9 && heldFor<=10.1,'held '+heldFor.toFixed(2)+' s');
  assert.deepEqual([...messages],['Holding at Centauri Prime · the gate is busy.']);
});

test('an NPC fleet wave crossing the destination gate never holds an arriving pilot (owner 2026-12-04: pilots have priority)',()=>{
  const {region,until,toLane}=setup(['ship']);
  const ship=toLane('ship','centauri_prime'),dest=region.get('centauri_prime');
  // A wave forever arriving through the destination gate: the gate reports busy for fleets the whole time.
  const wave={gatePhase:'arrival',seconds:-1e6,members:[{hull:100}]};
  let held=false,busy=false;
  until(()=>{dest.fleetWaves=[wave];busy||=fleetGateBusy(dest);if(ship.hyper?.state==='holding')held=true;return locate(region,'ship')===dest;},180);
  assert.ok(busy,'the wave really reserves the gate');
  assert.equal(held,false,'never held at the exit node');
  assert.equal(locate(region,'ship').systemId,'centauri_prime');
});

test('lane clearance withdrawn before the exit returns the ship to its origin gate, never lost',()=>{
  const {region,source,until,toLane}=setup(['ship']);
  const ship=toLane('ship','centauri_prime');
  until(()=>ship.hyper.s>800);
  region.get('centauri_prime').permit='shadow';
  until(()=>!inHyper(ship) && ship.jump?.phase==='arriving',120);
  assert.equal(locate(region,'ship'),source);
  assert.match(ship.jumpMessage,/lane closed/);
  assert.equal(ship.course,null);
  until(()=>!ship.jump);
  assert.equal(ship.hyper,undefined);
});

test('a ship on the lane is hidden from the system it left, never targeted, and shown to its own pilot',()=>{
  const {region,source,until,toLane}=setup(['ship','watcher']);
  const ship=toLane('ship','centauri_prime');
  until(()=>ship.hyper.s>300);
  const seen=regionalState(region,'watcher');
  assert.ok(!seen.pilots.some(p=>p.id==='ship'),'not drawn in the origin system');
  assert.equal(seen.party.find(p=>p.id==='ship').systemId,null,'the party list says between systems');
  const own=regionalState(region,'ship');
  assert.ok(own.pilots.some(p=>p.id==='ship'));
  assert.equal(own.hyper.phase,'hyperspace');
  assert.match(own.hyper.text,/^Passing Beta Hydri · 1 of 3 · ETA \d+ s$/);
  assert.equal(own.hyper.canDropOut,true);
  assert.equal(own.jump,null,'a pilot flown on the lane has no jump stamp (the client reads it as "not flying"); the record is in hyper.transit');
  assert.equal(own.hyper.transit.phase,'hyperspace');
  assert.ok(source.pilots.has('watcher'));
});

test('a pilot removed mid-lane leaves no instance and no reservation behind',()=>{
  const {region,source,until,toLane}=setup(['ship','other']);
  const ship=toLane('ship','centauri_prime');
  until(()=>ship.hyper.s>1500);
  removePilot(source,'ship');
  assert.equal(pilotReservedSystems(region).size,0);
  tickRegion(region,step);
  assert.deepEqual(Object.keys(region.hyper.instances),[]);
  assert.equal(locate(region,'ship'),undefined);
});

// --- P1: wings -----------------------------------------------------------------------------------------

test('a wing on one route shares one instance at the slowest member rating, and members drop out one at a time',()=>{
  const courier=replacementFit(describeLoadout(),'courierDrive').id;
  const {region,source,until,pilot}=setup(['lead','wing'],{lead:courier});
  placeAtSlot(source,pilot('lead'),0);placeAtSlot(source,pilot('wing'),1);
  const online=new Set(['lead','wing']);
  setWingJumpReady(source,'wing',true);
  requestJump(source,'lead',{destination:'centauri_prime',group:true},{lead:true,online});
  assert.ok(pilot('wing').gateStage,'the wingmate is staged with the lead');
  for(const id of ['lead','wing'])pilot(id).gateStage.staged=true;
  until(()=>inHyper(pilot('lead')) && inHyper(pilot('wing')),30);
  assert.equal(pilot('lead').hyper.instance,pilot('wing').hyper.instance);
  assert.equal(pilot('lead').hyper.rating,1,'the starter drive sets the pace');
  assert.equal(pilot('lead').hyper.ratingBase,1);
  assert.deepEqual(sorted(...region.hyper.instances[pilot('lead').hyper.instance].members),['lead','wing']);
  until(()=>pilot('wing').hyper.node===1);
  assert.equal(dropOutOfHyperspace(source,'wing'),true);
  until(()=>locate(region,'wing')!==source);
  assert.equal(locate(region,'wing').systemId,'selari_crossing');
  assert.ok(inHyper(pilot('lead')),'the lead carries on');
  until(()=>!pilot('lead').jump);
  assert.equal(locate(region,'lead').systemId,'centauri_prime');
  assert.deepEqual(Object.keys(region.hyper.instances),[]);
});

// --- Hyperspace trip state is transient (owner 2026-12-04): nothing of a trip is saved ----

test('a pilot on the lane exports only a marker, and a docked pilot exports nothing',()=>{
  const {region,source,toLane}=setup(['ship']);
  assert.equal(exportMember(region,source.pilots.get('ship')),undefined);
  const ship=toLane('ship','centauri_prime');
  assert.deepEqual(exportMember(region,ship),{version:2,transient:true});
  assert.equal(JSON.stringify(exportMember(region,ship)).includes('instance'),false);
  assert.deepEqual(exportRegionHyper(region).instances,{});
});

test('a seat whose trip was lost is parked at the departure gate',()=>{
  const {region,source}=setup(['ship']);
  const pilot=source.pilots.get('ship');
  assert.equal(recoverDeparted(source,pilot),true);
  assert.equal(pilot.hyper,undefined);
  assert.equal(pilot.jump,null);
  assert.equal(pilot.docked,false);
  assert.ok(Math.hypot(pilot.x-source.gate.x,pilot.y-source.gate.y,pilot.z-source.gate.z)<1000,'near the gate it left from');
  assert.equal(pilot.speed,0);
  assert.ok(region.has('epsilon'));
});

// --- P0: the locate inventory -------------------------------------------------------------------------

test('every locate() call site in the simulation is inventoried; mission predicates that ask where a pilot is use pilotPlace',()=>{
  // Sites that hold or find a pilot's own record (a request by id) stay on locate(): the record lives in the origin world.
  // Sites that ask "is the pilot in system X" use pilotSystemId() and read null while the ship is on a lane.
  const inventory={
    'regional.mjs':{locate:3,why:'definition, regionalState (own record), pilotPlace'},
    'mission-hails.mjs':{locate:3,why:'the cover test of a hail runs on the hail audience, and all three are guarded by !p.jump: a ship in hyperspace has jump set, and lanePassed reads pilot.hyper instead'},
    'mission-beats.mjs':{locate:1,why:'missionBeatsFor, guarded by !pilot.jump like the hails: a ship in hyperspace has jump set'},
    'chapter-uniques.mjs':{locate:2,why:'own record: the reward ledger that pays the pilot lives in the world that holds the record'},
    'mission-scenarios.mjs':{locate:2,why:'the cover test asks for the ships around the cargo carrier, in the system of the scan; wing-role pilot filter is guarded by !docked/!jump (a laned ship has jump set)'},
    'mission-entities.mjs':{locate:1,why:'cargo pickup port check, guarded by docked/!jump (split out of mission-scenarios.mjs 2026-12-05)'},
    'mission-shared-rewards.mjs':{locate:1,why:'docked finish check; psi settle migrated'},
    'calls-flight-support.mjs':{locate:2,why:'test helper: sends the controls to the world that holds the pilot record, and steers only while the pilot is out of a jump and a gate'},
    'contract-flight-support.mjs':{locate:1,why:'test helper: the world its pilot flies in; it places the pilot at the next system itself'},
    'convoy-flight-support.mjs':{locate:3,why:'test helper: finds the pilot record to stage it at the next gate and ask for the jump, guarded by !jump and !gateStage'},
    'mission-autoplay-support.mjs':{locate:1,why:'test helper that moves a pilot record between worlds (the record lives in the origin world)'},
    'movements-flight-support.mjs':{locate:2,why:'test helper: sends the controls to the world that holds the pilot record, and steers only while the pilot is out of a jump and a gate'},
    'telepaths-support.mjs':{locate:3,why:'test helper: sends the controls to the world that holds the pilot record, and steers only while the pilot is out of a jump and a gate'},
    'mission-combat-flight.mjs':{locate:7,why:'flown-combat test helper reads the world containing the pilot record for controls, ward checks, berth, planet avoidance and the departure gate used to charge travel time'},
    'mission-engagement-scenarios.mjs':{locate:3,why:'test harness: annotate projections with the pilot record world, read the launched engagement world, and find the berth after staging'},
    'mission-flight-driver.mjs':{locate:1,why:'test driver submits input to the world that owns the pilot record'},
    'mission-system.mjs':{locate:5,why:'docked, !jump or own-record sites; location predicates and settles migrated'},
  };
  const migrated={'mission-scenarios.mjs':2,'mission-shared-rewards.mjs':1,'mission-system.mjs':3};
  const found={},uses={};
  for(const file of readdirSync(new URL('.',import.meta.url))){
    if(!file.endsWith('.mjs') || file.endsWith('.test.mjs'))continue;
    const text=readFileSync(new URL(file,import.meta.url),'utf8');
    const calls=(text.match(/\blocate\(/g) ?? []).length-(/export function locate\(/.test(text)?1:0);
    if(calls)found[file]=calls;
    const places=(text.match(/\bpilotSystemId\(/g) ?? []).length;
    if(places)uses[file]=places;
  }
  const expected=Object.fromEntries(Object.entries(inventory).map(([file,row])=>[file,row.locate]));
  // regional.mjs: 2 remaining locate() calls besides its definition (regionalState and pilotPlace).
  expected['regional.mjs']=2;
  assert.deepEqual(found,expected,'a new locate() call needs an entry in this inventory and a decision');
  for(const [file,count] of Object.entries(migrated))assert.ok((uses[file] ?? 0)>=count,file+' uses pilotSystemId at least '+count+' times');
});
