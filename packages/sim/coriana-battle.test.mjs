// Real Coriana definition and fixed-step simulation. Only earlier story and the
// interstellar journey and travel checkpoints are staged. The isolated finale
// cases also stage damage, then step the mission clock through real impacts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot} from './flight.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {arrival} from './mission-combat-flight.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {applyHit} from './combat-strike.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {scriptedStrikeView} from './scripted-strike.mjs';
import {buildMissionResult} from './mission-result.mjs';
import {defenseResult} from './mission-defense.mjs';
import {fireTrafficWeapon} from './npc-firing.mjs';
import {weapons} from './flight-content.mjs';

const definition=missionDefinitions.find(d=>d.id==='ch4-into-the-fire');
function setup(compact){
  const region=newRegion(),world=region.get('epsilon');addPilot(world,'p0','Pilot');const pilot=world.pilots.get('p0');
  pilot.legalId='seat-0';region.missionOnline=new Set([pilot.legalId]);
  if(compact)pilot.account.patrons={...(pilot.account.patrons??{}),compact};
  const state=prepare(region,definition,pilot),contact=definition.contact;
  place(region,pilot,contact.systemId,{portId:contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},missionDefinitions),state.notice);
  const run=state.runs.at(-1);
  assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions),state.notice);
  const gate=arrival(region,'coriana',null);place(region,pilot,'coriana',{position:[gate.x,gate.y,gate.z]});
  const driver=createFlightDriver(region,missionDefinitions,[pilot],{dt:1/10});driver.step();
  return {region,pilot,state,run,driver};
}
const group=(c,name)=>findMissionEntities(c.region,c.run,name);
function choose(c,id){
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId:id},missionDefinitions),c.state.notice);
}
function arrive(c){
  const objective=c.run.definitionSnapshot.nodes[c.run.node].objective;
  assert.equal(objective.type,'travel');
  place(c.region,c.pilot,'coriana',{position:objective.position});c.driver.step();
}
function deploy(c,id='line'){
  arrive(c);
  choose(c,id);
  arrive(c);
  assert.equal(c.run.node,'convergence');
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('Coriana deploys the Army of Light opposite two complete ancient fleets',()=>{
  const c=setup();deploy(c);
  const world=c.region.get('coriana');
  const rocks=scriptedStrikeView(c.region,world,c.pilot).scriptedRocks;
  assert.equal(rocks.length,2);
  assert.equal(new Set(rocks.map(r=>[r.x,r.y,r.z].join('/'))).size,rocks.length);
  const ships=Object.keys(c.run.groups).flatMap(id=>group(c,id));
  const counts={};
  for(const ship of ships)counts[ship.hullId]=(counts[ship.hullId]??0)+1;
  assert.deepEqual(counts,{'white-star':5,sharlin:3,gquan:2,'sun-hawk':4,nial:3,frazi:2,
    'shadow-planet-killer':1,'vorlon-planet-killer':1,'shadow-vessel':8,'shadow-fighter':6,'vorlon-transport':8,'vorlon-fighter':6});
  assert.deepEqual(ships.filter(s=>s.invulnerable).map(s=>s.hullId).sort(),['shadow-planet-killer','vorlon-planet-killer']);
  assert.equal(group(c,'taren-tug').length,0);
  const [flagship]=group(c,'white-two'),[shadows]=group(c,'shadow-fleet'),[vorlons]=group(c,'vorlon-fleet');
  const initial={...flagship},start=distance(shadows,vorlons);
  const firstFire=new Set(),blastTimes=new Map();
  for(let i=0;i<360&&c.run.node==='convergence';i++){
    c.driver.step();
    for(const hit of world.impacts){
      if(hit.layer==='blast'&&rocks.some(rock=>distance(rock,hit)<1)&&!blastTimes.has(hit.id))blastTimes.set(hit.id,c.driver.seconds);
    }
    if(c.run.node!=='convergence')break;
    const targets=ships.filter(s=>s.npcTarget);
    for(const source of targets){
      const foe=ships.find(s=>s.id===source.npcTarget);
      assert.ok(!source.missionHostile);
      assert.deepEqual([source.faction,foe.faction].sort(),['shadow','vorlon']);
    }
    if(!blastTimes.size)for(const shot of world.shots){
      const source=targets.find(ship=>ship.id===shot.ownerId);
      if(source)firstFire.add(source.faction);
    }
  }
  assert.deepEqual([...firstFire].sort(),['shadow','vorlon'],'both ancient factions fire before the first blast');
  assert.equal(blastTimes.size,2,'both rocks visibly detonate before the defense');
  const [first,second]=[...blastTimes.values()];
  assert.ok(second-first>=4&&second-first<=4.15,'the blasts are separated by four simulation seconds');
  assert.ok(distance(shadows,vorlons)<start&&distance(flagship,initial)>1000,'all three forces advanced');
  assert.equal(c.run.node,'screen');
  assert.ok(c.run.receipts.includes(c.run.id+':convergence:event:detonate'),'the vanguard triggers the blast by range');
  assert.ok(group(c,'shadow-vanguard').some(ship=>ship.destroyed),'the blast inflicted real losses');
  const post={...flagship};
  for(let i=0;i<35;i++)c.driver.step();
  assert.ok(flagship.npcTarget&&distance(flagship,post)<100,'the flagship fights back from its post');
  assert.equal(flagship.missionRole,'protect');
  for(const faction of ['shadow','vorlon']){
    assert.ok(group(c,faction+'-strike').some(s=>s.missionHostile&&s.npcTarget===flagship.id));
    assert.ok(group(c,faction+'-fleet').some(s=>s.missionHostile&&s.npcTarget&&s.npcTarget!==flagship.id));
    // A nearby pilot can draw one fighter without first doing damage.
    const flight=group(c,faction+'-strike'),escort=flight.find(ship=>!ship.destroyed);
    assert.ok(escort);
    place(c.region,c.pilot,'coriana',{position:[escort.x,escort.y+300,escort.z]});
    for(let i=0;i<5;i++)c.driver.step();
    assert.ok(flight.some(s=>s.aggressor===c.pilot.id),'a strike wingman engages the nearby player');
    assert.equal(escort.npcTarget,flagship.id,'the flight leader keeps pursuing White Star 2');
  }
});

test('Ta’Ren adds his own escort when the earlier relief convoy survived',()=>{
  const c=setup();c.state.flags['ch2.reliefSurvived']=true;deploy(c);
  const [escort]=group(c,'taren-tug');
  assert.equal(escort?.name,'Ta’Ren’s tug escort');
  assert.equal(escort.missionDefendGroup,'white-two');
});

const step=c=>advanceMissionSystem(c.region,.25,missionDefinitions);
const hit=(c,ship,attackerId)=>applyHit(ship,{...fleetWeapons.sharlinNeutron,damage:100000},0,null,{world:c.region.get('coriana'),attackerId});
function stageScreen(){
  const c=setup();deploy(c);
  for(let i=0;i<144&&c.run.node==='convergence';i++)step(c);
  assert.equal(c.run.node,'screen');
  return c;
}
test('Coriana caps fire drawn across enemy groups and requires actual damage to hold the screen',()=>{
  const c=stageScreen(),world=c.region.get('coriana');
  const item=c.run.definitionSnapshot.nodes.screen.objective;
  assert.equal(item.drawFireCredit,15);
  assert.equal(item.drawFireCap,30);
  assert.equal(item.minDamage,45);
  place(c.region,c.pilot,'coriana',{position:item.position});
  const fighters=['shadow-strike','vorlon-strike'].map(name=>group(c,name).find(ship=>!ship.destroyed));
  const weapon={...weapons.furyPulse,id:'furyPulse',battery:[{id:'m',offset:[0,0,0]}]};
  const credit=()=>item.groups.reduce((sum,name)=>sum+(c.run.defenseDamage?.[name]?.total??0),0);
  for(const fighter of fighters){
    assert.ok(fighter);
    Object.assign(fighter,{aggressor:c.pilot.id,missionHold:false,missionHoldFire:false});
    fireTrafficWeapon(world,fighter,c.pilot,weapon);
  }
  assert.equal(credit(),30,'one discharge from each faction contributes');
  for(const fighter of fighters)fireTrafficWeapon(world,fighter,c.pilot,weapon);
  assert.equal(credit(),30,'further discharges across the two groups share one cap');
  c.run.elapsed=item.seconds;
  assert.equal(defenseResult(c.run,item,[c.pilot]).done,false);
  const target=fighters[0];target.shield=100;
  const damage=amount=>applyHit(target,{...weapon,shieldPulse:true,damage:amount},0,null,{world,attackerId:c.pilot.id});
  damage(14);
  assert.equal(credit(),44);
  assert.equal(defenseResult(c.run,item,[c.pilot]).done,false,'14 damage is short');
  damage(1);
  assert.equal(credit(),45);
  assert.equal(defenseResult(c.run,item,[c.pilot]).done,true,'15 damage qualifies');
});

test('Coriana fails the defense when the pilot neither fires nor draws fire',()=>{
  const c=stageScreen(),item=c.run.definitionSnapshot.nodes.screen.objective;
  place(c.region,c.pilot,'coriana',{position:item.position});
  c.run.elapsed=item.seconds;
  step(c);
  assert.equal(c.run.node,'screen','surviving the clock alone does not qualify');
  c.run.elapsed=definition.nodes.screen.timeout;
  step(c);
  assert.equal(c.run.node,'challenge');
  assert.equal(c.state.flags['ch4.screenOutcome'],'absent','the flagship survived but the wing did not contribute');
});
test('a vanguard arriving during the fallback wait cannot restart the paired ambush',()=>{
  const c=setup();deploy(c);
  const vanguard=group(c,'shadow-vanguard');
  for(const ship of vanguard){
    delete ship.missionPost;
    ship.missionHold=true;
  }
  const fired=id=>c.run.receipts.includes(c.run.id+':convergence:event:'+id);
  for(let i=0;i<124&&!fired('fallback');i++)step(c);
  assert.ok(fired('fallback'));
  assert.equal(c.run.node,'convergence');
  const [flagship]=group(c,'white-two');
  for(const ship of vanguard)Object.assign(ship,{x:flagship.x-1000,y:flagship.y,z:flagship.z});
  for(let i=0;i<15;i++)step(c);
  assert.equal(c.run.node,'convergence','wait the full interval after the fallback');
  for(let i=0;i<2&&c.run.node==='convergence';i++)step(c);
  assert.equal(c.run.node,'screen');
  assert.ok(fired('second-blast-fallback'));
  assert.ok(!fired('detonate')&&!fired('second-blast'),'the fallback is exclusive');
});
function pursue(ship,flagship){
  Object.assign(ship,{npcTarget:flagship.id,x:flagship.x+800,y:flagship.y,z:flagship.z});
}
test('Sheridan needs both damage and a nearby pursuer to call for cover once',()=>{
  const c=stageScreen();
  const distress=()=>c.run.receipts.filter(id=>id===c.run.id+':screen:event:cover-me');
  const [flagship]=group(c,'white-two'),[fighter]=group(c,'shadow-strike');
  pursue(fighter,flagship);
  c.run.elapsed=10;step(c);assert.equal(distress().length,0);
  fighter.x=flagship.x+4000;
  applyHit(flagship,{...fleetWeapons.sharlinNeutron,damage:100},0,null,{world:c.region.get('coriana'),attackerId:fighter.id});
  step(c);assert.equal(distress().length,0);
  pursue(fighter,flagship);
  step(c);step(c);assert.equal(distress().length,1);
});

const committed=c=>['shadow-fighters','vorlon-fighters'].filter(name=>group(c,name).some(s=>s.missionAttackGroup==='white-two'));
test('the screen holds during approach and a swarm, then sends only one flight when attackers peel off',()=>{
  const c=stageScreen(),[flagship]=group(c,'white-two'),strike=group(c,'shadow-strike');
  place(c.region,c.pilot,'coriana',{position:[flagship.x,flagship.y+4500,flagship.z]});
  c.run.elapsed=10;step(c);assert.deepEqual(committed(c),[]);
  for(const ship of strike)pursue(ship,flagship);
  c.run.elapsed=60;step(c);assert.deepEqual(committed(c),[]);
  strike[0].x=flagship.x+4000;
  step(c);step(c);assert.deepEqual(committed(c),['shadow-fighters']);
  for(const ship of group(c,'shadow-fighters'))hit(c,ship,c.pilot.id);
  step(c);assert.ok(!c.run.receipts.includes(c.run.id+':screen:event:vorlon-fighters'),'losing the reserve cannot call the other flight');
});

test('a wiped strike and lost Shadow screen leave the surviving Vorlon reserve free to respond',()=>{
  const c=stageScreen();
  for(const name of ['shadow-strike','vorlon-strike','shadow-fighters'])for(const ship of group(c,name))hit(c,ship,c.pilot.id);
  c.run.elapsed=30;step(c);
  assert.deepEqual(committed(c),['vorlon-fighters']);
});

test('an impact shot must match the actual strike and last through it',()=>{
  for(const invalid of [{focus:'white-two'},{seconds:4}]){
    const copy=structuredClone(missionDefinitions);
    const shot=copy.find(d=>d.id===definition.id).nodes.challenge.events.find(e=>e.id==='killer-strike');
    Object.assign(shot.beat,invalid);
    assert.throws(()=>validateMissionDefinitions(copy),/impact camera/);
  }
});
for(const held of [true,false]){
  test('Coriana resolves the strikes, challenge and departures after '+(held?'a successful defence':'a disabled flagship'),()=>{
    const c=setup();deploy(c);
    for(let i=0;i<144&&c.run.node==='convergence';i++)step(c);
    assert.equal(c.run.node,'screen');
    const [flagship]=group(c,'white-two'),[attacker]=group(c,'vorlon-strike');
    if(held){
      hit(c,attacker,c.pilot.id);
      const {seconds}=definition.nodes.screen.objective;
      c.run.elapsed=seconds-1;step(c);assert.equal(c.run.node,'screen','engagement alone cannot skip the survival clock');
      for(let i=0;i<5&&c.run.node==='screen';i++)step(c);
    }else{
      hit(c,flagship,attacker.id);hit(c,flagship,attacker.id);step(c);
      assert.equal(flagship.hull,Math.round(flagship.maxHull*.2));
      assert.ok(flagship.disabled&&!flagship.destroyed&&!flagship.boardable);
    }
    assert.equal(c.run.node,'challenge');
    // Exercise both the rear guard and the fallback camera. A reserve
    // group should show one interceptor even when it has surviving peers.
    if(!held)for(const name of ['drazi','interceptor'])hit(c,group(c,name)[0],attacker.id);
    const victims=['vorlon-killer',...(held?['drazi','interceptor']:['sunhawks','minbari'])].map(id=>group(c,id)[0]);
    const start=victims.map(s=>({...s})),seen=new Set();
    let finaleTimes;
    for(let i=0;i<400&&c.run.node==='challenge';i++){
      step(c);
      if(c.run.node==='challenge')finaleTimes={...c.run.eventTimes};
      for(const strike of c.run.scriptedStrikes??[]){
        if(strike.age<strike.seconds)continue;
        const victim=victims[seen.size];
        if(seen.has(strike.victim))continue;
        assert.equal(strike.victim,victim.id);
        assert.ok(victim.destroyed);
        const view=scriptedStrikeView(c.region,c.region.get('coriana'),c.pilot);
        const impact=view.scriptedStrikes.find(s=>s.victim===victim.id);
        assert.ok(impact.impact&&impact.radius>0);
        assert.deepEqual(impact.start,[start[seen.size].x,start[seen.size].y,start[seen.size].z]);
        const beat=missionBeatsFor(c.region,c.pilot).find(b=>b.camera==='impact'&&b.focus.entityIds.includes(String(victim.id)));
        assert.ok(beat?.line&&beat.seconds-strike.seconds>=3,'keep the collision on camera after impact');
        assert.deepEqual([beat.focus.x,beat.focus.y,beat.focus.z],impact.to);
        if(strike.kind==='missile')assert.ok(distance(start[seen.size],victim)>100,'the interceptor flew to the missile');
        seen.add(victim.id);
      }
    }
    assert.equal(seen.size,3,'the First Ones strike first, then the Drazi and Minbari intercept');
    const time=id=>finaleTimes['challenge:'+id];
    const drazi=held?'death-cloud':'death-cloud-reserve',minbari=held?'second-missile':'second-missile-reserve';
    assert.ok(time('death-cloud-warning')<time('drazi-volunteer')&&time('drazi-volunteer')<time(drazi));
    assert.ok(time(drazi)<time('minbari-volunteer')&&time('minbari-volunteer')<time(minbari));
    for(const id of ['sheridan-pivot','lorien','ancients-leave'])assert.ok(c.run.receipts.includes(c.run.id+':challenge:event:'+id),id);
    assert.equal(c.state.flags['canon.ancientsDeparted'],true);
    assert.equal(c.state.flags['ch4.screenOutcome'],held?'held':'relieved');
    assert.equal(c.run.node,held?'quiet':'relieved');
    if(held)place(c.region,c.pilot,definition.contact.systemId,{portId:definition.contact.portId});
    choose(c,held?'count':'names');
    assert.equal(c.run.stage,held?'success':'failure');
    if(!held)assert.equal(buildMissionResult({run:c.run,definition}).art,'failure:coriana-rescue');
    if(!held)assert.match(c.run.epilogue,/20% hull/);
  });
}
