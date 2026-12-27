// Getting out of a navy's bad books (owner 2026-12-04, spec "Getting out of a navy's bad books"): self-defence holds for the whole fight, paying
// the fine clears the mark, navy ships stand down once it lapses, and fighting raiders in a navy's space earns its standing back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from './flight.mjs';
import {moveAlertTraffic,reactToAttack} from './flight-traffic.mjs';
import {fleetFits} from './fleet-roster.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {ports,serviceOrder} from './port-services.mjs';
import {acquirePilotTarget,hostilityReason,STAND_DOWN_SECONDS,systemStance,tickPilotSides} from './npc-engagement.mjs';
import {creditRaiderDefeat,recordNpcDestruction,RAIDER_STANDING_DAILY_CAP,STANDING_DAY_SECONDS} from './pilot-record.mjs';
import {settleTransientSides} from '../../apps/server/sortie-save.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {detonateShip} from './flight-combat.mjs';
import {enqueueShipBlast} from './ship-blast.mjs';

const systemsOf=culture=>Object.keys(systemProfiles).filter(id=>systemProfiles[id].culture===culture);
const earthSystem=systemsOf('earth').find(id=>ports.some(port=>port.systemId===id));
const frontierSystem=systemsOf('frontier')[0];

function arena(systemId=earthSystem){
  const world=createWorld(systemId);
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');Object.assign(pilot,{x:18000,y:0,z:18000,docked:false});
  return {world,pilot,account:pilot.account};
}
// A real Earth warship (omega hull fit) 3.5 km from the pilot, as the fleet code builds them.
function earthShip(world,extra={}){
  const fit=fleetFits.omega;
  const craft={id:'ea-'+world.ambientTraffic.length,name:'Earth Omega',kind:'escort',faction:'earth',fleetFaction:'earth',hullId:'omega',
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    x:18000,y:0,z:14500,aggressor:null,alertSeconds:0,responseDelay:0,...extra};
  world.ambientTraffic.push(craft);return craft;
}
function fly(world,craft,pilot,seconds){
  for(let i=0;i<seconds*TICK_HZ;i++){world.tick=(world.tick??0)+1;tickPilotSides(pilot,1/TICK_HZ);moveAlertTraffic(world,craft,1/TICK_HZ);}
}

test('a ship that attacked first stays self-defence after its alert timer lapses; hits never renew the mark',()=>{
  const {world,pilot,account}=arena();
  const ship=earthShip(world);
  account.attackedFactions={earth:180};
  assert.equal(acquirePilotTarget(world,ship,3500)?.id,'p');
  fly(world,ship,pilot,20);// chase; the 12 s acquire alert has run out, the pursuit has not
  assert.equal(ship.alertSeconds,0);assert.equal(ship.aggressor,'p','still chasing');
  const left=account.attackedFactions.earth;
  assert.ok(left<180);
  reactToAttack(world,ship,pilot,500);// a big hit, well past the grudge threshold
  assert.equal(account.attackedFactions.earth,left,'self-defence: the mark was not renewed');
  assert.equal(ship.provokedBy,undefined,'never a provocation');
  reactToAttack(world,ship,pilot,500);
  assert.equal(account.attackedFactions.earth,left);
  // A calm ship the pilot attacks first still marks the pilot.
  const calm=earthShip(world);
  reactToAttack(world,calm,pilot,500);
  assert.equal(account.attackedFactions.earth,180);
  assert.equal(calm.provokedBy,'p');
});

