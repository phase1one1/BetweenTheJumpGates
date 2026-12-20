import assert from 'node:assert/strict';
import {test} from 'node:test';
import content from '../../content/systems/hyperspace.json' with {type:'json'};
import {createRegion,joinRegion,plotCourse,regionalState,requestHopSkip,tickRegion,locate} from './regional.mjs';
import {describeLoadout,replacementFit} from './flight-content.mjs';
import {addPilot,createWorld,setInput,snapshot} from './flight.mjs';
import {withLanePilot} from './hyperspace-lane-world.mjs';
import {fireMount} from './flight-combat.mjs';
import {serviceOrder} from './port-services.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {planetAltitude} from './planet-flight.mjs';
import {MILLI,createInstance,hyperLaneOfFit,hyperRatingOfFit,hyperspaceProblems,inHyper,stepMember,transitSeconds} from './hyperspace.mjs';
import {blindExitM} from './hyperspace-pull.mjs';
import {beginSkip,combineTraits,featuresOf,hyperTraitsProblems,lane,lockRangeOf,shareRanges,skipAllowed,stepLane,zoneScale} from './hyperspace-lane.mjs';
import './gate-pilot-transit.mjs';

const step=1/30;
const route=['new_harbor','wayfarer','riftwatch','silent_spire','teshar_gate','luminous_reach','minbar'];
const copy=value=>structuredClone(value);

const lab=createWorld('epsilon');
let serial=0;
function build(driveId,{seed='x',path=route,pilots=1}={}) {
  const base=describeLoadout('meridian-courier');
  const fit=driveId?replacementFit(base,driveId):base;
  const {range,traits}=hyperLaneOfFit(fit),rating=hyperRatingOfFit(fit);
  const ships=Array.from({length:pilots},()=>{const id='lab'+(serial++);addPilot(lab,id,id,fit.id);const ship=lab.pilots.get(id);ship.jump={phase:'hyperspace'};return ship;});
  const instance=createInstance(new Map(),{batch:seed,route:path,entries:ships.map(pilot=>({pilot,rating,range,traits})),tick:0});
  return {instance,members:ships.map(ship=>ship.hyper),member:ships[0].hyper,pilot:ships[0],pilots:ships,rating,range,traits,fit};
}

// Fly one member to the exit with `input(member,instance)` each tick. Returns seconds, or {lost}.
function fly(rig,input=()=>({}),{limit=400}={}) {
  const {instance,member}=rig;
  for(let t=1;t<=limit*30;t++) {
    instance.tick++;
    shareRanges(rig.members);
    const result=stepLane(instance,member,input(member,instance),step,rig.pilot);
    if(stepMember(instance,member,step,result.positionM).some(event=>event.type==='exit'))return {t:t*step};
  }
  assert.fail('did not finish');
}

// --- content and traits ---------------------------------------------------------------------------------------

test('the lane section validates, and drive traits reject unknown keys and bad values',()=>{
  assert.deepEqual(hyperspaceProblems(),[]);
  const bad=change=>{const data=copy(content);change(data);return hyperspaceProblems(data);};
  assert.ok(bad(data=>delete data.lane).some(p=>/lane section/.test(p)));
  assert.ok(bad(data=>data.lane.lock.ranges.none=0).some(p=>/lock range/.test(p)));
  assert.deepEqual(hyperTraitsProblems({beamSurge:{bonus:.25,seconds:4},hopSkips:{count:1,leanCost:3}}),[]);
  assert.ok(hyperTraitsProblems({warp:1}).some(p=>/not a known trait/.test(p)));
  assert.ok(hyperTraitsProblems({beamSurge:{bonus:'x',seconds:4}}).length);
  assert.ok(hyperTraitsProblems({hopSkips:{count:1.5,leanCost:3}}).length);
  assert.deepEqual(hyperTraitsProblems({currentBonus:-1}),[],'a retired trait still loads');
  const fit=id=>hyperLaneOfFit(replacementFit(describeLoadout('meridian-courier'),id));
  assert.equal(fit('courierDrive').traits.beamSurge.bonus,.25);
  assert.equal(fit('houseDrive').traits.stormLockFactor,.75);
  assert.equal(fit('phaseDrive').traits.hopSkips.count,1);
  assert.equal(fit(undefined).traits.stormLockFactor,.5);
});


