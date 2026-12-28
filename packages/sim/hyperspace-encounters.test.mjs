// Hyperspace encounters: the rare Shadow sighting (the Mayday was replaced by loot sites on 2026-12-04, see hyperspace-sites.test.mjs). Real content, real region, real entry points.
import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createRegion,joinRegion,plotCourse,regionalState,tickRegion,locate} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {combatWorlds,inHyper} from './hyperspace.mjs';
import {laneWorldOf} from './hyperspace-lane-world.mjs';
import {laneMetres} from './hyperspace-lane.mjs';
import {forceAmbush,sightingRules,startSighting} from './hyperspace-ambush.mjs';

const step=1/30;
const tickN=(region,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++)tickRegion(region,step);};
after(()=>{forceAmbush(null);});

function rig({forced,year=2259,destination='gorash',route}={}) {
  forceAmbush(forced ?? null);
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=year;
  joinRegion(region,'p','p');tickRegion(region,step);
  for(const world of region.values())world.fleetWaves=[];
  const source=region.get('epsilon'),pilot=locate(region,'p').pilots.get('p');
  assert.equal(plotCourse(source,'p',{destination}),true);
  placeAtSlot(source,pilot);pilot.gateStage.staged=true;
  for(let i=0;i<30*40 && !inHyper(pilot);i++)tickRegion(region,step);
  assert.ok(inHyper(pilot));
  Object.assign(pilot,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});
  const instance=region.hyper.instances[pilot.hyper.instance];
  if(route)assert.deepEqual(instance.route,route);
  return {region,pilot,instance,source};
}
const combat=region=>Object.values(region.hyper.combat ?? {})[0];
function untilFight(r,limit=60) {
  for(let i=0;i<limit/step && !combat(r.region);i++)tickRegion(r.region,step);
  return combat(r.region);
}

test('content: a Shadow sighting is rare',()=>{
  assert.ok(sightingRules.chance<=.05,'a sighting is rare');
});

test('a sighting: a Shadow vessel flies close over the pilot and is gone, no combat, the trip is unaffected',()=>{
  const r=rig({forced:'sighting',destination:'gorash'});
  let seen=null,close=Infinity,times=0;
  for(let i=0;i<30*300 && inHyper(r.pilot);i++){
    tickRegion(r.region,step);
    const ship=inHyper(r.pilot) && laneWorldOf(r.instance)?.traffic.find(item=>item.flyover),m=r.pilot.hyper;
    if(ship){if(ship!==seen)times++;seen=ship;close=Math.min(close,Math.hypot(ship.x-m.u,ship.y-m.v,ship.z-laneMetres(m)));assert.equal(ship.aggressor,null);}
    assert.equal(combatWorlds(r.region).length,0,'a sighting never opens combat');
    assert.equal(r.pilot.hyper?.alert ?? null,null);
  }
  assert.ok(seen,'the vessel came');assert.equal(times,1);
  assert.ok(close>60 && close<420,'over the pilot, not into them: '+Math.round(close));
  assert.equal(inHyper(r.pilot),false,'the trip ended on its own');
});

test('a sighting never starts too near the end of the route',()=>{
  const r=rig({destination:'gorash'});
  const member=r.pilot.hyper;
  member.s=r.instance.totalMilli-100;
  assert.equal(startSighting(r.instance,member,0),false);
  assert.equal(r.instance.sighting,undefined);
});
