import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,stepPilotMotion} from './flight.mjs';
import {describeLoadout,replacementPreview,getFittingOutfit} from './flight-content.mjs';
import {applyHit} from './combat-strike.mjs';
import {stepOverdrive} from './overdrive.mjs';
import {stepEliteUtilities} from './elite-utility-traits.mjs';
import {createRegion,regionalState} from './regional.mjs';
import {advanceBoarding,boardPirate,boardingChance,boardingDistance,scanHatch,prizeRunner} from './boarding.mjs';
import {recoverableAmmo} from './boarding-ammo.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';
import {eliteCourierExit,elitePhaseGuidanceBlocked,eliteSystemCapacitorFactor,eliteSystemDrive,eliteSystemEnergyDischarge,eliteSystemHitBegin,eliteSystemHitEnd,
  eliteSystemMotion,eliteSystemRechargeFactor,eliteSystemShieldDamage,eliteSystemShieldDelay,stepEliteSystemTraits} from './elite-system-traits.mjs';
import {eliteSurveyView,recordEliteGateWakes,stepEliteSurvey} from './elite-survey-traits.mjs';
import {beaconKit,launchBeacon} from './hyperspace-beacons.mjs';
import {beaconRangeOf,nearestReference,travelBoost} from './hyperspace-lane.mjs';
import {hyperLockRangeM} from './hyperspace-pull.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {rangerFitId} from './white-star.mjs';
import {vorlonFighterFitId} from './vorlon-ships.mjs';

const dt=1/TICK_HZ;
const input={thrust:0,strafe:0,lift:0,turn:0,look:0,roll:0,brake:false};
const thermal={damageType:'thermal'},kinetic={damageType:'impact'};

function equip(...ids){
  const world=createWorld();
  const frame=ids.includes('rangerScreen')?rangerFitId:ids.includes('vorlonSheath')?vorlonFighterFitId:'meridian-courier';
  addPilot(world,'elite','Elite Test Pilot',frame);
  const pilot=world.pilots.get('elite');
  pilot.account.items=[];
  let fit=describeLoadout(pilot.loadoutId);
  const bindings={};
  for(const id of ids){
    const item=eliteInstanceForBase(id,'item-'+id);
    assert.ok(item, id+' has a real catalogue instance');
    const preview=replacementPreview(fit,item.outfitId,true);
    assert.ok(preview.fit,id+' fits: '+preview.limits.join(', '));
    fit=preview.fit;
    const mountId=fit.installed.find(part=>part.id===item.outfitId).mountId;
    pilot.account.items.push(item);
    bindings[mountId]={itemId:item.id,mount:mountId};
  }
  pilot.loadoutId=fit.id;
  pilot.account.hardwareMounts=bindings;
  Object.assign(pilot,{docked:false,jump:null,input:{...input},x:0,y:0,z:0,yaw:0,pitch:0,speed:0,speedLimit:100,maxShield:fit.shield,shield:fit.shield,power:'balanced'});
  world.targets=[];world.traffic=[];
  return {world,pilot,fit};
}

function advance({world,pilot},seconds=dt,control={}){
  pilot.input={...input,...control};
  for(let tick=0;tick<Math.round(seconds*TICK_HZ);tick++){
    world.tick++;
    stepEliteSystemTraits(world,pilot,dt);
  }
}

function hit(rig,weapon,remaining,contact={x:0,y:0,z:5},hull=rig.pilot.hull){
  const {world,pilot}=rig,source={world};
  const hit=eliteSystemHitBegin(pilot,weapon,source,contact);
  if(hit?.absorbed)return hit;
  pilot.shield=remaining;
  pilot.hull=hull;
  eliteSystemHitEnd(pilot,weapon,source,hit,remaining>0?'shield':'armor');
  return hit;
}

test('Orion restarts the shield after spillover has already resolved, then shortens only its delay during the window',()=>{
  const rig=equip('compactScreen'),{world,pilot}=rig;
  const hull=pilot.hull-4;
  hit(rig,thermal,0,undefined,hull);
  const unique=getFittingOutfit('compactScreen_u');
  assert.ok(pilot.shield+pilot.maxShield>=unique.shield*1.25*1.25,'a collapse saves at least 25% more shield HP than the ordinary 25% restart');
  assert.equal(pilot.hull,hull);
  assert.equal(eliteSystemShieldDelay(pilot,2,world),1);
  hit(rig,thermal,0);
  assert.equal(pilot.shield,0);
  advance(rig,6);
  assert.equal(eliteSystemShieldDelay(pilot,2,world),2);
});

