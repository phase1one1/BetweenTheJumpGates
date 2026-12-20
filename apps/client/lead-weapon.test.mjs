import test from 'node:test';
import assert from 'node:assert/strict';
import {weapons,flightLoadouts,describeLoadout,replacementFit} from '../../packages/sim/flight-content.mjs';
import {addPilot,createWorld,stepPilotMotion} from '../../packages/sim/flight.mjs';
import {meditationTuning} from '../../packages/sim/pilot-training-active.mjs';
import {activeSecondaryWeapons} from '../../packages/sim/secondary-select.mjs';
import {swivels} from '../../packages/sim/fixed-weapon-sight.mjs';
import {assistSteering,aimError,markerRadius} from './aim-assist.mjs';
import {projectileLead} from './projectile-lead.mjs';
import {givesLead,leadWeapon,leadPrimitives,projectileAim} from './lead-weapon.mjs';

const origin={x:0,y:0,z:0,direction:{x:0,y:0,z:1}};
const still={vx:0,vy:0,vz:0};
const entries=Object.keys(weapons).map(id=>[id,weapons[id]]);

test('manually aimed projectile weapons qualify for the lead pip and yield a solution',()=>{
  const qualifying=entries.filter(([,w])=>w.primitive!=='beam' && w.primitive!=='guided_projectile' && !w.pointDefense && !w.trackingTurret);
  assert.ok(qualifying.length>=20,'the catalogue has many projectile weapons');
  for(const [id,weapon] of qualifying){
    assert.ok(leadPrimitives.includes(weapon.primitive),id+' has an unexpected primitive '+weapon.primitive);
    assert.equal(givesLead(weapon),true,id+' should show the lead');
    const lead=projectileLead(origin,still,{x:0,y:0,z:300},[40,0,0],weapon);
    assert.ok(lead,id+' (speed '+weapon.speed+') has a lead solution on a crossing target');
    assert.ok(lead.x>0 && lead.boreDistance>0,id+' leads ahead of the target');
  }
});

test('beams, guided rounds, tracking turrets and point defense never show a lead',()=>{
  for(const [id,weapon] of entries){
    if(weapon.primitive==='beam' || weapon.primitive==='guided_projectile' || weapon.pointDefense || weapon.trackingTurret)assert.equal(givesLead(weapon),false,id);
  }
});

test('every ship fit with a projectile gun in its primary or active secondary group gets a lead weapon',()=>{
  let checked=0,withLead=0;
  for(const {id} of flightLoadouts){
    const fit=describeLoadout(id);
    // A tracking turret aims itself, so only a fixed main beam keeps the pip off the side guns.
    const fixedBeam=w=>w?.primitive==='beam' && !w.trackingTurret && !w.supportGun && !w.pointDefense;
    const beamLed=fit.primary?.trackingTurret?fit.weaponGroups.primary.some(fixedBeam):fit.primary?.primitive==='beam';
    const expected=[fit.primary,...fit.weaponGroups.primary.filter(w=>!(beamLed && w.supportGun)),...activeSecondaryWeapons({},fit)].find(w=>givesLead(w) && !swivels(fit,{},w));
    const picked=leadWeapon(fit,{},undefined);
    assert.equal(picked?.mountId,expected?.mountId,id);
    checked++;if(picked)withLead++;
  }
  assert.ok(checked>10 && withLead>5,'checked '+checked+' fits, '+withLead+' with a lead');
});

test('the White Star shows the lead for its pulse cannons although its primary is a beam',()=>{
  const fit=describeLoadout('white-star-ranger');
  assert.equal(fit.primary.primitive,'beam');
  const picked=leadWeapon(fit,{},undefined);
  assert.equal(picked?.id,'rangerFusion');
  assert.equal(picked.primitive,'projectile');
});

test('a laser turret leaves the lead marker to manually aimed side guns',()=>{
  const fit=describeLoadout('vorchan-fleet');
  const support=fit.weaponGroups.primary.find(w=>w.supportGun&&givesLead(w));
  assert.ok(support);
  const primary=weapons.lumenTracking;
  assert.equal(leadWeapon({primary,weaponGroups:{primary:[primary,support],secondary:[]}},{}),support);
});

test('side guns never take the lead marker from a warship whose main guns are beams',()=>{
  for(const hullId of ['omega','omega-hybrid','thentus','gquan','octurion']){
    const fit=describeLoadout(hullId+'-fleet');
    assert.equal(fit.primary.primitive,'beam',hullId);
    assert.ok(fit.weaponGroups.primary.some(w=>w.supportGun && givesLead(w)),hullId+' has projectile side guns on the trigger');
    assert.ok(!leadWeapon(fit,{},undefined)?.supportGun,hullId);
  }
  for(const hullId of ['vorchan','hyperion']){
    const fit=describeLoadout(hullId+'-fleet'),picked=leadWeapon(fit,{},undefined);
    assert.equal(picked?.mountId,fit.primary.mountId,hullId+' leads for its main gun');
    assert.ok(!picked.supportGun,hullId);
  }
});

