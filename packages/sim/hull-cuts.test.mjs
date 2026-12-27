// A craft that is sent to a hull to cut into it (maneuver field `cuts`), on the real boarding craft of ch5-cheap-seats, and the lights a port always burns.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cheapSeats} from '../../content/missions/ch5-cheap-seats.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {telepathsRun} from './telepaths-support.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {MAX_FLOODS,MAX_MARKERS,lightFixture,standingLights} from './station-lights.mjs';
import {stationDesignFor} from './station-designs.mjs';

const SECONDS=35,SLOW=1/10;
function cutting(definitions,seconds=SECONDS){
  const copy=structuredClone(definitions),visit=value=>{if(value&&typeof value==='object'){if(value.type==='maneuver'&&value.facing)value.cuts=seconds;Object.values(value).forEach(visit);}};
  visit(copy);return copy;
}
test('a craft that cuts shows how far it has got only while it holds on, and nothing once it is called off',()=>{
  const s=telepathsRun({mission:cheapSeats}),safe=()=>{for(const p of s.pilots){p.hull=p.maxHull;p.shield=p.maxShield;}};
  s.run().definitionSnapshot=cutting(s.run().definitionSnapshot);
  const wait=(seconds,done=()=>false)=>s.until(done,seconds,()=>{safe();if(!s.pilot.docked)s.send(s.pilot,{brake:true});},SLOW);
  const away=()=>Object.assign(s.pilot,{x:0,y:1500,z:3000,vx:0,vy:0,vz:0,speed:0}),row=()=>trafficSnapshot(s.region.get('epsilon')).find(ship=>ship.id===s.ships('c1')[0].id);
  const clear=(...groups)=>{const from=s.run().node;for(let i=0;i<900&&s.run().node===from;i++){safe();for(const group of groups)for(const ship of s.ships(group)){delete ship.invulnerable;ship.hull=0;ship.destroyed=true;}s.step(SLOW);}};
  s.choose('launch');s.launch(s.pilot);away();clear('looker','noisy');s.dock('epsilon','station');s.choose('go');s.launch(s.pilot);away();
  const craft=s.ships('c1')[0];wait(1);
  assert.equal(craft.missionCuts,SECONDS);assert.equal(row().cutting,undefined,'under way');
  wait(60,()=>craft.missionPosted>=10);
  const part=row().cutting;assert.ok(part>.25&&part<.35,'about ten of 35 seconds: '+part);
  wait(60,()=>craft.missionPosted>=SECONDS+1);assert.equal(row().cutting,1,'through, in step with the counter');
  assert.equal(s.run().counters.boarders.value>0,true);
  assert.equal(JSON.parse(JSON.stringify(craft)).missionCuts,SECONDS,'and it survives a save');
  craft.missionAnchored=false;assert.equal(row().cutting,undefined,'pushed off');
});
test('`cuts` is checked when it is written',()=>{
  assert.doesNotThrow(()=>validateMissionDefinitions(cutting(missionDefinitions)));
  for(const seconds of [0,4,301,NaN,'35'])assert.throws(()=>validateMissionDefinitions(cutting(missionDefinitions,seconds)),/maneuver/,String(seconds));
});
test('the lights a port always burns stay within what its shader looks at, each on a port with a model',()=>{
  const data=JSON.parse(readFileSync(new URL('../../content/systems/station-lights.json',import.meta.url),'utf8'));
  for(const id of ['wayfarer-port','narn-port','kar_desh_belt-port','zagros-port','zhabar-port','spur']){
    const {floods,lamps}=standingLights(id);assert.ok(stationDesignFor(id));
    assert.ok(floods.length>0&&floods.length<=MAX_FLOODS,id);assert.ok(lamps.length-floods.length<=MAX_MARKERS,id);
    for(const {mount,at} of data[id].floods)assert.ok(Math.hypot(...at.map((value,i)=>value-mount[i]))<45,id+': a lamp stands on an arm');
  }
  assert.deepEqual(standingLights('nowhere'),{piers:[],floods:[],lamps:[]});
  assert.equal(lightFixture('narn-port','pier-lamp'),null,'a port without switched rows');
  assert.equal(standingLights('zagros-port').piers.length,1);assert.ok(lightFixture('zagros-port','pier-lamp'),'the signal lamp stays a thing of the mission');
});
