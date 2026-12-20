import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,plotCourse,regionalState,requestBlindExit,tickRegion} from './regional.mjs';
import {setInput} from './flight.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {inHyper} from './hyperspace.mjs';
import {zoneOf,blindExitM,pullRadiusOf} from './hyperspace-pull.mjs';
import {beamDistance,lane,laneMetres,metresPerMilli} from './hyperspace-lane.mjs';
import {planetBody} from './planet-flight.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import content from '../../content/systems/hyperspace.json' with {type:'json'};
import './gate-pilot-transit.mjs';

// Hyperspace is flown like normal space and the beam only pulls (owner 2026-12-04). Real region, real transit, real exits.
const step=1/30;
function lane2(destination='centauri_prime') {
  const region=createRegion(),source=region.get('epsilon');
  joinRegion(region,'ship','ship');tickRegion(region,step);for(const world of region.values())world.fleetWaves=[];
  const ship=source.pilots.get('ship');
  plotCourse(source,'ship',{destination});placeAtSlot(source,ship);ship.gateStage.staged=true;
  for(let i=0;i<1200 && !inHyper(ship);i++)tickRegion(region,step);
  assert.ok(inHyper(ship),'entered hyperspace');
  const instance=region.hyper.instances[ship.hyper.instance];
  return {region,source,ship,instance,member:ship.hyper,seq:{n:1},
    tick(seconds,input={}) {
      for(let i=0;i<Math.round(seconds/step);i++){setInput(source,'ship',{seq:this.seq.n++,...input});tickRegion(region,step);if(!inHyper(ship))return false;}
      return true;
    }};
}

test('an idle pilot on the beam is carried to the exit in about the route time',()=>{
  const rig=lane2();
  const expected=(rig.instance.totalMilli*metresPerMilli-laneMetres(rig.member))/(rig.member.rating*lane.metresPerLu/content.secondsPerLane);
  let seconds=0;
  while(inHyper(rig.ship) && seconds<expected*3){rig.tick(step);seconds+=step;}
  assert.ok(!inHyper(rig.ship),'left hyperspace');
  assert.ok(Math.abs(seconds-expected)<=expected*.25+8,'took '+seconds.toFixed(1)+' s, expected about '+expected.toFixed(1));
  assert.equal(rig.ship.jump?.phase,'arriving','came out through the gate');
  assert.equal(rig.ship.driveDamaged,undefined);
});

test('a pilot thrusting sideways leaves the pull and is not carried',()=>{
  const idle=lane2(),away=lane2();
  const radius=pullRadiusOf(away.member.lockRange);
  idle.tick(6);
  const z0=laneMetres(away.member);
  assert.ok(away.tick(6,{strafe:1,thrust:0}));
  const off=Math.hypot(away.member.u,away.member.v);
  assert.ok(off>radius,'left the pull radius: '+Math.round(off)+' vs '+Math.round(radius));
  assert.ok(laneMetres(away.member)-z0<laneMetres(idle.member)-z0,'carried less than the idle ship');
  // outside the radius nothing carries the ship: a ship that hangs at rest stays at rest
  const z1=laneMetres(away.member);
  away.member.ship.vx=away.member.ship.vy=away.member.ship.vz=0;
  away.tick(1,{brake:true});
  assert.ok(laneMetres(away.member)-z1<30,'no carry outside the pull');
});

test('a released pilot near the beam is pulled back onto it, and braking resists the pull',()=>{
  const rig=lane2(),brake=lane2();
  const start=pullRadiusOf(rig.member.lockRange)*.65; // well inside the pull, whatever its radius
  for(const r of [rig,brake]){r.member.ship.x=r.member.u=start;r.member.ship.vx=0;}
  rig.tick(10);
  assert.ok(Math.abs(rig.member.u)<start*.15,'back on the beam: '+Math.round(rig.member.u));
  brake.tick(3,{brake:true});
  assert.ok(Math.abs(brake.member.u)>start*.8,'braking holds the ship off the beam: '+Math.round(brake.member.u));
});