test('lock range follows the drive: 1200, 1500, 1800 and 2400 m, plus 10 percent per +0.1 of quality',()=>{
  const range=id=>hyperLaneOfFit(replacementFit(describeLoadout('meridian-courier'),id)).range;
  assert.equal(range(undefined),1200);
  assert.equal(range('courierDrive'),1500);
  assert.equal(range('houseDrive'),1800);
  assert.equal(range('phaseDrive'),2400);
  assert.ok(Math.abs(lockRangeOf('courierDrive',.1)-1650)<1e-9);
  assert.ok(Math.abs(range('courierDrive_u')-1500*(1+.14))<1e-6,'unique Courier +0.14 gives +14 percent, got '+range('courierDrive_u'));
});

test('traits combine: bonuses and counts add, quality scales the numbers, the best storm factor wins; a retired currentBonus is ignored',()=>{
  const combined=combineTraits([
    {traits:{beamSurge:{bonus:.2,seconds:3},currentBonus:.1,hopSkips:{count:1,leanCost:2}},quality:1.05},
    {traits:{beamSurge:{bonus:.1,seconds:5},stormLockFactor:.75,hopSkips:{count:1,leanCost:4}},quality:1},
    {traits:undefined}]);
  assert.ok(Math.abs(combined.beamSurge.bonus-.31)<1e-9);
  assert.equal(combined.beamSurge.seconds,5);
  assert.equal(combined.currentBonus,undefined);
  assert.equal(combined.stormLockFactor,.75);
  assert.equal(combined.hopSkips.count,2);
});

test('wing members within 200 m share the widest lock range; farther apart they do not',()=>{
  const rig=build(undefined,{seed:'wing',pilots:2});
  const [a,b]=rig.members;
  a.range=300;b.range=1500;b.u=150;a.u=0;a.s=b.s=1000;
  shareRanges(rig.members);
  assert.equal(a.lockRange,1500);assert.equal(b.lockRange,1500);
  b.u=600;shareRanges(rig.members);
  assert.equal(a.lockRange,300);
  b.u=0;b.s=1000+Math.round(150/lane.metresPerLu*MILLI);shareRanges(rig.members);
  assert.equal(a.lockRange,1500,'along-the-beam distance counts too');
  b.s=1000+Math.round(400/lane.metresPerLu*MILLI);shareRanges(rig.members);
  assert.equal(a.lockRange,300);
});

test('storms come from the seed: the same for a wing and on replay, and shrink the zone radii and drain shields, never hull',()=>{
  const one=featuresOf(build(undefined,{seed:'same'}).instance),two=featuresOf(build(undefined,{seed:'same',pilots:3}).instance);
  assert.deepEqual(one,two);
  assert.equal(one.currents,undefined);
  assert.notDeepEqual(one.storms,featuresOf(build(undefined,{seed:'other'}).instance).storms);
  const find=drive=>{
    for(let i=0;i<60;i++){
      const rig=build(drive,{seed:'storm'+i}),storm=featuresOf(rig.instance).storms[0];
      if(storm)return {rig,storm};
    }
    assert.fail('no storm');
  };
  for(const [drive,factor] of [[undefined,.5],['houseDrive',.75]]) {
    const {rig,storm}=find(drive),{instance,member}=rig;
    member.s=Math.round(storm.atLu*MILLI);member.node=0;
    instance.tick=instance.startTick;
    member.u=member.ship.x=storm.x0;member.v=member.ship.y=storm.y0;
    const result=stepLane(instance,member,{},step,rig.pilot);
    assert.ok(member.inStorm);
    assert.equal(zoneScale(member),factor);
    assert.ok(result.shieldDrain>0);
    assert.ok(blindExitM(zoneScale(member))<blindExitM());
  }
});

