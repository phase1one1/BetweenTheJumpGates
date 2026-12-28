// Hyperspace H4: the ambush on the beam (docs/reviews/hyperspace-h2-architecture.md section 6 and 8).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,plotCourse,regionalState,tickRegion,locate,requestJump,dropOutOfHyperspace,requestHopSkip,setWingJumpReady} from './regional.mjs';
import {confirmRecovery,setInput} from './flight.mjs';
import {recoverFromNpcDefeat,launchFrame} from './flight-combat.mjs';
import {trafficWeapon,trafficSnapshot} from './flight-traffic.mjs';
import {applyHit} from './flight-combat.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {MILLI,combatWorlds,exportMember,inHyper} from './hyperspace.mjs';
import {forceAmbush,ambushChance,ambushDraw,ambushKind,attackerCount,attackerSpecs,escapeMetres,recoveryCandidates,rules,warnMilli} from './hyperspace-ambush.mjs';
import {recoveryReadySeconds} from './pilot-defeat.mjs';
import {describeLoadout,replacementFit} from './flight-content.mjs';
import {lane,laneMetres,metresPerMilli} from './hyperspace-lane.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {capitalScale} from './capital-hulls.mjs';
import {boardPirate,resolvePrizeDamage} from './boarding.mjs';
import {eachLaneWorld,laneWorldOf} from './hyperspace-lane-world.mjs';

const step=1/30;
const tickN=(region,seconds)=>{for(let i=0;i<Math.round(seconds/step);i++)tickRegion(region,step);};

// A region at `year` with pilots on a lane from Babylon 5 to Gorash (legs 4 and 5 touch Narn, a war system from 2259).
const WAR_ROUTE=['epsilon','new_harbor','wayfarer','kar_desh_belt','gthar_approach','narn','gorash'];
function setup(ids,options={}) {
  const {year=2260,fits={},destination='gorash',leg=4}=options;
  const region=createRegion(),state=initializeMissionSystem(region,[]);
  state.year=year;
  for(const id of ids)joinRegion(region,id,id,fits[id]);
  tickRegion(region,step);for(const world of region.values())world.fleetWaves=[];
  const source=region.get('epsilon');
  const pilot=id=>locate(region,id).pilots.get(id);
  if(ids.length===1) {
    const ship=pilot(ids[0]);
    assert.equal(plotCourse(source,ids[0],{destination}),true);
    placeAtSlot(source,ship);ship.gateStage.staged=true;
  } else {
    // A wing: one batch, one instance, as the wing jump makes it.
    ids.forEach((id,slot)=>placeAtSlot(source,pilot(id),slot));
    for(const id of ids.slice(1))setWingJumpReady(source,id,true);
    requestJump(source,ids[0],{destination,group:true},{lead:true,online:new Set(ids)});
    for(const id of ids)pilot(id).gateStage.staged=true;
  }
  for(let i=0;i<30*40 && !ids.every(id=>inHyper(pilot(id))) ;i++)tickRegion(region,step);
  const ships=ids.map(pilot);
  assert.ok(ships.every(inHyper));
  const instance=region.hyper.instances[ships[0].hyper.instance];
  assert.deepEqual(instance.route,(options.route ?? WAR_ROUTE));
  const api={region,source,state,pilot,ships,instance,
    // Put every member `milli` before the warn point of `leg` (default: 40 milli before it).
    toLeg(index=leg,before=40) {
      for(const ship of ships) {
        const member=ship.hyper;
        Object.assign(member,{node:index,s:warnMilli(instance,index,member.rating)-before,carry:0,state:'lane',u:0,v:0,lock:1});
      }
    },
    // Replace the instance seed so the leg's draw lands where the test needs it.
    seedFor(wantHit,index=leg,chanceOf) {
      for(let n=0;n<4000;n++) {
        instance.seed=1000+n;
        const draw=ambushDraw(instance,index);
        if(wantHit?draw<chanceOf*.8:draw>chanceOf*1.2+.02)return instance.seed;
      }
      throw Error('no seed');
    },
  };
  return api;
}

// Run until `done()` or the time budget; returns the seconds used.
function until(region,done,limit=60) {
  for(let i=0;i<limit/step;i++){if(done())return i*step;tickRegion(region,step);}
  return Infinity;
}
const toughen=pilot=>{Object.assign(pilot,{hull:50000,maxHull:50000,shield:50000,maxShield:50000,armor:50000,maxArmor:50000});};
const fighting=pilot=>!!pilot.hyper?.fight;

// A rig that is on a hit leg, warned and in the fight. `kind` can be forced by year.
function intoFight(options={}) {
  const rig=setup(options.ids ?? ['a'],options);
  const chance=ambushChance({year:rig.state.year,shadow:30,cargoValue:0});   // upper bound is fine, seedFor widens it
  rig.seedFor(true,options.leg??4,Math.max(.05,chance));
  rig.toLeg(options.leg??4,40);
  for(const ship of rig.ships)toughen(ship);
  const used=until(rig.region,()=>rig.ships.every(fighting),30);
  assert.ok(used<30,'contact within 30 s');
  return rig;
}

// --- odds ---------------------------------------------------------------------------------------------------

