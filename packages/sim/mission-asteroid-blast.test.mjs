import test from 'node:test';
import assert from 'node:assert/strict';
import {at,spawn,definition,rig,ships,healthOf} from './fleet-battle-fixture.mjs';
import {applyMissionEffect} from './mission-effects.mjs';
import {scriptedStrikeView} from './scripted-strike.mjs';
import {regionalState} from './regional.mjs';

const squadron=spawn('vanguard',at(0,0,1000),[
  {hullId:'shadow-vessel',count:3},{hullId:'white-star',invulnerable:true}
],{hostile:false,hold:true});
const scenario=()=>definition({title:'The pass',text:'Observe.',enter:[squadron],
  objective:{type:'wait',seconds:30},onSuccess:'success'});
const position=ship=>[ship.x,ship.y,ship.z];

test('a scripted blast hits only passing ships, with falloff, immunity and no secondary damage to the pilot',()=>{
  const {region,state,run,p,sol}=rig(17,scenario());
  const [first,edge,outside,flag]=ships(region,run,'vanguard');
  const [x,y,z]=position(first);
  for(const [ship,offset] of [[edge,900],[outside,1100],[flag,20],[p,35]])Object.assign(ship,{x:x+offset,y,z});
  const before=[edge,outside,flag,p].map(healthOf);
  const effect={type:'asteroidBlast',group:'vanguard',rocks:[[x,y,z]],radius:1000,damage:healthOf(first)*2};
  applyMissionEffect(region,state,run,effect,'pass');
  assert.ok(first.destroyed);
  assert.ok(healthOf(edge)>0&&healthOf(edge)<before[0]);
  assert.deepEqual([outside,flag,p].map(healthOf),before.slice(1));
  const impacts=regionalState(region,p.id).impacts;
  assert.ok(impacts.some(hit=>hit.layer==='blast'&&hit.blastRadius===effect.radius));
  assert.ok(impacts.some(hit=>hit.targetId===first.id&&hit.blastRadius===0));
  const once=healthOf(edge);
  applyMissionEffect(region,state,run,effect,'pass');
  assert.equal(healthOf(edge),once);
});

test('only members at the encounter see armed rocks and a restored event receipt keeps them gone',()=>{
  const {region,run,p,sol,driver}=rig(11,scenario());
  const rocks=[at(0,0,800),at(0,200,1100)];
  run.definitionSnapshot.nodes[run.node].events=[{id:'burst',after:0,trigger:{kind:'elapsed'},
    effects:[{type:'asteroidBlast',group:'vanguard',rocks,radius:1000,damage:3000}]}];
  const events=run.definitionSnapshot.nodes[run.node].events;
  events.push({...events[0],id:'fallback',after:10,unless:'burst'});
  assert.deepEqual(regionalState(region,p.id).scriptedRocks.map(position),rocks);
  assert.equal(scriptedStrikeView(region,sol,{id:'outside'}),null);
  assert.equal(scriptedStrikeView(region,region.get('epsilon'),p),null);
  driver.step([[p,{}]]);
  assert.deepEqual(sol.impacts.filter(hit=>hit.layer==='blast').map(position),rocks);
  const restored={missionGraph:{runs:[JSON.parse(JSON.stringify(run))]}};
  assert.equal(scriptedStrikeView(restored,sol,p),null);
});