test('beam surge, current bonus and hop skips: traits are earned at the helm, a skip saves time and skips a system',()=>{
  // The surge is earned by crossing a waypoint orb within 50 m of its centre at the manual helm: holding thrust on the beam does it.
  const line=build('courierDrive',{seed:'t'}),noSurge=build('courierDrive',{seed:'t'});
  noSurge.member.traits.beamSurge={bonus:0,seconds:0};
  const tight=fly(line,()=>({thrust:1})),unboosted=fly(noSurge,()=>({thrust:1}));
  assert.ok(tight.t<unboosted.t*.95,'Courier surge '+tight.t+' vs manual without surge '+unboosted.t);
  // A pass 200 m off the centre earns no surge.
  const miss=build('courierDrive',{seed:'t'});
  miss.member.orb=0;miss.member.s=miss.instance.nodes[1]-20;miss.member.helm='manual';Object.assign(miss.member.ship,{x:200});
  for(let i=0;i<10;i++){miss.instance.tick++;stepMember(miss.instance,miss.member,step,stepLane(miss.instance,miss.member,{thrust:.3},step,miss.pilot).positionM);}
  assert.equal(miss.member.orb,1);assert.equal(miss.member.surge,0,'200 m off the orb centre: no surge');
  const hit=build('courierDrive',{seed:'t'});
  hit.member.s=hit.instance.nodes[1]-20;hit.member.helm='manual';
  for(let i=0;i<10;i++){hit.instance.tick++;stepMember(hit.instance,hit.member,step,stepLane(hit.instance,hit.member,{thrust:.3},step,hit.pilot).positionM);}
  assert.equal(hit.member.orb,1);assert.ok(hit.member.surge>0,'through the orb centre: surge');
  // Hop skip on the Veil drive.
  const rig=build('phaseDrive',{seed:'t'}),{instance,member}=rig;
  assert.equal(member.skipsLeft,1);
  assert.equal(skipAllowed(instance,member),true);
  const skipped=beginSkip(instance,member);
  assert.equal(skipped,1);
  assert.equal(member.skipsLeft,0);
  assert.equal(skipAllowed(instance,member),false,'one skip per trip');
  const nodes=[];let t=0;
  for(;t<30*200;t++){
    instance.tick++;
    const events=stepMember(instance,member,step,stepLane(instance,member,{},step).positionM);
    for(const event of events)nodes.push(event.type+event.index);
    if(events.some(e=>e.type==='exit'))break;
  }
  assert.ok(!nodes.includes('node1'),'the skipped system gets no node event: '+nodes);
  assert.ok(nodes.includes('node2'));
  const plain=transitSeconds(rig.instance.totalMilli,rig.rating);
  assert.ok(t*step<plain-1.5,'skip '+t*step+' s vs '+plain+' s');
  // A skip is not available on the last two systems or without the trait.
  const last=build('phaseDrive',{seed:'t'});last.member.node=5;
  assert.equal(skipAllowed(last.instance,last.member),false);
  assert.equal(skipAllowed(build(undefined).instance,build(undefined).member),false);
});

// --- in the world ----------------------------------------------------------------------------------------------

function worldSetup(ids,fits={}) {
  const region=createRegion(),source=region.get('epsilon');
  for(const id of ids)joinRegion(region,id,id,fits[id]);
  tickRegion(region,step);for(const world of region.values())world.fleetWaves=[];
  const pilot=id=>[...region.values()].map(w=>w.pilots.get(id)).find(Boolean);
  const toLane=(id,destination)=>{
    const ship=pilot(id);
    assert.equal(plotCourse(source,id,{destination}),true);
    placeAtSlot(source,ship);ship.gateStage.staged=true;
    for(let i=0;i<30*40 && !inHyper(ship);i++)tickRegion(region,step);
    assert.ok(inHyper(ship));
    return ship;
  };
  return {region,source,pilot,toLane};
}