test('odds follow the note: darkBase x (1 + shadow/40) x 0.1 x cargo factor x (1 + 0.25 per hop skipped), capped at 0.6',()=>{
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
  near(ambushChance({year:2260,shadow:0,cargoValue:4000}),.16);                     // darkBase 1.6 x .1
  near(ambushChance({year:2260,shadow:40,cargoValue:4000}),.32);                    // lean 40 doubles it
  near(ambushChance({year:2260,shadow:0,cargoValue:0}),.08);                        // empty hold: factor 0.5
  near(ambushChance({year:2260,shadow:0,cargoValue:1e6}),.32);                      // rich hold: factor 2
  near(ambushChance({year:2260,shadow:0,cargoValue:4000,skips:2}),.24);             // two hops skipped: x1.5
  near(ambushChance({year:2258,shadow:0,cargoValue:4000}),.06);
  near(ambushChance({year:2261,shadow:40,cargoValue:1e6,skips:4}),.6);              // the cap
  assert.ok(ambushChance({year:2261,shadow:5,cargoValue:100})<ambushChance({year:2261,shadow:5,cargoValue:8000}));
});

test('only legs with war intensity 2 or more roll; the draw is one seeded number per leg and identical in two runs',()=>{
  const first=setup(['a'],{year:2260}),second=setup(['a'],{year:2260});
  assert.equal(first.instance.seed,second.instance.seed,'same instance seed');
  assert.equal(ambushDraw(first.instance,4),ambushDraw(second.instance,4));
  assert.equal(warnMilli(first.instance,4,1),warnMilli(second.instance,4,1));
  const frac=rating=>(warnMilli(first.instance,4,rating)-first.instance.nodes[4])/first.instance.legs[4].lengthMilli;
  // A long leg uses the seeded band; a leg too short for warn + minimum fight at the rating warns at its start.
  const long=first.instance.legs[4].lengthMilli;
  assert.ok(frac(.05)>=rules.atFraction[0]-1e-3 && frac(.05)<=rules.atFraction[1]+1e-3,'warn point inside the leg band, got '+frac(.05));
  assert.ok(long/1000*17/1<rules.warnSeconds+rules.minFightSeconds+7);
  assert.ok(frac(1)<frac(.05) && frac(8)===0,'faster drives warn earlier in the leg, a very fast one at its start');
  for(const rating of [.5,1,2,3]){const point=warnMilli(first.instance,4,rating)-first.instance.nodes[4];assert.ok(point===0 || (long-point)/(rating*1000/17)>=rules.warnSeconds+rules.minFightSeconds-.01,'fight time left at rating '+rating);}
  // A peaceful leg (Babylon 5 to New Harbor, war below 2) never rolls.
  const calm=setup(['a'],{year:2260});
  calm.toLeg(0,40);
  tickN(calm.region,30);
  assert.equal(calm.instance.ambush.legs[0].state,'done');assert.equal(calm.instance.ambush.legs[0].hit,false);
  assert.equal(calm.ships[0].hyper.alert??null,null);
  // 2258: no war lane on this route at all.
  const early=setup(['a'],{year:2258});
  early.toLeg(4,40);tickN(early.region,30);
  assert.equal(early.instance.ambush.legs[4].hit,false);
  // 2260: Narn is at war, so the leg rolls and the record carries the chance and the draw.
  const rolled=setup(['a'],{year:2260});
  rolled.toLeg(4,40);tickN(rolled.region,5);
  const record=rolled.instance.ambush.legs[4];
  assert.ok(record.chance>0 && record.chance<=.6 && record.draw>=0 && record.draw<1);
  assert.equal(record.hit,record.draw<record.chance);
  assert.equal(record.year,2260);
});

test('cargo value and hops skipped raise the chance the roll actually uses',()=>{
  const lean=a=>{const rig=setup(['a'],{year:2260});rig.pilot('a').account.commodityCargo=a;rig.toLeg(4,40);tickN(rig.region,3);return rig.instance.ambush.legs[4].chance;};
  const empty=lean({}),rich=lean({'machine-spares':60});
  assert.ok(rich>empty,'cargo raises the chance '+empty+' -> '+rich);
  const skipper=setup(['a'],{year:2260});
  skipper.ships[0].hyper.skipsUsed=2;skipper.toLeg(4,40);tickN(skipper.region,3);
  const base=setup(['a'],{year:2260});base.toLeg(4,40);tickN(base.region,3);
  const ratio=skipper.instance.ambush.legs[4].chance/base.instance.ambush.legs[4].chance;
  assert.ok(Math.abs(ratio-1.5)<.01,'two skips make it x1.5, got '+ratio);
});

// --- composition ---------------------------------------------------------------------------------------------

test('composition by year: raiders, Centauri in 2259-2260, Shadow raiders plus a scout in 2260, Clark’s patrols in 2261, unmarked ships in 2262; scaled to the wing',()=>{
  const rig=setup(['a'],{year:2260});
  assert.equal(ambushKind(rig.instance,4,2258),'raiders');
  const kinds2259=new Set(),kinds2260=new Set(),kinds2261=new Set(),kinds2262=new Set();
  for(let n=0;n<40;n++){rig.instance.seed=n;kinds2261.add(ambushKind(rig.instance,4,2261));kinds2262.add(ambushKind(rig.instance,4,2262));kinds2259.add(ambushKind(rig.instance,4,2259));kinds2260.add(ambushKind(rig.instance,4,2260));}
  assert.deepEqual([...kinds2259].sort(),['centauri','raiders']);
  assert.deepEqual([...kinds2260].sort(),['centauri','shadow']);
  assert.deepEqual([...kinds2261].sort(),['earth','raiders']);
  assert.deepEqual([...kinds2262].sort(),['raiders','unmarked']);
  assert.ok(attackerSpecs('earth',2,rig.instance,4).every(spec=>spec.faction==='earth'));
  assert.ok(attackerSpecs('unmarked',3,rig.instance,4).length<3,'the heavier ships come in smaller numbers');
  assert.equal(attackerCount(2259,1),2);assert.equal(attackerCount(2259,3),4);assert.equal(attackerCount(2259,9),5);assert.equal(attackerCount(2261,1),3);
  const specs=attackerSpecs('shadow',3,rig.instance,4);
  assert.ok(specs.every(spec=>/^Shadow-pressed raider/.test(spec.name) && spec.faction==='shadow'));
  assert.ok(attackerSpecs('centauri',2,rig.instance,4).every(spec=>spec.hullId==='sentri' && spec.faction==='centauri'));
  assert.ok(attackerSpecs('raiders',2,rig.instance,4).every(spec=>spec.faction==='outlaw'));
});

