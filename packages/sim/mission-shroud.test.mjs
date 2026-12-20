// Chapter 5 engine items C1 (shrouded hull) and C3 (the `down` objective, `groupDeparted` in event and spawn `when`, the `resolved` predicate).
// Built from real content (real Sol, the real shadow-scout hull and White Stars, the real spawn, tick and run machinery, seeded worlds). The real 5.2
// and 5.4 definitions are written later; a later agent adds the real-content cases. Assertions are relations, not tuning numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {regionalState} from './regional.mjs';
import {applyHit} from './combat-strike.mjs';
import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {missionPilotKey} from './mission-scenarios.mjs';
import {markMissionDeparted} from './jump-fx.mjs';
import {shroudMasked,SHROUD_LABEL} from './mission-shroud.mjs';
import {EXTRA_TRIGGERS} from './event-triggers.mjs';
import {at,spawn,definition,rig,ships,healthOf,hover} from './fleet-battle-fixture.mjs';

const LOCK=4,HOLD=25,SHROUD=1.5;
const alliesSpawn=()=>spawn('fleet',at(0,0,0),[{hullId:'white-star',name:'White Star',count:3,tier:'veteran',toughness:2}],{hostile:false,attackGroup:'dark'});
const darkSpawn=(extra={})=>spawn('dark',at(0,0,3300),[{hullId:'shadow-scout',name:'Dark ship',count:1,shrouded:true}],{hostile:true,attackGroup:'fleet',awake:true,...extra});
const node=(extra={})=>({title:'The line',text:'Hold the line.',enter:[alliesSpawn(),darkSpawn()],battle:{allies:['fleet'],enemies:['dark']},
  designation:{groups:['dark'],lockSeconds:LOCK,holdSeconds:HOLD,multiplier:1.6,shroudLock:SHROUD},objective:{type:'destroy',group:'dark'},timeout:600,onSuccess:'success',onFailure:'failure',...extra});
const def=(extra)=>definition(node(extra));
const beam={name:'t',primitive:'projectile',damageType:'particle',damage:200,range:1000,fullRange:1000,endDamage:1};
const seconds=(driver,count,commands)=>{for(let i=0;i<Math.round(count*30);i++)driver.step(typeof commands==='function'?commands():commands);};
const dark=(region,run)=>ships(region,run,'dark')[0];

test('validation: shrouded needs a hostile mortal ship; shroudLock is bounded', () => {
  assert.ok(validateMissionDefinitions([def()]));
  assert.throws(()=>validateMissionDefinitions([def({enter:[alliesSpawn(),darkSpawn({hostile:false,attackGroup:undefined})]})]),/shrouded/);
  assert.throws(()=>validateMissionDefinitions([def({designation:{groups:['dark'],lockSeconds:LOCK,holdSeconds:HOLD,multiplier:1.6,shroudLock:0.2}})]),/shroudLock/);
  assert.throws(()=>validateMissionDefinitions([def({designation:{groups:['dark'],lockSeconds:LOCK,holdSeconds:HOLD,multiplier:1.6,shroudLock:'x'}})]),/shroudLock/);
});

test('masked: hits pass through (not invulnerable), no NPC picks it, pilot fire never reduces it, and the snapshot row hides it', () => {
  const {region,run,driver,p}=rig(11,def());
  seconds(driver,1,[[p,{}]]);
  const ship=dark(region,run);
  assert.ok(ship.shrouded&&shroudMasked(ship)&&!ship.invulnerable,'a shrouded, mortal ship');
  const before=healthOf(ship);
  assert.equal(applyHit(ship,beam,10,null,{attackerId:p.id}),'shroud');
  assert.equal(applyHit(ship,beam,10,null,{attackerId:ships(region,run,'fleet')[0].id}),'shroud');
  assert.equal(healthOf(ship),before,'no layer changed');
  assert.equal(ship.account,undefined);
  // An idle pilot holding fire on it (no designation lock) and the allied White Stars for ten seconds.
  seconds(driver,10,()=>{hover(p,ship);return [[p,{fire:true}]];});
  assert.equal(healthOf(ship),before,'pilot and White Star fire do not reduce a masked hull');
  for(const ally of ships(region,run,'fleet'))assert.notEqual(ally.npcTarget,ship.id,'an ally never targets a masked ship');
  // Snapshot: one bit, no name, no condition.
  const row=regionalState(region,p.id).traffic.find(item=>item.id===ship.id);
  assert.equal(row.shrouded,1);assert.equal(row.name,SHROUD_LABEL);assert.ok(!row.weaponName&&!row.motivation&&!row.hullScars);
  const other=regionalState(region,p.id).traffic.find(item=>item.id!==ship.id&&item.missionRole!==undefined||item.id===ships(region,run,'fleet')[0].id);
  assert.equal(other.shrouded,undefined,'only the shrouded row carries the bit');
});

