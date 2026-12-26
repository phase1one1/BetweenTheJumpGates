// Signature capabilities of the non-weapon Uniques (packages/sim/unique-traits.mjs), one test each, using the real catalog Uniques
// fitted through the real fit order, and the real tick, applyHit and boarding entry points.
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,snapshot,stepPilotMotion,tick} from './flight.mjs';
import {serviceOrder} from './port-services.mjs';
import {getFittingOutfit,resolvePilotLoadout,weapons} from './flight-content.mjs';
import {hardwareGrades,hardwareInstalled,hardwareInstance} from './hardware-inventory.mjs';
import {applyHit} from './flight-combat.mjs';
import {advanceBoarding,boardPirate,boardingChance,boardingModifiers,scanHatch,BOARDING_CHANNEL_MS} from './boarding.mjs';
import {applySignature,gearTemplates} from './loot-items.mjs';
import {affixContract,signatureLine} from './item-affixes.mjs';
import {hyperLaneOfFit} from './hyperspace.mjs';
import {NON_WEAPON_TRAITS,TRAIT_RULES,ownedTraits,slipstreamTraits,stepUniqueTraits,traitVeiled} from './unique-traits.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const DT=1/30;
const idle={thrust:0,strafe:0,lift:0,brake:false,turn:0,look:0,roll:0,fire:false,kinetic:false,interact:false,power:'',drift:false};

// A pilot of the epsilon world with one Unique fitted through the fit order, then put in flight away from the traffic.
function equip(gradeId,{id='pilot',world=createWorld(),loadout}={}){
  addPilot(world,id,'Test Pilot '+id,loadout);
  const pilot=world.pilots.get(id);
  Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=9000;pilot.account.items??=[];
  if(gradeId){
    const item=hardwareInstance(grade(gradeId),'drop-trait-'+gradeId);
    pilot.account.items.push(item);
    serviceOrder(pilot,{id:1,action:'fitItem',itemId:item.id},world);
    assert.ok(hardwareInstalled(pilot.account,item.id),gradeId+': '+pilot.account.receipt);
  }
  return launch(world,pilot);
}
function launch(world,pilot){
  Object.assign(pilot,{docked:false,portId:null,x:3000,y:900,z:-6000,vx:0,vy:0,vz:0,speed:0});
  world.traffic.length=0;world.ambientTraffic=[];world.targets=world.targets.filter(target=>!target.trainingDrone);
  quiet(world);
  return {world,pilot};
}
// The sim rolls random frontier raiders, frontier encounters, bounty hunters and fleet waves with Math.random once a pilot has flown
// for a while (45 s and up). A raider's hit mid-test made these tests fail at random. tradeRestricted switches every one of those spawners off.
// It is set only after the fit order, which port services refuse in a restricted world.
const quiet=world=>{world.tradeRestricted=true;return world;};
// The named auxiliary gear of the catalog, as a Unique instance installed in the auxiliary interface.
function equipAux(template,gradeId){
  const {world,pilot}=equip(gradeId);
  const design=gearTemplates.find(entry=>entry.template===template);
  const item=applySignature({...design,id:'aux-'+template});
  pilot.account.items.push(item);pilot.account.installedItemId=item.id;
  return {world,pilot};
}
function fly(world,pilot,seconds,input={}){
  for(let step=0;step<Math.round(seconds/DT);step++){
    pilot.input={...idle,...input};pilot.inputAge=0;
    tick(world,DT);
    pilot.vx=pilot.vy=pilot.vz=0;if(!input.brake&&!input.thrust)pilot.speed=0;
  }
}
const gun=weapons[getFittingOutfit('laserHead').weapon];
const missile=weapons[getFittingOutfit('lightLauncher').weapon];
const hit=(world,pilot,damage,weapon=gun,attackerId='enemy')=>applyHit(pilot,{...weapon,damage,fullRange:0},0,null,{world,attackerId});
const rules=TRAIT_RULES;

test('every non-weapon Unique and named auxiliary signature is marked implemented and has a cue test below',()=>{
  assert.equal(NON_WEAPON_TRAITS.length,26);
  for(const id of NON_WEAPON_TRAITS){
    const signature=affixContract.signatures[id];
    assert.ok(signature?.implemented,id+' is not implemented');
    assert.ok(!signatureLine(signature).includes('arrives soon'),id);
    assert.ok(!/shadow/i.test(signature.text),id+' must not explain the Shadows (spec 3.3)');
  }
});