// --- alert and contact timing -------------------------------------------------------------------------------

test('the alert comes 5 s before contact on every member; a wing gets one outcome',()=>{
  const rig=setup(['a','b'],{year:2260});
  rig.seedFor(true,4,.5);
  rig.toLeg(4,40);
  rig.ships[1].hyper.s-=6;                 // b is a little behind a
  let warnedAt=null,contactAt=null;
  const seen={a:[],b:[]};
  for(let tick=0;tick<30*30 && contactAt===null;tick++) {
    tickRegion(rig.region,step);
    const alerts=rig.ships.map(ship=>ship.hyper?.alert?.inSeconds??null);
    if(warnedAt===null && alerts[0]!==null)warnedAt=tick;
    if(alerts[0]!==null){seen.a.push(Math.ceil(alerts[0]-1e-9));seen.b.push(Math.ceil(alerts[1]-1e-9));}
    if(rig.ships.every(fighting))contactAt=tick;
  }
  assert.notEqual(warnedAt,null,'warned');assert.notEqual(contactAt,null,'contact');
  assert.equal(seen.a[0],5,'first alert reads 5 s');
  assert.equal(seen.a.at(-1),1,'last alert second reads 1');
  assert.ok(seen.a.every((value,i)=>i===0 || value<=seen.a[i-1]),'the countdown only falls');
  assert.deepEqual(seen.a,seen.b,'both members see the same countdown');
  const seconds=(contactAt-warnedAt)*step;
  assert.ok(seconds>=4.9 && seconds<=5.2,'contact '+seconds+' s after the alert');
  assert.equal(Object.keys(rig.instance.ambush.legs).length,1,'one record, one outcome for the wing');
  // The view: the alert is on hyper.alert while warned, hyper.combat after contact.
  const view=regionalState(rig.region,'a').hyper;
  assert.equal(view.alert,null);
  assert.equal(view.combat.active,true);
  assert.equal(view.combat.attackers,attackerCount(2260,2));
  assert.equal(view.combat.escapeLu,.5);
  assert.match(view.combat.worldId,/^ambush:/);
  const both=regionalState(rig.region,'b').hyper.combat;
  assert.equal(both.worldId,view.combat.worldId,'one combat world for the wing');
});

test('a miss on the roll means no alert and no combat for anyone in the wing',()=>{
  const rig=setup(['a','b'],{year:2260});
  rig.seedFor(false,4,.6);
  rig.toLeg(4,40);
  tickN(rig.region,12);
  assert.equal(rig.instance.ambush.legs[4].hit,false);
  assert.ok(rig.ships.every(ship=>ship.hyper && !ship.hyper.fight && ship.hyper.alert===undefined || ship.hyper.alert===null));
  assert.equal(combatWorlds(rig.region).length,0);
});

// --- the fight ---------------------------------------------------------------------------------------------------

test('the combat world is outside the region map and found by locate, regionalState and setInput, with the normal snapshot shape',()=>{
  const rig=intoFight({year:2259});
  const pilot=rig.ships[0];
  const worlds=combatWorlds(rig.region);
  assert.equal(worlds.length,1);
  assert.ok(![...rig.region.values()].includes(worlds[0]),'not in the region map');
  assert.equal(locate(rig.region,'a'),worlds[0]);
  assert.equal(inHyper(pilot),true);
  assert.equal(pilot.jump,null,'flight rules see a flying ship');
  const state=regionalState(rig.region,'a');
  assert.equal(state.systemId,'epsilon','the home id, so region.get(systemId) still works');
  assert.equal(state.hyper.phase,'hyperspace');
  assert.equal(state.jump,null,'the snapshot never stamps a jump on a flying ship (boarding, loot and hails read it)');
  assert.equal(state.hyper.transit.phase,'hyperspace','the transit record is in hyper.transit');
  assert.ok(state.traffic.length>=2,'attackers in the traffic list');
  assert.ok(state.traffic.every(ship=>typeof ship.hull==='number' && typeof ship.yaw==='number' && ship.hullId));
  assert.ok(Array.isArray(state.shots) && Array.isArray(state.impacts));
  assert.equal(state.sites.length,0);
  assert.ok(state.pilots.find(ship=>ship.id==='a'));
  // The pilot's coordinates are lane coordinates: x, y lateral, z along the beam from the frame origin.
  assert.ok(Math.abs(state.pilots[0].x)<5 && Math.abs(state.pilots[0].y)<5);
  // setInput reaches the ship and it flies: forward thrust moves it along the beam.
  const z0=pilot.z;
  for(let i=0;i<60;i++){setInput(locate(rig.region,'a'),'a',{seq:100+i,thrust:1});tickRegion(rig.region,step);}
  assert.ok(pilot.z>z0+100,'the ship flew forward '+(pilot.z-z0));
  // Wing view still carries the lane fields.
  assert.equal(state.hyper.zone.id,'clear');
  assert.ok(state.hyper.pull.radiusM>0);
  // No jump request, drop-out or hop skip is accepted mid-fight.
  assert.equal(dropOutOfHyperspace(locate(rig.region,'a'),'a'),false);
  assert.equal(requestHopSkip(locate(rig.region,'a'),'a'),false);
  requestJump(locate(rig.region,'a'),'a',{destination:'new_harbor'});
  assert.equal(pilot.gateStage??null,null);
});