test('a held lock takes shroudLock x lockSeconds, unmasks it for all, allies switch within a tick, the hull falls, and it shrouds again', () => {
  const {region,run,driver,p}=rig(12,def());
  seconds(driver,1,[[p,{}]]);
  const ship=dark(region,run);
  let ticks=0;
  while(shroudMasked(ship)&&ticks<30*40){hover(p,ship);driver.step([[p,{pdTarget:'traffic:'+ship.id}]]);ticks++;}
  assert.ok(!shroudMasked(ship),'the lock completed');
  assert.ok(ticks/30>=LOCK*SHROUD-.2,'it took longer than a plain lock ('+(ticks/30).toFixed(1)+' s)');
  assert.ok(ship.designatedSeconds>0&&ship.designatedSeconds<=HOLD&&Number.isFinite(ship.designatedSeconds));
  const row=regionalState(region,p.id).traffic.find(item=>item.id===ship.id);
  assert.equal(row.shrouded,undefined,'unmasked: named, with its condition');assert.notEqual(row.name,SHROUD_LABEL);
  // Within a tick every White Star that fights has it as its target.
  driver.step([[p,{pdTarget:'traffic:'+ship.id}]]);
  const aimed=ships(region,run,'fleet').filter(ally=>!ally.destroyed&&ally.npcTarget===ship.id);
  assert.ok(aimed.length>=1,'the White Stars switch to the unmasked ship');
  // It takes the designation multiplier and loses hull.
  const before=healthOf(ship);assert.notEqual(applyHit(ship,beam,10,null,{attackerId:p.id}),'shroud');
  assert.ok(healthOf(ship)<before,'damage lands while unmasked');
  // The hold runs out and it is masked again; the allies drop it.
  seconds(driver,HOLD+3,[[p,{}]]);
  assert.ok(shroudMasked(ship),'masked again after the hold');
  const after=healthOf(ship);
  assert.equal(applyHit(ship,beam,10,null,{attackerId:p.id}),'shroud');assert.equal(healthOf(ship),after);
  for(const ally of ships(region,run,'fleet'))assert.notEqual(ally.npcTarget,ship.id);
});

test('co-op: the second pilot\'s lock unmasks it for everyone, and a saved run keeps a finite, capped timer', () => {
  const {region,run,driver,all:[p0,p1]}=rig(13,def(),{pilots:2});
  seconds(driver,1,[[p0,{}],[p1,{}]]);
  const ship=dark(region,run);
  for(let i=0;i<30*40&&shroudMasked(ship);i++){hover(p1,ship,-1);driver.step([[p0,{}],[p1,{pdTarget:'traffic:'+ship.id}]]);}
  assert.ok(!shroudMasked(ship));assert.equal(ship.designatedBy,missionPilotKey(p1));
  assert.notEqual(applyHit(ship,beam,10,null,{attackerId:p0.id}),'shroud','the other pilot\'s fire lands too');
  // The snapshot of both seats sees the unmasked ship.
  for(const pilot of [p0,p1])assert.equal(regionalState(region,pilot.id).traffic.find(item=>item.id===ship.id).shrouded,undefined);
  // Save round trip mid-unmask.
  const saved=JSON.parse(JSON.stringify({ship:{shrouded:ship.shrouded,designatedSeconds:ship.designatedSeconds,designatedMultiplier:ship.designatedMultiplier},designations:run.designations,locks:run.designationLocks}));
  assert.ok(Number.isFinite(saved.ship.designatedSeconds)&&saved.ship.designatedSeconds>0&&saved.ship.designatedSeconds<=HOLD);
  assert.equal(saved.ship.shrouded,true);
  for(const lock of Object.values(saved.locks??{}))assert.ok(Number.isFinite(lock.seconds)&&(lock.need===undefined||Number.isFinite(lock.need)&&lock.need<=30*5));
  assert.equal(JSON.stringify(saved).includes('null'),false,'no NaN turned into null');
  const reloaded=Object.assign({}, ship, saved.ship);
  assert.ok(!shroudMasked(reloaded),'a reloaded ship is still unmasked');
});

test('the lock ring on the snapshot counts to the longer shroud lock', () => {
  const {region,run,driver,p}=rig(14,def());
  seconds(driver,1,[[p,{}]]);
  const ship=dark(region,run);
  seconds(driver,LOCK,()=>{hover(p,ship);return [[p,{pdTarget:'traffic:'+ship.id}]];});
  const view=regionalState(region,p.id);
  assert.ok(shroudMasked(ship),'a plain lockSeconds is not enough');
  assert.ok(view.designationLock&&view.designationLock.progress<1&&view.designationLock.progress>.4);
});

// ---- C3 ----
const downNode=(objective,extra={})=>({title:'Down',text:'Put them down.',enter:[
  spawn('a',at(0,0,2500),[{hullId:'starfury',name:'Raider A',count:2}],{hostile:true,awake:true}),
  spawn('b',at(300,0,2500),[{hullId:'starfury',name:'Raider B',count:1}],{hostile:true,awake:true})],
  objective,timeout:600,onSuccess:'success',onFailure:'failure',...extra});