test('Orion Breakwater: a collapsed shield restarts at 25 % at once, once per 60 s',()=>{
  const {world,pilot}=equip('compactScreen_u');
  assert.deepEqual(ownedTraits(pilot),['compactScreen']);
  pilot.shield=5;hit(world,pilot,200);
  assert.equal(pilot.shield,pilot.maxShield*.25);
  assert.match(pilot.traitCue.text,/Breakwater/);
  pilot.shield=5;hit(world,pilot,200);
  assert.equal(pilot.shield,0,'the second collapse inside 60 s does not restart');
  fly(world,pilot,61);
  pilot.shield=5;hit(world,pilot,200);
  assert.equal(pilot.shield,pilot.maxShield*.25,'ready again after the window');
  assert.equal(snapshot(world).pilots[0].traitFx[0].id,'compactScreen');
});

test('Last Ferry: after 4 s without firing shield recharge doubles with a shimmer, and firing ends it',()=>{
  const {world,pilot}=equip('courierScreen_u');
  fly(world,pilot,1.5,{fire:true});
  const firingGain=(()=>{pilot.shield=pilot.maxShield*.2;pilot.shieldDelay=0;const start=pilot.shield;fly(world,pilot,1,{fire:true});return pilot.shield-start;})();
  fly(world,pilot,4.5);
  assert.equal(pilot.traits.rechargeFactor,2);
  assert.equal(pilot.traitFx[0].state,'active');
  const idleGain=(()=>{pilot.shield=pilot.maxShield*.2;pilot.shieldDelay=0;const start=pilot.shield;fly(world,pilot,1);return pilot.shield-start;})();
  assert.ok(Math.abs(idleGain/firingGain-2)<.08,'idle recharge is twice the firing recharge: '+idleGain+' vs '+firingGain);
  fly(world,pilot,.2,{fire:true});
  assert.equal(pilot.traits.rechargeFactor,undefined);
});

test('Convoy Lantern: a collapse sends 15 shield HP to wingmates within 1.5 km, once per 30 s',()=>{
  const {world,pilot}=equip('escortScreen_u',{loadout:'kestrel-interceptor'}); // the Escort shield needs a size 2 shield mount
  const near=equip(null,{id:'near',world}).pilot,far=equip(null,{id:'far',world}).pilot;
  near.shield=10;far.shield=10;far.x=pilot.x+3000;near.x=pilot.x+900;near.y=pilot.y;near.z=pilot.z;
  pilot.shield=5;hit(world,pilot,200);
  assert.equal(near.shield,25);assert.equal(far.shield,10);
  assert.match(near.traitCue.text,/Convoy Lantern/);assert.equal(near.traitCue.tone,'amber');
  near.shield=10;pilot.shield=5;hit(world,pilot,200);
  assert.equal(near.shield,10,'once per 30 s');
});

test('Grey Council Aegis: the first hit on a full shield is absorbed completely, once per 20 s',()=>{
  const {world,pilot}=equip('latticeShield_u');
  pilot.shield=pilot.maxShield;pilot.armor=pilot.maxArmor;pilot.hull=pilot.maxHull;
  assert.equal(hit(world,pilot,30),'shield');
  assert.equal(pilot.shield,pilot.maxShield);assert.equal(pilot.armor,pilot.maxArmor);
  assert.match(pilot.traitCue.text,/absorbed/);
  hit(world,pilot,30);
  assert.ok(pilot.shield<pilot.maxShield,'the second hit lands');
  pilot.shield=pilot.maxShield;
  fly(world,pilot,21);
  const hullBefore=pilot.hull;hit(world,pilot,30);
  assert.equal(pilot.shield,pilot.maxShield);assert.equal(pilot.hull,hullBefore);
});

test('Whipple Belt: the first missile hit every 20 s does 75 % less armour damage',()=>{
  const {world,pilot}=equip('ablativePlating_u');
  pilot.shield=0;
  const loss=()=>{const before=pilot.armor;hit(world,pilot,6,missile);return before-pilot.armor;};
  const first=loss(),second=loss();
  assert.ok(first>0&&Math.abs(first/second-.25)<.01,'first '+first+' second '+second);
  assert.match(pilot.traitCue.text,/plate shed/);
  fly(world,pilot,21);pilot.shield=0;
  assert.ok(Math.abs(loss()/second-.25)<.01,'ready again after 20 s');
});

