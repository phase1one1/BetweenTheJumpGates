import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,rechargeWeapons} from './flight.mjs';
import {createDrone,advanceShots,launchLaneMissile} from './flight-combat.mjs';
import {getFittingOutfit,replacementFit,describeLoadout,weapons} from './flight-content.mjs';
import {armoryGrades} from './armory-variants.mjs';
import {applyAffixes,rollForItem} from './item-affixes.mjs';
import {fireMount,stepBursts,updateSecondaryTrigger} from './player-fire.mjs';
import {stepEliteCooldowns,advanceEliteClock} from './elite-state.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';
import {mountControl} from './mount-controls.mjs';
import {secondaryType} from './secondary-select.mjs';
import {TICK_HZ} from './tick-rate.mjs';

const dt=1/TICK_HZ;
// Select a real roll near the middle of the ordinary Unique's output distribution.
// Include the old signature when firing, without using that signature to pick the roll.
function ordinary(id){
  const base=armoryGrades.find(row=>row.id===id && row.quality);
  if(!base)return id; // factory-exclusive designs have no ordinary Unique
  const grade={qualityIndex:4,rarity:'Unique'};
  const rolls=Array.from({length:101},(_,i)=>{
    const affixes=rollForItem(base,{...grade,itemId:'elite-check/'+id+'/'+i});
    const {id:outfit,weapon:w}=applyAffixes(base,weapons[base.weapon],grade,affixes);
    return {outfit,score:w.pointDefense?w.range:w.damage/(w.cooldown+(w.chargeSeconds??0)+(w.lockSeconds??0))};
  });
  return rolls.sort((a,b)=>a.score-b.score)[50].outfit;
}

function rig(ship,base,id){
  const original=describeLoadout(ship);
  const mount=original.installed.find(part=>part.id===base)?.mountId;
  const fit=id===base ? original : replacementFit(original,id,mount);
  const world=createWorld('epsilon');
  addPilot(world,'pilot','Pilot',fit.id);
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,input:{fire:false,kinetic:false}});
  const group=fit.weaponGroups,all=[...group.primary,...group.secondary];
  const gun=all.find(w=>w.id===getFittingOutfit(id).weapon);
  if(id.endsWith('_e')){
    const item=eliteInstanceForBase(base,'installed');
    pilot.account.items=[item];
    pilot.account.hardwareMounts={[gun.mountId]:{itemId:item.id,mount:gun.mountId}};
  }
  pilot.secondaryChoice={[fit.id]:secondaryType(gun)};
  for(const other of all)if(other!==gun)mountControl(pilot,fit,other).cooldown=60;
  return {world,pilot,gun,secondary:group.secondary.includes(gun),control:mountControl(pilot,fit,gun)};
}

// Isolate one mount on a fixed firing line. Use real trigger, lock, flight, damage and
// recharge paths at balanced power. No free capacitor, ammunition or moving-target AI.
function fire({world,pilot,gun,secondary,control},range){
  const [x,y,z]=gun.offset;
  const drone=createDrone('target','Target',pilot.x+x,y,pilot.z+z+range,100000,12);
  world.targets=[Object.assign(drone,{shield:100000,maxShield:100000})];
  for(let i=-3*TICK_HZ;i<30*TICK_HZ;i++){
    world.tick++;
    advanceEliteClock(world,dt);
    stepEliteCooldowns(pilot,dt);
    pilot.input.fire=i>=0 && !secondary && !pilot.beamSpent;
    pilot.input.kinetic=i>=0 && secondary && (!gun.chargeSeconds || control.chargeProgress<1);
    rechargeWeapons(pilot,dt);
    if(pilot.input.fire)fireMount(world,pilot,'primary',dt);
    else pilot.beamSpent=false;
    stepBursts(world,pilot,dt);
    if(secondary)updateSecondaryTrigger(world,pilot,dt);
    advanceShots(world,dt);
  }
  assert.ok(pilot.capacitor>=0);
  return drone.maxShield-drone.shield;
}

for(const [base,range,ship='kestrel-interceptor'] of [
  ['laserHead',200],['pulseHead',350],['surveyLance',3700],['houseEmitter',400],['heavyParticle',400],
  ['precisionEmitter',1800],['closeEscort',350],['coilgun',1200],['railgun',4600],['missileRack',900],
  ['lightLauncher',900],['mediumLauncher',900],['heavyLauncher',4800],['nialFusion',4200,'nial-retrofit'],
  ['rangerNeutronHead',1500,'white-star-ranger'],['rangerFusionHead',500,'white-star-ranger'],
  ['vorlonLanceHead',1000,'vorlon-fighter-envoy'],['vorlonSparkHead',500,'vorlon-fighter-envoy'],
]){
  test(base+' Elite beats the ordinary fit at its specialty distance with real charge and ammunition',()=>{
    const previous=fire(rig(ship,base,ordinary(base)),range);
    const current=fire(rig(ship,base,base+'_e'),range);
    assert.ok(previous>0 && current>previous,base+' '+previous+' to '+current);
  });
}

test('Reed-Switch offsets Stonewake charge demand over a sustained engagement',t=>{
  const mount=()=>rig('kestrel-interceptor','heavyParticle','heavyParticle_e');
  const solo=mount(),paired=mount();
  const regulator=eliteInstanceForBase('regulator','aux-regulator');
  paired.pilot.account.items.push(regulator);
  paired.pilot.account.installedItemId=regulator.id;
  const before=fire(solo,400),after=fire(paired,400);
  t.diagnostic('Stonewake damage alone and paired over 30 s at 400 m: '+before.toFixed(1)+' and '+after.toFixed(1));
  assert.ok(before>0 && after>before,'Stonewake alone '+before+', paired '+after);
});

function interceptions(base,id){
  let total=0;
  for(let seed=0;seed<40;seed++){
    const {world,pilot}=rig('kestrel-interceptor',base,id);
    world.tick=seed*37;
    for(const i of [-1,0,1]){
      assert.ok(launchLaneMissile(world,{id:'incoming'+i,x:pilot.x+i*85,y:0,z:pilot.z+1000+((seed+i)%8)*23},pilot));
    }
    for(let i=0;i<4*TICK_HZ;i++){
      world.tick++;
      rechargeWeapons(pilot,dt);
      advanceShots(world,dt);
      total+=world.impacts.filter(hit=>hit.layer==='destruction'&&hit.targetId.startsWith('missile-')).length;
      world.impacts=[];
    }
  }
  return total;
}
for(const base of ['defenseLaser','defenseMinigun']){
  test(base+' Elite intercepts more incoming missiles over the same set of salvos',()=>{
    const previous=interceptions(base,ordinary(base)),current=interceptions(base,base+'_e');
    assert.ok(previous>0 && current>previous,base+' '+previous+' to '+current);
  });
}
