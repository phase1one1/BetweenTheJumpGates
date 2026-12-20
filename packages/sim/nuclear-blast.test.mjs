import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,snapshot} from './flight.mjs';
import {damageAtRange} from './combat-strike.mjs';
import {advanceShots,blastFraction,createDrone} from './flight-combat.mjs';
import {ammunition,damageTypes,describeLoadout,replacementFit,weapons} from './flight-content.mjs';
import {portById} from './port-services.mjs';
import catalog from './outfit-catalog.json' with {type:'json'};
import {properties} from '../../apps/client/outfit-card-model.mjs';
import {detailGroups} from '../../apps/client/outfit-card-details.mjs';
import {poolOf} from './item-affixes.mjs';

const anvil=weapons.heavyGuided,blast=ammunition.heavyMissile.blast;
const pool=(ship)=>ship.shield+ship.armor+ship.hull;
const drone=(id,x,z,extra={})=>Object.assign(createDrone(id,id,x,0,z,100000,10),{shield:0,armor:0,maxShield:0,maxArmor:0,maxHull:100000},extra);

// A real Anvil round (heavyGuided, real ammunition) flying along +z at a target 2 km out; returns the world after it lands.
function fire({weaponId='heavyGuided',targetZ=2000,others=[],allyAt,ownerPos={x:0,y:0,z:0},targetExtra={},interceptHealth=2}={}){
  const world=createWorld(portById.get('station').systemId);
  addPilot(world,'owner','Owner');
  const owner=world.pilots.get('owner');
  Object.assign(owner,{docked:false},ownerPos);
  const target=drone('t',0,targetZ,targetExtra);
  world.targets=[target,...others];
  if(allyAt){addPilot(world,'ally','Ally');Object.assign(world.pilots.get('ally'),{docked:false},allyAt);}
  const weapon=weapons[weaponId];
  const shot={id:++world.serial,ownerId:'owner',weaponId,primitive:'guided_projectile',kind:'missile',x:ownerPos.x,y:ownerPos.y,z:ownerPos.z,yaw:0,pitch:0,
    direction:{x:0,y:0,z:1},speed:weapon.speed,launchSpeed:weapon.speed,range:weapon.range,traveled:0,life:0,lockId:'t',impact:false,birthTick:0,
    interceptHealth,licenses:undefined,damage:weapon.damage,ownerGeneration:owner.account.shipGeneration||0};
  world.shots.push(shot);
  for(let step=0;step<600 && world.shots.includes(shot);step++){world.tick++;advanceShots(world,1/30);}
  assert.ok(!world.shots.includes(shot),'the round has landed');
  return {world,target,owner};
}

// Owner 2026-11-29: the damage falls linearly from the burst point itself (was full to 250 m); radius 650 m (was 500 m).
test('the Anvil blast falls linearly from full at the burst point to nothing at 650 m',()=>{
  assert.deepEqual(blast,{radius:650,fullRadius:0});
  assert.equal(blastFraction(blast,0),1);assert.equal(blastFraction(blast,162.5),.75);assert.equal(blastFraction(blast,325),.5);
  assert.equal(blastFraction(blast,487.5),.25);assert.equal(blastFraction(blast,650),0);assert.equal(blastFraction(blast,900),0);
});

test('a real Anvil missile hits its target once and hurts every ship near the burst by distance, allies and canon aside',()=>{
  const full=anvil.damage*damageTypes[anvil.damageType].hull;
  const near=drone('near',100,2000),mid=drone('mid',487.5,2000),far=drone('far',700,2000);
  const canon=drone('canon',-150,2000,{invulnerable:true});
  const {world,target}=fire({others:[near,mid,far,canon],allyAt:{x:-120,y:0,z:2000}});
  const lost=ship=>100000-ship.hull;
  assert.ok(Math.abs(lost(target)-full)<1e-6,'the direct target takes exactly one full hit, got '+lost(target)+' of '+full);
  assert.ok(lost(near)>0&&lost(near)<=full+1e-6,'a ship 100 m away is hurt');
  assert.ok(Math.abs(lost(mid)-full*.25)<full*.03,'about a quarter at ~487 m, got '+lost(mid)+' of '+full);
  assert.ok(lost(near)>lost(mid),'closer ships take more');
  assert.equal(lost(far),0,'nothing beyond the radius');
  assert.equal(lost(canon),0,'canon ships are invulnerable');
  const ally=world.pilots.get('ally');
  assert.ok(pool(ally)<ally.maxShield+ally.maxArmor+ally.maxHull,'an allied pilot in the radius is hit');
  const burst=world.impacts.find(e=>e.layer==='blast');
  assert.ok(burst&&burst.blastRadius===650&&burst.blastFull===0,'a blast event reaches the client');
});