test('Red Hill Carapace: regains 25 % armour after 8 s without damage, once per 90 s',()=>{
  const {world,pilot}=equip('regimePlating_u');
  pilot.shield=0;pilot.armor=pilot.maxArmor*.5;hit(world,pilot,5);
  const damaged=pilot.armor;assert.ok(damaged<pilot.maxArmor*.5);
  fly(world,pilot,7);assert.equal(pilot.armor,damaged,'not before 8 s');
  fly(world,pilot,1.5);
  assert.ok(Math.abs(pilot.armor-(damaged+pilot.maxArmor*.25))<1e-6);
  assert.match(pilot.traitCue.text,/regrown/);
  pilot.shield=0;pilot.armor=pilot.maxArmor*.2;hit(world,pilot,5);const again=pilot.armor;
  fly(world,pilot,12);assert.equal(pilot.armor,again,'once per 90 s');
  fly(world,pilot,80);assert.ok(pilot.armor>again);
});

test('Orion Night Bus: an empty capacitor gets 10 s of full recovery, once per 45 s',()=>{
  const {world,pilot}=equip('fusionReactor_u');
  pilot.capacitor=0;fly(world,pilot,1);
  assert.ok(pilot.capacitor>=19.5,'full recovery is 20 per second: '+pilot.capacitor);
  assert.match(pilot.traitCue.text,/Night Bus/);
  fly(world,pilot,10);
  pilot.capacitor=0;fly(world,pilot,1);
  assert.ok(pilot.capacitor<19,'within 45 s there is no second window: '+pilot.capacitor);
  fly(world,pilot,40);
  pilot.capacitor=0;fly(world,pilot,1);
  assert.ok(pilot.capacitor>=19.5,'ready again');
});

test('The Two Emperors: a shield collapse doubles shield recharge for 5 s, once per 45 s',()=>{
  const {world,pilot}=equip('houseReactor_u');
  pilot.shield=5;hit(world,pilot,200);
  assert.equal(pilot.shield,0);
  fly(world,pilot,.1);assert.equal(pilot.traits.rechargeFactor,2);
  assert.match(pilot.traitCue.text,/Two Emperors/);
  fly(world,pilot,5.5);assert.equal(pilot.traits.rechargeFactor,undefined);
  pilot.shield=5;hit(world,pilot,200);fly(world,pilot,.1);
  assert.equal(pilot.traits.rechargeFactor,undefined,'once per 45 s');
});

test('Blue Shift Express: +30 % speed for 6 s after a jump exit, not after docking',()=>{
  const {world,pilot}=equip('courierDrive_u');
  fly(world,pilot,.2);assert.equal(pilot.traitMods,undefined,'no burst on the first flight tick');
  const next=createWorld('new_harbor');
  world.pilots.delete(pilot.id);next.pilots.set(pilot.id,pilot);
  fly(next,pilot,.2);
  assert.equal(pilot.traitMods.speed,1.3);
  assert.match(pilot.traitCue.text,/Blue Shift/);
  const limit=()=>{stepPilotMotion(pilot,DT);return pilot.speedLimit;};
  const boosted=limit();
  fly(next,pilot,6.5);assert.equal(pilot.traitMods,undefined);
  assert.ok(Math.abs(boosted/limit()-1.3)<1e-6);
});

test('Imperial Dispatch Eight: Slipstream adds +0.25 to the hyperspace beam speed of the lane traits',()=>{
  const {pilot}=equip('houseDrive_u');
  const regular=equip('houseDrive').pilot;
  const fit=resolvePilotLoadout(pilot);
  const slip=hyperLaneOfFit(fit).traits.beamSpeed,base=hyperLaneOfFit(resolvePilotLoadout(regular)).traits.beamSpeed;
  // The Unique's own rolled quality already adds a little; the hook adds exactly the Slipstream bonus on top of the plain lane traits.
  assert.ok(slip>=base+.25,slip+' vs '+base);
  assert.equal(slipstreamTraits({beamSpeed:.1},fit).beamSpeed,.35);
  assert.equal(slipstreamTraits({beamSpeed:.1},resolvePilotLoadout(regular)).beamSpeed,.1,'a regular drive has no Slipstream');
  assert.deepEqual(ownedTraits(pilot),['houseDrive']);
});

