// A site ship in the lane dies like one in normal space (owner 2026-12-05): shot to zero hull it blows up and stays gone, and a failed
// boarding scuttles the wreck with the ordinary blast. Real content, real region, real entry points (setInput, tickRegion, boardPirate).
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createRegion,joinRegion,plotCourse,regionalState,tickRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {inHyper} from './hyperspace.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {forceSites,sitesOf,siteStateOf} from './hyperspace-sites.mjs';
import {eachLaneWorld,laneWorldOf,withLanePilot} from './hyperspace-lane-world.mjs';
import {setInput} from './flight.mjs';
import {advanceBoarding,boardPirate} from './boarding.mjs';
import {metresPerMilli} from './hyperspace-lane.mjs';
import './gate-pilot-transit.mjs';

const step=1/30;
const tickN=(region,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++)tickRegion(region,step);};
const tickBoard=(region,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++){tickRegion(region,step);eachLaneWorld(region,world=>advanceBoarding(world));}};
after(()=>{forceAmbush(null);forceSites(null);});

function rig({warm=0}={}) {
  forceAmbush('none');forceSites('loot');
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=2259;
  joinRegion(region,'p','p');tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  // A live host has run for a while before anyone jumps: the home tick is far ahead of a new lane world's.
  tickN(region,warm);
  const source=region.get('epsilon'),pilot=source.pilots.get('p');
  assert.equal(plotCourse(source,'p',{destination:'gorash'}),true);
  placeAtSlot(source,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,step);
  assert.ok(inHyper(pilot));
  Object.assign(pilot,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});
  const instance=region.hyper.instances[pilot.hyper.instance];
  instance.siteYear=2259;
  tickN(region,.2);
  return {region,pilot,instance,member:pilot.hyper,source,world:laneWorldOf(instance)};
}

// Put the lane ship `d` metres short of `ship` along the beam, facing it, at rest, aimed true (the lane faces +z).
function aimAt(r,ship,d) {
  const m=r.member,z=ship.z-d,milli=z/metresPerMilli;
  m.s=Math.floor(milli);m.carry=milli-m.s;m.longitudinalOffsetM=0;
  m.u=m.ship.x=ship.x;m.v=m.ship.y=ship.y;m.ship.z=z;
  m.node=r.instance.nodes.findLastIndex(n=>n<=m.s);
  Object.assign(m.ship,{vx:0,vy:0,vz:0,speed:0,yaw:0,pitch:0,roll:0});
}
// Fire at `ship` until it is gone from the live list or `seconds` pass. The target is held in place so the shot lands.
function shoot(r,ship,seconds) {
  let seq=100;
  for(let i=0;i<Math.round(seconds/step) && !ship.destroyed && ship.hull>0;i++) {
    setInput(r.source,'p',{seq:seq++,fire:true});
    tickRegion(r.region,step);
    if(ship.hull>0 && !ship.destroyed)aimAt(r,ship,500);
  }
}
const siteWithGuard=r=>sitesOf(r.instance).find(s=>s.guardMode==='waiting' && siteStateOf(r.instance,s.id)==='live');

test('a guard shot to zero hull explodes with the ordinary blast and stays gone',()=>{
  const r=rig({warm:60});
  const site=siteWithGuard(r);
  assert.ok(site,'a guarded live site');
  const guard=r.world.raiders.find(s=>s.siteId===site.id);
  Object.assign(guard,{hull:3,armor:0,shield:0});
  aimAt(r,guard,500);
  shoot(r,guard,20);
  assert.ok(guard.destroyed && guard.hull<=0,'the guard was destroyed (hull '+guard.hull+')');
  const blast=r.world.impacts.find(hit=>hit.layer==='destruction' && hit.targetId===guard.id);
  assert.ok(blast,'a destruction blast was queued, as in normal space');
  // The client sees it: the lane view carries the blast and the dead ship.
  const view=regionalState(r.region,'p');
  const seen=view.impacts.find(hit=>hit.targetId===guard.id && hit.layer==='destruction');
  assert.ok(seen,'the blast is in the pilot snapshot');
  // In the snapshot's own tick count (the client times the breakup by detonateTick - state.tick): the lane world counts from the trip's start,
  // and unshifted the blast read as long past and was dropped unplayed (owner 2026-12-05: ships "still not exploding").
  assert.ok(Math.abs(seen.detonateTick-view.tick)<=30*5,'detonates within seconds of the snapshot tick ('+seen.detonateTick+' vs '+view.tick+')');
  assert.ok(seen.tick<=view.tick && view.tick-seen.tick<30*5,'the blast was queued just before the snapshot');
  tickN(r.region,3.3);
  assert.ok(r.world.impacts.find(hit=>hit.targetId===guard.id)?.detonated,'the blast detonated');
  // It stays dead for a long time: no respawn, no hull restored.
  tickN(r.region,90);
  const again=[...r.world.raiders,...r.world.traffic].find(s=>s.id===guard.id);
  assert.ok(!again || (again.destroyed && again.hull<=0),'the guard never came back');
  assert.ok(!r.world.raiders.some(s=>s.siteId===site.id && s.hull>0 && !s.destroyed && s.name===guard.name && s.id===guard.id));
});