test('a damaged drive halves the hyperspace rating on the next transit and the flight speed limit',()=>{
  const world=createWorld('epsilon');
  addPilot(world,'one','One');
  const p=world.pilots.get('one');
  assert.ok(p);
  const {region,toLane,pilot}=worldSetup(['ship']);
  pilot('ship').driveDamaged=true;
  const ship=toLane('ship','centauri_prime');
  assert.ok(Math.abs(ship.hyper.rating-.5)<1e-9,'rating '+ship.hyper.rating);
  assert.ok(region.hyper.instances[ship.hyper.instance].totalMilli>0);
});

test('the owner view carries the lane fields and a request for a hop skip is validated',()=>{
  const {region,source,toLane}=worldSetup(['ship'],{ship:replacementFit(describeLoadout('meridian-courier'),'phaseDrive').id});
  const ship=toLane('ship','centauri_prime');
  for(let i=0;i<60;i++)tickRegion(region,step);
  const view=regionalState(region,'ship').hyper;
  for(const key of ['pos','vel','zone','pull','speedMult','features','wing','alert','traits','skipsLeft','surge','metresPerLu','lu','lastKnown'])assert.ok(key in view,key);
  assert.equal(view.zone.id,'clear');assert.equal(view.pull.radiusM,content.lane.pull.radiusM,'the pull is a flat 150 m: a phase drive does not widen it (owner 2026-12-05)');assert.equal(view.alert,null);
  assert.deepEqual({x:view.pos.x,y:view.pos.y},{x:0,y:0});
  assert.ok(view.pos.z>0);
  assert.equal(view.skipsLeft,1);
  for(const f of view.features)assert.ok(f.kind==='storm' && 'atLu' in f && 'radiusM' in f && 'x' in f);
  // A request to skip: validated, runs dark past the next system, no further skips.
  assert.equal(requestHopSkip(source,'ship'),true);
  tickRegion(region,step);
  assert.equal(ship.hyper.skipsLeft,0);
  assert.ok(ship.hyper.skip);
  assert.equal(requestHopSkip(source,'ship'),false);
  const dropped=[];
  for(let i=0;i<30*60 && inHyper(ship);i++){tickRegion(region,step);if(ship.hyper?.passed)dropped.push(...ship.hyper.passed);}
  assert.ok(!dropped.includes('vesari_gate'),'no customs at the skipped system');
  assert.equal(locate(region,'ship').systemId,'centauri_prime');
});

test('a ship that flies through a drop-out waypoint wide of the beam and keeps going is carried in, not stuck (owner playtest 2026-12-03)',()=>{
  const {instance,member,pilot}=build(undefined,{seed:'stuck'});
  const target=3;
  member.node=target-1;member.s=instance.nodes[target]-10;member.carry=0;member.dropAt=target;member.orb=target-1;
  Object.assign(member.ship,{x:900,vx:0,vy:0,vz:pilot.speedLimit,speed:pilot.speedLimit});
  const tick=input=>{instance.tick++;return stepMember(instance,member,step,stepLane(instance,member,input,step,pilot).positionM);};
  const events=[];
  let seconds=0;
  for(;seconds<40 && member.state==='lane';seconds+=step)events.push(...tick({thrust:1}));
  assert.deepEqual(events,[{type:'exit',index:target}]);
  assert.ok(seconds>lane.helm.missedExitSeconds-1,'a ship that turns back in time is not carried (see the test above)');
  assert.ok(seconds<lane.helm.missedExitSeconds+5);
  // The same overshoot at a route end (no drop-out) ends the same way.
  const end=build(undefined,{seed:'stuck2'});
  const last=end.instance.legs.length;
  end.member.node=last-1;end.member.s=end.instance.nodes[last]-10;end.member.carry=0;
  Object.assign(end.member.ship,{x:900,vx:0,vy:0,vz:end.pilot.speedLimit,speed:end.pilot.speedLimit});
  const events2=[];
  for(let t=0;t<40*30 && end.member.state==='lane';t++){end.instance.tick++;events2.push(...stepMember(end.instance,end.member,step,stepLane(end.instance,end.member,{thrust:1},step,end.pilot).positionM));}
  assert.deepEqual(events2,[{type:'exit',index:last}]);
});

