import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,setInput,snapshot,tick} from './flight.mjs';
import {callGapSeconds} from './call-variety.mjs';
import {advanceFrontierEncounters,frontierContactView,frontierProbability,launchFrontierEncounter} from './frontier-encounters.mjs';
import {distressHail,distressView} from './distress-rescue.mjs';
import {createBot} from './combat-bot.mjs';
import {moveAlertTraffic,reactToAttack} from './flight-traffic.mjs';
import {resolvePrizeDamage} from './boarding.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {planetBody} from './planet-flight.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {inThroat} from './gate-lane.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {frontierPatrolRadius,raiderProbability} from './raider-encounters.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';

function fixture(system='riftwatch'){
  const world=createWorld(system);
  addPilot(world,'one','Lead');addPilot(world,'two','Wing');
  for(const [i,p] of [...world.pilots.values()].entries())Object.assign(p,{x:8500,y:150+i*70,z:400});
  return {world,pilot:world.pilots.get('one')};
}

test('a procedural incident with no clear spawn does not leave a partial event or ship',()=>{
  const {world,pilot}=fixture();
  Object.assign(pilot,{x:planetBody.x,y:planetBody.y,z:planetBody.z});
  assert.equal(launchFrontierEncounter(world,pilot,'distress',()=>.5),undefined);
  assert.equal(world.frontierEncounter,undefined);
  assert.equal(world.frontierSequence,undefined);
  assert.equal(world.raiders.length,0);
});

test('frontier presence increases with radius and cargo, one roll per system and no formations inside port protection',()=>{
  const {world,pilot}=fixture();
  Object.assign(pilot,{x:3000,y:0,z:0});
  assert.equal(frontierProbability(pilot),0);
  pilot.x=7500;const mid=frontierProbability(pilot);pilot.x=SYSTEM_RADIUS;assert.ok(frontierProbability(pilot)>mid);
  const cargoRisk=raiderProbability(pilot.account);
  assert.equal(mid,cargoRisk+(1-cargoRisk)*.52*((7500-frontierPatrolRadius)/(20000-frontierPatrolRadius)));
  const rim=frontierProbability(pilot);pilot.account.crates=5;assert.ok(frontierProbability(pilot)>rim);
  const rolls=[0,.5,.3,.2,.25];let calls=0;
  for(let i=0;i<45;i++)advanceFrontierEncounters(world,1,moveAlertTraffic,()=>rolls[calls++]);
  assert.equal(world.frontierEncounter.type,'smuggling');assert.equal(world.raiders.length,2);assert.equal(calls,5);
  for(const c of world.raiders)assert.ok(Math.hypot(c.x,c.y,c.z)<SYSTEM_RADIUS);
  for(const c of snapshot(world).traffic.filter(c=>c.frontierEventId))assert.equal(c.frontierRole,'smuggler');
  const other=fixture().world;other.tradeRestricted=true;
  advanceFrontierEncounters(other,46,moveAlertTraffic,()=>0);
  assert.equal(other.frontierEncounter,undefined);
});

test('a raid still fields a third fighter past 15 km and places its full formation at the new rim',()=>{
  for(const x of [16000,SYSTEM_RADIUS]){
    const {world,pilot}=fixture();
    Object.assign(pilot,{x:20000,y:0,z:0,yaw:Math.PI/2});
    const fullRisk=frontierProbability(pilot);
    pilot.x=SYSTEM_RADIUS;
    assert.equal(frontierProbability(pilot),fullRisk);
    pilot.x=x;
    const event=launchFrontierEncounter(world,pilot,'raid',()=>.25);
    assert.equal(event.attackerIds.length,3);
    for(const ship of world.raiders){
      assert.ok(Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<1700);
      assert.ok(encounterPositionClear(world,ship,65));
    }
  }
});

test('flagged escorts fight while their contraband courier withdraws, and a disabled escort remains available to board',()=>{
  const {world,pilot}=fixture();launchFrontierEncounter(world,pilot,'smuggling',()=>.4);
  const [freight,guard]=world.raiders;
  const heat=structuredClone(pilot.account.localHeat);
  reactToAttack(world,freight,pilot,1e6);tick(world,1/30);
  assert.equal(freight.withdrawal,'approach');assert.equal(guard.aggressor,pilot.id);assert.deepEqual(pilot.account.localHeat,heat);
  guard.hull=guard.maxHull*.07;assert.ok(resolvePrizeDamage(world,guard,guard.maxHull));
  tick(world,1/30);
  assert.equal(world.traffic.find(s=>s.id===guard.id).boardingState,'disabled');
  assert.equal(world.raiders.includes(freight),true);
});

