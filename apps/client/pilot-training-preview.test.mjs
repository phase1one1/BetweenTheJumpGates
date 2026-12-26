import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,stepPilotMotion} from '../../packages/sim/flight.mjs';
import {describeLoadout,getFittingOutfit,replacementPreview,resolvePilotLoadoutSafe,weapons} from '../../packages/sim/flight-content.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {poolOf} from '../../packages/sim/item-affixes.mjs';
import {applyPilotTrainingWeapon,derivePilotTrainingEffects,validatePilotTrainingRanks} from '../../packages/sim/pilot-training.mjs';
import {overdriveProfile} from '../../packages/sim/overdrive.mjs';
import {stepOverdrive} from '../../packages/sim/overdrive.mjs';
import {requestPilotTechniqueForWorld} from '../../packages/sim/pilot-training-runtime.mjs';
import {cardModel} from './outfit-card-model.mjs';

const beamRanks={'beam-1':5,'beam-2':5,'beam-3':5,'charge-1':5,'charge-2':5};
const flightRanks={'drive-1':5,'drive-2':5,'jets-1':5,'jets-2':5,'jets-3':1,'veteran-1':5,'veteran-2':5,'active-1':5};
const missileShieldRanks={'missile-1':5,'missile-2':5,'missile-3':5,'shield-1':5,'shield-2':5,'shield-3':5};
function setup(loadout,ranks){assert.equal(validatePilotTrainingRanks(ranks,40).ok,true);const world=createWorld();addPilot(world,'p','Pilot',loadout);const pilot=world.pilots.get('p');pilot.account.training={ranks};return {world,pilot,fit:resolvePilotLoadoutSafe(pilot)};}
const row=(card,key)=>card.training?.rows.find(entry=>entry.key===key);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);

test('real unique affixes are applied before training and both snapshot rank shapes agree',()=>{
  const ranks=beamRanks,{pilot,fit}=setup('kestrel-interceptor',ranks),grade=hardwareGrades().find(x=>x.id==='laserHead_u');
  const unique=hardwareInstance(grade,'pilot-preview-high',{affixes:[{key:'damage',value:8,main:true},...poolOf('laserHead').map(x=>({key:x.key,value:x.unique[1]}))]});
  const before=structuredClone(unique),outfit=getFittingOutfit(unique.outfitId),weapon=weapons[outfit.weapon],original=structuredClone(weapon);
  const model=cardModel(unique,{fit,pilot,mountId:fit.hull.mounts.find(m=>m.offset).id});
  const expected=applyPilotTrainingWeapon(weapon,ranks,{kind:'beam',energyWeapon:true});
  near(row(model,'range').effective,expected.range);near(row(model,'fullRange').effective,expected.fullRange);
  near(row(model,'energy').effective,expected.energyCost);
  const snapshot={...pilot,training:{ranks},account:{...pilot.account,training:undefined}};
  assert.deepEqual(cardModel(unique,{fit,pilot:snapshot,mountId:fit.hull.mounts.find(m=>m.offset).id}).training,model.training);
  assert.deepEqual(unique,before);assert.deepEqual(weapon,original);
});

test('ship preview agrees with real fighter and heavy flight at ordinary power and separates timed overdrive',()=>{
  for(const hull of ['kestrel-interceptor','frontier-hauler']){
    const {world,pilot,fit}=setup(hull,flightRanks),drive=fit.installed.find(x=>x.mountId==='drive');assert.ok(drive,hull);
    const card=cardModel({id:drive.id},{fit,pilot,installed:true});
    const expectedSpeed=row(card,'speed').effective;assert.ok(expectedSpeed>row(card,'speed').fitted,hull);
    pilot.overdrive=false;pilot.input={...pilot.input,thrust:0,strafe:0,lift:0,brake:false};stepPilotMotion(pilot,.01);
    near(pilot.speedLimit,expectedSpeed);
    const jets=fit.installed.find(x=>x.mountId==='thrusters'),jetCard=cardModel({id:jets.id},{fit,pilot,installed:true});
    const lateral=row(jetCard,'lateral').effective;Object.assign(pilot,{vx:0,vy:0,vz:0,yaw:0,pitch:0,roll:0});
    pilot.input={...pilot.input,thrust:0,strafe:1,lift:0,brake:false};stepPilotMotion(pilot,.01);near(pilot.vx/.01,lateral);
    const wind=row(card,'windSpeed'),profile=overdriveProfile(fit.drive);
    near(wind.effective,expectedSpeed*(1+profile.speed)*1.25);assert.match(wind.condition,/Second Wind active/);
    Object.assign(pilot,{vx:0,vy:0,vz:0,overdrive:false,docked:false,capacitor:100});
    pilot.input={...pilot.input,thrust:1,strafe:0,overdrive:true};stepOverdrive(world,pilot,1/30);
    assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind',{duel:false,aimAssist:true,lifecycleSafe:true}).accepted,true);
    stepPilotMotion(pilot,.01);near(pilot.speedLimit,wind.effective);
  }
});

