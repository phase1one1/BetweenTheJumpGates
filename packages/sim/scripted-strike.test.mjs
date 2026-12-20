import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {createRegion,regionalState} from './regional.mjs';
import {worldBodies} from './planet-flight.mjs';
import {startScriptedStrike,stepScriptedStrikes,scriptedStrikeView} from './scripted-strike.mjs';
import {clearStagingEffects} from './retry-reset.mjs';
import {BLAST_WARNING_SECONDS,blastDamage,visualBlastRadius} from './ship-blast.mjs';
import {at,spawn,definition,rig,ships} from './fleet-battle-fixture.mjs';

const spawns=[spawn('victim',at(1000,0,0),[{hullId:'sun-hawk',name:'Drazi ship',invulnerable:true}],{hostile:false,hold:true}),
  spawn('source',at(0,0,0),[{hullId:'shadow-planet-killer',invulnerable:true}],{hostile:false,hold:true}),
  spawn('flagship',at(0,0,3000),[{hullId:'white-star',invulnerable:true}],{hostile:false,hold:true})];
const strike={type:'scriptedStrike',group:'victim',by:'source',kind:'missile',aimGroup:'flagship',seconds:4};
const scenario=effect=>definition({title:'Strike',text:'Observe.',enter:[...spawns,effect],objective:{type:'wait',seconds:30},onSuccess:'success'});

test('scripted strikes validate groups, source, style and bounds',()=>{
  assert.ok(validateMissionDefinitions([scenario(strike)]));
  assert.ok(validateMissionDefinitions([scenario({type:'scriptedStrike',group:'victim',from:[0,0,0],kind:'beam'})]));
  for(const bad of [{...strike,seconds:13},{...strike,from:[0,0,0]},{...strike,by:'missing'},{...strike,kind:'beam'}, {...strike,from:[NaN,0,0],by:undefined}])
    assert.throws(()=>validateMissionDefinitions([scenario(bad)]));
});

test('an ancient strike projects the pinned reveal and hull contact before starting the reactor warning',()=>{
  const effect={type:'scriptedStrike',group:'victim',kind:'beam',from:at(3200,500,0),seconds:2,windupSeconds:2,ancient:true};
  const event={id:'reveal',after:1,trigger:{kind:'elapsed'},effects:[effect],beat:{focus:'victim',camera:'impact',seconds:12}};
  const def=definition({title:'Strike',text:'Observe.',enter:spawns,events:[event],objective:{type:'wait',seconds:30},onSuccess:'success'});
  assert.ok(validateMissionDefinitions([def]));
  assert.throws(()=>validateMissionDefinitions([scenario(effect)]));
  assert.throws(()=>validateMissionDefinitions([definition({...def.nodes.line,events:[{...event,beat:{...event.beat,seconds:4}}]})]));
  const {region,run,driver,p,sol}=rig(47,def);
  const step=count=>{for(let i=0;i<count;i++)driver.step([[p,{}]]);};
  step(60);
  const strike=()=>scriptedStrikeView(region,sol,p).scriptedStrikes[0];
  const pre=strike(),[victim]=ships(region,run,'victim');
  assert.ok(pre.ancient&&pre.preparing&&pre.windupProgress>0&&pre.windupProgress<1);
  assert.equal(pre.progress,0);assert.equal(pre.impact,false);
  assert.ok(pre.contact&&pre.contact[0]>pre.to[0],'the beam first meets the outer hull');
  assert.ok(!('ancient' in run.scriptedStrikes[0])&&!('windupSeconds' in run.scriptedStrikes[0]));
  const reloaded={missionGraph:{runs:[JSON.parse(JSON.stringify(run))]}};
  assert.deepEqual(scriptedStrikeView(reloaded,sol,p).scriptedStrikes[0],pre);
  step(60);
  const active=strike();
  assert.ok(active.ancient&&!active.preparing&&active.progress>0&&active.progress<1);
  assert.ok(victim.hull>0);
  step(60);
  assert.ok(strike().impact&&victim.destroyed);
  assert.ok(sol.impacts.some(hit=>hit.targetId===victim.id&&hit.remaining>0&&!hit.detonated));
});