test('Mothwing Crown: a hit gives 2 s of +50 % turn, once per 8 s',()=>{
  const {world,pilot}=equip('gimbalJets_u');
  stepPilotMotion(pilot,DT);const base=pilot.yawLimit;
  hit(world,pilot,5);fly(world,pilot,.1);
  assert.equal(pilot.traitMods.turn,1.5);
  stepPilotMotion(pilot,DT);assert.ok(Math.abs(pilot.yawLimit/base-1.5)<1e-6);
  assert.match(pilot.traitCue.text,/Mothwing/);
  fly(world,pilot,2.2);assert.equal(pilot.traitMods,undefined);
  hit(world,pilot,5);fly(world,pilot,.1);assert.equal(pilot.traitMods,undefined,'once per 8 s');
  fly(world,pilot,8);hit(world,pilot,5);fly(world,pilot,.1);assert.equal(pilot.traitMods.turn,1.5);
});

test('Hummingbird Verniers: 1 s of a hard turn gives 2 s of +40 % turn, once per 10 s',()=>{
  const {world,pilot}=equip('vernierJets_u');
  fly(world,pilot,.8,{turn:1});assert.equal(pilot.traitMods,undefined,'not before 1 s');
  fly(world,pilot,.4,{turn:1});assert.equal(pilot.traitMods.turn,1.4);
  assert.match(pilot.traitCue.text,/Hummingbird/);
  fly(world,pilot,2.5);assert.equal(pilot.traitMods,undefined);
  fly(world,pilot,1.5,{turn:1});assert.equal(pilot.traitMods,undefined,'once per 10 s');
});

test("Tugmaster's Pirouette: braking above 60 m/s gives 1.2 s of double turn rate, once per 12 s",()=>{
  const {world,pilot}=equip('pivotJets_u');
  pilot.speed=80;pilot.vz=80;pilot.input={...idle,brake:true};pilot.inputAge=0;
  tick(world,DT);
  assert.equal(pilot.traitMods.turn,2);
  assert.match(pilot.traitCue.text,/Pirouette/);
  fly(world,pilot,1.5);assert.equal(pilot.traitMods,undefined);
  pilot.speed=80;pilot.input={...idle,brake:true};pilot.inputAge=0;tick(world,DT);
  assert.equal(pilot.traitMods,undefined,'once per 12 s');
});

test('Ivanova Watch Receiver: champion captains in the system are marked on arrival and named',()=>{
  const {world,pilot}=equipIn('meridian_spur','gateScanner_u');
  const champion=world.targets.find(target=>target.championKey);
  assert.ok(champion);
  fly(world,pilot,.2);
  assert.equal(champion.traitMarks[pilot.id].by,'gateScanner');
  assert.match(pilot.traitCue.text,/Enna Vos/);
  assert.equal(snapshot(world).targets.find(target=>target.id===champion.id).traitMarks[pilot.id].by,'gateScanner');
  fly(world,pilot,121);assert.equal(champion.traitMarks,undefined,'the mark ends after 2 min');
});

test('Choir of Nine: an unidentified dark contact is marked for 10 s when it appears, with no explanation',()=>{
  const {world,pilot}=equip('listeningArray_u');
  const contact={id:'dark-test',kind:'dark-contact',darkContact:true,name:'Unidentified contact',hullId:'shadow-scout',x:pilot.x+3000,y:pilot.y,z:pilot.z,
    hull:100,maxHull:100,shield:0,maxShield:0,armor:0,maxArmor:0,invulnerable:true};
  world.darkContacts=[contact];
  fly(world,pilot,.2);
  assert.equal(contact.traitMarks[pilot.id].by,'listeningArray');
  assert.equal(pilot.traitCue.text,'Choir of Nine: unidentified contact marked on radar');
  assert.equal(snapshot(world).traffic.find(item=>item.id==='dark-test').traitMarks[pilot.id].by,'listeningArray');
  fly(world,pilot,10.5);assert.equal(contact.traitMarks,undefined);
  fly(world,pilot,1);assert.equal(contact.traitMarks,undefined,'it is marked once');
});