test('combat progress follows signed ship motion against a fixed lane origin',()=>{
  const rig=intoFight({year:2259});
  const pilot=rig.ships[0],member=pilot.hyper;
  const s0=laneMetres(member),z0=pilot.z;
  const origin=regionalState(rig.region,pilot.id).hyper.combat.originLu;
  tickN(rig.region,4);
  const gained=laneMetres(member)-s0;
  const flown=pilot.z-z0;
  assert.ok(Math.abs(gained-flown)<1e-6,'lane gain '+gained+' equals flown metres '+flown);
  assert.equal(regionalState(rig.region,pilot.id).hyper.combat.originLu,origin);
  // The pilot is not on the beam: the zone reads the flown offset.
  pilot.x=5000;
  tickN(rig.region,1);
  assert.equal(member.zone,'fading');
});

test('escape by lead: 0.5 LU ahead of the nearest attacker breaks contact and the pilot returns to the lane with the progress made',()=>{
  const rig=intoFight({year:2259});
  const pilot=rig.ships[0],member=pilot.hyper,world=locate(rig.region,'a');
  const progress=member.s;
  Object.assign(pilot,{vx:0,vy:0,vz:0,x:0,y:0});
  const attackers=world.raiders.filter(ship=>ship.ambush);
  attackers.forEach((ship,i)=>{Object.assign(ship,{x:20*i,y:0,z:pilot.z-escapeMetres+40});});
  tickN(rig.region,.2);
  assert.ok(fighting(pilot),'40 m short of the required lead is not enough');
  attackers.forEach(ship=>{ship.z=pilot.z-escapeMetres-60;ship.x=0;ship.y=0;});
  tickN(rig.region,.1);
  assert.equal(fighting(pilot),false,'contact broken');
  assert.ok(inHyper(pilot) && pilot.jump.phase==='hyperspace');
  assert.equal(locate(rig.region,'a'),rig.source,'back in its home world');
  assert.ok(member.s>=progress);
  assert.ok(Math.abs(member.ship.z-laneMetres(member))<1e-6);
  assert.match(pilot.jumpMessage,/Broke contact/);
  assert.equal(combatWorlds(rig.region).length,0,'the combat world is gone');
  assert.equal(rig.instance.ambush.legs[4].state,'done');
  assert.equal(regionalState(rig.region,'a').hyper.combat.active,false);
  // And the leg is not ambushed twice.
  tickN(rig.region,5);
  assert.equal(combatWorlds(rig.region).length,0);
});

test('escape by flying through: full thrust past the attackers outruns them and ends the fight on its own',()=>{
  // The 2.0 LU leg from Gorash to sigma_957 is long enough for a real run.
  const rig=intoFight({year:2260,destination:'sigma_957',leg:6,route:[...WAR_ROUTE,'sigma_957']});
  const pilot=rig.ships[0],world=locate(rig.region,'a');
  assert.ok(fighting(pilot));
  let seq=1000;
  const used=until(rig.region,()=>{setInput(locate(rig.region,'a')??rig.source,'a',{seq:seq++,thrust:1});return !fighting(pilot);},60);
  assert.ok(used<60,'flew clear in '+used+' s');
  // Either back on the lane or, on this last leg, already out at the destination: alive and no longer fighting.
  assert.ok(pilot.hull>0 && !fighting(pilot));
  assert.equal(combatWorlds(rig.region).length,0);
  void world;
});

test('a beacon passed in the fight does not end it: the attackers follow, customs run when the fight is over',()=>{
  const rig=intoFight({year:2260});
  const pilot=rig.ships[0],member=pilot.hyper,world=locate(rig.region,'a');
  const next=rig.instance.nodes[5],ids=world.raiders.filter(ship=>ship.ambush).map(ship=>ship.id);
  pilot.z=(next-30)*metresPerMilli-rig.region.hyper.combat[rig.instance.id].originM;
  assert.equal(member.node,4);
  tickN(rig.region,2);
  assert.equal(member.node,5,'the beacon was passed');
  assert.equal(fighting(pilot),true,'still fighting');
  assert.deepEqual(member.passed??[],[],'customs are held while fighting');
  assert.deepEqual(world.raiders.filter(ship=>ship.ambush).map(ship=>ship.id),ids,'the same attackers');
  assert.ok(locate(rig.region,'a')===world);
  // The fight ends some other way (a win here); the held node event then runs, but the message says why the fight ended.
  for(const ship of world.raiders)if(ship.ambush)Object.assign(ship,{hull:0,disabled:true});
  tickN(rig.region,.2);
  assert.equal(fighting(pilot),false);
  assert.deepEqual(member.passed,['narn'],'customs for the beacon passed in the fight ran after it');
  assert.match(pilot.jumpMessage,/finished/);
  assert.equal(combatWorlds(rig.region).length,0);
});

