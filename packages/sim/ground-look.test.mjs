import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion} from './regional.mjs';
import {arrivalReportOf,groundLookView,groundLooks,lookOf} from './ground-look.mjs';
import {ports,portApproach} from './port-services.mjs';
import {stationBodies} from './station-bodies.mjs';
import {kiloGroundFrame} from './kilo-site.mjs';
import {groundDrop,palaceAimPoints,palaceLayout} from './palace-site.mjs';
import {planetBody} from './planet-flight.mjs';
import {interactionRadius} from './site-range.mjs';

const siteOf=id=>portApproach(ports.find(port=>port.id===id));
const reach=body=>Math.max(...body.boxes.map(box=>box.y+box.hy)),spread=body=>Math.max(...body.boxes.map(box=>Math.abs(box.x)+box.hx));

test('a landing site below a galaxy station is listed after it, and the first port of every system is still its station',()=>{
  const region=createRegion(),sites=region.get('centauri_prime').sites.filter(site=>site.kind==='port');
  assert.deepEqual(sites.map(site=>site.id),['centauri_prime-port','centauri_prime-surface']);
  assert.equal(sites[1].surface,true);
});

test('each landing site has its own buildings, and the way down to every pad is open',()=>{
  const body=(systemId,id)=>stationBodies({systemId,sites:[siteOf(id)]})[0],palace=body('centauri_prime','centauri_prime-surface'),plain=body('epsilon','surface');
  assert.ok(spread(palace)>spread(plain)*2,'the palace is wide');
  const sets=['new_harbor/harbor-surface','meridian_spur/spur-surface','coriana/coriana-surface','narn/narn-surface','minbar/minbar-surface','epsilon/surface'].map(name=>JSON.stringify(body(...name.split('/')).boxes));
  assert.equal(new Set(sets).size,sets.length,'no two places share their buildings');
  // The way down to the pad is open: nothing stands over it between the deck and the approach marker.
  const site=siteOf('centauri_prime-surface'),ground=kiloGroundFrame(site),{pad}=palaceLayout;
  assert.ok(Math.hypot(site.x-ground.x,site.y-ground.y,site.z-ground.z)>60);
  for(const box of palace.boxes){if(box.y+box.hy>pad.deck+1)assert.ok(Math.hypot(Math.max(0,Math.abs(box.x-pad.x)-box.hx),Math.max(0,Math.abs(box.z-pad.z)-box.hz))>pad.radius,JSON.stringify(box));}
});

test('a campaign flag changes the look for pilots in that system only',()=>{
  const region=createRegion(),row=groundLooks[0],world=region.get(row.systemId);
  region.missionGraph={flags:{}};
  assert.equal(groundLookView(region,world),null);
  region.missionGraph.flags[row.flag]=row.equals;
  assert.deepEqual(groundLookView(region,world),{groundLook:{portId:row.portId,look:row.look,arrivalReport:row.arrivalReport}});
  assert.equal(groundLookView(region,region.get('epsilon')),null);
  const {groundLook}=groundLookView(region,world);
  assert.equal(lookOf({id:row.portId},groundLook),row.look);assert.equal(lookOf({id:'other'},groundLook),undefined);
  // Landing there reads as the place now is; any other port keeps its own words.
  const court=ports.find(port=>port.id===row.portId),other=ports.find(port=>port.id==='harbor-surface');
  assert.equal(arrivalReportOf(court,groundLook),row.arrivalReport);assert.notEqual(row.arrivalReport,court.arrivalReport);
  assert.equal(arrivalReportOf(court,undefined),court.arrivalReport);assert.equal(arrivalReportOf(other,groundLook),other.arrivalReport);
  // Most systems have no landing site, and most snapshots no look: neither may throw.
  assert.equal(lookOf(null,undefined),undefined);assert.equal(lookOf(null,groundLook),undefined);assert.equal(lookOf({id:row.portId},undefined),undefined);
});

test('the palace is low and wide: every ship can fly over it, and landing is offered from further out than elsewhere',()=>{
  const site=siteOf('centauri_prime-surface'),other=siteOf('coriana-surface'),palace=stationBodies({systemId:'centauri_prime',sites:[site]})[0];
  assert.ok(reach(palace)<planetBody.clearance,'the spires stay under the lowest height a ship can fly');
  assert.ok(spread(palace)>reach(palace)*3);
  assert.ok(interactionRadius(site)>interactionRadius(other)*2);
});

test('the aim points of a bombardment lie on the dome and on the ground of the city, seen from the site',()=>{
  const site=siteOf('centauri_prime-surface'),points=palaceAimPoints(site);
  assert.deepEqual(points.map(point=>point.id),['dome','harbour','shore']);
  const height=({x,y,z})=>Math.hypot(site.x+x-planetBody.x,site.y+y-planetBody.y,site.z+z-planetBody.z)-planetBody.radius;
  const {dome}=palaceLayout;
  assert.ok(Math.abs(height(points[0])-(dome.base+dome.rise))<3+groundDrop(dome.x,dome.z,planetBody.radius));
  for(const point of points.slice(1)){assert.ok(Math.abs(height(point))<20,point.id);assert.ok(Math.hypot(point.x,point.y,point.z)<planetBody.radius/4);}
});
