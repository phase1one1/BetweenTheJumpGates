import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {createDrone,launchLaneMissile} from './flight-combat.mjs';
import {describeLoadout,getFittingOutfit,replacementFit,resolvePilotLoadout,weapons} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {mountControl} from './mount-controls.mjs';
import {startTestDuel} from './pilot-duels.fixture.mjs';
import {hardwareInstance} from './hardware-inventory.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';
import {damageAtRange} from './combat-strike.mjs';

const selected={pdTarget:'targets:ward',fire:true};
function setup(id,range=550){
  const world=createWorld('epsilon');
  // Start without a turret so an unsuccessful purchase cannot pass on factory gear.
  const stock=describeLoadout('vorchan-fleet');
  const sentri=stock.installed.find(item=>item.mountId==='ion-turrets-2').id;
  addPilot(world,'pilot','Tester',replacementFit(stock,sentri,'ion-turrets-1').id);
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:true,portId:'station'});
  pilot.account.credits=500;
  if(id.includes('_')){
    const item=id.endsWith('_e')?eliteInstanceForBase(id.slice(0,-2),'drop'):hardwareInstance(getFittingOutfit(id),'drop');
    (pilot.account.items??=[]).push(item);
    serviceOrder(pilot,{id:1,action:'fitItem',itemId:item.id,mountId:'ion-turrets-1'},world);
  }else serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:id,mountId:'ion-turrets-1'},world);
  const fit=resolvePilotLoadout(pilot);
  const gun=fit.weaponGroups.primary.find(w=>w.trackingTurret);
  assert.ok(gun,JSON.stringify(pilot.lastService));
  for(const other of [...fit.weaponGroups.primary,...fit.weaponGroups.secondary]){
    if(other!==gun)mountControl(pilot,fit,other).cooldown=999;
  }
  Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
  const target=createDrone('ward','Ward',4500,0,4500-range,1000,15);
  world.targets=[target];
  const shots=new Map();
  let seq=0;
  function run(frames,fields){
    for(let i=0;i<frames;i++){
      setInput(world,pilot.id,{seq:++seq,...fields});
      tick(world,1/30);
      for(const s of world.shots)if(s.ownerId===pilot.id&&s.weaponId===gun.id)shots.set(s.id,s);
    }
  }
  return {world,pilot,gun,run,target,shots};
}

for(const [id,base] of [['lumenTurret','laserHead'],['gridTurret','pulseHead']]){
  test(id+' fits at Babylon 5 and tracks only the selected ship while primary is held',()=>{
    const {gun,run,target,shots}=setup(id);
    const original=getFittingOutfit(base),profile=weapons[original.weapon];
    assert.equal(getFittingOutfit(id).massKg,original.massKg*2);
    assert.equal(gun.damage,profile.damage);
    assert.equal(gun.range,profile.range);
    assert.ok(gun.energyCost>profile.energyCost);
    assert.equal(gun.cooldown,gun.primitive==='projectile'?weapons.laserPointDefense.cooldown:profile.cooldown);
    for(const field of ['fullRange','falloffRange','falloffDamage','endDamage','speed'])assert.equal(gun[field],profile[field]);
    const shield=target.shield;
    run(12,{fire:true});
    run(12,{kinetic:true,pdTarget:selected.pdTarget});
    run(12,{fire:true,pdTarget:'traffic:ward'});
    assert.equal(shots.size,0);
    run(30,selected);
    assert.ok(shots.size>=3,'sustained fire behind the ship');
    assert.ok(target.shield<shield);
    const count=shots.size;
    run(12,{pdTarget:selected.pdTarget});
    run(12,{fire:true});
    assert.equal(shots.size,count);
  });
  test(id+' holds fire outside range and behind an obstruction',()=>{
    const {world,target,run,shots}=setup(id,5000);
    run(12,selected);
    target.z=3500;
    world.targets.push(createDrone('other','Other',4500,0,4000,1000,70));
    run(12,selected);
    assert.equal(shots.size,0);
  });
  test(id+' requires duel permission to fire at another pilot',()=>{
    const {world,pilot,run,shots}=setup(id);
    addPilot(world,'other','Other');
    const other=world.pilots.get('other');
    Object.assign(other,{docked:false,x:4900,y:0,z:4500,yaw:0,pitch:0});
    const pick={fire:true,pdTarget:'pilots:other'};
    run(12,pick);
    assert.equal(shots.size,0);
    startTestDuel(world,pilot,other);
    run(12,pick);
    assert.ok(shots.size>0);
  });
  test(id+' cannot intercept a missile crossing the line of fire',()=>{
    const {world,pilot,run,shots}=setup(id,1100);
    assert.ok(launchLaneMissile(world,{id:'attacker',x:4500,y:0,z:3750},pilot));
    const missile=world.shots.at(-1),health=missile.interceptHealth;
    run(20,selected);
    assert.ok(shots.size>0);
    assert.ok(world.shots.includes(missile));
    assert.equal(missile.interceptHealth,health);
  });
}

