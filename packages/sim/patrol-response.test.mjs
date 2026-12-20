import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot,tick,interactionPoint,setInput} from './flight.mjs';
import {ensureStandingPatrols} from './fleet-ops.mjs';
import {fleetMemberView} from './faction-fleet.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {alertFaction} from './faction-alert.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {setSceneHold} from './scene-hold.mjs';
import {acquirePilotTarget,systemStance} from './npc-engagement.mjs';
import {patrolOrder} from './patrol-response.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {seedSimRandom} from './sim-random.mjs';

const step=world=>tick(world,1/TICK_HZ);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function arena(score,{id='sol',distance=1100,year=2258}={}){
  const world=createWorld(id);
  seedSimRandom(world,44);
  stampWorldWar(world,year,{},false);
  ensureStandingPatrols(world);
  const waves=world.fleetWaves.filter(w=>w.standing && !w.retired);
  const navy=waves[0].faction;
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:9000,y:5000,z:12000,docked:false,yaw:0});
  pilot.account.missionStanding={[navy]:score};
  const guards=waves.flatMap(w=>w.members);
  guards.forEach((craft,i)=>Object.assign(craft,{x:pilot.x+(i+1)*100,y:pilot.y,z:pilot.z-distance,returningToRoute:true,yaw:0}));
  const orders=()=>guards.filter(c=>patrolOrder(world,c));
  return {world,pilot,guards,orders,navy};
}

test('real station escorts take a pirate under fire for a trusted pilot, with bounded help for an ally',()=>{
  for(const [score,count] of [[39,0],[40,1],[75,2]]){
    const {world,pilot,guards}=arena(score);
    launchRaider(world,pilot);
    const foe=world.raiders[0];
    const initial=foe.shield;
    step(world);
    const defenders=guards.filter(c=>c.npcTarget===foe.id);
    assert.equal(defenders.length,count);
    if(count){
      for(let n=0;n<10*TICK_HZ && foe.shield===initial;n++)step(world);
      assert.ok(foe.shield<initial,'an NPC actually hit the raider');
      foe.destroyed=true;
      step(world);
      assert.ok(guards.every(c=>c.npcTarget!==foe.id));
    }
  }
});

test('suspicious captains are watched and allies accompanied by a moving ship for a limited time',()=>{
  for(const [score,mode,status,seconds] of [[-15,'watch',/transponder/,12],[75,'escort',/ally/,30]]){
    const {world,pilot,orders}=arena(score,{distance:2400});
    step(world);
    const [guard]=orders();
    assert.equal(orders().length,1);
    assert.equal(patrolOrder(world,guard).mode,mode);
    assert.match(fleetMemberView(world,guard).routeStatus,status);
    assert.ok(!guard.aggressor);
    const before=gap(guard,pilot);
    for(let n=0;n<TICK_HZ;n++)step(world);
    assert.ok(gap(guard,pilot)<before);
    world.tick+=seconds*TICK_HZ;
    step(world);
    assert.equal(orders().length,0);
    assert.ok(!guard.aggressor);
    assert.ok(guard.returningToRoute);
  }
});

test('a hostile pilot is warned beyond ordinary range, an enemy is pursued sooner',()=>{
  for(const [score,attack] of [[-30,false],[-60,true]]){
    const {world,pilot,guards}=arena(score,{distance:4400});
    step(world);
    assert.equal(guards.some(g=>g.aggressor===pilot.id),attack);
    if(!attack)assert.match(pilot.account.lawNotice,/interception/);
    pilot.z-=1500;
    step(world);
    assert.ok(guards.some(g=>g.aggressor===pilot.id));
  }
});

test('patrol aid respects scene holds, sanctuary, staged enemies, assignments and local alerts',()=>{
  for(const why of ['hold','shelter','staged','rival','alert','neutral','cloaked']){
    const {world,pilot,orders,guards,navy}=arena(40,{id:why==='neutral'?'epsilon':'sol'});
    launchRaider(world,pilot);
    const foe=world.raiders[0];
    if(why==='hold')setSceneHold(world,{pilots:new Set([pilot.id]),ships:new Set()});
    if(why==='shelter')Object.assign(pilot,{x:world.gate.x,y:world.gate.y,z:world.gate.z});
    if(why==='staged')foe.missionEntity=true;
    if(why==='cloaked')pilot.cloaked=true;
    if(why==='rival')pilot.account.attackedFactions={[navy]:60};
    if(why==='alert')alertFaction(world,navy,pilot,foe);
    step(world);
    assert.equal(orders().length,0,why);
    assert.ok(!guards.some(g=>g.npcTarget===foe.id),why);
  }
});