test('a wreck shot to zero hull is destroyed, blows up and the site is done',()=>{
  const r=rig();
  const site=sitesOf(r.instance).find(s=>siteStateOf(r.instance,s.id)==='live');
  const wreck=r.world.traffic.find(s=>s.siteId===site.id && s.siteWreck);
  Object.assign(wreck,{hull:2,armor:0,shield:0});
  for(const g of r.world.raiders.filter(s=>s.siteId===site.id))Object.assign(g,{guardAsleep:true});
  aimAt(r,wreck,500);
  shoot(r,wreck,20);
  assert.ok(wreck.destroyed && wreck.hull<=0,'the wreck was destroyed');
  assert.ok(r.world.impacts.some(hit=>hit.layer==='destruction' && hit.targetId===wreck.id),'with the ordinary blast');
  tickN(r.region,2);
  assert.equal(siteStateOf(r.instance,site.id),'done');
});

test('a second failed boarding scuttles the wreck with the ordinary blast',()=>{
  let scuttled=0;
  for(let attempt=0;attempt<6 && !scuttled;attempt++) {
    const r=rig();
    const site=sitesOf(r.instance).find(s=>siteStateOf(r.instance,s.id)==='live');
    const wreck=r.world.traffic.find(s=>s.siteId===site.id && s.siteWreck);
    assert.notEqual(wreck.boardingRetry,true,'a site wreck has no retry field');
    r.world.randomPrize=()=>.999;// the roll fails
    for(const g of r.world.raiders.filter(s=>s.siteId===site.id))Object.assign(g,{guardAsleep:true});
    aimAt(r,wreck,60);Object.assign(r.member.ship,{vx:0,vy:0,vz:0,speed:0});
    withLanePilot(r.region,r.source,r.pilot,(lane,pilot)=>boardPirate(lane,pilot,{action:'plunder',attempt:1,targetId:wreck.id},0));
    tickBoard(r.region,0.1);
    assert.equal(wreck.boardingState,'boarding','the team is aboard');
    for(let i=0;i<30*12 && wreck.boardingState==='boarding';i++)tickBoard(r.region,step);
    assert.equal(wreck.boardingState,'repelled','the first failure leaves one more try');
    assert.ok(wreck.scuttleMs>0,'with the charges running');
    withLanePilot(r.region,r.source,r.pilot,(lane,pilot)=>boardPirate(lane,pilot,{action:'plunder',attempt:2,targetId:wreck.id},wreck.boardingRetryAt));
    assert.equal(wreck.boardingState,'boarding','the second team is aboard');
    for(let i=0;i<30*20 && wreck.boardingState==='boarding';i++)tickBoard(r.region,step);
    assert.equal(wreck.boardingState,'scuttled','the second failure scuttles');
    assert.ok(wreck.destroyed);
    assert.ok(r.world.impacts.some(hit=>hit.layer==='destruction' && hit.targetId===wreck.id),'the ordinary self-destruct blast');
    assert.match(r.pilot.account.lawNotice??'',/self-destructing/);
    tickN(r.region,2);
    assert.equal(siteStateOf(r.instance,site.id),'done');
    scuttled++;
  }
  assert.equal(scuttled,1);
});