test('local security shifts the frontier encounter mix in seeded flight',()=>{
  const {world,pilot}=fixture();
  pilot.account.crates=6;
  let now=0;
  world.clock=()=>now;
  const outcomes=level=>{
    world.security=level;
    const seen={raid:0,distress:0,smuggling:0};
    for(let seed=0;seed<192;seed++){
      now+=callGapSeconds*1000;
      seedSimRandom(world,seed);
      world.frontierEncounter=null;world.frontierClock=0;world.raiders=[];
      advanceFrontierEncounters(world,45,moveAlertTraffic);
      const type=world.frontierEncounter?.type;
      if(type)seen[type]++;
    }
    return seen;
  };
  const [loss,ordinary,aid]=[-1,0,1].map(outcomes);
  assert.ok(loss.raid>ordinary.raid&&ordinary.raid>aid.raid,JSON.stringify({loss,ordinary,aid}));
  assert.ok(Object.values(aid).every(Boolean),JSON.stringify(aid));
});

test('Traffic Control relays an actionable incident from clear space, including to a later arriving wingmate',()=>{
  const world=createWorld();addPilot(world,'one','Lead');addPilot(world,'two','Wing');
  const lead=world.pilots.get('one'),wing=world.pilots.get('two');
  lead.docked=true;wing.docked=true;
  advanceFrontierEncounters(world,90,moveAlertTraffic,()=>.99);
  assert.equal(world.frontierClock,undefined);
  lead.docked=false;
  // Poor rolls stay quiet, however many there are.
  for(let i=0;i<4;i++)advanceFrontierEncounters(world,45,moveAlertTraffic,()=>.99);
  assert.equal(world.frontierEncounter,undefined);
  let rolls=0;
  advanceFrontierEncounters(world,45,moveAlertTraffic,()=>rolls++===0?.2:.99);
  assert.match(distressView(world,lead).line,/Babylon 5 Traffic Control relaying/);
  assert.equal(distressView(world,wing),null);
  wing.docked=false;assert.equal(distressView(world,wing).id,distressView(world,lead).id);
  for(const npc of world.raiders){
    assert.ok(!npc.aggressor);
    assert.ok(Math.abs(npc.x)>1700);
    for(const site of world.sites.filter(site=>site.kind==='port'||site.kind==='gate'))
      assert.ok(Math.hypot(npc.x-site.x,npc.y-site.y,npc.z-site.z)>site.radius+650);
  }
});

test('a wanted convoy bulletin identifies the moving runner; a departing convoy or disabled prize does not stall new calls',()=>{
  const world=createWorld();addPilot(world,'one','Lead');const pilot=world.pilots.get('one');
  world.raiders=[{id:'old-prize',frontierEventId:'old',disabled:true},{id:'old-raider',frontierEventId:'old',withdrawal:'approach'}];
  advanceFrontierEncounters(world,45,moveAlertTraffic,()=>.12);
  const event=world.frontierEncounter,view=frontierContactView(world,pilot);
  assert.equal(event.type,'smuggling');assert.equal(view.targetId,event.freighterId);
  assert.match(view.heading,/Traffic Control/);assert.equal(distressView(world,pilot),null);
  world.raiders.find(s=>s.id===event.freighterId).withdrawal='approach';
  assert.equal(frontierContactView(world,pilot),null);
});

for(const relay of [false,true])test(`${relay?'relayed':'local'} distress: raiders fire without ramming, then leave through the gate after a loss`,()=>{
  const {world,pilot}=fixture(relay?'epsilon':'riftwatch');const event=launchFrontierEncounter(world,pilot,'distress',()=>.21,relay);
  const ships=[...world.raiders],freighter=ships.find(c=>c.id===event.freighterId);
  const attackers=ships.filter(c=>event.attackerIds.includes(c.id)),hitBy=new Set();
  let lossTime;
  for(let n=0;n<30*120;n++){
    tick(world,1/30);
    for(const hit of world.impacts)if(hit.targetId===freighter.id && event.attackerIds.includes(hit.ownerId))hitBy.add(hit.ownerId);
    assert.ok(ships.every(s=>!s.lastCollision || !ships.some(other=>other!==s && other.name===s.lastCollision.name)), 'incident ships stay physically clear');
    if(event.rescue.stage==='lost'){lossTime=(n+1)/30;break;}
  }
  assert.ok(lossTime>(relay?28:16) && lossTime<120,'a responding pilot has time to intervene');
  assert.deepEqual([...hitBy].sort(),[...event.attackerIds].sort());
  assert.equal(freighter.hull,0);
  const transited=new Set();
  for(let n=0;n<30*15;n++){tick(world,1/30);for(const ship of attackers)if(ship.withdrawal==='transit')transited.add(ship.id);}
  assert.equal(world.frontierEncounter,null);
  // every survivor is leaving: still approaching the gate, or (a fast raider on a long pass) already in it
  assert.ok(attackers.every(s=>(s.withdrawal==='approach'||s.withdrawal==='transit') && !s.aggressor && s.hull>0));
  world.tradeRestricted=true;
  for(let n=0;n<30*180 && transited.size<attackers.length;n++){
    tick(world,1/30);
    for(const ship of attackers)if(ship.withdrawal==='transit')transited.add(ship.id);
  }
  assert.equal(transited.size,attackers.length,'each survivor enters the gate');
});

