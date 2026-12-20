import test from 'node:test';
import assert from 'node:assert/strict';
import {cancelCourse,createRegion,joinRegion,locate,requestJump,plotCourse,tickRegion,regionalState} from './regional.mjs';
import {addPilot,createWorld,interactionPoint,removePilot,setInput,snapshot,tick} from './flight.mjs';
import {flyUntilClear,placeAtSlot} from './gate-test-support.mjs';
import {otherShips} from './gate-avoidance.mjs';
import {forceAmbush} from './hyperspace-ambush.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {hiredContacts,hireThreat} from './hired-contacts.mjs';
import {trafficWeapon} from './flight-traffic.mjs';
import {trafficGroups} from './npc-weapon-groups.mjs';
import {describeLoadout,shipSales} from './flight-content.mjs';
import {strikeNpcResponse} from './combat-strike.mjs';
import {resolvePrizeDamage} from './boarding.mjs';
import {occupiedHold} from './cargo.mjs';
import {serviceOrder} from './port-services.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const step=1/30;
function hire(hullId,index){
  const sale=shipSales.find(row=>row.hullId===hullId);
  return {id:'h'+index,hullId,name:sale.name,loadoutId:sale.loadoutId,rate:45,remaining:3600,
    capacity:sale.cargoCrates,crates:1,commodityCargo:{}};
}
function setup(hulls=['kestrel','caravan']){
  const world=createWorld('sol');
  addPilot(world,'pilot','Captain');
  const pilot=world.pilots.get('pilot');
  pilot.account.hires=hulls.map(hire);
  tick(world,step);
  return {world,pilot,ships:hiredContacts(world)};
}
test('factory mounts, magazines and damage survive rejoin without saved traffic or duplicate ships',()=>{
  const {world,pilot,ships}=setup();
  const [fighter,hauler]=ships;
  assert.equal(trafficWeapon(fighter).id,describeLoadout(fighter.contract.loadoutId).primary.id);
  assert.ok(trafficGroups(hauler).some(g=>g.arc==='pd'));
  fighter.hull--;fighter.armor--;fighter.shield=0;fighter.shieldDelay=10;fighter.npcGroups[0].ammo--;
  tick(world,step);
  const saved=structuredClone(pilot.account.hires);
  removePilot(world,pilot.id);
  assert.deepEqual(hiredContacts(world),[]);
  assert.ok(!world.traffic.some(ship=>ship.hireId));
  tick(world,step);
  addPilot(world,pilot.id,'Captain');
  world.pilots.get(pilot.id).account.hires=saved;
  tick(world,step);
  const fresh=hiredContacts(world);
  assert.deepEqual(fresh.map(s=>s.id),ships.map(s=>s.id));
  assert.deepEqual([fresh[0].hull,fresh[0].armor,fresh[0].shield,fresh[0].npcGroups[0].ammo],
    [fighter.hull,fighter.armor,fighter.shield,fighter.npcGroups[0].ammo]);
  const rows=snapshot(world).traffic.filter(row=>row.hireOwnerId===pilot.id);
  assert.equal(rows.length,2);
  assert.ok(rows.every(row=>!row.contract&&!row.hireGroups));
});

test('a defensive hold still shoots a real attacking raider while the captain flies away',()=>{
  const {world,pilot,ships}=setup(['kestrel']);
  const [fighter]=ships;
  pilot.hireHold=true;
  pilot.x+=360;
  launchRaider(world,pilot,true);
  const threat=world.raiders.at(-1);
  const start={x:fighter.x,y:fighter.y,z:fighter.z};
  for(let i=0;i<120&&!threat.disabled;i++)tick(world,step);
  assert.ok(threat.damageBy?.[fighter.id]>0);
  assert.ok(!threat.damageBy?.[pilot.id]);
  assert.deepEqual({x:fighter.x,y:fighter.y,z:fighter.z},start);
  pilot.hireHold=false;
  tick(world,step);
  assert.ok(fighter.speed>0);
});