test('high-roll Unique drive preview matches its resolved candidate fit in actual flight',()=>{
  for(const hull of ['kestrel-interceptor','frontier-hauler']){
    const {world,pilot,fit}=setup(hull,flightRanks),grade=hardwareGrades().find(x=>x.id==='courierDrive_u');
    const item=hardwareInstance(grade,'high-drive-'+hull,{affixes:[{key:'speedMultiplier',value:.14,main:true},...poolOf('courierDrive').map(x=>({key:x.key,value:x.unique[1]}))]});
    const card=cardModel(item,{fit,pilot}),preview=replacementPreview(fit,item.outfitId,true),candidate=preview.fit??preview.projected;
    assert.ok(candidate);assert.ok(row(card,'speed')&&row(card,'windSpeed'));
    pilot.loadoutId=candidate.id;assert.equal(resolvePilotLoadoutSafe(pilot).drive.driveSupportedSpeedMps,candidate.drive.driveSupportedSpeedMps);
    Object.assign(pilot,{vx:0,vy:0,vz:0,overdrive:false,docked:false,capacitor:100});
    pilot.input={...pilot.input,thrust:1,strafe:0,lift:0,brake:false,overdrive:true};stepOverdrive(world,pilot,1/30);
    assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind',{duel:false,aimAssist:true,lifecycleSafe:true}).accepted,true);
    stepPilotMotion(pilot,.01);near(pilot.speedLimit,row(card,'windSpeed').effective);
  }
});

test('missile and shield previews use candidate fit and preserve the hard damage cap',()=>{
  const ranks=missileShieldRanks,{pilot,fit}=setup('kestrel-interceptor',ranks);
  const launcher=cardModel({id:'mediumLauncher'},{fit,pilot,mountId:fit.hull.mounts.find(m=>m.offset).id});
  const missile=row(launcher,'damage');assert.ok(missile);near(missile.effective,missile.fitted*1.25);
  near(row(launcher,'turnRate').effective,row(launcher,'turnRate').fitted*1.33);
  const shield=cardModel({id:'compactScreen'},{fit,pilot});
  const projected=replacementPreview(fit,'compactScreen',true),next=projected.fit??projected.projected;
  assert.ok(next);near(row(shield,'shield').effective,next.shield*1.2);
  assert.match(row(shield,'lowShield').condition,/Below 30%/);
  assert.equal(derivePilotTrainingEffects(ranks,{shieldRatio:.2}).shieldRecharge,.33);
  const fittedRecovery=shield.comparison.ship.find(x=>x.label==='Shield recovery'),trainedRecovery=shield.skillComparison.ship.find(x=>x.label==='Shield recovery');
  assert.ok(fittedRecovery&&trainedRecovery);assert.ok(parseFloat(trainedRecovery.text)>parseFloat(fittedRecovery.text));
  assert.ok(cardModel({id:'defenseLaser'},{fit,pilot}).training.unavailable);
  const heavy=setup('caravan-hauler',ranks);
  const sideGun=cardModel({id:'mediumLauncher'},{fit:heavy.fit,pilot:heavy.pilot,mountId:'broadside-port-1'});
  assert.equal(sideGun.training.unavailable,undefined);
  near(row(sideGun,'damage').effective,row(sideGun,'damage').fitted*1.25);
  assert.ok(sideGun.skillComparison.isNew);assert.doesNotMatch(JSON.stringify(sideGun.skillComparison),/undefined|NaN/);
  const trained=setup('caravan-hauler',beamRanks);
  const turret=cardModel({id:'lumenTurret'},{fit:trained.fit,pilot:trained.pilot,mountId:'broadside-port-1'});
  assert.ok(row(turret,'fullRange'),'trigger-controlled turret retains beam training on a side mount');
});
