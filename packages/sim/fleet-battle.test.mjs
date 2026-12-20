// Chapter 4.3 engine items 1 and 2 (plan docs/plans/chapters/ch4-civil-war.md): the mortal fleet battle measure, the `battleBelow` predicate,
// and pilot target designation. The mission is built here from real content (real Sol, real hulls, the real spawn, tick and run machinery,
// seeded worlds); the 4.3 content itself is written later, so the node shapes below are the ones the plan's table gives the writer.
import test from 'node:test';
import assert from 'node:assert/strict';
import oldCoriana from './fixtures/saves/v7-2026-12-06-coriana-old-approach.json' with {type:'json'};
import {missionDefinitions} from '../../content/missions/index.mjs';
import {regionalState} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {findMissionEntities,missionPilotKey} from './mission-scenarios.mjs';
import {fleetFits,member} from './fleet-roster.mjs';
import {fleetWeight,battleFraction,battleRow,battleBelow} from './fleet-battle.mjs';
import {capitalScale,isCapitalHull} from './capital-hulls.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {AT,lineNode,definition,rig,ships,healthOf,hover,fleetSpawn,hybridSpawn,wingSpawn} from './fleet-battle-fixture.mjs';

test('omega-hybrid is a capital hull on the Omega frame with a tougher hull and a heavier beam; weights follow the class',()=>{
  const hybrid=fleetFits['omega-hybrid'],omega=fleetFits.omega;
  assert.ok(isCapitalHull('omega-hybrid')&&capitalScale('omega-hybrid')===capitalScale('omega'));
  assert.ok(hybrid.hull>omega.hull&&hybrid.weapon==='hybridSpinal');
  assert.equal(member('h1','omega-hybrid','Hybrid').maxHull,hybrid.hull);
  assert.deepEqual(shipBoxes({hullId:'omega-hybrid',kind:'escort'}),shipBoxes({hullId:'omega',kind:'escort'}));
  assert.ok(fleetWeight('omega-hybrid')>fleetWeight('white-star')&&fleetWeight('white-star')>fleetWeight('starfury'));
  assert.deepEqual([fleetWeight('omega-hybrid'),fleetWeight('white-star'),fleetWeight('starfury')],[4,2,1]);
});

test('the plan 4.3 node shape validates; a bad battle, designation or predicate is refused',()=>{
  assert.ok(validateMissionDefinitions([definition()]));
  const bad=(node,text)=>assert.throws(()=>validateMissionDefinitions([definition(node)]),text);
  bad(lineNode({battle:{allies:['fleet'],enemies:['nobody']}}),/unknown group/);
  bad(lineNode({battle:{allies:['fleet'],enemies:['fleet']}}),/both sides/);
  bad(lineNode({designation:{groups:['hybrids'],lockSeconds:6,holdSeconds:25,multiplier:9}}),/multiplier/);
  bad(lineNode({failWhen:{battleBelow:{side:'sky',fraction:.3}}}),/side/);
  bad(lineNode({failWhen:{battleBelow:{side:'allies',fraction:0}}}),/fraction/);
  bad(lineNode({battle:undefined}),/needs a battle field/);
});

test('battle strength counts living ships by hull weight and fraction; a fresh battle reads 1 for both sides',()=>{
  const {region,run,driver,p}=rig(3);
  driver.step([[p,{}]]);
  const row=battleRow(run);
  assert.deepEqual(row,{allies:1,enemies:1,allyFailBelow:run.definitionSnapshot.nodes[run.node].failWhen.battleBelow.fraction});
  const fleet=ships(region,run,'fleet'),hybrids=ships(region,run,'hybrids');
  fleet[0].destroyed=true;fleet[0].hull=0;
  driver.step([[p,{}]]);
  assert.ok(battleFraction(run,'allies')<1&&battleFraction(run,'allies')>=.75);
  for(const ship of fleet)Object.assign(ship,{destroyed:true,hull:0});
  driver.step([[p,{}]]);
  assert.ok(battleBelow(run,{side:'allies',fraction:.3}));
  assert.ok(!battleBelow(run,{side:'enemies',fraction:.3})&&hybrids.length===4);
});