test('the down objective: a destroyed and disabled mix of both groups completes it; one live ship does not', () => {
  const d=definition(downNode({type:'all',objectives:[{type:'down',group:'a'},{type:'down',group:'b'}]}));
  validateMissionDefinitions([d]);
  const {region,run,driver,p}=rig(21,d);
  seconds(driver,1,[[p,{}]]);
  const [a1,a2]=ships(region,run,'a'),[b1]=ships(region,run,'b');
  Object.assign(a1,{hull:0,destroyed:true});
  seconds(driver,1,[[p,{}]]);
  assert.equal(run.stage,'active','a destroyed ship and live ones are not enough');
  Object.assign(a2,{disabled:true});
  seconds(driver,1,[[p,{}]]);
  assert.equal(run.stage,'active','group b is still up');
  Object.assign(b1,{disabled:true});
  seconds(driver,2,[[p,{}]]);
  assert.equal(run.stage,'success','a mix of destroyed and disabled ships in every listed group completes it');
  assert.throws(()=>validateMissionDefinitions([definition(downNode({type:'down',group:'nope'}))]),/unknown group/);
});

test('departed trigger, groupDeparted in event and spawn when, and the resolved predicate', () => {
  assert.ok(EXTRA_TRIGGERS.includes('down'));
  const gone=(region,run,group)=>markMissionDeparted(ships(region,run,group)[0]);// the same mark a jumpOut or a route end leaves
  const d=definition(downNode({type:'destroy',group:'a'},{events:[
    {id:'by-trigger',after:0,trigger:{kind:'departed',group:'b'},effects:[{type:'flag',key:'trigger-fired',value:true}]},
    {id:'by-when',after:0,trigger:{kind:'elapsed'},when:{groupDeparted:'b'},effects:[{type:'flag',key:'when-fired',value:true}]},
    ]}));
  validateMissionDefinitions([d]);
  // A friendly node-entry spawn may wait on groupDeparted (the validator takes it; the predicate reads the run's outcomes).
  const gated=downNode({type:'destroy',group:'a'});gated.enter.push(spawn('c',at(0,0,2000),[{hullId:'starfury',name:'Late friend',count:1}],{hostile:false,when:{groupDeparted:'b'}}));
  validateMissionDefinitions([definition(gated)]);
  const {region,run,driver,p,state}=rig(22,d);
  seconds(driver,2,[[p,{}]]);
  assert.equal(state.flags['when-fired'],undefined);assert.equal(state.flags['trigger-fired'],undefined);
  gone(region,run,'b');
  seconds(driver,3,[[p,{}]]);
  assert.equal(state.flags['when-fired'],true,'a groupDeparted `when` fires an event');
  assert.equal(state.flags['trigger-fired'],true,'the departed trigger fires');
  assert.equal(testMissionPredicate({groupDeparted:'b'},state,run),true);assert.equal(testMissionPredicate({groupDeparted:'a'},state,run),false);
  // `resolved` reads state.resolved, under `not` too.
  const gate={not:{resolved:'ch5-movements'}};
  assert.equal(testMissionPredicate(gate,{resolved:[]},{}),true);
  assert.equal(testMissionPredicate(gate,{resolved:['ch5-movements']},{}),false);
  assert.equal(testMissionPredicate({resolved:'x'},{resolved:['x']},{}),true);
  const req={...definition(downNode({type:'destroy',group:'a'})),requirements:{resolved:['battle-test'],when:{not:{resolved:'nowhere'}}}};
  assert.throws(()=>validateMissionDefinitions([req]),/unknown (resolved mission|prerequisite)/);
});

test('fleet pull: allies bound to another enemy group still switch to the unmasked ship, and go back when it is masked', () => {
  const drones=spawn('drones',at(200,0,3000),[{hullId:'starfury',name:'Drone',count:3}],{hostile:true,attackGroup:'fleet',awake:true});
  const pulled=definition(node({enter:[spawn('fleet',at(0,0,0),[{hullId:'white-star',name:'White Star',count:3,tier:'veteran',toughness:2}],{hostile:false,attackGroup:'drones'}),darkSpawn(),drones],
    battle:{allies:['fleet'],enemies:['dark','drones']},objective:{type:'destroy',group:'drones'}}));
  validateMissionDefinitions([pulled]);
  const {region,run,driver,p}=rig(15,pulled);
  seconds(driver,2,[[p,{}]]);
  const ship=dark(region,run);
  for(const ally of ships(region,run,'fleet'))assert.notEqual(ally.npcTarget,ship.id);
  for(let i=0;i<30*40&&shroudMasked(ship);i++){hover(p,ship);driver.step([[p,{pdTarget:'traffic:'+ship.id}]]);}
  assert.ok(!shroudMasked(ship));
  driver.step([[p,{pdTarget:'traffic:'+ship.id}]]);
  assert.ok(ships(region,run,'fleet').some(ally=>!ally.destroyed&&ally.npcTarget===ship.id),'an ally bound to the drones turned on the unmasked dark ship');
  seconds(driver,HOLD+3,[[p,{}]]);
  assert.ok(shroudMasked(ship));
  assert.ok(ships(region,run,'fleet').every(ally=>ally.npcTarget!==ship.id),'and let it go when it shrouds again');
});