test('paying the local warrant clears the owning navy mark and grudge, and only that navy',()=>{
  const port=ports.find(candidate=>candidate.systemId===earthSystem);
  const world=createWorld(earthSystem);addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:port.id});
  const account=pilot.account;
  account.credits=1000;account.localHeat={[earthSystem]:4};
  account.attackedFactions={earth:150,narn:90};account.grudge={earth:.2,narn:.2};
  assert.equal(hostilityReason(world,'earth',account)?.stance,'hostile');
  serviceOrder(pilot,{id:1,action:'settleWarrant'},world);
  assert.equal(account.localHeat[earthSystem],0);
  assert.equal(account.attackedFactions.earth,undefined);assert.equal(account.grudge.earth,undefined);
  assert.equal(hostilityReason(world,'earth',account),null);
  assert.equal(account.attackedFactions.narn,90,'another navy keeps its own memory');
});

test('an on-sight Earth attacker breaks off once the mark lapses and the pilot stops firing; one still being hit does not',()=>{
  const {world,pilot,account}=arena();
  const quitter=earthShip(world),fighter=earthShip(world,{z:14400});
  account.attackedFactions={earth:20};
  assert.ok(acquirePilotTarget(world,quitter,3500));assert.ok(acquirePilotTarget(world,fighter,3500));
  fly(world,quitter,pilot,10);
  assert.equal(quitter.aggressor,'p','the mark is still up: chase goes on');
  // The mark runs out (20 s); the pilot hits only `fighter`, and keeps doing so.
  for(let s=0;s<20;s++){fly(world,quitter,pilot,1);fly(world,fighter,pilot,0);reactToAttack(world,fighter,pilot,5);}
  assert.equal(account.attackedFactions.earth,undefined);
  assert.equal(quitter.aggressor,null,'stood down');assert.equal(quitter.alertSeconds,0);assert.equal(quitter.startedFightWith,undefined);
  fly(world,fighter,pilot,1);
  assert.equal(fighter.aggressor,'p','a ship the pilot is still hitting keeps fighting');
  // ...and breaks off STAND_DOWN_SECONDS after the last hit.
  fly(world,fighter,pilot,STAND_DOWN_SECONDS+1);
  assert.equal(fighter.aggressor,null);
  // It does not re-acquire: hostilityReason is null.
  assert.equal(acquirePilotTarget(world,quitter,3500),null);
});

test('pirates and mission hostiles never stand down because of a missing mark',()=>{
  const {world,pilot}=arena();
  const raider=earthShip(world,{kind:'raider',fleetFaction:'outlaw',faction:'outlaw',legalRole:'pirate'});
  assert.ok(acquirePilotTarget(world,raider,3500,{pirate:true}));
  fly(world,raider,pilot,30);
  assert.equal(raider.aggressor,'p','a raider keeps fighting');
});

test('the star chart says how to recover from low standing',()=>{
  const {world,account}=arena();
  account.missionStanding={earth:-40};
  assert.match(systemStance(world,'earth',account).reason,/your standing with them is too low · fight raiders in their space or take their contracts/);
  assert.equal(hostilityReason(world,'earth',account).reason,'your standing with them is too low','the combat alert keeps the short reason');
  account.missionStanding={};account.attackedFactions={earth:50};
  assert.equal(systemStance(world,'earth',account).reason,'Earth Alliance hostile: you attacked their ships');
});

function raiderKill(world,account,id){
  const raider={id,name:'Raider '+id,kind:'raider',legalRole:'pirate',faction:'outlaw',hull:0,maxHull:100};
  recordNpcDestruction(world,account,raider,50,'p');
  return raider;
}

test('a raider kill in Earth space gives +1 Earth standing, at most 5 a day, and resets the next day',()=>{
  const {world,account}=arena();
  account.missionStanding={earth:-34};
  raiderKill(world,account,'r1');
  assert.equal(account.missionStanding.earth,-33);
  assert.match(account.lawNotice,/Raider destroyed.*Earth Alliance standing \+1 \(-33\)/);
  for(let i=2;i<=8;i++)raiderKill(world,account,'r'+i);
  assert.equal(account.missionStanding.earth,-34+RAIDER_STANDING_DAILY_CAP,'capped at 5 a day');
  world.tick+=STANDING_DAY_SECONDS*TICK_HZ;
  raiderKill(world,account,'r9');
  assert.equal(account.missionStanding.earth,-34+RAIDER_STANDING_DAILY_CAP+1,'the next day counts again');
  // Standing never leaves [-100,100].
  account.missionStanding.earth=100;raiderKill(world,account,'r10');
  assert.equal(account.missionStanding.earth,100);
  // A pilot cannot be credited twice for the same wreck.
  const wreck=raiderKill(world,account,'r11');
  assert.equal(creditRaiderDefeat(world,account,wreck),'');
});