function disabledPrize(pilot,world,fraction=.1){
  const target=world.targets.find(item=>item.boardable);
  target.hull=target.hp=target.maxHull*fraction;Object.assign(target,{disabled:true,boardingState:'disabled',disableAttempts:1});
  Object.assign(pilot,{x:target.x,y:target.y,z:target.z-55,speed:5,docked:false});
  return target;
}
function board(world,pilot,target,now){
  boardPirate(world,pilot,{action:'plunder',targetId:target.id,attempt:(target.boardingAttempts??0)+1},now);
  advanceBoarding(world,undefined,now+BOARDING_CHANNEL_MS+1);
}
function equipIn(systemId,gradeId){
  const {pilot,world}=equip(gradeId);
  const next=quiet(createWorld(systemId));world.pilots.delete(pilot.id);next.pilots.set(pilot.id,pilot);
  return {world:next,pilot};
}

test('Cunningham Rescue Section: a first failure costs nothing, a second leaves a wreck instead of scuttling, once per 3 min',()=>{
  const {world,pilot}=equipIn('new_harbor','portMarines_u');
  world.randomPrize=()=>.99;
  const target=disabledPrize(pilot,world);
  fly(world,pilot,.1);Object.assign(pilot,{x:target.x,y:target.y,z:target.z-55,speed:5});
  const cargo=target.cargoStock??target.stock;
  board(world,pilot,target,1000);
  assert.equal(target.boardingState,'repelled');
  assert.equal(target.scuttleMs,undefined,'no charges');
  assert.equal(target.cargoStock??target.stock,cargo);
  // The second breach, with the section ready again, keeps the team and the hull.
  const first=world.targets.find(item=>item===target);first.scuttleMs=30000;
  fly(world,pilot,181);Object.assign(pilot,{x:target.x,y:target.y,z:target.z-55,speed:5});
  board(world,pilot,target,200000);
  assert.equal(target.boardingState,'wreck');
  assert.ok(target.hull>0&&!target.destroyed,'not scuttled');
  assert.equal(world.impacts.filter(event=>event.layer==='destruction').length,0);
  assert.match(pilot.account.receipt,/Team recovered/);
  assert.match(pilot.traitCue.text,/team recovered/);
  const attempts=target.boardingAttempts;
  boardPirate(world,pilot,{action:'plunder',targetId:target.id,attempt:attempts+1},250000);
  assert.equal(target.boardingState,'wreck','no further boarding attempt');
  assert.equal(snapshot(world).targets.find(item=>item.id===target.id).boardingState,'wreck');
  // A second failed breach inside the 3 min window scuttles as before.
  const second=world.targets.find(item=>item.boardable&&item!==target)??Object.assign(world.targets.find(item=>item.boardable),{});
  Object.assign(second,{id:'second-prize',x:target.x+400,hull:50,maxHull:500,boardable:true,disabled:true,boardingState:'disabled',boardingAttempts:0,stock:1,disableAttempts:1,boardingRetryAt:0});
  if(!world.targets.includes(second))world.targets.push(second);
  Object.assign(pilot,{x:second.x,y:second.y,z:second.z-55,speed:5});
  board(world,pilot,second,260000);
  assert.equal(second.boardingState,'repelled','the rescue section is on cooldown');
  assert.ok(second.scuttleMs>0,'so the charges are armed');
});

test("G'Kar's Last Watch: a successful boarding takes one extra loot roll, once per 3 min",()=>{
  const {world,pilot}=equipIn('new_harbor','regimeMarines_u');
  const rolls=[];
  attachRewardLedger(new Map([[world.systemId,world]]),Buffer.alloc(32,7));
  const real=world.sealLoot;
  world.sealLoot=(member,offer)=>{rolls.push(offer.key);return real(member,offer);};
  world.randomPrize=()=>0;
  const target=disabledPrize(pilot,world);
  fly(world,pilot,.1);Object.assign(pilot,{x:target.x,y:target.y,z:target.z-55,speed:5});
  board(world,pilot,target,1000);
  assert.equal(target.boardingState,'plundered');
  assert.equal(rolls.length,2,'the normal roll and the prize crew roll: '+rolls);
  assert.ok(rolls[1].endsWith('|prize-crew'));
  assert.ok(target.lootManifest.items.some(item=>item.prizeCrew),'the extra roll sits in the loot manifest');
  assert.match(pilot.account.receipt,/Prize crew: one extra loot roll/);
  assert.equal(pilot.traitCue.tone,'gold');
  // A second prize inside the 3 min window gets only the normal roll.
  const second=Object.assign({},world.targets.find(item=>item.boardable),{id:'second-prize',prizeKey:'second-prize',boardable:true,disabled:true,boardingState:'disabled',boardingAttempts:0,stock:1,hull:40,maxHull:400,boardingRetryAt:0,plundered:false});
  world.targets.push(second);Object.assign(pilot,{x:second.x,y:second.y,z:second.z-55,speed:5});
  rolls.length=0;board(world,pilot,second,9000);
  assert.equal(second.boardingState,'plundered');assert.equal(rolls.length,1,'prize crew is on cooldown');
});