test('zones follow the distance from the beam and storms shrink them',()=>{
  const ids=[0,3999,4000,9999,10000,15999,16000,24999].map(d=>zoneOf(d).id);
  assert.deepEqual(ids,['clear','clear','fading','fading','lost','lost','edge','edge']);
  assert.equal(zoneOf(20000).beyond,false,'the old 20 km limit no longer throws the ship out');
  assert.equal(zoneOf(25000).beyond,true);
  const storm=lane.lock.stormFactor;
  assert.ok(zoneOf(3000,storm).index>zoneOf(3000).index,'a storm brings the next zone closer');
  assert.ok(blindExitM(storm)<blindExitM());
  assert.equal(content.zones.edgeM,25000);
  for(const id of ['clear','fading','lost','edge'])assert.ok(content.zones.radarRange[id]>0 && content.zones.haze[id]>0);
  const radii=['clear','fading','lost','edge'].map(id=>content.zones.radarRange[id]);
  assert.ok(radii.every((value,i)=>i===0 || value<radii[i-1]),'radar range shortens with distance');
});

test('the open sky is flown out to 20 km: the zone changes in the snapshot, not a wall',()=>{
  const rig=lane2();
  rig.member.ship.x=rig.member.u=11000;
  rig.tick(.2,{brake:true});
  const view=regionalState(rig.region,'ship').hyper;
  assert.equal(view.zone.id,'lost');
  assert.ok(view.zone.distanceM>10000);
  assert.ok(view.zone.staleS>=0);
  assert.ok(Number.isFinite(view.lastKnown.azimuth));
  assert.ok(inHyper(rig.ship),'still flying at 11 km');
});

function blindOutcome() {
  const rig=lane2();
  rig.tick(8);
  const last=rig.member.lastBeamM;
  assert.ok(requestBlindExit(rig.source,'ship'));
  rig.tick(.2);
  return {rig,last};
}

test('Shift+X: a blind exit lands in the route system nearest the last position on the beam, at a legal random point',()=>{
  const {rig,last}=blindOutcome();
  const ship=rig.ship;
  assert.ok(!inHyper(ship),'left the lane');
  assert.equal(ship.hyper,undefined);
  assert.equal(ship.jump,null);
  assert.equal(ship.driveDamaged,undefined);
  assert.ok(ship.shield>0);
  const route=rig.instance.route,nodes=rig.instance.nodes.map(milli=>milli*metresPerMilli);
  const near=nodes.reduce((best,m,i)=>Math.abs(m-last)<Math.abs(nodes[best]-last)?i:best,0);
  const world=[...rig.region.values()].find(w=>w.pilots.has('ship'));
  assert.equal(world.systemId,route[near]);
  const radius=Math.hypot(ship.x,ship.y,ship.z);
  assert.ok(radius>=SYSTEM_RADIUS*.4-1 && radius<=SYSTEM_RADIUS*.9+1,'40 to 90 percent of the way out: '+Math.round(radius));
  assert.ok(Math.hypot(ship.x-planetBody.x,ship.y-planetBody.y,ship.z-planetBody.z)>planetBody.radius+planetBody.clearance,'outside the planet');
  for(const site of world.sites)if(site.kind==='port' || site.kind==='gate')assert.ok(Math.hypot(ship.x-site.x,ship.y-site.y,ship.z-site.z)>800,'clear of '+site.id);
  assert.equal(ship.speed,0);
});

test('a blind exit is deterministic for a seed',()=>{
  const a=blindOutcome().rig.ship,b=blindOutcome().rig.ship;
  assert.deepEqual([a.x,a.y,a.z],[b.x,b.y,b.z]);
});

test('flying past 25 km throws the ship out automatically; the old 20 km no longer does (owner 2026-12-05)',()=>{
  const rig=lane2();
  rig.tick(2);
  rig.member.ship.x=rig.member.u=20500;
  rig.tick(.2,{brake:true});
  assert.ok(inHyper(rig.ship),'20.5 km off the beam is still in hyperspace');
  assert.equal(blindExitM(),25000);
  rig.member.ship.x=rig.member.u=blindExitM()+500;
  rig.tick(.2,{brake:true});
  assert.ok(!inHyper(rig.ship),'thrown out');
  const world=[...rig.region.values()].find(w=>w.pilots.has('ship'));
  assert.ok(world,'in a system');
  assert.ok(Math.hypot(rig.ship.x,rig.ship.y,rig.ship.z)<=SYSTEM_RADIUS);
});