for(const type of ['distress','smuggling'])test('a '+(type==='distress'?'freighter under attack':'smuggler')+' that reaches the gate leaves by it and never parks in the throat',()=>{
  for(const system of ['new_harbor','riftwatch']){
    const {world,pilot}=fixture(system);
    Object.assign(pilot,{...gatePoint(world.gate,-900,0,-1500),yaw:0});
    const event=launchFrontierEncounter(world,pilot,type,()=>.5),ship=world.raiders.find(row=>row.id===event.freighterId);
    ship.invulnerable=true;// the raiders' guns are tested above
    for(const row of world.pilots.values())row.docked=true;// nobody helps: the run for the gate is all it has
    let parked=0,worst=0;
    for(let n=0;n<10*240 && ship.withdrawal!=='escaped';n++){
      tick(world,1/10);
      parked=ship.withdrawal!=='transit' && inThroat(world,ship)?parked+1/10:0;worst=Math.max(worst,parked);
    }
    assert.equal(ship.withdrawal,'escaped',system+': it left through the gate');
    assert.ok(worst<15,system+': it sat in the gate throat for '+worst.toFixed(1)+' s');
    if(type==='distress'){
      assert.notEqual(event.rescue.stage,'lost',system+': reaching the gate is not a loss');
      assert.ok(event.attackerIds.every(id=>{const raider=world.raiders.find(row=>row.id===id);return !raider || raider.withdrawal;}),system+': the raiders broke off');
    }
  }
});

// The scripted bot is a modest pilot: over 24 seeded variants (8 encounter rolls x 3 start offsets) it wins about one in eight, on main and with
// the +25 % launcher magazines alike (3 of 24 each), so a single seed is a knife edge. The test asks that a rescue is possible and pays once:
// at least one of these variants must end safe, and that run is then claimed twice. With the slower attack runs (throttle.attackRun .7, owner
// 2026-12-05) the attackers stay on the freighter instead of overshooting, it falls in 80-100 s, and the bot wins only the last three variants.
test('a pilot who engages the real attackers can rescue the freighter and claim once',()=>{
  let rescued;
  for(const [roll,dz] of [[.21,0],[.21,-150],[.5,0],[.12,150],[.95,0],[.65,150],[.05,0],[.05,150],[.9,-150]]){
    const world=createWorld('riftwatch');addPilot(world,'one','Lead');
    const pilot=world.pilots.get('one');// The start is in the gate's own frame (8.5 km off its axis, 2.9 km inside, facing it), on the side of the axis away from the planet.
    Object.assign(pilot,{...gatePoint(world.gate,-8500,150,-2860+dz),yaw:gateYaw(world.gate,0)});
    const event=launchFrontierEncounter(world,pilot,'distress',()=>roll),bot=createBot({tracking:false});
    // The bot uses the ordinary control axes and weapons from its initial pose;
    // neither it nor this test writes ship positions, headings, or health during combat.
    for(let n=0;n<30*240 && event.rescue.stage==='under-fire';n++){
      const hostiles=world.raiders.filter(s=>event.attackerIds.includes(s.id) && !s.disabled && !s.withdrawal);
      setInput(world,pilot.id,{seq:n+1,...bot.step(pilot,{hostiles})});
      tick(world,1/30);
    }
    if(event.rescue.stage==='safe'){rescued={world,pilot,event,freighter:world.raiders.find(s=>s.id===event.freighterId)};break;}
  }
  assert.ok(rescued,'the bot rescues the freighter in at least one of the seeded variants');
  const {world,pilot,event,freighter}=rescued,credits=pilot.account.credits;
  assert.equal(event.rescue.stage,'safe');assert.ok(freighter.hull>0);
  assert.equal(distressView(world,pilot).canClaim,true);
  const claim={kind:'traffic',id:event.freighterId,eventId:event.id,action:'rescue-claim'};
  distressHail(world,pilot,claim);distressHail(world,pilot,claim);
  assert.equal(pilot.account.credits,credits+120);assert.equal(pilot.account.freightRescues,1);
});