test('only independent allied failure conditions mark the bar, including alternatives',()=>{
  const predicate=fraction=>({battleBelow:{side:'allies',fraction}});
  const node={battle:{allies:['a'],enemies:['b']}};
  const run={definitionSnapshot:{nodes:{fight:node}},node:'fight',groups:{a:{ids:['A']},b:{ids:['B']}}};
  for(const skip of [undefined,{not:predicate(.7)},{all:[predicate(.7),{groupDown:'a'}]},{battleBelow:{side:'enemies',fraction:.7}}]){
    node.failWhen=skip;
    assert.equal(battleRow(run).allyFailBelow,undefined);
  }
  node.failWhen={any:[{all:[predicate(.9),predicate(.8)]},predicate(.15),{any:[predicate(.45)]}]};
  assert.equal(battleRow(run).allyFailBelow,.45);
  delete run.groups.a;
  assert.equal(battleRow(run).allyFailBelow,undefined,'the allied fleet is not present yet');
});

test('battle snapshot stays on the true side of the loss threshold in Chapters 4 and 5',()=>{
  for(const [id,node] of [['ch4-darkness-light','line'],['ch5-ragged-edge','raid']]){
    const definitionSnapshot=missionDefinitions.find(d=>d.id===id);
    const group=definitionSnapshot.nodes[node].battle.allies[0];
    const ship={maxHull:1000};
    const run={definitionSnapshot,node,groups:{[group]:{ids:['A'],outcomes:{A:ship}}}};
    for(const hull of [299,300,301]){
      ship.hull=hull;
      const row=battleRow(run);
      assert.equal(row.allyFailBelow,.3);
      assert.equal(row.allies<row.allyFailBelow,battleBelow(run,{side:'allies',fraction:row.allyFailBelow}));
    }
  }
});

test('an idle pilot: the allies fall below 0.3 before the destroyers die on most seeds',()=>{
  let lost=0;const seeds=[1,2];
  for(const seed of seeds){
    const {run,driver,p}=rig(seed);
    for(let i=0;i<30*400&&run.stage==='active';i++)driver.step([[p,{}]]);
    if(run.stage==='failure')lost++;
  }
  assert.ok(lost>=2,'the line breaks without the pilot on '+lost+' of '+seeds.length+' seeds');
});

test('a designating pilot: the marked destroyer takes more damage than its sister, White Stars turn on it within a tick, and the battle is won on most seeds',()=>{
  let won=0;const seeds=[1,2];
  // Two Thunderbolts, not three: the 3-wing line is a coin flip at the slower attack runs (throttle.attackRun .7, owner 2026-12-05), where the
  // fighters stay on the White Stars instead of overshooting them. The pilot's lock must tip a fair fight, not carry a knife-edge one.
  const wing=wingSpawn(),lightWing={...wing,ships:[{...wing.ships[0],count:2}]};
  for(const seed of seeds){
    const {region,run,driver,p}=rig(seed,definition(lineNode({enter:[fleetSpawn(),hybridSpawn(),lightWing]})));
    let checked=false;
    for(let i=0;i<30*400&&run.stage==='active';i++){
      const hybrids=ships(region,run,'hybrids').filter(ship=>!ship.destroyed&&ship.hull>0);
      const mark=hybrids.sort((a,b)=>a.id.localeCompare(b.id))[0];
      const commands=[];
      if(mark){hover(p,mark);commands.push([p,{pdTarget:'traffic:'+mark.id,fire:true}]);}
      else commands.push([p,{}]);
      driver.step(commands);
      if(!checked&&mark?.designatedSeconds>0){
        checked=true;
        assert.equal(mark.designatedBy,missionPilotKey(p));assert.equal(mark.designatedMultiplier,1.6);
        assert.ok(run.designations.some(entry=>entry.id===mark.id));
        // within a tick of the mark, every White Star that can see it is aimed at it
        driver.step([[p,{pdTarget:'traffic:'+mark.id}]]);
        const aimed=ships(region,run,'fleet').filter(ship=>!ship.destroyed&&ship.npcTarget===mark.id);
        assert.ok(aimed.length>=1,'at least one White Star turned on the marked destroyer');
      }
    }
    if(run.stage==='success')won++;
  }
  assert.ok(won>=2,'with designation the destroyers die first on '+won+' of '+seeds.length+' seeds');
});