test('friendly fire includes the shooter',()=>{
  const {owner}=fire({targetZ:2300,ownerPos:{x:0,y:0,z:2000}});
  assert.ok(pool(owner)<owner.maxShield+owner.maxArmor+owner.maxHull,'the launching ship, 300 m behind the burst, is inside the blast');
  // Owner 2026-11-29 ("inside the radius but took no damage"): just past the 250 m arming range the shooter takes about 60 % of the warhead.
  const edge=fire({targetZ:2260,ownerPos:{x:0,y:0,z:2000}}).owner;
  assert.ok(pool(edge)<edge.maxShield+edge.maxArmor+edge.maxHull,'the launching ship 260 m from an armed burst is hurt');
});

test('a shot-down Anvil does not detonate',()=>{
  const world=createWorld(portById.get('station').systemId);
  addPilot(world,'owner','Owner');
  const victim=drone('v',0,2000),bystander=drone('b',100,2000);
  world.targets=[victim,bystander];
  const shot={id:++world.serial,ownerId:'owner',weaponId:'heavyGuided',primitive:'guided_projectile',kind:'missile',x:0,y:0,z:1950,yaw:0,pitch:0,
    direction:{x:0,y:0,z:1},speed:anvil.speed,launchSpeed:anvil.speed,range:anvil.range,traveled:0,life:0,lockId:'v',impact:false,birthTick:0,
    interceptHealth:0,licenses:undefined,damage:anvil.damage,ownerGeneration:0};
  world.shots.push(shot);
  world.tick++;advanceShots(world,1/30);
  assert.equal(world.impacts.filter(e=>e.layer==='blast').length,0);
  assert.equal(bystander.hull,100000);
});

test('every missile shows full damage over its whole range, and the Anvil also shows its blast and new name',()=>{
  for(const id of ['lightLauncher','mediumLauncher','heavyLauncher']){
    const outfit=catalog[id],subject={kind:'weapon',outfit},w=weapons[outfit.weapon];
    // A missile has no range falloff: full damage over its whole range, so the card shows no falloff rows.
    assert.equal(w.primitive,'guided_projectile',id);
    for(const range of [0,w.range/2,w.range])assert.equal(damageAtRange(w,range),w.damage,id+' at '+range+' m');
    const rows=detailGroups(subject).flatMap(g=>g.rows).map(r=>r[0]);
    assert.ok(!rows.some(l=>/^(Full damage to|Damage at)/.test(l)),id+': '+rows.join(' | '));
    assert.ok(!properties(subject,undefined).some(l=>/^(Full damage to|Damage at)/.test(l)),id);
  }
  const unique=weapons.heavyLauncher_uWeapon;
  if(unique)assert.equal(unique.primitive,'guided_projectile');
  assert.equal(catalog.heavyLauncher.name,'Anvil Nuclear Missile launcher');
  assert.equal(ammunition.heavyMissile.name,'Anvil Nuclear Missile');
  assert.ok(properties({kind:'weapon',outfit:catalog.heavyLauncher},undefined).some(l=>/^Blast: full at the burst, fading, none at 650 m/.test(l)));
});

test('the Anvil is nuclear: 1.5x on shields, 320 damage, 6 s between shots, arms at 250 m, 100 cr a round',()=>{
  assert.equal(anvil.damageType,'nuclear');
  assert.deepEqual(damageTypes.nuclear,{shield:1.5,armor:1.1,hull:1.3});
  assert.equal(anvil.damage,320);assert.equal(anvil.cooldown,6);assert.equal(anvil.armingRange,250);
  assert.equal(ammunition.heavyMissile.price,100);
  const {target}=fire({targetExtra:{shield:100000,maxShield:100000}});
  assert.equal(100000-target.shield,320*1.5,'a shielded target loses 1.5x the warhead from its shield');
  assert.equal(target.hull,100000);
});

test('a hit inside the 250 m arming range is unarmed: no damage and no blast',()=>{
  const {world,target}=fire({targetZ:200});
  assert.equal(target.hull,100000);
  assert.ok(world.impacts.some(e=>e.layer==='unarmed'));
  assert.equal(world.impacts.filter(e=>e.layer==='blast').length,0);
});

test('missile launchers never roll a range or full-reach boost',()=>{
  const keys=(poolOf('heavyLauncher')??[]).map(e=>e.key);
  assert.ok(keys.length>0);
  assert.ok(!keys.includes('range')&&!keys.includes('fullReach'));
});

const bell='heavyLauncher_eWeapon',unique='heavyLauncher_uWeapon';
const shielded={shield:3000,maxShield:3000,armor:300,maxArmor:300};
const lostShield=ship=>ship.maxShield-ship.shield;
const burstOf=world=>snapshot(world).impacts.find(event=>event.layer==='blast');

