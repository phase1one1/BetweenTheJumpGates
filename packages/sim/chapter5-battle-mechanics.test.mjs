// Chapter 5 engine items C1-C5 on the real definitions: 5.3 `raid` (ch5-ragged-edge, Zagros) and 5.6 `line` (ch5-fall, Centauri Prime), through the real
// spawn, tick and run machinery in seeded worlds (as chapter4-battle.test.mjs does for 4.3). Not a flown run: the marking pilot is placed beside its
// target, nose on, holding a scan lock (`hover`), so this measures designation, withdrawal, cripple and ward, not navigation. Relations, not tuning.
import {bareMission} from './bare-mission.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {applyHit} from './combat-strike.mjs';
import {npcBeamAxis} from './npc-firing.mjs';
import {trafficWeapon} from './flight-traffic.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {shroudMasked} from './mission-shroud.mjs';
import {wardStrained,MAX_STRAIN} from './mission-cripple.mjs';
import {hover,ships,healthOf,rig} from './fleet-battle-fixture.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {fallDefinition,raidDefinition,rig5,real} from './chapter5-fixture.mjs';
import {fallOrbit,zagrosRaid} from '../../content/missions/chapter5.mjs';

const SCENES={
  raid:{make:raidDefinition,systemId:'zagros',start:zagrosRaid.points.convoy,node:'raid',allies:['rangers','freighter'],crew:['raiders','drones']},
  line:{make:fallDefinition,systemId:'centauri_prime',start:fallOrbit.points.marker,node:'line',allies:['fleet','bombardment'],crew:['crewless','raiders','drones']}
};
const rigScene=(name,seed,options={})=>{
  const scene=SCENES[name],m=scene.start;
  return {scene,...rig5(seed,scene.make(),{systemId:scene.systemId,at:[m[0],m[1],m[2]-600],...options})};
};
// 5.6 brings its dark ship out a few seconds after the first wing is stopped.
const dark=r=>{
  if(!ships(r.region,r.run,'dark').length){for(const ship of ['drones','drone-lead'].flatMap(group=>ships(r.region,r.run,group)))Object.assign(ship,{hull:0,destroyed:true});step(r,10);}
  return ships(r.region,r.run,'dark')[0];
};
const alive=ship=>!ship.destroyed&&ship.hull>0;
const beam=damage=>({name:'t',primitive:'projectile',damageType:'particle',damage,range:1000,fullRange:1000,endDamage:1});
const step=(r,count,command={})=>{for(let i=0;i<Math.round(count*30)&&r.run.stage==='active';i++)r.driver.step(r.all.map(p=>[p,command]));};
// Holds a scan lock on the ship with `pilot` until it unmasks. Returns the seconds it took (or -1).
function lock(r,ship,pilot=r.p,limit=40){
  for(let i=0;i<30*limit;i++){
    if(!shroudMasked(ship))return i/30;
    hover(pilot,ship);r.driver.step(r.all.map(p=>[p,p===pilot?{pdTarget:'traffic:'+ship.id}:{}]));
  }
  return -1;
}

for(const name of ['raid','line']){
  test('C1 on the real '+name+' node: masked until a held lock; a lock unmasks it for everyone; allies turn on it; it shrouds again; a mid-unmask save is finite',()=>{
    const r=rigScene(name,11,{pilots:2}),ship=dark(r),spec=r.run.definitionSnapshot.nodes[r.scene.node].designation;
    assert.ok(ship.shrouded&&shroudMasked(ship)&&!ship.invulnerable&&ship.withdrawAt>0&&ship.withdrawAt<1,'a shrouded, mortal, withdrawing ship');
    const before=healthOf(ship);
    // Idle pilots and the allies' fire for 20 s, plus direct pilot and ally hits: never reduces the masked ship.
    step(r,20);
    for(const ally of r.scene.allies.flatMap(group=>ships(r.region,r.run,group)))assert.equal(applyHit(ship,beam(500),10,null,{attackerId:ally.id}),'shroud');
    assert.equal(applyHit(ship,beam(500),10,null,{attackerId:r.p.id}),'shroud');
    assert.equal(healthOf(ship),before,'a masked ship loses nothing');
    // The second pilot's lock unmasks it for the whole wing.
    const took=lock(r,ship,r.all[1]);
    assert.ok(took>=spec.lockSeconds&&took<40,'a long enough held lock by the co-op pilot unmasks it ('+took.toFixed(1)+' s)');
    assert.ok(!shroudMasked(ship));
    // A mid-unmask JSON round trip keeps a finite, capped timer.
    const copy=JSON.parse(JSON.stringify(ship));
    assert.ok(Number.isFinite(copy.designatedSeconds)&&copy.designatedSeconds>0&&copy.designatedSeconds<=spec.holdSeconds,'designatedSeconds '+copy.designatedSeconds);
    // White Stars (any ally that already fights) switch within a tick or two, and the hull falls.
    step(r,.1);
    assert.ok(r.scene.allies.flatMap(group=>ships(r.region,r.run,group)).some(a=>a.npcTarget===ship.id),'an ally turned on the unmasked ship');
    const start=healthOf(ship);
    for(let i=0;i<30*45&&alive(ship)&&!ship.missionDeparted&&healthOf(ship)>=start;i++){hover(r.all[1],ship);r.driver.step(r.all.map(p=>[p,p===r.all[1]?{pdTarget:'traffic:'+ship.id}:{}]));}
    assert.ok(healthOf(ship)<start||ship.missionDeparted,'its hull falls once it is unmasked');
    // Without a lock it shrouds again (unless it already broke off).
    if(!ship.missionDeparted){
      Object.assign(r.all[1],{x:r.all[1].x+4000,y:r.all[1].y+4000});
      step(r,spec.holdSeconds+3);
      assert.ok(shroudMasked(ship)||ship.missionDeparted,'masked again after the hold ('+ship.designatedSeconds+')');
    }
  });
}

