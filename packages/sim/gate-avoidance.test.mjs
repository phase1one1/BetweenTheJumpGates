import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,plotCourse,tickRegion,regionalState} from './regional.mjs';
import {addPilot,neighbors,setInput} from './flight.mjs';
import {avoidanceGoal,stagingHelm,isStaged} from './gate-staging.mjs';
import {stationOrigin} from './station-bodies.mjs';
import {contactSeconds,maxRetries,planAvoidance,stagingObstacles} from './gate-avoidance.mjs';

const step=1/30;

// Dock the pilot at the port, then undock the way the interact key does.
function undock(region,world,port,id) {
  addPilot(world,id,id);
  const pilot=world.pilots.get(id);
  pilot.docked=true;pilot.portId=port.id;
  setInput(world,id,{seq:1,interact:true});
  tickRegion(region,step);
  setInput(world,id,{seq:2});
  assert.equal(pilot.docked,false,id+' undocked');
  return pilot;
}

const collided=(pilot,since)=>pilot.lastCollision && pilot.lastCollision.tick>since;

// Old behaviour, kept as evidence: the straight-line helm (no obstacles) rammed the station and never got out.
// The gate used to sit on the station's axis, so the straight-line helm rammed the station. Gates now stand on a radius from the system
// centre, off the station's axis (2026-12-05): the straight lane to the slot is clear, and the helm must still never touch the station.
test('the straight-line helm no longer meets the Proxima Freight Ring on its way to the radial gate',()=>{
  const region=createRegion(),world=region.get('proxima');
  const port=world.sites.find(site=>site.id==='proxima-port');
  const pilot=undock(region,world,port,'old');
  plotCourse(world,'old',{destination:neighbors.proxima[0]});
  const stage=pilot.gateStage,since=world.tick;
  let hits=0,last=-1;
  for(let i=0;i<60/step;i++) {
    pilot.tradeHelm=stagingHelm(pilot,stage.target,world.gate);
    tickRegion(region,step);
    if(pilot.lastCollision && pilot.lastCollision.tick>since && pilot.lastCollision.tick!==last){hits++;last=pilot.lastCollision.tick;}
  }
  pilot.tradeHelm=null;
  assert.equal(hits,0,'the straight helm touched the station ('+hits+' contact ticks in 60 s)');
});

test('from undock at every port, a course to a neighbouring system reaches the slot with no collision in bounded time',()=>{
  const region=createRegion(),rows=[];
  for(const [systemId,world] of region) {
    const destination=neighbors[systemId]?.[0];
    if(!destination)continue;
    for(const port of world.sites.filter(site=>site.kind==='port')) {
      const id='ap-'+systemId+'-'+port.id,pilot=undock(region,world,port,id);
      assert.ok(plotCourse(world,id,{destination}),id+' course set');
      const slot=pilot.gateStage.target,since=world.tick;
      let seconds=0,begun=null;
      while(seconds<75 && pilot.gateStage && !pilot.jump) {
        // This sweep checks geometry, including live traffic. Visiting hostile fleets can fire
        // at different world ages as earlier ports finish; preserve collision assertions below.
        pilot.hull=pilot.maxHull;pilot.armor=pilot.maxArmor;pilot.shield=pilot.maxShield;
        tickRegion(region,step);seconds+=step;
        assert.ok(!collided(pilot,since),id+' collided with '+pilot.lastCollision?.name+' at '+seconds.toFixed(1)+' s');
      }
      assert.ok(pilot.jump,id+' reached its staging slot and began the jump within 75 s ('+seconds.toFixed(1)+' s; '+pilot.jumpMessage+')');
      begun=pilot.jump.from;
      assert.ok(Math.hypot(begun.x-slot.x,begun.y-slot.y,begun.z-slot.z)<=14.5,id+' began the jump on its slot');
      assert.ok(!collided(pilot,since),id+' never touched anything');
      rows.push(id+' '+seconds.toFixed(1)+'s');
      // Take the ship out of the world so the next port starts clean.
      world.pilots.delete(id);
    }
  }
  assert.ok(rows.length>=36,'covered every port ('+rows.length+')');
});

