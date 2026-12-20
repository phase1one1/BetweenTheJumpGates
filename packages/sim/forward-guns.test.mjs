// Side-mounted guns fire like every other gun: along the nose, only on a held trigger (owner 2026-12-18).
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {describeLoadout,flightLoadouts,replacementFit} from './flight-content.mjs';
import {broadsideMounts} from './caravan.mjs';
import {createDrone,cycleSeconds,updateSecondaryTrigger} from './flight-combat.mjs';
import {mountControl} from './mount-controls.mjs';
import {interceptReserve} from './point-defense.mjs';
import {activeSecondaryWeapons,cycleSecondary,secondaryTypes} from './secondary-select.mjs';

const dt=1/30;
const vorchan=describeLoadout('vorchan-fleet');
const vorchanSides=['ion-turrets-1','ion-turrets-2'];
const caravanSides=broadsideMounts.map(mount=>mount.id);
const refit=(fit,outfits)=>Object.entries(outfits).reduce((current,[mount,outfit])=>{
  const next=replacementFit(current,outfit,mount);
  assert.ok(next,outfit+' fits '+mount);
  return next;
},fit);
const gunship=()=>refit(describeLoadout('caravan-hauler'),Object.fromEntries(caravanSides.map(id=>[id,'pulseHead'])));
const fixedVorchan=()=>refit(vorchan,{[vorchanSides[0]]:vorchan.installed.find(item=>item.mountId===vorchanSides[1]).id});

function rig(fit){
  const world=createWorld();
  Object.assign(world,{traffic:[],ambientTraffic:[],targets:[]});
  addPilot(world,'p','Range pilot',fit.id);
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:3100,y:2300,z:-13300});
  const target=(id,x,z)=>{
    const drone=createDrone(id,id,pilot.x+x,pilot.y,pilot.z+z,100000,30);
    Object.assign(drone,{aggressor:pilot.id,missionHoldFire:true});
    world.targets.push(drone);
    return drone;
  };
  const shots=[],seen=new Set();
  const step=(seconds,input={})=>{
    for(let i=0;i<Math.round(seconds/dt);i++){
      setInput(world,pilot.id,{seq:pilot.seq+1,...input});
      tick(world,dt);
      for(const shot of world.shots)if(shot.ownerId===pilot.id&&shot.mountId&&!seen.has(shot.id)){
        seen.add(shot.id);
        shots.push({mount:shot.mountId,tick:world.tick,direction:{...shot.direction},lockId:shot.lockId});
      }
    }
  };
  const health=drone=>drone.shield+drone.armor+drone.hull;
  return {world,pilot,fit,target,shots,step,health,of:mount=>shots.filter(shot=>shot.mount===mount)};
}

for(const [name,fit,sides] of [['fixed-gun Vorchan',fixedVorchan(),vorchanSides],['six-gun Caravan',gunship(),caravanSides]]){
  test(name+' side guns fire along the nose with the trigger held, even with an attacker abeam',()=>{
    const r=rig(fit),beam=[r.target('port',-500,0),r.target('starboard',500,0)],before=beam.map(r.health);
    r.step(3,{fire:true,pdTarget:'targets:port'});
    for(const mount of sides){
      assert.ok(r.of(mount).length>0,mount+' fires');
      assert.ok(r.of(mount).every(shot=>shot.direction.z>.999),mount+' fires along the nose');
    }
    assert.deepEqual(beam.map(r.health),before,'nothing reaches the ships abeam');
  });

  test(name+' holds fire without a trigger while attackers sit abeam',()=>{
    const r=rig(fit);
    r.target('port',-500,0);r.target('starboard',500,0);
    r.step(4,{pdTarget:'targets:port'});
    assert.deepEqual(r.shots,[]);
    assert.equal(r.pilot.capacitor,r.pilot.maxCapacitor);
  });
}

test('no hull or fitted gun carries a firing arc',()=>{
  for(const fit of flightLoadouts){
    assert.ok(fit.hull.mounts.every(mount=>mount.arc===undefined),fit.id+' mounts');
    assert.ok(Object.values(fit.weaponGroups).flat().every(gun=>gun.arc===undefined),fit.id+' guns');
  }
});

