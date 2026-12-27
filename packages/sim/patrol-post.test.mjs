// The mission field `patrolPost` on the real 5.4: the system's own patrol leaves the gate alone while the mission runs, and comes back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {enlist,place,definitions} from './calls-flight-support.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {patrolPost} from './patrol-post.mjs';

const mission=definitions.find(item=>item.id==='ch5-no-answer'),{systemId,position}=mission.patrolPost;
const between=mission.nodes.between.standoff,middle=mission.nodes.post.objective.position;
const away=(ship,[x,y,z])=>Math.hypot(ship.x-x,ship.y-y,ship.z-z);

test('the patrol flies to its post for the time of the mission, out of reach of the gate, and back to the port afterwards',()=>{
  assert.ok(between);const s=enlist(mission.id);place(s.region,s.pilot,systemId,{position:middle});
  const world=s.region.get(systemId),patrol=()=>world.fleetWaves.filter(wave=>wave.standing&&wave.clashId===undefined).flatMap(wave=>wave.members).filter(ship=>!ship.destroyed);
  const port=world.sites.find(site=>site.kind==='port'),home=[port.x,port.y,port.z],idle=()=>s.send(s.pilot,{brake:true});
  s.until(()=>false,70,idle);assert.ok(patrol().length>=2,'it is there');
  for(const ship of patrol()){assert.ok(away(ship,position)<2600,ship.name+' is at its post: '+away(ship,position).toFixed(0));assert.ok(away(ship,middle)>3000,ship.name+' is out of the way');}
  s.run.stage='success';assert.equal(patrolPost(world),null);s.until(()=>false,70,idle);
  for(const ship of patrol())assert.ok(away(ship,home)<2600,ship.name+' is back: '+away(ship,home).toFixed(0));
});

test('a post needs a known system and a finite place',()=>{
  const withPost=patrolPost=>()=>validateMissionDefinitions(definitions.map(item=>item.id===mission.id?{...item,patrolPost}:item));
  assert.doesNotThrow(withPost({systemId,position:[1,2,3]}));
  for(const bad of [{},{systemId},{systemId:'nowhere',position:[1,2,3]},{systemId,position:[1,2]},{systemId,position:[1,2,NaN]},{systemId,position:[1,2,3],radius:4}])assert.throws(withPost(bad));
});