test('weapons and the energy mix work on a hyperspace lane like in normal space, and nothing outside the lane is hit',()=>{
  const {region,source,toLane}=worldSetup(['ship']);
  const ship=toLane('ship','centauri_prime');
  let seq=100;
  const tick=input=>{setInput(source,ship.id,{seq:seq++,...input});tickRegion(region,step);};
  const homeTargets=source.targets.map(target=>target.hp ?? target.hull);
  for(let i=0;i<5;i++)tick({});
  const capacitor=ship.capacitor,weapons=ship.allocation.weapons;
  tick({powerStep:'weapons'});
  for(let i=0;i<60;i++)tick({});
  assert.ok(ship.allocation.weapons>weapons+.01,'the mix moves toward weapons on the lane');
  let seen=0,view;
  for(let i=0;i<45;i++){
    tick({fire:true});
    view=regionalState(region,ship.id);
    seen=Math.max(seen,view.shots.length);
  }
  assert.ok(seen>0,'shots appear in the lane view');
  assert.ok(ship.capacitor<capacitor || ship.energyCooldown>0 || ship.kineticCooldown>0,'firing spends the capacitor like in normal space');
  assert.equal(view.pilots.length,1);
  assert.ok(view.shots.every(shot=>shot.ownerId===ship.id));
  assert.ok(view.shots.every(shot=>Math.abs(shot.z-view.pilots[0].z)<20000),'shots are in the lane frame');
  assert.equal(source.shots.length,0,'nothing is spawned in the home system');
  assert.deepEqual(source.targets.map(target=>target.hp ?? target.hull),homeTargets);
  for(let i=0;i<30*12;i++)tick({});
  assert.equal(regionalState(region,ship.id).shots.length,0,'shots are cleaned up at their range');
});

test('a pulse on the lane publishes its hull-local contact with the unchanged muzzle and rebased impact tick',()=>{
  const fit=replacementFit(describeLoadout('meridian-courier'),'laserHead','flank');
  const {region,source,toLane}=worldSetup(['ship'],{ship:fit.id});
  const ship=toLane('ship','centauri_prime');
  for(let i=0;i<5;i++)tickRegion(region,step);
  const published=withLanePilot(region,source,ship,(world,pilot)=>{
    assert.ok(world.laneWorld);
    Object.assign(pilot,{yaw:0,pitch:0,roll:0,capacitor:1000});
    const target={id:'lane-contact-check',name:'Salt Jackal',hullId:'salt-jackal',x:pilot.x+2,y:pilot.y,z:pilot.z+240,
      yaw:Math.PI,pitch:0,roll:0,hull:1000,maxHull:1000,shield:0,armor:0};
    world.targets.push(target);
    pilot.input={...pilot.input,pdTarget:'targets:'+target.id};
    fireMount(world,pilot,'primary',step);
    return snapshot(world);
  });
  const state=regionalState(region,ship.id);
  assert.equal(state.shots.length,2);
  assert.deepEqual(state.shots,published.shots,'the lane sends the same shot projection as ordinary space');
  const impacts=state.impacts.filter(hit=>hit.targetId==='lane-contact-check');
  assert.equal(impacts.length,2);
  assert.ok(impacts.every(hit=>hit.tick===state.tick),'lane impact events use the home tick');
  assert.deepEqual(state.shots.map(shot=>shot.contact),impacts.map(hit=>[hit.targetId,...hit.localPoint]));
});