test('a real fleet strike crosses the missile path, removes only its invulnerable victim and gives no credit',()=>{
  const {region,run,driver,p,sol}=rig(47,scenario(strike));driver.step([[p,{}]]);
  const [victim]=ships(region,run,'victim'),[flag]=ships(region,run,'flagship'),[source]=ships(region,run,'source');
  const start=[victim.x,victim.y,victim.z],hull=flag.hull,credits=p.account.credits;
  const first=regionalState(region,p.id).scriptedStrikes[0];
  assert.equal(first.kind,'missile');assert.equal(first.cloud,source.id);
  assert.deepEqual(first.from,[source.x,source.y,source.z]);
  assert.equal(first.seconds,strike.seconds);
  for(let i=0;i<60;i++)driver.step([[p,{}]]);
  assert.ok(Math.hypot(victim.x-start[0],victim.y-start[1],victim.z-start[2])>100);
  assert.ok(victim.hull>0);
  for(let i=0;i<90;i++)driver.step([[p,{}]]);
  assert.ok(victim.destroyed);assert.equal(flag.hull,hull);assert.equal(p.account.credits,credits);assert.equal(victim.stock,0);
  assert.ok(regionalState(region,p.id).scriptedStrikes[0].impact);
  const pending=sol.impacts.find(hit=>hit.targetId===victim.id);
  assert.ok(pending.remaining>0&&pending.remaining<=BLAST_WARNING_SECONDS);
  assert.equal(pending.blastRadius,0);assert.ok(visualBlastRadius(pending)>0);
  assert.equal(blastDamage(pending,{...flag,x:pending.x,y:pending.y,z:pending.z}),0);
  for(let i=0;i<=BLAST_WARNING_SECONDS*30;i++)driver.step([[p,{}]]);
  assert.ok(pending.detonated);
  assert.equal(sol.impacts.filter(hit=>hit.targetId===victim.id).length,1);
  assert.equal(flag.hull,hull);assert.equal(p.account.credits,credits);
});

test('a serialized strike resumes deterministically and a missing participant does nothing',()=>{
  const ship={id:'v',x:100,y:0,z:0,hull:10,invulnerable:true},aim={id:'a',x:0,y:0,z:1000,hull:10},source={id:'s',x:0,y:0,z:0,hull:10};
  const run={node:'n',groups:{victim:{systemId:'sol'}}},find=g=>({victim:[ship],source:[source],flagship:[aim]}[g]??[]);
  startScriptedStrike(run,strike,'r',find);const world={tick:0,serial:0,impacts:[],traffic:[ship,source,aim]},region=new Map([['sol',world]]);
  stepScriptedStrikes(region,run,2);
  const copy=JSON.parse(JSON.stringify({run,world}));
  stepScriptedStrikes(region,run,2);stepScriptedStrikes(new Map([['sol',copy.world]]),copy.run,2);
  assert.deepEqual(copy.run,run);assert.deepEqual(copy.world,world);
  const empty={node:'n',groups:{victim:{systemId:'sol'}}};startScriptedStrike(empty,strike,'r',()=>[]);assert.equal(empty.scriptedStrikes,undefined);
});

test('a planetary obstruction prevents a scripted ship from crossing a solid body',()=>{
  const region=createRegion(),world=region.get('sol'),body=worldBodies(world)[0],r=body.radius+body.clearance+100;
  const victim={id:'v',x:body.x-r,y:body.y,z:body.z,hull:10},source={id:'s',x:body.x+r,y:body.y,z:body.z,hull:10};
  const run={node:'n',groups:{victim:{systemId:'sol'}}};
  startScriptedStrike(run,{type:'scriptedStrike',group:'victim',by:'source',kind:'missile'},'r',g=>g==='victim'?[victim]:[source],region);
  assert.equal(run.scriptedStrikes,undefined);assert.equal(victim.x,body.x-r);
});

test('strike snapshots are limited to members in the right system and retry removes staged rows and receipts',()=>{
  const world={systemId:'sol',traffic:[]},row={id:'r',node:'n',systemId:'sol',kind:'beam',from:[0,0,0],target:[1,0,0],seconds:4,age:1};
  const run={id:'run',node:'n',stage:'active',members:[{id:'p'}],scriptedStrikes:[row],receipts:['run:n:enter:0']};
  const region={missionGraph:{runs:[run]}};
  assert.equal(scriptedStrikeView(region,world,{id:'p'}).scriptedStrikes.length,1);
  assert.equal(scriptedStrikeView(region,world,{id:'other'}),null);
  assert.equal(scriptedStrikeView(region,{systemId:'epsilon'},{id:'p'}),null);
  clearStagingEffects(run,{nodes:{n:{enter:[{type:'scriptedStrike'}]}}},['n']);
  assert.deepEqual(run.scriptedStrikes,[]);assert.deepEqual(run.receipts,[]);
});