test('Dawnline: the first shot after 3 s idle does +50 % damage, then normal',()=>{
  const {world,pilot}=equipAux('focus');
  const target=()=>({id:'t',hull:500,maxHull:500,shield:500,maxShield:500,armor:0,maxArmor:0});
  const strike=()=>{const ship=target();applyHit(ship,{...gun,damage:20,fullRange:0},0,null,{world,attackerId:pilot.id});return 500-ship.shield;};
  fly(world,pilot,4);
  fly(world,pilot,.1,{fire:true});
  assert.match(pilot.traitCue.text,/Dawnline/);
  const boosted=strike(),normal=strike();
  assert.ok(Math.abs(boosted/normal-1.5)<1e-6,boosted+' vs '+normal);
  fly(world,pilot,.1,{fire:true});
  assert.equal(strike(),normal,'firing straight on is not a first shot');
  fly(world,pilot,3.5);fly(world,pilot,.1,{fire:true});
  assert.ok(Math.abs(strike()/normal-1.5)<1e-6,'idle again, boosted again');
});

test('Stillwater: no capacitor cost for 3 s after a kill, once per 20 s',()=>{
  const {world,pilot}=equipAux('regulator');
  const kill=()=>{const ship={id:'k',hull:5,maxHull:5,shield:0,maxShield:0,armor:0,maxArmor:0};applyHit(ship,{...gun,damage:50,fullRange:0},0,null,{world,attackerId:pilot.id});return ship;};
  assert.equal(kill().hull,0);
  assert.match(pilot.traitCue.text,/Stillwater/);
  pilot.capacitor=10;fly(world,pilot,.1);assert.equal(pilot.capacitor,100,'the capacitor stays full in the window');
  fly(world,pilot,3.2);pilot.capacitor=10;fly(world,pilot,.1);assert.ok(pilot.capacitor<100);
  kill();pilot.capacitor=10;fly(world,pilot,.1);assert.ok(pilot.capacitor<100,'once per 20 s');
  fly(world,pilot,20);kill();pilot.capacitor=10;fly(world,pilot,.1);assert.equal(pilot.capacitor,100);
});

test('Spur Ghostshield: a collapse starts a 4 s relay that restores 50 %, a hit interrupts it, once per 90 s',()=>{
  const {world,pilot}=equipAux('screen');
  const collapse=()=>{pilot.shield=5;pilot.armor=pilot.maxArmor;pilot.hull=pilot.maxHull;hit(world,pilot,12);pilot.shieldDelay=1.4;};
  collapse();fly(world,pilot,.1);
  assert.ok(pilot.shield<1);assert.equal(pilot.traitFx[0].state,'active');
  fly(world,pilot,4.1);
  assert.ok(pilot.shield>=pilot.maxShield*.5-1e-6,'the relay restores half the shield');
  assert.match(pilot.traitCue.text,/restored/);
  // Interrupted relay (a fresh window is needed first).
  fly(world,pilot,90);
  collapse();fly(world,pilot,1);
  hit(world,pilot,10);
  assert.match(pilot.traitCue.text,/interrupted/);
  fly(world,pilot,5);assert.ok(pilot.shield<pilot.maxShield*.2,'no restore after an interrupt');
});

test('Wayfarer Lifeline: capacitor refills 50 % when hull drops below 25 %, once per sortie',()=>{
  const {world,pilot}=equipAux('capacitor');
  pilot.capacitor=10;pilot.hull=pilot.maxHull*.3;fly(world,pilot,.1);assert.ok(pilot.capacitor<30);
  pilot.hull=pilot.maxHull*.2;pilot.capacitor=0;fly(world,pilot,.1);
  assert.ok(pilot.capacitor>=50&&pilot.capacitor<57,'refill of 50: '+pilot.capacitor);
  assert.match(pilot.traitCue.text,/Lifeline/);
  pilot.capacitor=0;fly(world,pilot,.1);assert.ok(pilot.capacitor<20,'once per sortie');
  pilot.docked=true;fly(world,pilot,.1);pilot.docked=false;
  pilot.hull=pilot.maxHull*.2;pilot.capacitor=0;fly(world,pilot,.1);assert.ok(pilot.capacitor>=50,'a new sortie rearms it');
});