test('a ship that starts inside the keep-out margin of a station flies out and on to its slot',()=>{
  const region=createRegion(),world=region.get('proxima');
  addPilot(world,'close','close');
  const pilot=world.pilots.get('close'),origin=world.sites.find(site=>site.id==='proxima-port');
  // 20 m off the hull envelope on the gate side, nose at the station. Inside the margin, outside the hull.
  // The station sphere is the one centred on the hull origin (its radius follows the station design, not a fixed window).
  const hull=stationOrigin(origin,false),centre=stagingObstacles(world,pilot).find(([x,y,z])=>Math.hypot(x-hull.x,y-hull.y,z-hull.z)<1);
  assert.ok(centre,'the station sphere is published');
  Object.assign(pilot,{x:centre[0],y:centre[1],z:centre[2]-centre[3]+30,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
  assert.ok(origin);
  plotCourse(world,'close',{destination:neighbors.proxima[0]});
  const since=world.tick;
  let seconds=0;
  while(seconds<75 && pilot.gateStage && !pilot.jump){tickRegion(region,step);seconds+=step;assert.ok(!collided(pilot,since),'no contact after '+seconds.toFixed(1)+' s');}
  assert.ok(pilot.jump,'reached the slot ('+seconds.toFixed(1)+' s)');
});

test('avoidanceGoal: clear lines are untouched; a blocking sphere becomes a tangent that clears it',()=>{
  const pilot={x:0,y:0,z:0};
  const goal={x:0,y:0,z:2000};
  assert.equal(avoidanceGoal(pilot,goal,[]),goal);
  assert.equal(avoidanceGoal(pilot,goal,[[600,0,1000,300]]),goal,'a sphere off the line');
  assert.equal(avoidanceGoal(pilot,goal,[[0,0,-1000,300]]),goal,'a sphere behind');
  assert.equal(avoidanceGoal(pilot,goal,[[0,0,2000,300]]),goal,'a sphere around the goal cannot be avoided');
  for(const centre of [[0,0,1000],[40,0,1000],[0,-80,1000],[-120,150,1000]]) {
    const sphere=[...centre,300],aim=avoidanceGoal(pilot,goal,[sphere]);
    assert.ok(aim.avoiding,'detours round '+centre);
    // The line to the tangent point must itself clear the sphere.
    const length=Math.hypot(aim.x,aim.y,aim.z),along=(sphere[0]*aim.x+sphere[1]*aim.y+sphere[2]*aim.z)/length;
    const miss=Math.hypot(sphere[0]-aim.x/length*along,sphere[1]-aim.y/length*along,sphere[2]-aim.z/length*along);
    assert.ok(miss>=sphere[3]-1,'tangent clears the sphere by '+(miss-sphere[3]).toFixed(1));
  }
  // Dead centre always takes the same side, whatever the tick.
  const first=avoidanceGoal(pilot,goal,[[0,0,1000,300]]);
  const second=avoidanceGoal({x:0,y:0,z:50},goal,[[0,0,1000,300]]);
  assert.ok(first.x>0 && second.x>0,'fixed side on a head-on approach');
  const inside=avoidanceGoal({x:0,y:0,z:900},goal,[[0,0,1000,300]]);
  assert.ok(inside.z<900,'a ship inside a sphere is led out of it');
});

test('contact for more than three seconds backs the ship off, widens the margin, and gives the helm back after repeated failure',()=>{
  const region=createRegion(),world=region.get('proxima');
  addPilot(world,'wedged','wedged');
  const pilot=world.pilots.get('wedged');
  const hull=stationOrigin(world.sites.find(site=>site.id==='proxima-port'),false);
  // 60 m inside the keep-out sphere on the berth side, as the old fixed start at z=200 was for the old hull.
  const sphere=stagingObstacles(world,pilot).find(([x,y,z])=>Math.hypot(x-hull.x,y-hull.y,z-hull.z)<1);
  Object.assign(pilot,{x:-75,y:-32,z:sphere[2]-sphere[3]+60,yaw:0,pitch:0,roll:0});
  const stage={elapsed:0,target:{x:-75,y:-32,z:2600}};
  let backoffs=0,alive=true;
  for(let i=0;i<30*40 && alive;i++) {
    world.tick++;stage.elapsed+=step;
    pilot.lastCollision={tick:world.tick,name:'Freight Ring',closingSpeed:3,damage:0};
    const before=stage.retries ?? 0;
    alive=planAvoidance(world,pilot,stage,step);
    if((stage.retries ?? 0)>before){
      backoffs++;
      assert.ok(stage.detour,'a back-off detour is set');
      assert.ok(Math.hypot(stage.detour.x-pilot.x,stage.detour.y-pilot.y,stage.detour.z-pilot.z)>200,'the detour leads away from the hull');
      assert.ok(stage.detour.z<pilot.z,'and away from the station, which lies ahead');
    }
  }
  assert.ok(contactSeconds>=3 && contactSeconds<4,'the contact threshold is about three seconds');
  assert.equal(backoffs,maxRetries+1,'three re-plans, then it gives up');
  assert.equal(alive,false,'and the helm is handed back');
  assert.ok(stage.extraClearance>=45*maxRetries,'every re-plan keeps a wider margin');
});

test('the published stage carries the keep-out spheres so the client can predict the same helm',()=>{
  const region=createRegion(),world=region.get('proxima');
  const pilot=undock(region,world,world.sites.find(site=>site.id==='proxima-port'),'pub');
  plotCourse(world,'pub',{destination:neighbors.proxima[0]});
  tickRegion(region,step);
  const published=regionalState(region,'pub').pilots[0].gateStage;
  assert.ok(published.obstacles.length>=2,'station and planet are published');
  // [x,y,z,r], plus a fifth element 1 on the spheres that belong to ships (nearby traffic).
  assert.ok(published.obstacles.every(sphere=>(sphere.length===4 || (sphere.length===6 && sphere[4]===1 && (sphere[5]===0 || sphere[5]===1))) && sphere.every(Number.isInteger)));
  assert.ok(pilot.gateStage);
});
test('the gate helm goes round passing ships, but not round a patrol that is following the pilot to scan them',()=>{
  const region=createRegion(),world=region.get('proxima'),pilot=undock(region,world,world.sites.find(site=>site.id==='proxima-port'),'run');
  const ship={id:'patrol',hullId:'sentri',x:pilot.x+300,y:pilot.y,z:pilot.z,vx:0,vy:0,vz:0};world.traffic=[ship];world.ambientTraffic=[];
  const near=()=>stagingObstacles(world,pilot).filter(([x,y,z,,isShip])=>isShip&&Math.hypot(x-ship.x,y-ship.y,z-ship.z)<5).length;
  assert.equal(near(),1);ship.missionPursuit={active:true};assert.equal(near(),0,'following');
  ship.disabled=true;assert.equal(near(),1,'a wreck is in the way again');
});