test('a lost hire drops only its own cargo, never a prize',()=>{
  const {world,pilot,ships}=setup();
  const [fighter,hauler]=ships;
  hauler.contract.commodityCargo={'machine-spares':4};
  const lost=occupiedHold(hauler.contract);
  hauler.hull=1;
  assert.equal(resolvePrizeDamage(world,hauler,hauler.maxHull),false);
  assert.ok(!hauler.boardable);
  const cargo=pilot.account.crates;
  hauler.hull=0;hauler.destroyed=true;
  tick(world,step);
  assert.deepEqual(pilot.account.hires,[fighter.contract]);
  assert.equal(pilot.account.crates,cargo);
  assert.ok(pilot.account.lawNotice.includes(lost+' cargo units lost'));
  assert.equal(hiredContacts(world).length,1);
});

test('a hired crew’s kill credits its captain once without awarding personal mission damage',()=>{
  const {world,pilot,ships}=setup();
  launchRaider(world,pilot,true);
  const target=world.raiders.at(-1);
  Object.assign(target,{shield:0,armor:0,hull:1});
  for(const ship of ships)strikeNpcResponse(world,ship.id,target,target,trafficWeapon(ship),40,target);
  assert.ok(target.destroyed);
  assert.equal(pilot.account.combatRecord.kills,1);
  assert.equal(target.finisherId,ships[0].id);
  assert.equal(target.damageBy[pilot.id],undefined);
});

test('a raider can damage the nearer hire without losing its pursuit order',()=>{
  const {world,pilot,ships}=setup(['caravan']);
  const [hauler]=ships;
  launchRaider(world,pilot,true);
  const ship=world.raiders.at(-1);
  Object.assign(ship,{x:hauler.x,y:hauler.y,z:hauler.z-160,yaw:0,pitch:0,responseDelay:0});
  for(let i=0;i<120&&!hauler.damageBy?.[ship.id];i++)tick(world,step);
  assert.ok(hauler.damageBy?.[ship.id]>0);
  assert.equal(ship.aggressor,pilot.id);
});

test('a fighter intercepts near its captain, returns at the leash and leaves a freighter in formation',()=>{
  const {world,pilot,ships}=setup();
  const [fighter,hauler]=ships;
  launchRaider(world,pilot,true);
  tick(world,step);
  assert.match(fighter.status,/Intercepting/);
  assert.equal(hauler.speed,0);
  fighter.x+=2400;
  tick(world,step);
  assert.match(fighter.status,/Flying with/);
});

test('orders, ownership and disconnects stay separate even for identical contract ids',()=>{
  const region=createRegion(),world=region.get('epsilon');
  region.missionOnline=new Set(['a','b']);
  for(const id of region.missionOnline){
    joinRegion(region,id,id);
    const pilot=world.pilots.get(id);
    pilot.account.hires=['kestrel','caravan','frazi','swift'].map(hire);
    pilot.hireHold=id==='a';
    if(id==='b')pilot.x+=1400;
  }
  tick(world,step);
  const ships=hiredContacts(world);
  assert.equal(new Set(ships.map(ship=>ship.id)).size,8);
  for(const ship of ships)assert.equal(ship.status==='Holding position',ship.hireOwnerId==='a');
  region.missionOnline.delete('a');
  tick(world,step);
  assert.equal(hiredContacts(world).length,4);
  region.missionOnline.add('a');
  tick(world,step);
  assert.equal(hiredContacts(world).length,8);
});