test('C2 on the real 5.6 line: heavy focused fire on the unmasked dark ship ends in a departure, never a kill, on several seeds (one overkill hit)',()=>{
  for(const seed of [1,2,3]){
    const r=rigScene('line',seed),ship=dark(r),id=ship.id;
    assert.ok(lock(r,ship)>=0,'unmasked');
    const floor=ship.withdrawAt*(ship.maxHull+ship.maxArmor+ship.maxShield);
    if(seed===1){
      applyHit(ship,beam(1e9),10,null,{attackerId:r.p.id});
      assert.ok(ship.hull>0&&!ship.destroyed&&Math.abs(healthOf(ship)-floor)<1,'one overkill hit leaves it at the threshold');
    }
    for(let i=0;i<30*40&&!ship.missionDeparted;i++){
      if(!ship.missionWithdrawing)for(let k=0;k<3;k++)applyHit(ship,beam(60*seed),10,null,{attackerId:r.p.id});
      hover(r.p,ship);r.driver.step([[r.p,{pdTarget:'traffic:'+id}]]);
      assert.ok(!ship.destroyed||ship.missionDeparted,'never killed');
    }
    assert.ok(ship.missionDeparted&&ship.despawned,'seed '+seed+': it departed');
    assert.equal(testMissionPredicate({groupDeparted:'dark'},r.state,r.run),true);
    assert.equal(testMissionPredicate({groupDestroyed:'dark'},r.state,r.run),false);
  }
});

test('C4 on the real 5.6 line: the flagship never loses hull, strain comes only from hostile hits, and an idle pilot loses the line',()=>{
  let lost=0;const seeds=[1];
  for(const seed of seeds){
    const r=rigScene('line',seed),[flag]=ships(r.region,r.run,'flagship');
    r.driver.step([[r.p,{}]]);const hull=healthOf(flag);
    assert.ok(!flag.crippled&&flag.invulnerable);
    const pilotShot=applyHit(flag,beam(500),10,null,{world:r.world,attackerId:r.p.id});
    assert.ok(!(flag.wardStrain>0),'the pilot\'s own shot ('+pilotShot+') strains nothing');
    let last=0;
    while(r.run.stage==='active'&&r.run.node==='line'&&r.driver.seconds<460){
      step(r,10);
      const now=r.run.wardStrain?.flagship??0;
      assert.ok(now>=last&&Number.isFinite(now)&&now<=MAX_STRAIN,'strain is additive and finite');last=now;
    }
    assert.equal(healthOf(flag),hull,'the flagship loses no hull');
    assert.ok(last>0,'hostile hits strained it');
    if(r.run.stage!=='active'||r.run.node!=='line'){
      assert.ok(['broken','months'].includes(r.run.node)||r.run.history?.some(entry=>entry.node==='broken'),'the idle pilot did not win the line (node '+r.run.node+')');lost++;
    }
  }
  assert.ok(lost>=1,'the idle pilot loses the line on '+lost+' of '+seeds.length+' seeds');
});