test('Distant Bell adds two base hits in shield points at the center, falling to zero at twice the blast radius',()=>{
  const ordinary=fire({weaponId:unique,targetExtra:shielded});
  const center=burstOf(ordinary.world);
  assert.equal(center.empRadius,undefined);
  const near=drone('near',325,center.z,shielded),edge=drone('edge',650,center.z,shielded);
  const outer=drone('outer',975,center.z,shielded),limit=drone('limit',1300,center.z,shielded);
  const {world,target}=fire({weaponId:bell,targetExtra:shielded,others:[near,edge,outer,limit]});
  const event=burstOf(world);
  assert.equal(event.blastRadius,blast.radius);
  assert.equal(event.empRadius,2*blast.radius);
  assert.equal(event.z,center.z);
  const base=weapons[bell].damage,normal=base*damageTypes.nuclear.shield;
  assert.equal(lostShield(ordinary.target),normal);
  assert.equal(lostShield(target),normal+2*base);
  assert.equal(lostShield(near),normal*.8*.5+base*1.5);
  assert.equal(lostShield(edge),base);
  assert.equal(lostShield(outer),base*.5);
  assert.equal(lostShield(limit),0);
  assert.equal(outer.damageBy.owner,lostShield(outer));
  assert.equal(outer.shieldDelay,ordinary.target.shieldDelay);
  assert.equal(target.damageBy.owner,lostShield(target));
});

test('Distant Bell applies ordinary damage first, reduces only splash and never spills the pulse into armor or hull',()=>{
  const plain=drone('plain',325,2000),fitted=drone('fitted',325,2000);
  const ordinary=fire({weaponId:unique,others:[plain]});
  const exposed=fire({weaponId:bell,others:[fitted]});
  assert.equal(exposed.target.hull,ordinary.target.hull);
  assert.ok(Math.abs((100000-fitted.hull)-.8*(100000-plain.hull))<1e-6);
  const near=drone('near',325,2000,{...shielded,shield:300});
  const bare=drone('bare',900,2000,{armor:250,shieldDelay:1});
  const {target}=fire({weaponId:bell,targetExtra:{...shielded,shield:700},others:[near,bare]});
  for(const ship of [target,near]){
    assert.equal(ship.shield,0);
    assert.equal(ship.armor,ship.maxArmor);
    assert.equal(ship.hull,ship.maxHull);
  }
  assert.equal(bare.armor,250);
  assert.equal(bare.shieldDelay,1);
  assert.equal(bare.damageBy,undefined);
});

test('Distant Bell reaches allied pilots and the shooter outside the blast without a second defensive trigger',()=>{
  const fit=replacementFit(describeLoadout('meridian-courier'),'compactScreen_e');
  const {world,owner}=fire({weaponId:bell,targetZ:3000,ownerPos:{x:0,y:0,z:2000},
    allyAt:{x:800,y:0,z:3000,loadoutId:fit.id,shield:50,maxShield:50}});
  for(const pilot of [owner,world.pilots.get('ally')]){
    assert.ok(pilot.maxShield>0);
    assert.equal(pilot.shield,0);
    assert.equal(pilot.armor,pilot.maxArmor);
    assert.equal(pilot.hull,pilot.maxHull);
    assert.equal(pilot.shieldDelay,1.4);
    assert.equal(pilot.account.eliteCooldowns,undefined);
    assert.equal(pilot.damageLog.at(-1).shield,pilot.maxShield);
  }
});

test('Distant Bell respects canon protection, shrouds, wards, boarding, withdrawal and safe space',()=>{
  const protectedShips=[{invulnerable:true},{killableBy:'station'},{friendGuard:true},{shrouded:true},
    {boardable:true,disabled:true,boardingState:'boarding'},{missionWithdrawing:true},{scriptedHullFloor:.2,disabled:true}]
    .map((fields,i)=>drone('protected'+i,800+i*30,2000,{...shielded,...fields}));
  const {target}=fire({weaponId:bell,targetExtra:{...shielded,invulnerable:true},others:protectedShips});
  for(const ship of [target,...protectedShips]){
    assert.equal(lostShield(ship),0);
    assert.equal(ship.damageBy,undefined);
  }
  const {world}=fire({weaponId:bell,targetZ:1000,allyAt:{x:0,y:0,z:0,...shielded}});
  assert.ok(burstOf(world).z<1300);
  assert.equal(lostShield(world.pilots.get('ally')),0);
});

test('an unarmed or intercepted Distant Bell produces neither a blast nor a pulse',()=>{
  for(const options of [{targetZ:200},{interceptHealth:0}]){
    const other=drone('near',800,options.targetZ??2000,shielded);
    const {world,target}=fire({weaponId:bell,targetExtra:shielded,others:[other],...options});
    assert.equal(burstOf(world),undefined);
    assert.equal(lostShield(target),0);
    assert.equal(lostShield(other),0);
  }
});