test('currents are gone: no current content, view fields or beam helm',()=>{
  assert.equal(content.lane.currents,undefined);
  const rig=lane2();
  rig.tick(1);
  const view=regionalState(rig.region,'ship').hyper;
  for(const key of ['inCurrent','currentMult','currentOfferMult','helm','lock','lockRange'])assert.equal(view[key],undefined,key);
  assert.ok(!view.features.some(feature=>feature.kind==='current'));
  assert.equal(rig.member.helm,undefined);
  assert.ok(beamDistance(0,0,0,0,1)===0);
});

// Owner 2026-12-05: "it felt like I'm still moving in that direction even when I'm not on the beacon". Off the beam a ship flies exactly as
// in normal space: no force, flow, carried speed or autopilot along the beam. Only inside the pull radius does the beam act.
test('outside the pull radius a released ship, a drifting ship and a ship flown across the lane gain no along-beam speed',()=>{
  const rig=lane2();
  const radius=pullRadiusOf(rig.member.lockRange);
  // Fly out (strafe) well clear of the radius, then let go.
  assert.ok(rig.tick(8,{strafe:1,thrust:0,flightAssist:true}));
  const off=()=>Math.hypot(rig.member.u,rig.member.v);
  assert.ok(off()>radius*1.5,'well outside the radius: '+Math.round(off())+' vs '+Math.round(radius));
  // Hold still (brake) until the ship is at rest relative to the beam, then release the controls.
  assert.ok(rig.tick(20,{brake:true}));
  const rest=rig.member.ship;
  assert.ok(Math.abs(rest.vz)<1,'at rest along the beam after braking: '+rest.vz);
  const z0=laneMetres(rig.member);
  let maxVz=0;
  for(let i=0;i<30*15;i++){
    if(!rig.tick(1/30,{}))break;
    maxVz=Math.max(maxVz,Math.abs(rig.member.ship.vz),Math.abs(rig.member.alongVelocity ?? 0));
  }
  assert.ok(off()>radius,'still outside the radius');
  assert.ok(Math.abs(laneMetres(rig.member)-z0)<2,'released at rest, the ship did not move along the beam: '+(laneMetres(rig.member)-z0).toFixed(2)+' m');
  assert.ok(maxVz<.5,'no along-beam speed was ever gained: '+maxVz);
  // Flown across the lane (strafe, no thrust), flight assist off: no velocity appears along the beam either.
  // (The ship enters the lane at the route's cruise speed, hyperspace.mjs memberState, and keeps that momentum like in normal space: brake it first.)
  const across=lane2();
  assert.ok(across.tick(6,{strafe:1,flightAssist:false}));
  assert.ok(across.tick(20,{brake:true}));
  const vz0=across.member.ship.vz;
  assert.ok(Math.abs(vz0)<1,'at rest along the beam: '+vz0);
  for(let i=0;i<30*10;i++){
    if(!across.tick(1/30,{strafe:1,flightAssist:false}))break;
    if(Math.hypot(across.member.u,across.member.v)>radius*1.5)break;
  }
  let drift=0;
  for(let i=0;i<30*6;i++){
    if(!across.tick(1/30,{strafe:1,flightAssist:false}))break;
    assert.ok(Math.hypot(across.member.u,across.member.v)>radius,'stays outside once out');
    drift=Math.max(drift,Math.abs(across.member.ship.vz-vz0));
  }
  assert.ok(drift<.5,'flown across the lane outside the radius, no speed along the beam: '+drift);
  // A surge left from a waypoint orb only multiplies motion the pilot already has: it adds nothing at rest, and the beam adds nothing here.
  const surge=lane2();
  assert.ok(surge.tick(6,{strafe:1}));assert.ok(surge.tick(15,{brake:true}));
  surge.member.surge=5;
  const sz=laneMetres(surge.member);
  assert.ok(surge.tick(5,{}));
  assert.ok(Math.abs(laneMetres(surge.member)-sz)<2,'a surge does not push a ship that is not flying forward');
});