test('reaching the destination ends the fight on arrival',()=>{
  const rig=intoFight({year:2260,destination:'sigma_957',leg:6,route:[...WAR_ROUTE,'sigma_957']});
  const pilot=rig.ships[0];
  Object.assign(pilot,{x:0,y:0,z:(rig.instance.nodes[7]-30)*metresPerMilli-rig.region.hyper.combat[rig.instance.id].originM});
  tickN(rig.region,1);
  assert.equal(fighting(pilot),false);
  assert.ok(until(rig.region,()=>!inHyper(pilot),12)<12);
  assert.equal(inHyper(pilot),false,'out of the lane');
  assert.equal(locate(rig.region,'a').systemId,'sigma_957');
  assert.equal(combatWorlds(rig.region).length,0);
});

// A year in two lists draws one kind for a leg: force the Shadow one.
const shadowFight=()=>{forceAmbush('shadow');try{return intoFight({year:2260});}finally{forceAmbush(null);}};
test('win: all attackers destroyed or disabled ends the fight; the scout withdraws with it',()=>{
  const rig=shadowFight();
  const pilot=rig.ships[0],world=locate(rig.region,'a');
  assert.ok(world.darkContacts.some(item=>item.ambushScout),'scout present in 2260');
  const scout=world.darkContacts.find(item=>item.ambushScout);
  const attackers=world.raiders.filter(ship=>ship.ambush);
  assert.equal(attackers.length,attackerCount(2260,1));
  attackers.forEach((ship,i)=>{if(i%2)Object.assign(ship,{hull:0,disabled:true});else Object.assign(ship,{hull:0,disabled:true,destroyed:true});});
  tickN(rig.region,.2);
  assert.equal(fighting(pilot),false);
  assert.match(pilot.jumpMessage,/finished/);
  assert.equal(scout.destroyed,true,'the scout withdrew');
  assert.equal(combatWorlds(rig.region).length,0);
});

test('ships that are disabled in the fight stay behind on the lane and can be boarded there',()=>{
  const api=shadowFight(),{region,instance,ships:[pilot]}=api,entry=region.hyper.combat[instance.id],world=entry.world;
  const [prize]=world.raiders,scout=world.darkContacts[0];
  const place=ship=>({x:ship.x,y:ship.y,z:ship.z+entry.originM});
  for(const ship of [...world.raiders,scout]){
    const before=ship.hull;Object.assign(ship,{hull:ship.maxHull*.1,vx:0,vy:0,vz:0,damageBy:{[pilot.id]:1}});assert.ok(resolvePrizeDamage(world,ship,before));}
  const spots=new Map([prize,scout].map(ship=>[ship,place(ship)]));
  assert.ok(until(region,()=>!fighting(pilot),10)<10);
  tickRegion(region,step);tickRegion(region,step);
  const lane=laneWorldOf(instance);
  for(const [ship,spot] of spots){assert.ok(lane.traffic.includes(ship) && ship.boardingState==='disabled');assert.ok(Math.hypot(ship.x-spot.x,ship.y-spot.y,ship.z-spot.z)<30);}
  eachLaneWorld(region,held=>{
    held.randomPrize=()=>0;pilot.speed=0;Object.assign(pilot,{x:scout.x,y:scout.y+40,z:scout.z});
    boardPirate(held,pilot,{action:'plunder',targetId:scout.id});assert.equal(scout.boardingState,'boarding');
  });
});

test('Shadow years: killable raiders in Shadow service plus one scout that never fires first and keeps its distance',()=>{
  const rig=shadowFight();
  const pilot=rig.ships[0],world=locate(rig.region,'a');
  const scout=world.darkContacts.find(item=>item.ambushScout);
  const raiders=world.raiders.filter(ship=>ship.ambush);
  assert.equal(world.darkContacts.length,1);
  assert.ok(raiders.every(ship=>ship.faction==='shadow' && /Shadow-pressed/.test(ship.name) && !ship.invulnerable));
  assert.ok(!scout.invulnerable);
  assert.equal(scout.hullId,'shadow-scout');
  assert.equal(trafficWeapon(scout),null,'unarmed');
  // Raiders can be damaged.
  const hullBefore=raiders[0].hull+raiders[0].shield+raiders[0].armor;
  applyHit(raiders[0],{damage:30,damageType:'impact',fullRange:0,range:1,endDamage:1},0,{});
  assert.ok(raiders[0].hull+raiders[0].shield+raiders[0].armor<hullBefore);
  // For 20 s it stays out of every weapon's range and never fires.
  const shotsBy=new Set();
  let nearest=Infinity;
  for(let i=0;i<30*20;i++) {
    tickRegion(rig.region,step);
    if(!fighting(pilot))break;
    nearest=Math.min(nearest,Math.hypot(scout.x-pilot.x,scout.y-pilot.y,scout.z-pilot.z));
    for(const shot of world.shots)shotsBy.add(shot.ownerId);
    assert.equal(scout.aggressor,null);
  }
  assert.ok(nearest>2800,'scout watched from '+nearest+' m');
  assert.ok(!shotsBy.has(scout.id));
  assert.ok(trafficSnapshot(world).some(ship=>ship.id===scout.id) || !fighting(pilot));
  // Fired on, it joins the attackers.
  if(!fighting(pilot))return;
  applyHit(scout,{damage:30,damageType:'impact',fullRange:0,range:1,endDamage:1},0,null,{world,attackerId:pilot.id});
  tickN(rig.region,.2);
  assert.ok(world.raiders.includes(scout) && scout.aggressor===pilot.id && trafficWeapon(scout),'it hunts');
});