test('a primary trigger mixing a beam and a projectile gun keeps the lead for the projectile (owner 2026-11-27)',()=>{
  const beam={id:'b',primitive:'beam',range:900},gun={id:'g',primitive:'projectile',speed:700,range:1000};
  assert.equal(leadWeapon({primary:beam,weaponGroups:{primary:[gun,beam],secondary:[]}},{},undefined),gun,'beam as the trigger weapon');
  assert.equal(leadWeapon({primary:gun,weaponGroups:{primary:[beam,gun],secondary:[]}},{},undefined),gun,'projectile as the trigger weapon');
});

test('a winding secondary takes the pip; the primary wins over an idle secondary',()=>{
  const fit={primary:{id:'a',primitive:'projectile',speed:700,range:1000},weaponGroups:{secondary:[{id:'r',primitive:'charged_projectile',speed:5000,range:5000}]}};
  const rail=fit.weaponGroups.secondary[0];
  assert.equal(leadWeapon(fit,{},rail),rail);
  assert.equal(leadWeapon(fit,{},undefined),fit.primary);
  assert.equal(leadWeapon({...fit,primary:{primitive:'beam'}},{},undefined),rail);
  assert.equal(leadWeapon({primary:{primitive:'beam'},weaponGroups:{secondary:[{id:'m',primitive:'guided_projectile'}]}},{},undefined),undefined);
});

const DEG=Math.PI/180;
function mixedRails(){
  const stock=replacementFit(describeLoadout('meridian-courier'),'railgun','chin');
  return replacementFit(stock,'railgun_u','flank');
}

test('the visible lead and steering share the drawn pose and center sight for a real rail group',()=>{
  const fit=mixedRails(),sampled={...still,x:0,y:0,z:0,yaw:.8*DEG,pitch:0,roll:0};
  const target={x:0,y:0,z:3000},velocity=[0,0,0];
  const rails=activeSecondaryWeapons(sampled,fit);
  assert.equal(rails.length,2);
  assert.notEqual(rails[0].speed,rails[1].speed,'the Tungsten and Red Mass Driver need different leads on a crossing target');
  const winding=leadWeapon(fit,sampled,rails[0]);
  const input={group:'targets',markerZone:markerRadius(),turn:0,look:0};
  const centered={...sampled,yaw:0};
  const crossing=[240,0,0];
  const referenceLead=projectileAim(fit,centered,winding,target,crossing).aim;
  const otherLead=projectileAim(fit,centered,rails[1],target,crossing).aim;
  assert.ok(referenceLead.x>otherLead.x,'the slower stock rail uses the longer lead when it owns the pip');
  const shown=projectileAim(fit,centered,winding,target,velocity);
  assert.deepEqual([shown.from.x,shown.from.y,shown.from.z],[centered.x,centered.y,centered.z]);
  assert.equal(assistSteering({...shown,...input}).turn,0,'centered reticle stays still');
  assert.ok(assistSteering({...shown,...input,pilot:sampled}).turn<0,'mixing in the sample would produce a false turn');

  const offCenter=projectileAim(fit,sampled,winding,target,velocity);
  assert.ok(assistSteering({...offCenter,...input}).turn<0,'an actual visible offset is corrected');
  assert.equal(assistSteering({...offCenter,...input,pilot:centered}).turn,0,'a centered sample would hide this offset');
  assert.deepEqual(assistSteering({...offCenter,...input,enabled:false}),{turn:0,look:0,engaged:false,weight:0});
});

function delayedRailErrors(tuning){
  const fit=mixedRails(),world=createWorld('epsilon');
  addPilot(world,'p','Pilot',fit.id);
  const pilot=world.pilots.get('p');
  const dt=1/30,lagTicks=6;
  Object.assign(pilot,still,{x:3100,y:2300,z:-13300,yaw:.18*DEG,pitch:0,roll:0,docked:false});
  const target={x:pilot.x,y:pilot.y,z:pilot.z+3000};
  const rail=activeSecondaryWeapons(pilot,fit)[0];
  const previous=Array(lagTicks).fill({turn:0,look:0});
  const errors=[];
  for(let tick=0;tick<90;tick++){
    const shot=projectileAim(fit,pilot,rail,target,[0,0,0]);
    errors.push(aimError(pilot,shot.from,shot.aim).yaw);
    previous.push(assistSteering({...shot,group:'targets',turn:0,look:0,tuning}));
    const {turn,look}=previous.shift();
    pilot.input={...pilot.input,turn,look};
    stepPilotMotion(pilot,dt,undefined,world.systemId);
  }
  return errors;
}

test('a small rail offset settles with a 200 ms delayed steering command',()=>{
  for(const tuning of [undefined,meditationTuning({active:{slot:'focusedMeditation',rank:5}})]){
    const errors=delayedRailErrors(tuning);
    assert.ok(Math.max(...errors)<Math.abs(errors[0])/2,'any overshoot stays smaller than the starting offset');
    assert.ok(errors.slice(-15).every(error=>Math.abs(error)<.01*DEG),'stays within a small fraction of the hull angle after settling');
  }
});