// C5 + C3 + the descent: the dark ship leaves, the crewless line dies in two ticks, the objective completes by `down`, the flagship's escort runs.
test('C5/C3 on the real 5.6: after the dark ship departs every living crewless ship is crippled and disabled within 2 ticks, `line` succeeds through `down`, and the descent escort completes',()=>{
  const r=rigScene('line',4,{flags:{'ch5.conduct':'rangers','ch5.convoy':'clean'}}),ship=dark(r);
  assert.ok(ships(r.region,r.run,'wingmate').length===1&&ships(r.region,r.run,'ninth').length===1,'earned support spawns');
  assert.ok(lock(r,ship)>=0);
  // Kill one raider outright first, so the resolved set is a mix of destroyed and crippled.
  const [victim]=ships(r.region,r.run,'raiders');Object.assign(victim,{hull:0,destroyed:true});
  applyHit(ship,beam(1e9),10,null,{attackerId:r.p.id});
  let gone=-1;
  for(let i=0;i<30*30&&gone<0;i++){hover(r.p,ship);r.driver.step([[r.p,{pdTarget:'traffic:'+ship.id}]]);if(ship.missionDeparted)gone=i;}
  assert.ok(gone>=0,'it departed');
  r.driver.step([[r.p,{}]]);r.driver.step([[r.p,{}]]);
  const crew=['crewless','raiders','drones','drones2','drones3'].flatMap(group=>ships(r.region,r.run,group)).filter(alive);
  assert.ok(crew.length>0);
  for(const s of crew)assert.ok(s.crippled&&s.disabled,s.name+' is crippled and disabled');
  for(const s of ships(r.region,r.run,'fleet'))assert.ok(!s.crippled,'the allies are not');
  assert.ok(ships(r.region,r.run,'drones3').length===0,'a not-yet-spawned group is harmless to cripple (and its wave never comes after the departure)');
  step(r,4);
  assert.equal(r.run.node,'standoff','line succeeds through down ('+r.run.node+')');
  // A pilot who does nothing lets the peace break, and the way down opens all the same.
  step(r,100);assert.equal(r.run.node,'descent');
  // Descent: release the flagship, ceaseFire on the crippled line, escort to the corridor.
  const [flag]=ships(r.region,r.run,'flagship');
  for(let i=0;i<30*240&&r.run.stage==='active'&&r.run.node==='descent';i++){
    Object.assign(r.p,{x:flag.x+150,y:flag.y+30,z:flag.z-150,vx:0,vy:0,vz:0,speed:0});
    r.driver.step([[r.p,{}]]);
  }
  assert.ok(!flag.destroyed||flag.missionDeparted,'the flagship is never a kill');
  assert.equal(r.run.node==='descent'?'still descending':'left descent','left descent','the escort completed: node '+r.run.node+' / '+r.run.stage);
  assert.ok(crew.every(s=>s.crippled||!alive(s)),'ceaseFire left the crippled ships crippled');
});

test('5.3 only an active shared mark compensates the Ranger’s own movement',()=>{
  const r=rigScene('raid',5),[ranger]=ships(r.region,r.run,'rangers'),target=dark(r);
  const weapon=trafficWeapon(ranger);
  function centered({seconds=10,run=ranger.missionRun,hostile=false,vx=400,targetSpeed=0}={}){
    const craft={...ranger,missionRun:run,missionHostile:hostile,vx,vy:0,vz:0};
    const mark={...target,designatedSeconds:seconds,vx:targetSpeed,vy:0,vz:0};
    let count=0;
    for(let i=0;i<128;i++){
      const axis=npcBeamAxis(craft,mark,{x:0,y:0,z:weapon.fullRange},weapon);
      if(axis.x===0&&axis.y===0)count++;
    }
    return count;
  }
  const unmarked=centered({seconds:0});
  assert.ok(centered()>unmarked);
  assert.equal(centered({run:'another-run'}),unmarked);
  assert.equal(centered({hostile:true}),unmarked);
  assert.equal(centered({targetSpeed:-400}),unmarked);
  assert.equal(centered({targetSpeed:400}),centered({targetSpeed:400,seconds:0}));
});

test('5.3 the fighter screen engages while the pilot has an opening to mark the warships',()=>{
  const r=rigScene('raid',5);
  const raiders=ships(r.region,r.run,'raiders'),rangers=ships(r.region,r.run,'rangers');
  const drones=ships(r.region,r.run,'drones');
  const [ward]=ships(r.region,r.run,'freighter');
  step(r,.1);
  assert.ok(raiders.some(ship=>ship.npcTarget===ward.id&&ship.missionHoldFire));
  assert.ok(drones.some(ship=>rangers.some(ranger=>ranger.id===ship.npcTarget)&&!ship.missionHoldFire));
});

test('C3 on the real 5.3 raid: it completes by `down` with a mix of destroyed and crippled raiders',()=>{
  const r=rigScene('raid',5),ship=dark(r);
  assert.ok(lock(r,ship)>=0);
  const [victim]=ships(r.region,r.run,'raiders');Object.assign(victim,{hull:0,destroyed:true});
  applyHit(ship,beam(1e9),10,null,{attackerId:r.p.id});
  for(let i=0;i<30*30&&!ship.missionDeparted;i++){hover(r.p,ship);r.driver.step([[r.p,{pdTarget:'traffic:'+ship.id}]]);}
  assert.ok(ship.missionDeparted);
  step(r,5);
  assert.ok(ships(r.region,r.run,'raiders').filter(alive).every(s=>s.crippled&&s.disabled));
  assert.ok(ships(r.region,r.run,'drones').filter(alive).every(s=>s.crippled&&s.disabled));
  assert.equal(r.run.node,'look','the raid completes ('+r.run.node+')');
});