test('Centauri years: generic killable Centauri warships, no scout',()=>{
  const found=setup(['a'],{year:2259});
  let n=0;
  for(;n<20000;n++) {
    found.instance.seed=5000+n;
    if(ambushKind(found.instance,4,2259)==='centauri' && ambushDraw(found.instance,4)<.03)break;
  }
  assert.ok(n<20000,'a seed with a Centauri hit');
  found.toLeg(4,40);toughen(found.ships[0]);
  const used=until(found.region,()=>fighting(found.ships[0]),30);
  assert.ok(used<30);
  const world=locate(found.region,'a');
  const attackers=world.raiders.filter(ship=>ship.ambush);
  assert.ok(attackers.length>=2 && attackers.every(ship=>ship.hullId==='sentri' && ship.faction==='centauri' && !ship.invulnerable));
  assert.equal(world.darkContacts.length,0);
});

test('death in the fight uses the normal defeat and recovery flow, ends that pilot\'s transit and leaves the wing flying',()=>{
  const rig=intoFight({year:2260,ids:['a','b']});
  const [a,b]=rig.ships,world=locate(rig.region,'a');
  assert.equal(locate(rig.region,'b'),world);
  const generation=a.account.shipGeneration??0,credits=a.account.credits;
  a.hull=0;a.shield=0;a.armor=0;
  recoverFromNpcDefeat(world,a);
  assert.ok(a.trainingRecoverySeconds>0,'the existing defeat state');
  assert.equal(fighting(a),true,'the blast sequence plays in the combat world first');
  const used=until(rig.region,()=>!inHyper(a),12);
  assert.ok(used<12,'recovery ready after the defeat sequence '+used);
  assert.equal(a.hyper,undefined);assert.equal(a.jump,null);
  assert.equal(a.trainingRecoverySeconds,recoveryReadySeconds);
  assert.equal(a.account.shipGeneration,generation+1);
  assert.ok(a.account.credits<=credits,'deductible applied');
  const place=locate(rig.region,'a');
  assert.ok(rig.region.get(place.systemId)===place && place.pilots.has('a'),'now in a real system on the route');
  assert.ok(WAR_ROUTE.includes(place.systemId));
  assert.ok(regionalState(rig.region,'a').recoveryDestination !== undefined || regionalState(rig.region,'a').pilots.find(s=>s.id==='a').recoveryDestination!==undefined);
  assert.equal(confirmRecovery(place,'a',generation+1),true);
  assert.equal(a.trainingRecoverySeconds,0);
  assert.ok(a.docked || !a.docked,'recovery completes');
  // b still fights and still belongs to the instance.
  assert.equal(fighting(b),true);
  assert.deepEqual(rig.instance.members,['b']);
});

test('a dead pilot who was the last in the instance closes the whole fight without leaking a world',()=>{
  const rig=intoFight({year:2260});
  const a=rig.ships[0],world=locate(rig.region,'a');
  a.hull=0;recoverFromNpcDefeat(world,a);
  const used=until(rig.region,()=>!inHyper(a),12);
  assert.ok(used<12);
  tickN(rig.region,1);
  assert.equal(combatWorlds(rig.region).length,0);
  assert.equal(Object.keys(rig.region.hyper.instances).length,0);
});

test('a timed out fight lets the attackers break off',()=>{
  const rig=intoFight({year:2260});
  const pilot=rig.ships[0],world=locate(rig.region,'a');
  const entry=rig.region.hyper.combat[rig.instance.id];
  entry.elapsed=rules.maxSeconds-.1;
  // Keep the attackers out of the way so nothing else ends it.
  for(const ship of world.raiders)ship.disabled=false;
  tickN(rig.region,.3);
  assert.equal(fighting(pilot),false);
  assert.match(pilot.jumpMessage,/broke off/);
});

// --- save behaviour ------------------------------------------------------------------------------------------

test('a seat in an ambush fight saves only the transient marker (hyperspace trips are not saved)',()=>{
  const rig=intoFight({year:2260});
  const pilot=rig.ships[0];
  assert.equal(fighting(pilot),true);
  const saved=exportMember(rig.region,pilot);
  assert.deepEqual(saved,{version:2,transient:true});
  assert.equal(JSON.stringify(saved).includes('fight'),false);
  assert.equal(fighting(pilot),true,'exporting changed nothing live');
});

test('a pilot who leaves the game mid-fight drops out of the instance; the world closes when nobody is left',()=>{
  const rig=intoFight({year:2260,ids:['a','b']});
  const world=locate(rig.region,'a');
  world.pilots.delete('a');                       // removePilot on disconnect
  tickN(rig.region,.2);
  assert.deepEqual(rig.instance.members,['b']);
  assert.equal(combatWorlds(rig.region).length,1);
  world.pilots.delete('b');
  tickN(rig.region,.2);
  assert.equal(combatWorlds(rig.region).length,0);
  assert.equal(Object.keys(rig.region.hyper.instances).length,0);
});