test('only a hostile actor from the captain’s own mission is eligible and a ceasefire stops an incoming hit',()=>{
  const region=createRegion(),world=region.get('epsilon');
  joinRegion(region,'a','Captain');
  const pilot=world.pilots.get('a');
  pilot.account.hires=[hire('kestrel',1)];
  tick(world,step);
  const [fighter]=hiredContacts(world);
  launchRaider(world,pilot,true);
  const target=Object.assign(world.raiders.at(-1),{missionEntity:true,missionHostile:true,missionRole:'target',missionRun:'run',missionGroup:'team'});
  const run={id:'run',stage:'active',members:[{id:'b'}]};
  region.missionGraph={runs:[run]};
  assert.equal(hireThreat(world,pilot,target),false);
  run.members.push({id:'a'});
  assert.equal(hireThreat(world,pilot,target),true);
  for(const patch of [{missionRole:'protect'},{missionRole:'avoid'},{missionHoldFire:true},{invulnerable:true},
    {missionAction:'Disable'},{missionAction:'Board'},{disabled:true},{withdrawal:'approach'},{missionCeased:true},{missionHostile:false}])
    assert.equal(hireThreat(world,pilot,{...target,...patch}),false);
  const health=target.shield;
  target.missionCeased=true;
  strikeNpcResponse(world,fighter.id,target,target,trafficWeapon(fighter),40,target);
  assert.equal(target.shield,health);
});

test('a cancelled gate recall restores hold and docking services the surviving wing',()=>{
  const region=createRegion(),world=region.get('epsilon');
  joinRegion(region,'a','Captain');
  const pilot=world.pilots.get('a');
  pilot.account.hires=[hire('kestrel',1)];
  pilot.hireHold=true;
  requestJump(world,pilot.id,{destination:'new_harbor'});
  tickRegion(region,step);
  const [ship]=hiredContacts(world);
  assert.equal(ship.status,'Regrouping at gate');
  assert.ok(cancelCourse(world,pilot.id));
  tickRegion(region,step);
  assert.equal(ship.status,'Holding position');
  ship.hull--;ship.armor--;ship.npcGroups[0].ammo=0;
  const center=interactionPoint(world.sites.find(site=>site.id==='station'));
  Object.assign(pilot,{x:center.x+1200,y:center.y,z:center.z,interactPending:true});
  tickRegion(region,step);
  assert.ok(pilot.docked);
  assert.equal(pilot.hireHold,false);
  assert.deepEqual(hiredContacts(world),[]);
  pilot.interactPending=true;
  tickRegion(region,step);
  tickRegion(region,step);
  const [relaunched]=hiredContacts(world);
  assert.equal(relaunched.hull,relaunched.maxHull);
  assert.equal(relaunched.armor,relaunched.maxArmor);
  assert.ok(relaunched.npcGroups[0].ammo>0);
});

test('the real customs approach suppresses attacks until the captain clears the stealth objective',()=>{
  const region=createRegion(),world=region.get('epsilon');
  joinRegion(region,'a','Captain');
  const pilot=world.pilots.get('a');
  pilot.account.hires=[hire('kestrel',1)];
  const definitionSnapshot=missionDefinitions.find(def=>def.nodes.home?.objective?.detectorGroup==='customs-cutter');
  assert.ok(definitionSnapshot);
  const run={id:'run',stage:'active',members:[{id:'a'}],node:'home',definitionSnapshot};
  region.missionGraph={runs:[run]};
  pilot.x=4200; // Outside the station's protected volume.
  launchRaider(world,pilot,true);
  tick(world,step);
  const [fighter]=hiredContacts(world);
  assert.equal(fighter.npcTarget,null);
  run.node='bar';
  tick(world,step);
  assert.equal(fighter.npcTarget,world.raiders[0].id);
});