test('a raider kill outside a navy\'s space, or of an honest ship, earns nothing',()=>{
  const frontier=arena(frontierSystem);
  raiderKill(frontier.world,frontier.account,'r1');
  assert.equal(frontier.account.missionStanding?.earth,undefined);
  assert.deepEqual(Object.values(frontier.account.missionStanding ?? {}),[]);
  const {world,account}=arena();
  const trader={id:'t',name:'Trader',kind:'traffic',legalRole:'civilian',hull:0,maxHull:100};
  recordNpcDestruction(world,account,trader,50,'p');
  assert.equal(account.missionStanding?.earth??0,0);
});

test('an old account without the new fields works, and the daily counter is cleared on load',()=>{
  const {world,account}=arena();
  delete account.missionStanding;delete account.raiderStandingToday;
  assert.doesNotThrow(()=>raiderKill(world,account,'r1'));
  assert.equal(account.missionStanding.earth,1);
  assert.ok(Number.isFinite(account.raiderStandingToday.earth.day));
  const seat={account};
  settleTransientSides(seat);
  assert.equal(seat.account.raiderStandingToday,undefined);
  assert.equal(seat.account.missionStanding.earth,1,'standing itself is kept');
});

test('a mission ship of the navy that owns the system earns no commendation from that navy, a raider still does',()=>{
  for(const [victimFaction,mission,thanked] of [['earth',true,false],['raiders',true,true],['raiders',false,true]]){
    const {world,account}=arena();
    recordNpcDestruction(world,account,{id:'v',kind:'raider',faction:victimFaction,legalRole:'pirate',hull:0,...(mission&&{missionEntity:true})},50,'p');
    assert.equal(account.missionStanding?.earth??0,thanked?1:0,victimFaction+' standing');
    assert.equal(/commendation/.test(JSON.stringify(account.lawNotice??'')),thanked,victimFaction+' notice');
  }
});

test('a bystander caught in another ship’s explosion is an accident: hurt, but no attack, no report and no grudge',()=>{
  const {world,pilot,account}=arena(),omega=earthShip(world);
  Object.assign(pilot,{x:18000,y:0,z:20000});
  const wreck={id:'loyal',name:'Loyalist destroyer',x:omega.x+260,y:omega.y,z:omega.z,hullId:'omega',kind:'raider'},pool=()=>omega.hull+omega.armor+omega.shield,before=pool(),record=JSON.stringify([account.attackedFactions,account.legalStatus,account.missionStanding]);
  detonateShip(world,enqueueShipBlast(world,wreck,'p'));
  assert.ok(pool()<before,'the blast reaches her');
  assert.equal(JSON.stringify([account.attackedFactions,account.legalStatus,account.missionStanding]),record);
  assert.notEqual(omega.aggressor,'p');assert.doesNotMatch(account.lawNotice??'',/report/i);
});

test('a warship of a power that a mission sets against you is not called a raider when it dies',()=>{
  const {world,account}=arena(systemsOf('frontier')[0]);
  recordNpcDestruction(world,account,{id:'roanoke',name:'Earthforce destroyer Roanoke',kind:'raider',legalRole:'pirate',missionEntity:true,faction:'earth',hull:0,maxHull:100},50,'p');
  assert.match(account.lawNotice,/^[^A-Za-z]*Hostile ship destroyed/);assert.doesNotMatch(account.lawNotice,/Raider/);
});