test('Mailrunner guard spends from a fixed pool and ends after its escape window',()=>{
  const rig=equip('courierScreen'),{world,pilot}=rig;
  pilot.shield=pilot.maxShield*.25;
  pilot.overdrive=true;
  advance(rig);
  assert.equal(pilot.eliteSystemFx.overdriveCost,1.1);
  const pool=pilot.maxShield*.45;
  assert.ok(Math.abs(eliteSystemShieldDamage(pilot,thermal,{world},pool+10,1).damage-10)<1e-8);
  assert.equal(eliteSystemShieldDamage(pilot,thermal,{world},1,1),undefined);
  advance(rig,6);
  assert.equal(pilot.eliteSystemFx.overdriveCost,undefined);
});

test('Stationkeeper takes its cue from the selected ward’s hit and saves more than it costs',()=>{
  const rig=equip('escortScreen'),{world,pilot}=rig;
  const ward={id:'ward',name:'Ward',x:1100,y:0,z:0,hull:25,shield:20,maxShield:20,wardCovered:true};
  world.traffic.push(ward);
  pilot.input.pdTarget='traffic:ward';
  const before=pilot.shield;
  assert.equal(eliteSystemShieldDamage(ward,thermal,{world},10,1).damage,6);
  assert.ok(pilot.shield<before&&pilot.shield>before-4);
  assert.equal(eliteSystemShieldDamage({...ward,id:'other'},thermal,{world},10,1),undefined);
});

test('Facet crossfire recovery covers the Shift-Change shield penalty only while active',()=>{
  const rig=equip('fusionReactor','latticeShield'),{pilot,world}=rig;
  pilot.capacitor=15;
  advance(rig);
  pilot.power='weapons';
  advance(rig);
  assert.ok(eliteSystemCapacitorFactor(pilot)>1 && eliteSystemRechargeFactor(pilot)<1);
  const attack=z=>eliteSystemHitBegin(pilot,thermal,{world},{x:0,y:0,z});
  assert.equal(attack(5).absorbed,false);
  assert.equal(attack(-5).absorbed,true);
  advance(rig);
  assert.ok(eliteSystemRechargeFactor(pilot)>1 && eliteSystemCapacitorFactor(pilot)>1);
  advance(rig,5.2);
  assert.ok(eliteSystemRechargeFactor(pilot)<1);
});

test('Facet Recirculator needs opposing bearings and recharges only during its timed window',()=>{
  const rig=equip('latticeShield'),{world,pilot}=rig;
  hit(rig,thermal,pilot.shield/2);
  assert.equal(eliteSystemHitBegin(pilot,thermal,{world},{z:4,x:0,y:1}).absorbed,false);
  advance(rig,2.5);
  assert.equal(eliteSystemHitBegin(pilot,thermal,{world},{z:-5,x:0,y:0}).absorbed,true);
  assert.ok(pilot.shield>pilot.maxShield/2);
  advance(rig);
  assert.equal(eliteSystemRechargeFactor(pilot),2);
  assert.equal(eliteSystemHitBegin(pilot,thermal,{world},{z:5,x:0,y:0}).absorbed,false);
  advance(rig,6);
  assert.equal(eliteSystemRechargeFactor(pilot),1);
});

test('Living Counterweave distinguishes the learned type from another damage type and only changes shield scaling',()=>{
  const rig=equip('sheathShield'),{world,pilot}=rig;
  hit(rig,thermal,pilot.maxShield*.7);
  assert.deepEqual(eliteSystemShieldDamage(pilot,thermal,{world},10,1),{damage:10,scale:.4});
  assert.deepEqual(eliteSystemShieldDamage(pilot,kinetic,{world},10,1),{damage:10,scale:1.1});
  advance(rig,9);
  assert.equal(eliteSystemShieldDamage(pilot,thermal,{world},10,1),undefined);
});

test('Ranger Return Circuit front-loads recovery during the delay and stops after four eligible seconds',()=>{
  const rig=equip('rangerScreen'),{pilot}=rig;
  pilot.overdrive=true;
  pilot.shield=pilot.maxShield*.2;
  pilot.capacitor=60;
  advance(rig);
  pilot.overdrive=false;
  pilot.shieldDelay=1;
  advance(rig,.5);
  assert.equal(pilot.capacitor,40);
  assert.ok(pilot.shield>pilot.maxShield*.3);
  pilot.shieldDelay=0;
  advance(rig,5);
  assert.ok(Math.abs(pilot.shield/pilot.maxShield-.65)<1e-8);
});

