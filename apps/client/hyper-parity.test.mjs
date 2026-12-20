// Hyperspace follows the rules of normal space (owner 2026-12-05): ships are selectable inside the zone's visual range, disabled prizes are boarded
// through the normal boarding path, and hyperspace NPCs are moved by the same function as in normal space. Real content, real region.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createRegion,joinRegion,plotCourse,regionalState,tickRegion} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {inHyper} from '../../packages/sim/hyperspace.mjs';
import {forceAmbush} from '../../packages/sim/hyperspace-ambush.mjs';
import {forceSites,sitesOf,siteStateOf} from '../../packages/sim/hyperspace-sites.mjs';
import {eachLaneWorld,laneWorldOf,withLanePilot} from '../../packages/sim/hyperspace-lane-world.mjs';
import {steerGuards} from '../../packages/sim/hyperspace-site-ships.mjs';
import {metresPerMilli} from '../../packages/sim/hyperspace-lane.mjs';
import {moveAlertTraffic} from '../../packages/sim/flight-traffic.mjs';
import {advanceBoarding,boardPirate} from '../../packages/sim/boarding.mjs';
import {createWorld} from '../../packages/sim/flight.mjs';
import zones from '../../content/systems/hyperspace.json' with {type:'json'};
import {radarRangeOf,selectableRangeOf,selectableShips} from './lane-origin.mjs';

const step=1/30;
const tickN=(region,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++)tickRegion(region,step);};
after(()=>{forceAmbush(null);forceSites(null);});

// A pilot on a real lane with a guarded loot site spawned in the one lane world (hyperspace-lane-world.mjs).
function intoSite() {
  forceAmbush('none');forceSites('loot');
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=2259;
  joinRegion(region,'p','p');tickRegion(region,step);
  const source=region.get('epsilon'),pilot=source.pilots.get('p');
  assert.equal(plotCourse(source,'p',{destination:'gorash'}),true);
  placeAtSlot(source,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,step);
  assert.ok(inHyper(pilot));
  Object.assign(pilot,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});
  const instance=region.hyper.instances[pilot.hyper.instance];
  tickN(region,.2);
  const world=laneWorldOf(instance),site=sitesOf(instance).find(s=>s.kind==='loot' && s.guarded && siteStateOf(instance,s.id)==='live');
  assert.ok(world && site,'a guarded loot site is live in the lane world');
  return {region,pilot,instance,world,site,source};
}
// Put the lane ship still, `distance` short of the site's wreck along the beam.
function park(r,distance) {
  const member=r.pilot.hyper,wreck=r.world.traffic.find(s=>s.siteWreck && s.siteId===r.site.id),z=wreck.z-distance,milli=z/metresPerMilli;
  member.s=Math.floor(milli);member.carry=milli-member.s;member.longitudinalOffsetM=0;
  member.u=member.ship.x=wreck.x;member.v=member.ship.y=wreck.y;member.ship.z=z;
  member.node=r.instance.nodes.findLastIndex(n=>n<=member.s);
  Object.assign(member.ship,{vx:0,vy:0,vz:0,speed:0,yaw:0,pitch:0});
  return wreck;
}