test('the tracking cannon leads a crossing ship and the pulse takes time to arrive',()=>{
  const {target,run,shots}=setup('gridTurret',1000);
  target.vx=180;
  const before=target.shield;
  for(let frame=0;frame<40;frame++){
    target.x+=target.vx/30;
    run(1,selected);
    if(frame===10){
      assert.ok(shots.size>0);
      assert.equal(target.shield,before);
    }
  }
  assert.ok(target.shield<before);
});

test('Long Reach and both Elite tracking guns replace only their intended ratings',()=>{
  const long=setup('gridTurret_u',3900),line=setup('gridTurret_e',4800),violet=setup('lumenTurret_e',5100);
  assert.deepEqual([long.gun.speed,long.gun.range,long.gun.energyCost,long.gun.damage,long.gun.cooldown],[1650,4200,16,20,.2]);
  assert.deepEqual([line.gun.speed,line.gun.range,line.gun.energyCost,line.gun.damage,line.gun.cooldown],[2000,5000,24,48,.4]);
  assert.equal(damageAtRange(line.gun,5000),36);
  assert.equal(line.gun.signatureTrait,undefined);
  assert.equal(violet.gun.signatureTrait,undefined);
  assert.equal(violet.gun.armorPower,100);
  assert.equal(violet.gun.energyCost,13);
  assert.equal(violet.gun.range,5500);
  assert.equal(damageAtRange(violet.gun,2000),10);
  assert.equal(damageAtRange(violet.gun,5500),6.5);
  for(const {run,shots,target} of [long,line,violet]){
    run(12,{fire:true});
    assert.equal(shots.size,0);
    const shield=target.shield;
    run(95,selected);
    assert.ok(shots.size>0);
    assert.ok(target.shield<shield);
  }
});

function kilnRig(){
  const rig=setup('lumenTurret_u',240);
  Object.assign(rig.target,{armor:5000,maxArmor:5000,shield:0,maxShield:0});
  function pulse(){
    const before=rig.target.armor;
    for(let i=0;i<20&&before===rig.target.armor;i++)rig.run(1,selected);
    assert.ok(before>rig.target.armor);
    return before-rig.target.armor;
  }
  return {...rig,pulse};
}

for(const reason of ['release','lost target','switch','depleted charge']){
  test('Kiln requires consecutive hits, heating only armor and resetting on '+reason,()=>{
    const {pulse,target,world,run,pilot}=kilnRig();
    const cold=pulse(),first=world.tick;
    while(world.tick-first<60){
      const hit=pulse();
      assert.ok(Math.abs(hit-cold*(world.tick-first>=60?1.6:1))<1e-6);
    }
    if(reason==='release')run(1,{pdTarget:selected.pdTarget});
    if(reason==='lost target'){
      world.targets=[];run(1,selected);world.targets=[target];
    }
    if(reason==='switch'){
      world.targets.push(createDrone('other','Other',4800,0,4500,1000,15));
      run(1,{fire:true,pdTarget:'targets:other'});
    }
    if(reason==='depleted charge'){
      const recharge=pilot.capacitorRechargeScale;
      pilot.capacitorRechargeScale=0;pilot.capacitor=0;run(10,selected);
      pilot.capacitorRechargeScale=recharge;pilot.capacitor=pilot.maxCapacitor;
    }
    assert.equal(pulse(),cold);
  });
}

test('a hot Kiln changes armor damage alone, leaving the shield and hull layers at stock power',()=>{
  for(const layer of ['shield','hull']){
    const {world,target,run,shots}=kilnRig();
    Object.assign(target,{armor:0,maxArmor:0});
    if(layer==='shield')Object.assign(target,{shield:5000,maxShield:5000});
    const losses=[];
    for(let i=0;i<86;i++){
      const before=target[layer];
      run(1,selected);
      if(target[layer]<before)losses.push(before-target[layer]);
    }
    assert.ok(shots.size>=8);
    assert.equal(world.pilots.get('pilot').traitStatus.find(row=>row.trait==='kiln').active,true);
    assert.equal(losses.length,shots.size);
    assert.ok(losses.every(loss=>Math.abs(loss-losses[0])<1e-6));
  }
});