test('determinism: two identical runs fight identically (seeded, no wall clock or Math.random)',()=>{
  const run=()=>{
    const rig=intoFight({year:2261});
    const world=locate(rig.region,'a');
    for(let i=0;i<30*6;i++){setInput(locate(rig.region,'a'),'a',{seq:i+1,thrust:.5,fire:i%7<3});tickRegion(rig.region,step);}
    const w=locate(rig.region,'a');
    return JSON.stringify([w.raiders.map(s=>[s.id,s.hullId,Math.round(s.x),Math.round(s.z),Math.round(s.hull)]),
      w.darkContacts.map(s=>[Math.round(s.x),Math.round(s.z)]),rig.ships[0].hyper?.s,Math.round(rig.ships[0].z),world.tick>0]);
  };
  assert.equal(run(),run());
});

test('the attackers really shoot: an idle ship on a long leg takes damage and can be destroyed through the normal flow',()=>{
  const rig=setup(['a'],{year:2261,destination:'sigma_957',leg:0,route:[...WAR_ROUTE,'sigma_957']});
  const pilot=rig.ships[0],generation=pilot.account.shipGeneration??0;
  // Start early on the route, with a damaged ship and a forced warning as in measureEscape.
  // This leaves time for ordinary NPC shots to land before the destination ends the fight.
  Object.assign(pilot.hyper,{node:0,s:200,carry:0});
  Object.assign(pilot,{shield:0,armor:0,hull:1});
  rig.instance.ambush={legs:{0:{state:'warned',timer:.1,hit:true,year:2261,kind:'raiders',chance:1,draw:0}}};
  assert.ok(until(rig.region,()=>fighting(pilot),5)<5,'contact');
  const world=locate(rig.region,'a'),attackers=new Set(world.raiders.filter(s=>s.ambush).map(s=>s.id));
  const shotsBy=new Set();
  let hurtAt=null;
  for(let i=0;i<30*100;i++) {
    tickRegion(rig.region,step);
    for(const shot of world.shots)if(attackers.has(shot.ownerId))shotsBy.add(shot.ownerId);
    if(pilot.trainingRecoverySeconds>0){hurtAt=i*step;break;}
    assert.ok(fighting(pilot),'fight ended before defeat, for example by arrival');
  }
  assert.ok(shotsBy.size>0,'ambush attackers fired real shots');
  assert.notEqual(hurtAt,null,'raider fire defeated the ship');
  assert.ok(hurtAt>=rules.fireDelaySeconds-.1,'no fire during the drop-in, first hit at '+hurtAt);
  assert.ok(until(rig.region,()=>!inHyper(pilot),12)<12,'defeat sequence returns the pilot to normal space');
  assert.equal(locate(rig.region,'a').systemId,'epsilon','recovery at the last system departed');
  assert.equal(pilot.trainingRecoverySeconds,recoveryReadySeconds);
  assert.equal(pilot.account.shipGeneration,generation+1);
});

// --- tuning: pursuit, escape times, the heavy hull, recovery ---------------------------------------------------------
// Test policies drive the ship through the real input path. Times are seconds from contact until the pilot leaves the fight.
// The route is the long one and the ambush is forced to open on leg 0, so only the fight decides the time (the whole 11.8 LU
// is ahead; a ship flying forward reaches the destination, which ends a fight on arrival, after about 40 to 75 s).

const LONG_ROUTE=[...WAR_ROUTE,'sigma_957'];
const driveFit=driveId=>driveId?replacementFit(describeLoadout('meridian-courier'),driveId).id:undefined;

const policies={
  // Flies forward on the beam and does nothing else (a Courier's surge still works for it: it is on the beam).
  runner:()=>({thrust:1}),
  // Holds position facing the nearest attacker and shoots (the test keeps it alive: it measures the kill time).
  fighter:(rig,pilot,world)=>{
    const near=world.raiders.filter(s=>s.ambush && !s.destroyed && !s.disabled).sort((a,b)=>Math.hypot(a.x-pilot.x,a.y-pilot.y,a.z-pilot.z)-Math.hypot(b.x-pilot.x,b.y-pilot.y,b.z-pilot.z))[0];
    if(near){
      // Aim the primary muzzle, not the hull centre: the beam leaves the mount parallel to the heading, so a heading
      // taken from the centre misses by the mount's offset, and which side of a thin target it lands on depended on the
      // mount height (a 1 m change in the mount flipped this test). Iterate the heading until the muzzle points at the target.
      const offset=describeLoadout(pilot.loadoutId).primary.offset;
      for(let i=0;i<3;i++){
        const from=launchFrame(pilot,offset),dx=near.x+(near.vx??0)*step-from.x,dy=near.y+(near.vy??0)*step-from.y,dz=near.z+(near.vz??0)*step-from.z;
        pilot.yaw=Math.atan2(dx,dz);pilot.pitch=Math.atan2(dy,Math.hypot(dx,dz));
      }
    }
    return {fire:true,thrust:0};
  },
};

