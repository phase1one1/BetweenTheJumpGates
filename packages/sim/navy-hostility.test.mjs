// Navy hostility (owner 2026-11-28): self-defence is not an attack, grudges are not saved, a hostile navy says why, the chart shows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from './flight.mjs';
import {reactToAttack,trafficSnapshot} from './flight-traffic.mjs';
import {activeBelligerents,stampWorldWar} from './faction-war.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {acquirePilotTarget,hostilityReason,systemStance,tickPilotSides} from './npc-engagement.mjs';
import {incomingThreat} from '../../apps/client/combat-warning.mjs';
import {settleTransientSides} from '../../apps/server/sortie-save.mjs';

// Real war state: the campaign rows in force in 2259, the open Narn-Centauri war (Narn against Centauri).
function arena(){
  const world=createWorld('new_harbor');world.belligerents=activeBelligerents(2259,{},false);
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');Object.assign(pilot,{x:18000,y:0,z:18000,docked:false});
  return {world,pilot,account:pilot.account};
}
const navy=(world,faction,extra={})=>{
  const craft={id:'n-'+faction,name:faction+' Frazi',kind:'escort',faction,fleetFaction:faction,hullId:'frazi',maxHull:200,hull:200,maxShield:0,shield:0,maxArmor:0,armor:0,
    x:18000,y:0,z:14500,aggressor:null,alertSeconds:0,responseDelay:0,...extra};
  world.ambientTraffic.push(craft);return craft;
};

test('hostilityReason gives each reason in plain words, and null for a neutral pilot',()=>{
  const {world,account}=arena();
  assert.equal(hostilityReason(world,'narn',account),null);
  account.attackedFactions={narn:100};
  assert.deepEqual(hostilityReason(world,'narn',account),{stance:'hostile',reason:'you attacked their ships'});
  account.attackedFactions={};
  account.missionStanding={narn:-30};
  assert.equal(hostilityReason(world,'narn',account).reason,'your standing with them is too low');
  account.missionStanding={};account.contractSide={faction:'centauri',seconds:5};
  assert.equal(hostilityReason(world,'narn',account).reason,"you're working for the Centauri");
  delete account.contractSide;account.missionStanding={earth:41,centauri:45};
  assert.equal(hostilityReason(world,'narn',account).reason,"you're allied with the Centauri (standing 45)");
  assert.equal(hostilityReason(world,'earth',account),null,'Earth is at war with no one here');
  assert.equal(hostilityReason(world,'outlaw',{attackedFactions:{outlaw:9}}),null,'pirates are not a navy');
});

test('hitting a ship that is already attacking you does not mark you; hitting a calm one does',()=>{
  const {world,pilot,account}=arena();
  const aggressor=navy(world,'narn',{aggressor:'p',alertSeconds:10});
  reactToAttack(world,aggressor,pilot);
  assert.equal(account.attackedFactions?.narn,undefined,'self-defence');
  const calm=navy(world,'narn',{id:'calm'});
  reactToAttack(world,calm,pilot,20);
  assert.equal(account.attackedFactions?.narn,undefined,'one stray hit is tolerated (grudge meter, see mission-side.test.mjs)');
  reactToAttack(world,navy(world,'narn',{id:'calm2'}),pilot,60);
  assert.ok(account.attackedFactions.narn>0,'sustained fire counts');
  tickPilotSides(pilot,1e6);
  assert.equal(account.attackedFactions.narn,undefined,'it fades (the tick now runs in flight.tick)');
});

test('the saved recent-attack memory and contract side are cleared on load',()=>{
  const seat={account:{attackedFactions:{narn:180},contractSide:{faction:'centauri',seconds:6},missionStanding:{earth:41}}};
  settleTransientSides(seat);
  assert.equal(seat.account.attackedFactions,undefined);assert.equal(seat.account.contractSide,undefined);
  assert.deepEqual(seat.account.missionStanding,{earth:41},'standing is kept');
  assert.doesNotThrow(()=>settleTransientSides({}));
});

test('a navy that acquires the pilot carries the reason into the traffic snapshot and the combat alert',()=>{
  const {world,pilot,account}=arena();
  const craft=navy(world,'narn');
  account.contractSide={faction:'centauri',seconds:6};
  assert.equal(acquirePilotTarget(world,craft,3500)?.id,'p');
  assert.equal(craft.hostileReason,"hostile: you're working for the Centauri");
  const row=trafficSnapshot(world).find(ship=>ship.id===craft.id);
  assert.equal(row.hostileReason,craft.hostileReason);
  const alert=incomingThreat({traffic:[row],targets:[]},pilot);
  assert.equal(alert,"narn Frazi · hostile: you're working for the Centauri");
});

test('systemStance: red where the navy is hostile, green where friendly, blue otherwise (real systems and war rows)',()=>{
  const {world,account}=arena();
  account.missionStanding={earth:41};account.contractSide={faction:'centauri',seconds:6};
  const culture=id=>systemProfiles[id].culture;
  const systems=Object.keys(systemProfiles);
  const ofCulture=name=>systems.find(id=>culture(id)===name);
  const narnSystem=ofCulture('narn'),earthSystem=ofCulture('earth'),centauriSystem=ofCulture('centauri'),frontier=ofCulture('frontier');
  const at=id=>{const w=createWorld(id);stampWorldWar(w,2259,{},false);return w;};
  const narn=systemStance(at(narnSystem),culture(narnSystem),account);
  assert.equal(narn.stance,'hostile');assert.match(narn.reason,/^Narn Regime hostile: you're working for the Centauri/);
  assert.equal(systemStance(at(earthSystem),culture(earthSystem),account).stance,'friendly','standing 41 with Earth');
  assert.equal(systemStance(at(centauriSystem),culture(centauriSystem),account).stance,'friendly','flying the Centauri contract');
  assert.equal(systemStance(at(frontier),culture(frontier),account).stance,'neutral','pirate space is not a navy');
  assert.equal(systemStance(world,'narn',{}).stance,'neutral');
});
