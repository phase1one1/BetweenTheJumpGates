import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {createDrone} from './flight-combat.mjs';
import {describePilotFit} from './flight-content.mjs';
import {fixedSightFrame} from './fixed-weapon-sight.mjs';
import {mountControl} from './mount-controls.mjs';
import {prizeLoadoutId} from './prize-hulls.mjs';
import {activeSecondaryWeapons,cycleSecondary} from './secondary-select.mjs';

const dt=1/30;

function range(fitId){
  const world=createWorld('new_harbor');
  addPilot(world,'pilot','Range Pilot',fitId);
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{x:6000,y:500,z:1000});
  const target=createDrone('plate','Range plate',pilot.x,pilot.y,pilot.z+2100,10000,50);
  Object.assign(target,{shield:0,maxShield:0,armor:0,maxArmor:0,missionHoldFire:true});
  Object.assign(world,{targets:[target],ambientTraffic:[],traffic:[]});
  const step=(input={})=>{setInput(world,pilot.id,{pdTarget:'targets:'+target.id,...input,seq:pilot.seq+1});tick(world,dt);};
  return {world,pilot,target,fit:describePilotFit(pilot),step};
}

for(const [name,input,mounts] of [
  ['primary',{fire:true},['keel']],
  ['secondary',{kinetic:true},['rack']],
  ['both',{fire:true,kinetic:true},['keel','rack']],
])test(`tapping ${name} on a stock Nial fires three fusion pulses per selected mount`,()=>{
  const {world,target,step}=range('nial-retrofit');
  step(input);
  const pulses=new Map();
  for(let i=0;i<15;i++){
    for(const shot of world.shots)if(shot.weaponId==='fusionBurst' && shot.ownerId==='pilot')pulses.set(shot.id,shot);
    step();
  }
  const expected=mounts.flatMap(mount=>[mount,mount,mount]).sort();
  assert.deepEqual([...pulses.values()].map(shot=>shot.mountId).sort(),expected);
  assert.ok([...pulses.values()].every(shot=>shot.impact),'every pulse hits the plate');
  assert.ok(target.hull<target.maxHull);
});

for(const hull of ['artemis','omega'])test(`the stock ${hull} winds its ammo-less rails and hits the plate on release`,()=>{
  const {world,pilot,target,fit,step}=range(prizeLoadoutId(hull));
  Object.assign(target,{hullId:'gquan',yaw:0,pitch:0,roll:0});
  const rails=fit.weaponGroups.secondary.filter(weapon=>weapon.chargeSeconds>0);
  assert.ok(rails.length>0);
  assert.ok(rails.every(weapon=>!weapon.ammo));
  for(let i=0;i<fit.weaponGroups.secondary.length && !activeSecondaryWeapons(pilot,fit).includes(rails[0]);i++)cycleSecondary(pilot,fit);
  assert.deepEqual(activeSecondaryWeapons(pilot,fit),rails);
  const sight=fixedSightFrame(fit,pilot,rails[0]);
  Object.assign(target,{x:sight.x,y:sight.y,z:sight.z+2100});
  const controls=rails.map(weapon=>mountControl(pilot,fit,weapon));
  const capacitor=pilot.capacitor;
  for(let i=0;i<90 && controls.some(control=>control.chargeProgress<1);i++)step({kinetic:true});
  assert.ok(controls.every(control=>control.chargeProgress===1),'every coil reaches full charge');
  assert.ok(pilot.capacitor<capacitor,'charging spends capacitor energy');
  assert.ok(!world.shots.some(shot=>shot.ownerId===pilot.id),'the rails wait for release');
  step();
  const rounds=world.shots.filter(shot=>shot.ownerId===pilot.id);
  assert.deepEqual(rounds.map(shot=>shot.mountId).sort(),rails.map(weapon=>weapon.mountId).sort());
  assert.ok(rounds.every(shot=>shot.primitive==='charged_projectile'));
  const hits=new Set();
  for(let i=0;i<30;i++){
    step();
    for(const impact of world.impacts)if(impact.targetId===target.id && impact.ownerId===pilot.id)hits.add(impact.id);
  }
  assert.equal(hits.size,rails.length);
  assert.ok(target.hull<target.maxHull);
});

test('a stock coilgun with an empty magazine cannot wind or fire',()=>{
  const {world,pilot,target,fit,step}=range('meridian-courier');
  const gun=fit.secondary;
  assert.ok(gun.ammo && gun.chargeSeconds>0);
  const control=mountControl(pilot,fit,gun);
  control.ammo=0;
  for(let i=0;i<90;i++)step({kinetic:true});
  assert.equal(control.chargeProgress,0);
  step();
  assert.equal(control.ammo,0);
  assert.ok(!world.shots.some(shot=>shot.ownerId===pilot.id));
  assert.equal(target.hull,target.maxHull);
});
