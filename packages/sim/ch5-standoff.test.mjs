// "Nobody fires" (5.6, content/missions/ch5-standoff.mjs) on the real content and with the real controls: the pilot flies to the marker and parks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {park,real,rig5} from './chapter5-fixture.mjs';
import {readSeconds} from './hail-turns.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionSystemView} from './mission-system.mjs';
import {gap} from '../../content/missions/ch5-standoff.mjs';

// `pilot`: 'stand' follows the marker, 'gap' only waits between the fleets, 'idle' does nothing.
function scene(pilot,flags={},each=()=>{}){
  const def=structuredClone(real('ch5-fall'));def.requirements={};def.start='standoff';delete def.policyVersion;
  // The scene opens where the battle ended, with the allies earlier choices brought.
  def.nodes.standoff.enter=[...def.nodes.approach.enter,...def.nodes.standoff.enter.filter(effect=>effect.group!=='dark'&&!effect.groups?.includes('crewless')&&effect.type!=='bodyStrike')];
  for(const id of ['muster','conduct','approach','line','sender','broken'])delete def.nodes[id];
  const c=rig5(6,def,{systemId:'centauri_prime',at:[gap[0]+500,gap[1],gap[2]-1500],flags}),heard=[],nodes=[];let seconds=0,meter=0;
  for(;seconds<200&&c.run.stage==='active'&&['standoff','silence','exchange'].includes(c.run.node);seconds+=1/30){
    if(nodes.at(-1)?.node!==c.run.node)nodes.push({node:c.run.node,at:Math.round(seconds)});
    const view=pilot==='stand'?missionSystemView(c.region,c.p,[def]).active:null,goal=pilot==='gap'?gap:view?.position;
    c.driver.step(goal?[[c.p,park(c.p,{x:goal[0],y:goal[1],z:goal[2]})]]:[]);each(c,seconds);
    meter=Math.max(meter,c.run.standoff?.meter??0);
    for(const key of Object.keys(c.run.eventTimes)){const id=key.split(':').at(-1);if(!heard.includes(id))heard.push(id);}
  }
  return {...c,heard,nodes,seconds,meter};
}
test('a pilot who stands in front of each ship ends it without a shot: the lights go out and Londo surrenders',()=>{
  const c=scene('stand',{'ch5.conduct':'court','ch5.convoy':'clean','ch5.pod':'varo'});
  assert.deepEqual(c.nodes.map(row=>row.node),['standoff','silence'],JSON.stringify(c.nodes)+' meter '+c.meter);
  assert.equal(c.state.flags['ch5.standoff'],'held');assert.equal(c.run.node,'descent');
  for(const id of ['who-did-it','hold','nineteen','green-ninth','lamps','conduct','her-name','surrender','parking'])assert.ok(c.heard.includes(id),id+' is heard: '+c.heard);
  assert.ok(!c.heard.includes('small'),'one friend speaks for the Drazi, not both');
});
test('without a friend in either fleet it is still possible',()=>{
  const c=scene('stand');assert.equal(c.state.flags['ch5.standoff'],'held',JSON.stringify(c.nodes)+' meter '+c.meter);assert.ok(c.heard.includes('small'));
});
test('a pilot who only waits in the gap, or does nothing, loses the peace; the mission goes on',()=>{
  const idle=scene('idle'),waits=scene('gap');
  for(const c of [idle,waits]){
    assert.deepEqual(c.nodes.map(row=>row.node),['standoff','exchange'],JSON.stringify(c.nodes));
    assert.equal(c.state.flags['ch5.standoff'],'fired');assert.equal(c.run.node,'descent');
    assert.ok(findMissionEntities(c.region,c.run,'seven').every(ship=>!ship.destroyed),'White Star Seven is hit, not lost');
  }
  assert.ok(waits.nodes[1].at>idle.nodes[1].at,'waiting in the gap buys time: '+waits.nodes[1].at+' s against '+idle.nodes[1].at);
});
test('the quiet after it is short, and a ship passes close by the pilot in both endings',()=>{
  for(const [pilot,node,group] of [['stand','silence','seven'],['gap','exchange','fleet']]){
    let from=Infinity,near=Infinity,began=null;
    const c=scene(pilot,{},(c,seconds)=>{if(c.run.node!==node)return;began??=seconds;const [ship]=findMissionEntities(c.region,c.run,group);
      if(ship){const range=Math.hypot(ship.x-c.p.x,ship.y-c.p.y,ship.z-c.p.z);if(from===Infinity)from=range;near=Math.min(near,range);}});
    console.log(node,(c.seconds-began).toFixed(0),'s,',group,from.toFixed(0),'->',near.toFixed(0),'m');
    assert.ok(c.seconds-began<18,node+' lasts '+(c.seconds-began));assert.ok(near<700,group+' comes within '+near.toFixed(0)+' m');
  }
});
test('the bombardment on the way in comes out of the ships’ own guns and lands on the city; it stops when the crewless line rises',async()=>{
  const {fallOrbit}=await import('../../content/missions/ch5-fall.mjs');
  const def=structuredClone(real('ch5-fall'));def.requirements={};def.start='approach';delete def.policyVersion;for(const id of ['muster','conduct'])delete def.nodes[id];
  const c=rig5(6,def,{systemId:'centauri_prime',at:[2300,60,2700]}),city=fallOrbit.city.map((value,i)=>[-2312,-1709,6868][i]+value*3800),hits=new Set();let far=0;
  for(let t=0;t<30;t+=1/30){c.driver.step([]);for(const impact of c.region.get('centauri_prime').impacts)if(impact.ground&&!hits.has(impact.id)){hits.add(impact.id);far=Math.max(far,Math.hypot(impact.x-city[0],impact.y-city[1],impact.z-city[2]));}}
  assert.equal(c.run.node,'approach');assert.ok(hits.size>=6,'hits '+hits.size);assert.ok(far<320,'all on the city: '+far.toFixed(0)+' m');
  const owners=new Set([...findMissionEntities(c.region,c.run,'bombardment'),...findMissionEntities(c.region,c.run,'drazi')].map(ship=>ship.id));
  for(const impact of c.region.get('centauri_prime').impacts)if(impact.ground)assert.ok(owners.has(impact.ownerId));
  assert.ok(!def.nodes.line.enter.some(effect=>effect.type==='bombard'),'from the line on nobody fires on the city');
});

test('5.6: everybody who greets the pilot is heard to the end before the battle begins',()=>{
  const def=structuredClone(real('ch5-fall'));def.requirements={};def.start='approach';delete def.policyVersion;for(const id of ['muster','conduct'])delete def.nodes[id];
  const c=rig5(3,def,{systemId:'centauri_prime',at:def.nodes.approach.objective.objectives[0].position,flags:{'ch5.conduct':'rangers','ch5.columnLog':'delenn','ch5.convoy':'clean'}}),said=new Map();
  let ticks=0;for(;ticks<30*90&&c.run.node==='approach';ticks++){
    c.driver.step([[c.p,park(c.p,{x:c.p.x,y:c.p.y,z:c.p.z},0)]]);
    for(const hail of c.run.hailEvents??[])if(!said.has(hail.id))said.set(hail.id,{at:ticks/30,text:hail.text});
  }
  assert.equal(c.run.node,'line','the battle begins after '+(ticks/30).toFixed(0)+' s');
  const lines=[...said.values()].sort((a,b)=>a.at-b.at);assert.ok(lines.length>=4,[...said.keys()].join());
  lines.forEach((line,i)=>assert.ok((lines[i+1]?.at??ticks/30)-line.at>=readSeconds(line.text)-.2,line.text.slice(0,40)));
});