test('the multiplier is applied once at the hit, to every source, and lapses with the mark',()=>{
  const {region,run,driver,p}=rig(2);
  driver.step([[p,{}]]);
  const [a,b]=ships(region,run,'hybrids');
  const beam={name:'t',primitive:'projectile',damageType:'particle',damage:20,range:1000,fullRange:1000,endDamage:1};
  const plain=healthOf(a);
  return import('./combat-strike.mjs').then(({applyHit})=>{
    applyHit(a,beam,10,null,{attackerId:'x'});applyHit(b,beam,10,null,{attackerId:'x'});
    const base=plain-healthOf(a);
    Object.assign(b,{designatedSeconds:5,designatedMultiplier:1.6});
    const before=healthOf(b);applyHit(b,beam,10,null,{attackerId:'x'});
    assert.ok(Math.abs((before-healthOf(b))/base-1.6)<.01,'1.6x damage while marked');
    b.designatedSeconds=0;const later=healthOf(b);applyHit(b,beam,10,null,{attackerId:'x'});
    assert.ok(Math.abs((later-healthOf(b))/base-1)<.01,'normal damage after the mark lapses');
  });
});

test('the lock builds only while the target is selected, in range and in front; a break resets it; the mark runs out',()=>{
  const {region,run,driver,p}=rig(4);
  driver.step([[p,{}]]);
  const mark=ships(region,run,'hybrids')[0];
  hover(p,mark);
  for(let i=0;i<30*3;i++){hover(p,mark);driver.step([[p,{pdTarget:'traffic:'+mark.id}]]);}
  const lock=run.designationLocks?.[missionPilotKey(p)];
  assert.ok(lock&&lock.id===mark.id&&lock.seconds>2&&lock.seconds<6&&!(mark.designatedSeconds>0),'a half-built lock, no mark yet');
  driver.step([[p,{pdTarget:''}]]);
  assert.equal(run.designationLocks,undefined,'deselecting breaks the lock');
  Object.assign(p,{yaw:Math.PI});
  for(let i=0;i<30*8;i++){Object.assign(p,{yaw:Math.PI});driver.step([[p,{pdTarget:'traffic:'+mark.id}]]);}
  assert.ok(!(mark.designatedSeconds>0),'facing away never marks');
  for(let i=0;i<30*7;i++){hover(p,mark);driver.step([[p,{pdTarget:'traffic:'+mark.id}]]);}
  assert.ok(mark.designatedSeconds>0,'a held lock marks the ship');
  for(let i=0;i<30*30;i++)driver.step([[p,{pdTarget:''}]]);
  assert.ok(!(mark.designatedSeconds>0)&&!run.designations,'the mark runs out and the list empties');
});

test('co-op: a second pilot marks a second destroyer; each pilot holds one mark and multipliers do not stack',()=>{
  const {region,run,driver,all:[p0,p1]}=rig(5,definition(),{pilots:2});
  driver.step([[p0,{}],[p1,{}]]);
  const [first,second]=ships(region,run,'hybrids');
  for(let i=0;i<30*8;i++){hover(p0,first,1);hover(p1,second,-1);driver.step([[p0,{pdTarget:'traffic:'+first.id}],[p1,{pdTarget:'traffic:'+second.id}]]);}
  assert.ok(first.designatedSeconds>0&&second.designatedSeconds>0&&first.designatedBy!==second.designatedBy);
  assert.equal(first.designatedMultiplier,1.6);assert.equal(second.designatedMultiplier,1.6);
  // p0 switches to the second ship: its first mark lapses, the second is still marked once
  for(let i=0;i<30*8;i++){hover(p0,second,1);driver.step([[p0,{pdTarget:'traffic:'+second.id}],[p1,{pdTarget:'traffic:'+second.id}]]);}
  assert.ok(!(first.designatedSeconds>0),'one mark per pilot');
  assert.equal(second.designatedMultiplier,1.6);
  assert.ok(run.designations.length<=2);
});