test('a gate jump recalls a held crew, transfers condition once and restores engage on arrival',()=>{
  const region=createRegion(),world=region.get('epsilon');
  joinRegion(region,'a','Captain');
  const pilot=world.pilots.get('a');
  pilot.account.hires=[hire('kestrel',1)];
  pilot.hireHold=true;
  placeAtSlot(world,pilot);
  tickRegion(region,step);
  const [ship]=hiredContacts(world);
  ship.hull--;
  requestJump(world,pilot.id,{destination:'new_harbor'});
  assert.ok(flyUntilClear(region,pilot,{seconds:15}));
  tickRegion(region,step);
  const destination=locate(region,pilot.id);
  assert.equal(destination.systemId,'new_harbor');
  assert.equal(pilot.hireHold,false);
  assert.equal(hiredContacts(world).length,0);
  const arrived=hiredContacts(destination);
  assert.equal(arrived.length,1);
  assert.equal(arrived[0].id,ship.id);
  assert.equal(arrived[0].hull,ship.hull);
});

test('the gate autopilot flies from Babylon 5 with two recalled fighters in the same time as solo',()=>{
  const times=[];
  for(const crewCount of [0,2]){
    const region=createRegion(),home=region.get('epsilon'),id='captain';
    region.measureFocus=true;
    seedSimRandom(region,2);
    joinRegion(region,id,'Captain');
    const pilot=home.pilots.get(id),station=home.sites.find(site=>site.id==='station');
    Object.assign(pilot,{x:station.x,y:station.y,z:station.z,portId:station.id,docked:true});
    for(let i=0;i<crewCount;i++)serviceOrder(pilot,{action:'hireHull',id:i+1,hullId:'kestrel'},home);
    assert.equal(pilot.account.hires?.length??0,crewCount);
    setInput(home,id,{seq:1,interact:true,flightAssist:true});
    tickRegion(region,step);
    assert.equal(pilot.docked,false);
    assert.ok(plotCourse(home,id,{destination:'centauri_prime'}));
    tickRegion(region,step);
    assert.equal(hiredContacts(home).length,crewCount);
    let ticks=1;
    for(;ticks<20/step&&!pilot.jump;ticks++)tickRegion(region,step);
    assert.equal(pilot.jump?.phase,'charging');
    assert.equal(pilot.lastCollision,undefined);
    times.push(ticks*step);
  }
  assert.ok(Math.abs(times[0]-times[1])<1,`solo ${times[0]} s, with crew ${times[1]} s`);
});

test('gate avoidance still tracks another captain’s hires and a disabled own hire',()=>{
  const {world,pilot,ships}=setup();
  addPilot(world,'other','Other captain');
  world.pilots.get('other').account.hires=[hire('kestrel',1)];
  tick(world,step);
  const other=hiredContacts(world).find(ship=>ship.hireOwnerId==='other');
  assert.ok(other);
  const [flying,wreck]=ships;
  wreck.disabled=true;
  const obstacles=otherShips(world,pilot);
  assert.ok(obstacles.includes(other));
  assert.ok(obstacles.includes(wreck));
  assert.ok(!obstacles.includes(flying));
});

test('a multi-hop flight shows its ships on the lane and moves them into the ambush',()=>{
  forceAmbush('raiders');
  try{
    const region=createRegion(),home=region.get('epsilon');
    joinRegion(region,'a','Captain');
    const pilot=home.pilots.get('a');
    pilot.account.hires=[hire('caravan',1)];
    tickRegion(region,step);
    const [ship]=hiredContacts(home);
    assert.ok(plotCourse(home,pilot.id,{destination:'carthage_reach'}));
    placeAtSlot(home,pilot);pilot.gateStage.staged=true;
    for(let i=0;i<600&&!pilot.hyper;i++)tickRegion(region,step);
    tickRegion(region,step);
    assert.equal(hiredContacts(home).length,0);
    assert.ok(regionalState(region,pilot.id).traffic.some(row=>row.id===ship.id));
    for(let i=0;i<1800&&!pilot.hyper?.fight;i++)tickRegion(region,step);
    tickRegion(region,step);
    const fight=Object.values(region.hyper.combat)[0];
    assert.deepEqual(hiredContacts(fight.world).map(row=>row.id),[ship.id]);
  }finally{forceAmbush(null);}
});