test('the Vorchan plasma pair and fixed side guns each keep their own cadence on one trigger',()=>{
  const fit=fixedVorchan(),r=rig(fit),main=fit.primary,side=fit.weaponGroups.primary.find(gun=>gun.mountId===vorchanSides[0]);
  assert.ok(main.alternateCadence&&main.id!==side.id);
  r.step(20,{fire:true});
  const plasma=r.shots.filter(shot=>!vorchanSides.includes(shot.mount));
  assert.ok(plasma.length>20);
  const beat=Math.round(main.alternateCadence/dt);
  assert.ok(plasma.slice(1).every((shot,i)=>shot.tick-plasma[i].tick===beat&&shot.mount!==plasma[i].mount),'plasma barrels alternate without a missed beat');
  const cycle=cycleSeconds(side,.83+r.pilot.weaponPower*.32)/dt;
  for(const mount of vorchanSides){
    const shots=r.of(mount);
    assert.ok(shots.length>5);
    assert.ok(shots.slice(1).every((shot,i)=>Math.abs(shot.tick-shots[i].tick-cycle)<=1),mount+' repeats on its own cycle');
  }
});

test('stock Vorchan turret tracks the selected target abeam only while firing',()=>{
  const r=rig(vorchan),target=r.target('port',-500,0),before=r.health(target);
  r.step(1,{pdTarget:'targets:port'});
  assert.equal(r.of(vorchanSides[0]).length,0);
  r.step(3,{fire:true,pdTarget:'targets:port'});
  assert.ok(r.of(vorchanSides[0]).length>0);
  assert.ok(r.health(target)<before);
});

test('launchers on side mounts join the forward rack group and need the secondary trigger',()=>{
  const fit=refit(vorchan,{'missile-rack-1':'mediumLauncher',[vorchanSides[0]]:'mediumLauncher',[vorchanSides[1]]:'railgun'});
  const r=rig(fit);
  assert.equal(secondaryTypes(fit).length,2);
  assert.deepEqual(activeSecondaryWeapons(r.pilot,fit).map(gun=>gun.mountId).sort(),['missile-rack-1',vorchanSides[0]].sort());
  r.target('ahead',0,900);r.target('abeam',-800,0);
  r.step(4);
  assert.deepEqual(r.shots,[]);
  r.step(12,{kinetic:true});
  assert.deepEqual(new Set(r.shots.map(shot=>shot.mount)),new Set(['missile-rack-1',vorchanSides[0]]),'both racks take turns');
  assert.ok(r.shots.every(shot=>shot.lockId==='ahead'));
  assert.equal(cycleSecondary(r.pilot,fit),true);
  assert.deepEqual(activeSecondaryWeapons(r.pilot,fit).map(gun=>gun.mountId),[vorchanSides[1]]);
});

test('an accelerator on a side mount leaves incoming-missile energy for point defense',()=>{
  const fit=refit(vorchan,{'missile-rack-1':'pulseHead',[vorchanSides[0]]:'railgun',[vorchanSides[1]]:'defenseLaser'});
  const {world,pilot}=rig(fit),rail=fit.weaponGroups.secondary.find(gun=>gun.mountId===vorchanSides[0]),gun=mountControl(pilot,fit,rail);
  world.shots.push({kind:'missile',lockId:pilot.id,interceptHealth:1,npcLaneMissile:true,x:pilot.x+1200,y:pilot.y,z:pilot.z});
  const reserve=interceptReserve(world,pilot);
  assert.ok(reserve>0,'Guardian establishes its interception reserve');
  pilot.capacitor=reserve+rail.energyCost/2;
  pilot.input={...pilot.input,kinetic:true};
  for(let i=0;i<90;i++)updateSecondaryTrigger(world,pilot,dt);
  assert.ok(Math.abs(pilot.capacitor-reserve)<1e-9);
  assert.ok(gun.chargeProgress>0&&gun.chargeProgress<1);
  world.shots=[];
  pilot.capacitor+=rail.energyCost;
  for(let i=0;i<90&&gun.chargeProgress<1;i++)updateSecondaryTrigger(world,pilot,dt);
  pilot.input={...pilot.input,kinetic:false};
  updateSecondaryTrigger(world,pilot,dt);
  assert.deepEqual(world.shots.map(shot=>shot.mountId),[vorchanSides[0]]);
  assert.ok(world.shots[0].direction.z>.999);
  assert.equal(gun.ammo,rail.rounds-1);
});