test('Redshift: breaking a missile lock gives +15 % speed for 5 s, once per 12 s',()=>{
  const {world,pilot}=equipAux('drive-speed');
  const shot=id=>({id,ownerId:'enemy',kind:'missile',lockId:pilot.id,x:pilot.x,y:pilot.y,z:pilot.z+2000});
  // The step is called directly: a hand-made missile in world.shots would be flown by the real tick.
  const run=seconds=>{for(let i=0;i<Math.round(seconds/DT);i++){pilot.input={...idle};stepUniqueTraits(world,pilot,DT);}};
  world.shots.push(shot(901));run(.1);
  assert.equal(pilot.traitMods,undefined,'a missile in flight alone does nothing');
  world.shots.length=0;run(.1);
  assert.equal(pilot.traitMods.speed,1.15);
  assert.match(pilot.traitCue.text,/Redshift/);
  run(5.2);assert.equal(pilot.traitMods,undefined);
  world.shots.push(shot(902));run(.1);world.shots.length=0;run(.1);
  assert.equal(pilot.traitMods,undefined,'once per 12 s');
  run(8);world.shots.push(shot(903));run(.1);world.shots.length=0;run(.1);
  assert.equal(pilot.traitMods.speed,1.15);
  // A missile that lands is not a broken lock.
  run(20);world.shots.push(shot(904));run(.1);pilot.shield-=5;world.shots.length=0;run(.1);
  assert.equal(pilot.traitMods,undefined);
});

// The compact exclusives: catalog outfits of tier Unique, held as a plain hardware item with a permit and fitted through the fit order.
function equipCompact(outfitId,permit){
  const {world,pilot}=equip(null);
  world.tradeRestricted=false;pilot.docked=true;pilot.portId='station';pilot.account.patrons={compact:permit};
  const item=hardwareInstance({...getFittingOutfit(outfitId),id:outfitId},'compact-trait-'+outfitId);
  assert.equal(item.rarity,'Unique');
  pilot.account.items.push(item);
  serviceOrder(pilot,{id:1,action:'fitItem',itemId:item.id},world);
  assert.ok(hardwareInstalled(pilot.account,item.id),outfitId+': '+pilot.account.receipt);
  return launch(world,pilot);
}

test('Harmonic crystal core (Held light): the first shot after 6 s without firing opens 3 s with no capacitor cost, once per 20 s',()=>{
  const {world,pilot}=equipCompact('crystalReactor','vorlon');
  assert.deepEqual(ownedTraits(pilot),['crystalReactor']);
  fly(world,pilot,2);assert.equal(pilot.traitFx[0].state,'waiting','not armed before 6 s of patience');
  fly(world,pilot,4.5);assert.equal(pilot.traitFx[0].state,'ready');
  pilot.capacitor=10;fly(world,pilot,.1,{fire:true});
  assert.match(pilot.traitCue.text,/Harmonic crystal core: held light/);
  assert.equal(pilot.capacitor,100,'the capacitor stays full in the window');
  assert.equal(pilot.traitFx[0].state,'active');
  fly(world,pilot,3.2,{fire:true});pilot.capacitor=10;fly(world,pilot,.1);assert.ok(pilot.capacitor<100,'the window closes after 3 s');
  fly(world,pilot,6.5);pilot.capacitor=10;fly(world,pilot,.1,{fire:true});assert.ok(pilot.capacitor<100,'once per 20 s');
  fly(world,pilot,13);pilot.capacitor=10;fly(world,pilot,.1,{fire:true});assert.equal(pilot.capacitor,100,'ready again after the window and a patient silence');
});