test('Pericardial Fold ignores chip damage and pays only for a meaningful hit',()=>{
  const rig=equip('vorlonSheath'),{world,pilot}=rig;
  pilot.capacitor=60;
  hit(rig,thermal,pilot.maxShield*.3);
  const weapon={...thermal,damage:35,fullRange:10,range:1000,endDamage:.05};
  applyHit(pilot,weapon,1000,null,{world});
  assert.equal(pilot.capacitor,60);
  const before=pilot.shield;
  applyHit(pilot,weapon,1,null,{world});
  assert.equal(pilot.shield,before);
  assert.equal(pilot.capacitor,40);
  applyHit(pilot,weapon,1,null,{world});
  assert.ok(pilot.shield<before);
  advance(rig);
  assert.equal(eliteSystemRechargeFactor(pilot),1);
});

test('the three reactor signatures use the selected power inputs, hit threshold and discharge event',()=>{
  const fusion=equip('fusionReactor');
  fusion.pilot.power='balanced';fusion.pilot.capacitor=45;
  advance(fusion);
  fusion.pilot.power='weapons';
  advance(fusion);
  assert.equal(eliteSystemCapacitorFactor(fusion.pilot),1.9);
  assert.equal(eliteSystemRechargeFactor(fusion.pilot),.9);

  const house=equip('houseReactor');
  house.pilot.capacitor=5;
  hit(house,thermal,0,undefined,house.pilot.maxHull*.55);
  assert.equal(house.pilot.capacitor,30);
  advance(house);
  assert.equal(eliteSystemDrive(house.pilot,house.fit.drive).reactorAvailableW,house.fit.drive.reactorAvailableW*1.35);
  assert.equal(eliteSystemRechargeFactor(house.pilot),1);

  const resonant=equip('crystalReactor');
  advance(resonant,1);
  eliteSystemEnergyDischarge(resonant.world,resonant.pilot);
  advance(resonant);
  assert.equal(eliteSystemCapacitorFactor(resonant.pilot),1);
  advance(resonant,3);
  eliteSystemEnergyDischarge(resonant.world,resonant.pilot);
  advance(resonant);
  assert.equal(eliteSystemCapacitorFactor(resonant.pilot),2.6);
});

test('dispatch braking and missile reversal require their actual inputs',()=>{
  const dispatch=equip('houseDrive');
  dispatch.pilot.overdrive=true;advance(dispatch,2.1,{thrust:1});
  dispatch.pilot.overdrive=false;advance(dispatch,.1,{brake:true});
  assert.ok(dispatch.pilot.eliteSystemFx.braking>1);
  const phase=equip('phaseDrive');
  advance(phase,.2,{strafe:1});
  const shot={id:1,primitive:'guided_projectile',lockId:phase.pilot.id,ownerId:'raider'};
  phase.world.shots.push(shot);
  advance(phase,.1,{strafe:1});
  assert.equal(shot.lockId,phase.pilot.id);
  assert.equal(elitePhaseGuidanceBlocked(phase.world,phase.pilot,shot),true);
  assert.equal(phase.pilot.eliteSystemFx.lateral,1.38);
  advance(phase,.1,{strafe:-1});
  assert.ok(phase.pilot.eliteSystemFx.lateral>1.38);
  assert.equal(eliteSystemRechargeFactor(phase.pilot),1);
  advance(phase,6.1);
  assert.equal(elitePhaseGuidanceBlocked(phase.world,phase.pilot,shot),false);
});

test('the thruster signatures alter only the selected axes',()=>{
  const cradle=equip('vernierJets');
  advance(cradle,1.1,{brake:true});
  assert.equal(cradle.pilot.eliteSystemFx.drift,1.6);
  cradle.pilot.speed=80;advance(cradle);
  assert.equal(cradle.pilot.eliteSystemFx.yaw,1);
  assert.ok(cradle.pilot.eliteSystemFx.roll<1);
  const tug=equip('pivotJets');
  tug.pilot.eliteSystemFx=undefined;
  advance(tug,.4,{brake:true});
  assert.equal(tug.pilot.eliteSystemFx.lateral,.9);
  assert.equal(tug.pilot.eliteSystemFx.roll,1.45);
  assert.equal(tug.pilot.eliteSystemFx.yaw,tug.fit.massKg>=tug.fit.hull.outfitMassKg*.7?2:1);
  assert.equal(tug.pilot.eliteSystemFx.pitch,tug.pilot.eliteSystemFx.yaw);
  const gimbal=equip('gimbalJets');
  advance(gimbal,.5,{strafe:1});
  advance(gimbal,.1,{strafe:-1});
  Object.assign(gimbal.pilot,{yawLimit:1,pitchLimit:1,rollLimit:1});
  eliteSystemMotion(gimbal.pilot,{lateralAcceleration:0,braking:0,driftCorrection:0});
  assert.equal(gimbal.pilot.yawLimit,1.5);
  assert.equal(gimbal.pilot.pitchLimit,1.5);
});