test('occupation patrols use their own allegiance, mission protection takes priority over enemy standing',()=>{
  const {world,pilot,guards,orders,navy}=arena(-60,{id:'narn',year:2260});
  assert.equal(navy,'centauri');
  pilot.account.missionSide={faction:navy,seconds:6};
  step(world);
  assert.ok(guards.every(g=>!g.aggressor));
  assert.equal(orders().length,0);
  assert.equal(systemStance(world,navy,pilot.account).stance,'friendly');
  delete pilot.account.missionSide;
  pilot.account.missionStanding={narn:40,centauri:75};
  step(world);
  assert.equal(systemStance(world,navy,pilot.account).stance,'hostile');
  assert.ok(guards.some(g=>g.aggressor===pilot.id));
  assert.equal(orders().length,0);
});

test('a nearby pirate must be attacking this pilot, and a patrol cannot follow a pilot who leaves',()=>{
  const {world,pilot,guards,orders}=arena(40);
  addPilot(world,'guest','Guest');
  const guest=world.pilots.get('guest');
  Object.assign(guest,{x:pilot.x+300,y:pilot.y,z:pilot.z,docked:false});
  launchRaider(world,guest);
  step(world);
  assert.equal(orders().length,0,'the guest cannot borrow standing');
  const raider=world.raiders[0];
  raider.aggressor=pilot.id;
  raider.npcTarget=guards[0].id;
  step(world);
  assert.equal(orders().length,0,'targeting another NPC takes precedence');
  raider.npcTarget=null;
  step(world);
  assert.equal(orders().length,1);
  world.pilots.delete(pilot.id);
  step(world);
  assert.equal(orders().length,0);
  assert.ok(guards.every(g=>g.npcTarget!==raider.id));
});

test('a patrol message is sent once per visit and never overwrites a fresh law notice',()=>{
  const {world,pilot}=arena(75);
  step(world);
  assert.match(pilot.account.lawNotice,/Patrol escort/);
  pilot.account.lawNotice='';
  step(world);
  assert.equal(pilot.account.lawNotice,'');
  pilot.account.lawNotice='Local warrant cleared.';
  world.tick+=100*TICK_HZ;
  step(world);
  assert.equal(pilot.account.lawNotice,'Local warrant cleared.');
});

test('a slow enemy can negotiate in the actual Sol docking radius, then lose that pause by firing',()=>{
  const {world,pilot,guards}=arena(-65);
  const center=interactionPoint(world.sites.find(s=>s.id==='sol-port'));
  Object.assign(pilot,{x:center.x,y:center.y,z:center.z+600});
  guards.forEach((craft,i)=>Object.assign(craft,{x:center.x+(i+1)*160,y:center.y,z:center.z-1100}));
  const pursued=()=>guards.some(g=>g.aggressor===pilot.id);
  step(world);
  assert.ok(pursued(),'outside the normal berth');
  pilot.z=center.z+350;
  for(let i=0;i<4*TICK_HZ;i++){
    step(world);
    assert.equal(pursued(),false,'pursuit should stop while negotiating');
  }
  assert.equal(pilot.shield,pilot.maxShield);
  setInput(world,pilot.id,{seq:0,fire:true});
  step(world);
  setInput(world,pilot.id,{seq:1,fire:false});
  step(world);
  assert.ok(pursued(),'even a short burst ends the pause');
});

test('approach pause never covers an assault, faction alert, fast pass or wartime enemy',()=>{
  for(const cause of ['assault','alert','pass','war']){
    const {world,pilot,guards,navy}=arena(-65,{id:'narn',year:2260});
    const center=interactionPoint(world.sites.find(s=>s.id==='narn-port'));
    Object.assign(pilot,{x:center.x,y:center.y,z:center.z+390});
    guards.forEach((craft,i)=>Object.assign(craft,{x:center.x+(i+1)*160,y:center.y,z:center.z-1100}));
    if(cause==='assault')pilot.account.attackedFactions={[navy]:50};
    if(cause==='alert')alertFaction(world,navy,pilot,guards[0]);
    if(cause==='pass')pilot.vz=pilot.speed=90;
    if(cause==='war')pilot.account.missionStanding.narn=40;
    assert.equal(acquirePilotTarget(world,guards[0],3000,{stationPatrol:true})?.id,pilot.id,cause);
  }
});