test('tick cost: the real 5.6 line costs at most 1.5x the real 4.3 line per tick (median, after warm-up)',()=>{
  const median=list=>[...list].sort((a,b)=>a-b)[Math.floor(list.length/2)];
  const measure=r=>{
    for(let i=0;i<60;i++)r.driver.step([[r.p,{}]]);
    const times=[];
    for(let i=0;i<300;i++){const t=performance.now();r.driver.step([[r.p,{}]]);times.push(performance.now()-t);}
    return median(times);
  };
  const four=real('ch4-darkness-light'),def=structuredClone(four);def.requirements={};def.start='line';bareMission(def);
  delete def.nodes.taken;delete def.nodes.muster;delete def.nodes.leg;
  const old=rig(1,def),at=four.nodes.leg.objective.position;Object.assign(old.p,{x:at[0],y:at[1],z:at[2]});
  const oldCost=measure(old),newCost=measure(rigScene('line',1));
  console.log('tick cost, median ms: 4.3 line '+oldCost.toFixed(3)+', 5.6 line '+newCost.toFixed(3)+', ratio '+(newCost/oldCost).toFixed(2));
  assert.ok(newCost<=oldCost*1.5,'5.6 line '+newCost.toFixed(3)+' ms vs 4.3 line '+oldCost.toFixed(3)+' ms');
});

test('5.6: the President waits for a pilot who fell behind, and goes down once he has seen her to the corridor',()=>{
  const def=fallDefinition();def.start='descent';
  def.nodes.descent.enter=[...real('ch5-fall').nodes.approach.enter,...def.nodes.descent.enter.filter(effect=>effect.group!=='dark'&&effect.type!=='ceaseFire')];def.nodes.descent.onFailure='broken';for(const id of ['line','sender','standoff','silence','exchange'])delete def.nodes[id];
  const goal=def.nodes.descent.objective.destination,c=rig5(1,def,{systemId:'centauri_prime',at:[goal[0]+9000,goal[1]+2000,goal[2]+9000]});
  const flagship=()=>findMissionEntities(c.region,c.run,'flagship')[0];
  for(let i=0;i<30*90;i++)c.driver.step([[c.p,{}]]);
  assert.equal(c.run.node,'descent','the escort is neither won nor lost without the pilot');
  assert.ok(flagship()&&!flagship().departed,'she is still there');
  // He catches up and flies beside her.
  for(let i=0;i<30*90&&c.run.node==='descent';i++){Object.assign(c.p,{x:flagship().x+300,y:flagship().y+200,z:flagship().z+300});c.driver.step([[c.p,{}]]);}
  assert.equal(c.run.node,'landing');
  for(let i=0;i<30*20;i++)c.driver.step([[c.p,{}]]);
  assert.ok(!flagship()||flagship().departed,'she goes down to the planet');
  assert.equal(testMissionPredicate({groupExited:{group:'flagship',kind:'dock'}},c.state,c.run),true,'and lands there: she does not jump');
});

test('5.6: whoever breaks the line before the ship behind it is driven off still sees it, and the peace starts whole',()=>{
  const r=rigScene('line',4),heard=()=>Object.keys(r.run.eventTimes).map(key=>key.split(':').at(-1));
  step(r,2);
  for(let i=0;i<30*120&&r.run.node==='line';i++){for(const ship of ['crewless','raiders','drones','drone-lead','drones2','drones3'].flatMap(group=>ships(r.region,r.run,group)))if(!ship.destroyed)Object.assign(ship,{hull:0,destroyed:true});r.driver.step([[r.p,{}]]);}
  assert.equal(r.run.node,'sender');assert.ok(!heard().includes('unmasked'));
  step(r,3);const [ship]=ships(r.region,r.run,'dark');
  assert.ok(ship&&!shroudMasked(ship)&&alive(ship),'it is there to be seen');assert.ok(heard().includes('shown'),'and Sheridan says what it is');
  assert.equal(ship.faction,'unknown');
  let seconds=0;while(r.run.node==='sender'&&seconds++<50)step(r,1);
  assert.equal(r.run.node,'standoff');assert.ok(seconds<35,'short: '+seconds+' s');assert.ok(ship.missionDeparted,'it got away');
  step(r,1);assert.ok((r.run.standoff?.meter??0)<50,'the peace starts whole: '+JSON.stringify(r.run.standoff));
});