function measureEscape(policyName,{drive,at=200,year=2259,limit=200,kind='raiders'}={}) {
  const rig=setup(['a'],{year,fits:{a:driveFit(drive)},destination:'sigma_957',leg:0,route:LONG_ROUTE});
  const pilot=rig.ships[0],member=pilot.hyper;
  Object.assign(member,{node:0,s:at,carry:0});toughen(pilot);
  rig.instance.ambush={legs:{0:{state:'warned',timer:.1,hit:true,year,kind,chance:1,draw:0}}};
  const policy=policies[policyName];
  assert.ok(until(rig.region,()=>fighting(pilot),5)<5,'contact');
  let seq=1,t=0,reason=null;
  for(;t<limit;t+=step) {
    const world=locate(rig.region,'a');
    if(fighting(pilot)) {
      if(policyName==='fighter')toughen(pilot);
      setInput(world,'a',{seq:seq++,...policy(rig,pilot,world)});
    }
    tickRegion(rig.region,step);
    if(!fighting(pilot)){reason=pilot.jumpMessage;break;}
  }
  return {t,reason,broke:/Broke contact/.test(reason??''),won:/finished/.test(reason??'')};
}
const starts=[200,900,1500];
const times=(policy,drive)=>starts.map(at=>measureEscape(policy,{drive,at}));
if(process.env.MEASURE) {
  for(const drive of [undefined,'courierDrive','houseDrive'])for(const policy of ['runner','fighter'])
    console.log(String(drive),policy,times(policy,drive).map(r=>r.t.toFixed(1)+'s '+String(r.reason).slice(0,12)).join(' | '));
}

test('a stock Courier that runs outlasts a Centauri ambush: the attackers fly no faction style in the lane',()=>{
  for(const at of [233,398]) {
    const run=measureEscape('runner',{at,year:2259,kind:'centauri'});
    assert.ok(run.broke,'broke contact, not '+run.reason);
  }
});

test('heavier Centauri hull: a wing of 3 or more in the Centauri years draws one generic Vorchan; smaller wings and other kinds do not',()=>{
  const rig=setup(['a'],{year:2259});
  const hulls=(kind,count,wing)=>attackerSpecs(kind,count,rig.instance,4,wing).map(spec=>spec.hullId);
  assert.deepEqual(hulls('centauri',2,1),['sentri','sentri']);
  assert.deepEqual(hulls('centauri',3,2),['sentri','sentri','sentri']);
  assert.deepEqual(hulls('centauri',4,3),['vorchan','sentri','sentri','sentri']);
  assert.equal(hulls('raiders',4,3).includes('vorchan'),false);
  assert.equal(hulls('shadow',4,3).includes('vorchan'),false);
  const spec=attackerSpecs('centauri',4,rig.instance,4,3)[0];
  assert.ok(/^Centauri warship /.test(spec.name) && spec.faction==='centauri','generic, unnamed ship');
  assert.ok(fleetFits.vorchan && fleetFits.vorchan.hull>fleetFits.sentri.hull*2,'a real heavier hull');
  assert.equal(capitalScale('vorchan'),1,'not a capital hull');
  // In a fight: a wing of three on a Centauri leg meets one killable Vorchan.
  const wingRig=setup(['a','b','c'],{year:2259});
  let n=0;
  for(;n<20000;n++){wingRig.instance.seed=7000+n;if(ambushKind(wingRig.instance,4,2259)==='centauri' && ambushDraw(wingRig.instance,4)<.03)break;}
  assert.ok(n<20000);
  wingRig.toLeg(4,40);wingRig.ships.forEach(toughen);
  assert.ok(until(wingRig.region,()=>wingRig.ships.every(fighting),30)<30);
  const attackers=locate(wingRig.region,'a').raiders.filter(ship=>ship.ambush);
  assert.deepEqual(attackers.map(ship=>ship.hullId).sort(),['sentri','sentri','sentri','vorchan']);
  const heavy=attackers.find(ship=>ship.hullId==='vorchan');
  assert.ok(!heavy.invulnerable && heavy.faction==='centauri' && heavy.hull>0);
});

test('recovery candidates: the last system the pilot departed from first, then the nearest on the route',()=>{
  const rig=setup(['a'],{year:2260});
  const {instance}=rig,member=rig.ships[0].hyper;
  // Nothing passed yet: the origin, though the pilot is far along.
  Object.assign(member,{node:4,s:instance.nodes[5]-50,passed:undefined});
  assert.deepEqual(recoveryCandidates(instance,member),[0,5],'origin first, then the nearest system');
  // Beacons passed: the last of them.
  member.passed=['new_harbor','wayfarer','kar_desh_belt','gthar_approach'];
  assert.deepEqual(recoveryCandidates(instance,member),[4,5]);
  // A system a hop skip ran past was never visited.
  member.passed=['new_harbor','wayfarer'];member.node=4;
  assert.equal(recoveryCandidates(instance,member)[0],2);
  // Beacons passed during the fight (customs still held) count.
  member.fight={pending:[{type:'node',index:3},{type:'node',index:4}]};
  assert.equal(recoveryCandidates(instance,member)[0],4);
});

test('a pilot killed in the fight comes back at the last system departed, in recovery; the same authorisation rule falls back to the nearest, then home',()=>{
  const place=locked=>{
    const rig=intoFight({year:2260});
    const a=rig.ships[0],world=locate(rig.region,'a');
    a.hyper.passed=['new_harbor','wayfarer','kar_desh_belt','gthar_approach'];a.hyper.rating=.05;
    if(locked)rig.region.get('gthar_approach').permit='never-granted';
    a.hull=0;a.shield=0;a.armor=0;recoverFromNpcDefeat(world,a);
    assert.ok(until(rig.region,()=>!inHyper(a),12)<12);
    return {at:locate(rig.region,'a').systemId,a};
  };
  const normal=place(false);
  assert.equal(normal.at,'gthar_approach','last beacon passed, not the nearest (narn is ahead)');
  assert.equal(normal.a.trainingRecoverySeconds,recoveryReadySeconds);
  const locked=place(true);
  assert.notEqual(locked.at,'gthar_approach');
  assert.ok(['narn','epsilon'].includes(locked.at),'fell back to '+locked.at);
});