test('Living sheath shield (Quiet mending): after 5 s without damage shield recharge doubles until the next hit',()=>{
  const {world,pilot}=equipCompact('sheathShield','vorlon');
  assert.deepEqual(ownedTraits(pilot),['sheathShield']);
  pilot.shield=pilot.maxShield*.5;hit(world,pilot,5);
  fly(world,pilot,.2);assert.equal(pilot.traits.rechargeFactor,undefined,'a hit ends the mending');
  const gain=seconds=>{pilot.shield=pilot.maxShield*.2;pilot.shieldDelay=0;const start=pilot.shield;fly(world,pilot,seconds);return pilot.shield-start;};
  const plain=gain(.5);
  fly(world,pilot,4.6);
  assert.equal(pilot.traits.rechargeFactor,2);
  assert.match(pilot.traitCue.text,/Living sheath: quiet mending/);
  assert.equal(pilot.traitFx[0].state,'active');
  const mended=gain(.5);
  assert.ok(Math.abs(mended/plain-2)<.08,'mending recharge is twice the plain recharge: '+mended+' vs '+plain);
  hit(world,pilot,5);fly(world,pilot,.1);
  assert.equal(pilot.traits.rechargeFactor,undefined,'the next hit ends it');
});

test('Veil phase drive (Phase slip): a hostile missile lock veils the pilot for 4 s and its missile loses lock, once per 45 s',()=>{
  const {world,pilot}=equipCompact('phaseDrive','shadow');
  assert.deepEqual(ownedTraits(pilot),['phaseDrive']);
  assert.equal(traitVeiled(pilot),false);
  const seeker=weapons[getFittingOutfit('lightLauncher').weapon];
  const missile=id=>({id,ownerId:'hostile-raider',weaponId:getFittingOutfit('lightLauncher').weapon,primitive:'guided_projectile',kind:'missile',
    x:pilot.x+400,y:pilot.y,z:pilot.z,direction:{x:0,y:0,z:1},speed:seeker.speed??200,range:4000,traveled:0,lockId:pilot.id,birthTick:world.tick});
  world.shots.push(missile(9101));
  fly(world,pilot,.1);
  assert.equal(traitVeiled(pilot),true);
  assert.match(pilot.traitCue.text,/Veil phase drive: phase slip/);
  assert.equal(pilot.traitCue.tone,'violet');
  // The real guidance step: a veiled pilot is not steered towards, so the missile keeps its heading.
  const flying=world.shots.find(shot=>shot.id===9101);
  assert.ok(flying,'the missile is still in flight');
  assert.deepEqual(flying.direction,{x:0,y:0,z:1},'the missile lost its lock and flies straight');
  fly(world,pilot,4.1);assert.equal(traitVeiled(pilot),false,'the slip lasts 4 s');
  world.shots=world.shots.filter(shot=>shot.id!==9101);
  world.shots.push(missile(9102));fly(world,pilot,.1);
  assert.equal(traitVeiled(pilot),false,'once per 45 s');
  world.shots.length=0;fly(world,pilot,41);
  world.shots.push(missile(9103));fly(world,pilot,.1);assert.equal(traitVeiled(pilot),true,'ready again');
  // A missile of another player does not trigger it: the slip only fools hostile (NPC) guidance.
  const rival=equipCompact('phaseDrive','shadow');
  rival.world.pilots.set('rival-pilot',{...rival.pilot,id:'rival-pilot'});
  rival.world.shots.push({...missile(9201),ownerId:'rival-pilot',lockId:rival.pilot.id});
  stepUniqueTraits(rival.world,rival.pilot,DT);
  assert.equal(traitVeiled(rival.pilot),false);
});

test('Latchkey Breach Guidance: the first hatch survey counts double',()=>{
  const {world,pilot}=equipAux('plunder-chance','gateScanner');
  const next=createWorld('new_harbor');world.pilots.delete(pilot.id);next.pilots.set(pilot.id,pilot);
  const target=disabledPrize(pilot,next);
  fly(next,pilot,.1);Object.assign(pilot,{x:target.x,y:target.y,z:target.z-120,speed:5});
  const base=boardingModifiers({...target,hatchBearings:[{x:0,y:0,z:1}]},{...pilot,account:{...pilot.account,installedItemId:undefined}}).scans;
  assert.equal(base,6,'without the item the first reading is worth 6 points');
  scanHatch(next,pilot,{targetId:target.id});
  assert.equal(target.hatchBearings.length,1);
  assert.match(pilot.traitCue.text,/Latchkey/);
  assert.equal(boardingModifiers(target,pilot).scans,6+6,'with Latchkey the first reading counts double');
  assert.equal(boardingModifiers({...target,hatchBearings:[]},pilot).scans,0);
  assert.ok(boardingChance(target,pilot)<=.95);
});
