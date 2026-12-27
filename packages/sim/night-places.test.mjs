// A place that a mission calls the night or dark side of a world has the sun below its horizon (side-mars-air and side-cradles once lay in full daylight).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {marsAirLane} from '../../content/missions/side-mars-air.mjs';
import {moorings} from '../../content/missions/empty-cradles.mjs';
import {landmarkPoint,missionWorld,nightSidePoint} from './mission-routes.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {sunAngle,systemBodies} from './system-bodies.mjs';

const PLACES={
  'side-mars-air':{systemId:'sol',body:'mars',portId:'sol-port',points:[marsAirLane.drop]},
  'side-cradles':{systemId:'crestfall_estate',body:'crestfall_estate-primary',portId:'crestfall_estate-port',points:['middle','lighter','leaver'].map(id=>moorings.points[id])}
};
// Said, but not a place the pilot is sent to in the dark, each with its reason.
const SAID={'ch4-long-night':'Dar’Keth’s marker lies 4.5 km up over the edge of the night side: the sun is 6 degrees above the horizon there'};

for(const [id,{systemId,body,portId,points}] of Object.entries(PLACES))test(id+': night where the mission says night, and the straight way there clears the planet',()=>{
  const world=missionWorld(systemId),from=landmarkPoint(systemId,portId),planet=systemBodies(systemId).find(row=>row.id===body);
  for(const point of points){
    assert.ok(sunAngle(systemId,body,point)>=105,'sun angle '+sunAngle(systemId,body,point));assert.ok(encounterPositionClear(world,point,150));
    for(let i=0;i<=200;i++){const p=from.map((v,axis)=>v+(point[axis]-v)*i/200);assert.ok(Math.hypot(p[0]-planet.x,p[1]-planet.y,p[2]-planet.z)>planet.radius+200,'the lane clears the planet');}
  }
});

test('every mission that sends a pilot to a night or dark side is checked here',()=>{
  const sends=missionDefinitions.filter(row=>[row.brief?.job,...Object.values(row.nodes).flatMap(node=>[node.instruction,node.optional?.label])].some(text=>/(night|dark) side/.test(text??''))).map(row=>row.id);
  assert.deepEqual(sends.filter(id=>!PLACES[id]&&!SAID[id]),[]);
});

test('nightSidePoint: the angle and the altitude that were asked for',()=>{
  const point=nightSidePoint('sol','mars',{from:landmarkPoint('sol','sol-port'),altitude:1500,angle:130}),mars=systemBodies('sol').find(row=>row.id==='mars');
  assert.ok(Math.abs(sunAngle('sol','mars',point)-130)<.1);assert.ok(Math.abs(Math.hypot(point[0]-mars.x,point[1]-mars.y,point[2]-mars.z)-mars.radius-1500)<2);
});