test('scanner reports prioritize visible champions and update only while a tracked contact stays visible',()=>{
  const gate=equip('gateScanner');
  const ships=Array.from({length:12},(_,i)=>({id:'ship-'+i,name:'Ship '+i,hull:10,x:0,y:0,z:10+i,vx:0,vy:0,vz:10}));
  gate.world.targets=[{...ships[0],id:'hidden',darkContact:true},{...ships[0],id:'ace',captainTier:'champion',z:5000},...ships];
  recordEliteGateWakes(gate.world,gate.pilot);
  const view=eliteSurveyView(gate.world,gate.pilot);
  assert.equal(view.gateWakes.length,12);
  assert.equal(view.gateWakes[0].id,'ace');
  assert.ok(view.gateWakes.every(row=>row.id!=='hidden'&&row.heading===0));
  assert.ok(view.gateWakes.every(row=>row.speed===10));
  const parallax=equip('listeningArray');
  parallax.world.targets=[ships[0]];
  parallax.pilot.input.pdTarget='targets:'+ships[0].id;
  for(let i=0;i<1.5*TICK_HZ;i++){
    parallax.world.tick++;
    stepEliteSurvey(parallax.world,parallax.pilot,dt);
  }
  const estimate=eliteSurveyView(parallax.world,parallax.pilot);
  assert.equal(estimate.parallaxEstimate.id,ships[0].id);
  assert.equal(estimate.parallaxEstimate.closing,-10);
  assert.equal(estimate.intel,undefined);
  ships[0].vz=-20;
  parallax.world.tick+=TICK_HZ;
  stepEliteSurvey(parallax.world,parallax.pilot,dt);
  assert.equal(eliteSurveyView(parallax.world,parallax.pilot).parallaxEstimate.closing,20);
  ships[0].shrouded=true;
  stepEliteSurvey(parallax.world,parallax.pilot,dt);
  assert.equal(eliteSurveyView(parallax.world,parallax.pilot).parallaxEstimate,undefined);
});

test('Farpost extends the first off-lane buoy temporarily and preserves an existing fifth reserve',()=>{
  const {pilot}=equip('navBeaconLauncher');
  pilot.account.ammoReserve={navBeacon:5};
  const member=pilot.hyper={state:'lane',slot:1,u:18000,v:0,s:0,carry:0,zone:'lost'};
  const instance={tick:0,totalMilli:4000};
  const beacon=launchBeacon(instance,pilot);
  assert.equal(beaconRangeOf(instance,beacon),18000);
  assert.equal(beaconKit(pilot).carried,4);
  assert.equal(member.beaconCooldown,3);
  assert.equal(pilot.account.ammoReserve.navBeacon,4);
  instance.tick=36*TICK_HZ;
  assert.equal(beaconRangeOf(instance,beacon),14500);
  assert.equal(nearestReference(instance,member,member.u+15000,0,0).kind,'beam');
  const courier={eliteCourierMountId:'drive',rating:1,zone:'clear'};
  assert.equal(travelBoost(instance,courier,0,0,0).forwardThrust,1.35);
  assert.ok(hyperLockRangeM(courier)<hyperLockRangeM({zone:'clear'}));
});

test('a recovered Blue Lane drive adds a temporary exit burst to actual flight',()=>{
  const rig=equip('courierDrive'),{world,pilot}=rig;
  advance(rig);stepPilotMotion(pilot,dt);
  const cruise=pilot.speedLimit;
  eliteCourierExit(world,pilot);
  advance(rig);stepPilotMotion(pilot,dt);
  assert.ok(pilot.speedLimit>cruise);
  advance(rig,6);stepPilotMotion(pilot,dt);
  assert.equal(pilot.speedLimit,cruise);
});