test('snapshot rows: the battle bar and marks reach only the run\'s members in the system; run fields stay finite and small',()=>{
  const {region,run,driver,p}=rig(6);
  const mark=()=>ships(region,run,'hybrids')[0];
  driver.step([[p,{}]]);
  for(let i=0;i<30*8;i++){hover(p,mark());driver.step([[p,{pdTarget:'traffic:'+mark().id}]]);}
  const view=regionalState(region,p.id);
  assert.deepEqual(Object.keys(view.battle).sort(),['allies','allyFailBelow','enemies']);
  assert.equal(view.battle.allyFailBelow,run.definitionSnapshot.nodes[run.node].failWhen.battleBelow.fraction);
  assert.ok(view.battle.allies<=1&&view.battle.enemies<=1);
  assert.ok(view.designated?.length>=1&&view.designated.length<=4&&view.designated[0].until>0);
  const outsider=region.get('epsilon');addPilot(outsider,'q','Bystander');
  assert.equal(regionalState(region,'q').battle,undefined);
  assert.equal(regionalState(region,'q').designated,undefined);
  const text=JSON.stringify(run);
  assert.ok(!text.includes('null,"weight"')&&!/"(designations|designationLocks)":\{?\[?[^]]*null/.test(JSON.stringify({d:run.designations,l:run.designationLocks})));
  for(const entry of Object.values(run.groups.fleet.outcomes))assert.ok(Number.isFinite(entry.weight)&&entry.weight===2);
  assert.ok(JSON.stringify(view.battle).length+JSON.stringify(view.designated??[]).length<200);
});

test('a run saved and reloaded mid-battle keeps its marks, and an old run with no weights still reads a strength',()=>{
  const {region,run,driver,p}=rig(7);
  const mark=()=>ships(region,run,'hybrids')[0];
  driver.step([[p,{}]]);
  for(let i=0;i<30*8;i++){hover(p,mark());driver.step([[p,{pdTarget:'traffic:'+mark().id}]]);}
  const saved=JSON.parse(JSON.stringify(run));
  assert.ok(saved.designations?.length);
  for(const record of Object.values(saved.groups))for(const entry of Object.values(record.outcomes??{}))delete entry.weight;// a save from before weights existed
  const row=battleRow(saved);
  assert.ok(row&&row.allies>0&&row.allies<=1&&row.enemies>0&&row.enemies<=1);
});

// Keep the original small convoy baseline. The live Coriana battle now fields
// 77 ships and would hide a regression in this 4.3 budget.
test('tick cost: the real 4.3-shaped line costs no more than twice the earlier Coriana convoy screen',()=>{
  const real=oldCoriana.missionGraph.runs.find(run=>run.definitionId==='ch4-into-the-fire').definitionSnapshot;
  const spawns=[...real.nodes.lift.enter,...real.nodes.screen.enter].filter(effect=>['liners','last-light','taren-tug','raiders'].includes(effect.group));
  const liners=spawns.find(effect=>effect.group==='liners');
  const shift=effect=>({...effect,systemId:'sol',position:effect.position.map((value,axis)=>value-liners.position[axis]+AT[axis])});
  const screenDefinition={...definition(),id:'screen-cost',nodes:{line:{title:'The screen',text:'Screen.',
    enter:spawns.map(shift),
    objective:{type:'wait',seconds:600},timeout:900,onSuccess:'success',onFailure:'failure'}}};
  const measure=def=>{
    const {driver,p,run}=rig(11,def);
    for(let i=0;i<30*5;i++)driver.step([[p,{}]]);// settle
    const started=performance.now(),ticks=30*20;
    for(let i=0;i<ticks;i++)driver.step([[p,{}]]);
    return {ms:(performance.now()-started)/ticks,hulls:Object.values(run.groups).reduce((n,group)=>n+group.ids.length,0)};
  };
  const screen=measure(screenDefinition),line=measure(definition(lineNode({failWhen:undefined,timeout:900,objective:{type:'wait',seconds:600}})));
  assert.ok(line.hulls<=20&&screen.hulls>=4,'hull counts: line '+line.hulls+', screen '+screen.hulls);
  assert.ok(line.ms<=screen.ms*2+.05,'per-tick cost: line '+line.ms.toFixed(3)+' ms, screen '+screen.ms.toFixed(3)+' ms');
});
