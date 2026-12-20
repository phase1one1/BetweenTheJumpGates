import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot} from './flight.mjs';
import {advanceShots,rechargeNpcs,trainingResponse} from './flight-combat.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {npcGroupsFor,groupArcs} from './npc-weapon-groups.mjs';
import loadouts from '../../content/systems/npc-loadouts.json' with {type:'json'};

const dt=1/30;
// A stationary Meridian at the origin (clear of every safe zone) and one NPC raider placed `z` metres along +Z.
// yaw PI faces the pilot (as in npc-damage-ceiling.test.mjs); yaw 0 faces away.
function duel(hullId,{z=600,yaw=Math.PI,tier='standard'}={}){
  const world=createWorld();
  addPilot(world,'p','Meridian','meridian-courier');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:0,y:9000,z:0,docked:false});
  const fit=fleetFits[hullId];
  const ship={id:'r1',kind:'raider',hullId,name:'Raider',x:0,y:9000,z,yaw,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    aggressor:'p',alertSeconds:3600,responseDelay:0};
  crewShip(ship,'outlaw');
  commissionCaptain(ship,'pirate',undefined,tier,'epsilon');
  world.raiders.push(ship);
  return {world,pilot,ship};
}
function run(world,ship,seconds){
  const fired=new Map();
  for(let i=0;i<seconds/dt;i++){
    world.tick++;
    const known=new Set(world.shots.map(shot=>shot.id));
    rechargeNpcs(world,dt);trainingResponse(world,dt);
    for(const shot of world.shots)if(!known.has(shot.id) && shot.ownerId===ship.id)fired.set(shot.weaponId,(fired.get(shot.weaponId) ?? 0)+1);
    advanceShots(world,dt);
    world.pilots.get('p').shield=world.pilots.get('p').maxShield; // keep the target alive; only the firing is measured
  }
  return fired;
}

test('every group entry in content/systems/npc-loadouts.json resolves to a known hull and weapon',()=>{
  for(const [hullId,entries] of Object.entries(loadouts)){
    if(hullId.startsWith('_'))continue;
    assert.ok(fleetFits[hullId],hullId+' is not a fleet hull');
    const groups=npcGroupsFor(hullId);
    assert.equal(groups.length,entries.length);
    for(const group of groups){
      assert.ok(['forward','turret','pd'].includes(group.arc),hullId+' '+group.id+' arc');
      assert.ok(group.mounts.length>0 && group.weapon.damage>0 && group.weapon.range>0);
    }
  }
});

test('a hull without groups is untouched: no group state, same single gun',()=>{
  const {world,ship}=duel('starfury',{z:500});
  assert.deepEqual(npcGroupsFor('starfury'),[]);
  const fired=run(world,ship,6);
  assert.deepEqual([...fired.keys()],['furyPulse']);
  assert.equal(ship.npcGroups,undefined);
});

test('turret groups fire all round: a Vorchan shoots its ion turrets at a pilot behind it',()=>{
  const {world,ship}=duel('vorchan',{z:600,yaw:0}); // facing away, pilot 600 m astern
  const fired=run(world,ship,8);
  assert.ok((fired.get('sentriParticle') ?? 0)>=4,'ion turrets fired '+fired.get('sentriParticle'));
});

test('forward groups only fire inside their cone; independent cooldowns', ()=>{
  const ahead=duel('sentri',{z:3800,yaw:Math.PI}); // inside the extended rack reach, with the main gun out of range
  const firedAhead=run(ahead.world,ahead.ship,3);
  assert.equal(firedAhead.get('dagkarMissile'),1,'one missile in the first cycle');
  assert.equal(ahead.ship.npcGroups[0].ammo,3);
  const behind=duel('sentri',{z:3800,yaw:0});
  const firedBehind=run(behind.world,behind.ship,6);
  assert.equal(firedBehind.get('dagkarMissile') ?? 0,0,'no missile launched out of arc');
  const far=duel('sentri',{z:4300,yaw:Math.PI});
  assert.equal(run(far.world,far.ship,3).get('dagkarMissile') ?? 0,0,'no missile launched beyond extended range');
  assert.ok(Math.abs(groupArcs.forwardCos-Math.cos(Math.PI/6))<1e-9);
  // the rack is a 4-round magazine (owner 2026-11-29: more missiles per fight) on its own 5 s cycle: after a long fight it is empty and stays empty
  const longRun=duel('sentri',{z:2500,yaw:Math.PI});
  const total=run(longRun.world,longRun.ship,30);
  assert.equal(total.get('dagkarMissile'),4);
  assert.equal(longRun.ship.npcGroups[0].ammo,0);
});

test('a missile pair on a Hyperion fires two rounds per volley',()=>{
  const {world,ship}=duel('hyperion',{z:3000,yaw:Math.PI});
  const fired=run(world,ship,3);
  assert.equal(fired.get('dagkarMissile'),2,'a Hyperion launches its missile pair together');
  assert.equal(ship.npcGroups[0].ammo,10,'a twelve-round magazine, two launched (owner 2026-11-29: NPC combat tweaks)');
});

test('every capital and frigate hull that is not a Minbari beam ship, an Omega-class capital or a carrier has a heavy forward group',()=>{
  for(const id of ['tloth','thentus','vorchan','artemis','maximus','hyperion']){
    const heavy=npcGroupsFor(id).find(group=>group.arc==='forward');
    assert.ok(heavy && heavy.weapon.primitive==='guided_projectile',id+' has a forward missile group');
    assert.ok(heavy.ammo>=4,id+' carries a magazine of at least four rounds');
  }
});

test('NPC point defence shoots down a missile locked on its ship, using the missile intercept health',()=>{
  const {world,ship}=duel('artemis',{z:2000,yaw:Math.PI});
  ship.kind='patrol';ship.aggressor=null;
  world.raiders.length=0;world.traffic.push(ship);
  world.shots.push({id:++world.serial,ownerId:'p',weaponId:'dagkarMissile',primitive:'guided_projectile',kind:'missile',
    x:ship.x,y:ship.y,z:ship.z-700,yaw:0,pitch:0,direction:{x:0,y:0,z:1},speed:800,launchSpeed:800,range:3000,traveled:0,life:0,lockId:ship.id,impact:false,birthTick:world.tick});
  const missile=world.shots[0];
  let killed=false;
  for(let i=0;i<60 && !killed;i++){
    world.tick++;rechargeNpcs(world,dt);advanceShots(world,dt);
    killed=!world.shots.some(shot=>shot.id===missile.id);
  }
  assert.ok(killed,'missile was removed');
  assert.ok(missile.interceptHealth<=0,'by taking its intercept health to zero');
  assert.ok(ship.hull===fleetFits.artemis.hull,'the Artemis took no damage');
});