test('Estate Dispatch retro thrust offsets Debris Curtain braking drag after a paid burn',t=>{
  function stop(burn){
    const {world,pilot}=equip('houseDrive','ablativePlating');
    function step(control){
      world.tick++;
      pilot.input={...input,...control};
      stepOverdrive(world,pilot,dt);
      stepEliteUtilities(world,pilot,dt);
      stepEliteSystemTraits(world,pilot,dt);
      stepPilotMotion(pilot,dt);
    }
    for(let i=0;i<65;i++)step({thrust:1,overdrive:burn});
    if(burn)assert.ok(pilot.overdrive&&pilot.capacitor<100);
    Object.assign(pilot,{vz:180,speed:180,z:0});
    for(let i=0;i<200&&pilot.speed>0;i++)step({brake:true});
    assert.equal(pilot.speed,0);
    assert.ok(pilot.eliteUtilityFx.braking<1);
    return pilot.z;
  }
  const standard=stop(false),boosted=stop(true);
  t.diagnostic('Meridian stopping distance from 180 m/s with Debris Curtain, before and after burn: '+standard.toFixed(2)+' m, '+boosted.toFixed(2)+' m');
  assert.ok(boosted<standard*.8);
});

function boardedRig(marines,distance){
  const rig=equip('gateScanner',marines),{world,pilot}=rig;
  const target=prizeRunner({id:'prize',name:'Prize',kind:'raider',hullId:'dagkar',x:0,y:0,z:distance,yaw:0,pitch:0,roll:0,hull:15,maxHull:100},1,'station','prize','Prize');
  Object.assign(target,{disabled:true,boardingState:'disabled'});
  world.traffic=[target];
  scanHatch(world,pilot,{targetId:target.id});
  assert.equal(target.hatchBearings?.length,1);
  return {...rig,target};
}

test('Gatepost surveys real hatches and sees only detectable traffic one hop away',()=>{
  const {pilot}=boardedRig('portMarines',90);
  const region=createRegion();
  region.get('epsilon').pilots.set(pilot.id,pilot);
  const local=region.get('new_harbor');
  local.traffic.push({id:'local',name:'A visible trader',x:0,y:0,z:0,hull:50},
    {id:'secret',name:'A hidden contact',x:0,y:0,z:0,hull:50,shrouded:true});
  const state=regionalState(region,pilot.id);
  assert.equal(state.scannerHops,1);
  const contacts=state.shipIntel.find(row=>row.systemId===local.systemId).contacts;
  assert.ok(contacts.some(row=>row.name==='A visible trader'));
  assert.ok(!contacts.some(row=>row.name==='A hidden contact'));
});

test('Medbay takes the cost out of one failed boarding at ordinary range; the next failure arms the charges',()=>{
  const {world,pilot,target}=boardedRig('portMarines',170);
  const distance=boardingDistance(pilot,target);
  assert.ok(distance>70&&distance<=150,'actual range '+distance);
  world.randomPrize=()=>.999;
  const cargo=target.cargoStock;
  boardPirate(world,pilot,{action:'plunder',targetId:target.id},0);
  assert.equal(target.boardingEndsAt,3000);
  advanceBoarding(world,undefined,3000);
  assert.ok(target.hull>0&&target.boardable&&!target.plundered);
  assert.equal(target.scuttleMs,undefined);assert.equal(target.cargoStock,cargo);
  boardPirate(world,pilot,{action:'plunder',targetId:target.id,attempt:2},3050);
  assert.equal(target.boardingAttempts,1,'the repelled team needs its six seconds first');
  boardPirate(world,pilot,{action:'plunder',targetId:target.id,attempt:2},9100);
  advanceBoarding(world,undefined,12200);
  assert.equal(target.boardingAttempts,2);
  assert.ok(target.scuttleMs>0,'the rescue is spent: this failure counts');
});

test('Soft Capture keeps a faster surveyed Sapper breach at the 95% cap and recovers only remaining ammunition',()=>{
  const {world,pilot,target}=boardedRig('regimeMarines',90);
  const item=eliteInstanceForBase('plunder-chance','guidance');
  pilot.account.items.push(item);
  pilot.account.installedItemId=item.id;
  assert.equal(boardingChance(target,pilot),.95);
  target.mainAmmo=7;
  const ordinary=recoverableAmmo(target)[0].quantity;
  world.randomPrize=()=>0;
  boardPirate(world,pilot,{action:'plunder',targetId:target.id},0);
  assert.equal(target.boardingEndsAt,1500);
  advanceBoarding(world,undefined,1500);
  const recovered=target.lootManifest.ammo[0].quantity;
  assert.ok(recovered>ordinary&&recovered<=target.mainAmmo);
  assert.equal(target.boardingAttempts,1);
  assert.deepEqual(recoverableAmmo({...target,mainAmmo:0},true),[]);
});