test('a lane site is a normal flight snapshot: the wreck and the guards are ships the HUD can select, and the prize is boarded the normal way',()=>{
  const r=intoSite();
  const wreck=park(r,500);
  tickN(r.region,.2);
  const snap=regionalState(r.region,'p');
  const own=snap.pilots.find(p=>p.id==='p');
  assert.equal(own.jump,null,'flown like normal space: no jump stamp');
  assert.ok(snap.hyper.transit,'the transit record is in hyper.transit');
  const ships=selectableShips([...snap.traffic],own,snap.hyper);
  assert.ok(ships.some(ship=>ship.id===wreck.id),'the disabled wreck is selectable');
  assert.ok(ships.length>=2,'so are its guards');
  assert.deepEqual(snap.traffic.map(ship=>ship.id).filter(id=>/^(fleet|patrol)-/.test(id)),[],'no home-system fleet or patrol is in the lane world');
  // The selected prize is boarded through the ordinary rules.
  r.world.raiders.forEach(ship=>Object.assign(ship,{hull:0,disabled:true,destroyed:true}));
  park(r,120);
  r.world.randomPrize=()=>0;
  const credits=r.pilot.account.credits;
  withLanePilot(r.region,r.source,r.pilot,(lane,p)=>boardPirate(lane,p,{action:'plunder',targetId:wreck.id,attempt:1}));
  assert.equal(wreck.boardingState,'boarding');
  for(let i=0;i<30*5;i++){tickRegion(r.region,step);eachLaneWorld(r.region,w=>advanceBoarding(w));}
  assert.equal(wreck.boardingState,'plundered');
  assert.ok(r.pilot.account.credits>credits);
});

test('ship selection in hyperspace is capped by the zone reach: inside it a ship is selectable, beyond it not; normal space has no cap',()=>{
  const r=intoSite();
  const wreck=park(r,500);tickN(r.region,.2);
  const snap=regionalState(r.region,'p');
  const own=snap.pilots.find(p=>p.id==='p');
  const at=distance=>({...own,x:wreck.x,y:wreck.y,z:wreck.z-distance});// the pose handed to the selection rule
  const clearReach=selectableRangeOf(snap.hyper);assert.equal(clearReach,3000*snap.hyper.zone.radarRange,"3 km in clear space, scaled by the zone");
  assert.equal(snap.hyper.zone.radarRange,zones.zones.radarRange[snap.hyper.zone.id],'the real view carries its zone reach');
  assert.ok(selectableShips([wreck],at(clearReach-100),snap.hyper).length===1,'inside the zone reach');
  assert.ok(selectableShips([wreck],at(clearReach+100),snap.hyper).length===0,'beyond it');
  // The fringe shortens the reach, the same range the radar scope uses.
  const edge={...snap.hyper,zone:{...snap.hyper.zone,radarRange:zones.zones.radarRange.edge}};
  assert.ok(selectableRangeOf(edge)<=clearReach);
  assert.equal(selectableShips([wreck],at(selectableRangeOf(edge)-100),edge).length,1);
  assert.equal(selectableShips([wreck],at(selectableRangeOf(edge)+100),edge).length,0);
  // Normal space: no hyperspace view, no cap.
  assert.equal(selectableShips([wreck],at(1e6),undefined).length,1);
});

test('a hyperspace guard is moved by the normal NPC mover, with the normal options and no scripted pace',()=>{
  const r=intoSite();
  const guard=r.world.raiders.find(ship=>ship.siteId===r.site.id && ship.guardAsleep);
  assert.ok(guard,'the site has a sleeping guard');
  withLanePilot(r.region,r.source,r.pilot,(lane,p)=>{
    Object.assign(p,{x:guard.x,y:guard.y,z:guard.z+900,vx:0,vy:0,vz:0});
    steerGuards(lane,[p],step);// wakes it
    assert.equal(guard.guardAsleep,false);
    const twin=structuredClone(guard);
    const plain=createWorld('epsilon');
    plain.pilots.set(p.id,p);plain.tick=lane.tick;
    Object.assign(twin,{npcTarget:null,aggressor:p.id,missionEngaged:true});
    twin.alertSeconds=Math.max(twin.alertSeconds,15);
    assert.ok(moveAlertTraffic(plain,twin,step),'the normal mover flies it');
    steerGuards(lane,[p],step);
    for(const key of ['x','y','z','vx','vy','vz','yaw','pitch'])assert.ok(Math.abs(guard[key]-twin[key])<1e-6,key+': '+guard[key]+' vs '+twin[key]);
    assert.ok(Math.hypot(guard.vx,guard.vy,guard.vz)>0,'it moved under its own hull rules');
  });
});
