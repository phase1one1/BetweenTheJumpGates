import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,clearInput,createWorld,setInput,snapshot,tick} from './flight.mjs';
import {carryAmmo,carryMountAmmo,createDrone,fireMount,launchFrame,rechargeNpcs,trainingResponse,updateSecondaryTrigger} from './flight-combat.mjs';
import {npcCooldown} from './npc-energy.mjs';
import {describeLoadout,replacementFit} from './flight-content.mjs';
import {mountMagazine} from './mount-controls.mjs';
import {activeSecondaryId,cycleSecondary} from './secondary-select.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {trafficWeapon} from './flight-traffic.mjs';

function range(hull='gantry'){
  const gantry=hull==='gantry',base=describeLoadout(gantry?'gantry-standard':'nial-retrofit');
  const dual=replacementFit(base,'laserHead',gantry?'dorsal-gun':'wing-gun');
  // The stock Nial rack holds a fusion cannon (d60e216, owner); this test needs a seeker, so fit a Sparrow rack there.
  const rail=replacementFit(dual,'railgun',gantry?'port-gun':'ventral-gun');
  const fit=gantry?rail:replacementFit(rail,'missileRack','rack');
  const world=createWorld('new_harbor');
  addPilot(world,'one','Range One',fit.id);
  const pilot=world.pilots.get('one');Object.assign(pilot,{x:6000,y:500,z:1000});
  return {world,pilot,fit};
}

test('both fixed guns fire from their own socket, use their own cooldown, and share available power',()=>{
  const {world,pilot,fit}=range();
  const [first,second]=fit.weaponGroups.primary;
  fireMount(world,pilot,'primary',1/30);
  const shots=snapshot(world).shots;
  assert.deepEqual(shots.map(s=>s.mountId),[first.mountId,second.mountId]);
  for(const [i,shot] of shots.entries()){
    const weapon=fit.weaponGroups.primary[i],from=launchFrame(pilot,weapon.offset);
    assert.deepEqual([shot.x,shot.y,shot.z],[from.x,from.y,from.z]);
    assert.deepEqual(shot.muzzle,weapon.offset);
  }
  assert.equal(pilot.capacitor,100-first.energyCost-second.energyCost);
  pilot.energyCooldown=0;pilot.capacitor=first.energyCost;
  fireMount(world,pilot,'primary',1/30);
  assert.deepEqual(world.shots.slice(2).map(s=>s.mountId),[first.mountId]);
  assert.equal(pilot.capacitor,0);
});

test('NPC batteries cycle physical origins and capital pairs fire together at each recharge',()=>{
  for(const [hullId,fit] of Object.entries(fleetFits)){
    const world=createWorld('new_harbor'),dt=1/30;
    addPilot(world,'victim','Target');
    const pilot=world.pilots.get('victim');Object.assign(pilot,{x:4800,y:1500,z:4500,shield:100000});
    const craft={id:'attacker',kind:'escort',hullId,x:4800,y:1500,z:3900,yaw:.16,pitch:.09,roll:.15,
      hull:fit.hull,aggressor:pilot.id,responseDelay:0,capacitor:100};
    Object.assign(world,{traffic:[craft],targets:[],ambientTraffic:[],raiders:[],fleetWaves:[],sites:[]});
    const weapon=trafficWeapon(craft);
    if(!fit.weapon){assert.equal(weapon,null);assert.equal(fit.battery.length,0);continue;}
    assert.equal(new Set(fit.battery.map(m=>m.offset.join(','))).size,fit.battery.length);
    const emitted=[];
    const salvo=fit.salvoSize ?? 1;
    const expectedPrimary=Math.ceil((fit.battery.length+1)/salvo)*salvo;
    for(let i=0;i<2000&&emitted.length<expectedPrimary;i++){
      // Keep the capacitor full: the capital's separate heavy group drains the shared pool and would split a pair across ticks.
      // Energy gating has its own coverage in npc-energy.test.mjs.
      craft.capacitor=100;
      world.tick++;rechargeNpcs(world,dt);trainingResponse(world,dt);
      // A capital may also launch its separate finite secondary rack during
      // this long primary battery-cycle probe. Keep this assertion scoped to
      // the fitted primary battery; rack behavior has dedicated coverage.
      // Capitals also fire a separate npc-loadouts group (e.g. the Sharlin heavy neutron beam, fcdfc94) with the same
      // weapon id from its own mount; count only shots from the fitted battery mounts.
      const batteryIds=new Set(fit.battery.map(m=>m.id));
      for(const shot of world.shots)if(shot.weaponId===fit.weapon && batteryIds.has(shot.mountId))emitted.push({tick:world.tick,shot});
      world.shots.length=0;
    }
    assert.equal(emitted.length,expectedPrimary,hullId);
    for(const [i,{tick,shot}] of emitted.entries()){
      const expected=fit.battery[i%fit.battery.length],origin=launchFrame(craft,expected.offset);
      assert.equal(shot.mountId,expected.id,hullId);
      assert.deepEqual([shot.x,shot.y,shot.z],[origin.x,origin.y,origin.z]);
      assert.deepEqual(shot.muzzle,expected.offset);
      if(hullId==='dagkar'){
        assert.equal(shot.kind,'missile');
        assert.equal(shot.lockId,pilot.id);
      }
      if(i%salvo)assert.equal(tick,emitted[i-1].tick,hullId);
      else if(i){
        const interval=(tick-emitted[i-1].tick)*dt;
        const cycle=npcCooldown(craft,weapon)+(weapon.chargeSeconds || 0);
        assert.ok(interval>=cycle-dt-1e-6 && interval<=cycle+2*dt, `${hullId} ${interval} s vs ${cycle} s`);
      }
      if(weapon.primitive!=='beam')assert.equal(shot.damage,weapon.damage);
    }
  }
});

test('mixed accelerators: only the active type winds and fires, cycling hands the trigger over, with dry rack and cancellation recovery',()=>{
  const {world,pilot,fit}=range(),[short,long]=fit.weaponGroups.secondary,dt=1/30;
  const step=kinetic=>{setInput(world,pilot.id,{kinetic,seq:pilot.seq+1});tick(world,dt);};
  assert.notEqual(short.id,long.id);
  assert.equal(activeSecondaryId(pilot,fit),short.id);
  for(let i=0;i<23;i++)step(true);
  assert.equal(pilot.chargeProgress,1);
  assert.equal(pilot.weaponControls[long.mountId].chargeProgress,0,'the put-away type does not wind');
  step(false);
  assert.equal(pilot.ammo,short.rounds-1);assert.equal(pilot.mountAmmo[long.mountId],long.rounds);
  assert.equal(pilot.weaponControls[long.mountId].chargeProgress,0);
  setInput(world,pilot.id,{seq:pilot.seq+1,cycleSecondary:true});
  assert.equal(activeSecondaryId(pilot,fit),long.id);
  pilot.ammo=0;pilot.capacitor=100;
  for(let i=0;i<47;i++)step(true);
  assert.equal(pilot.weaponControls[long.mountId].chargeProgress,1);
  const afterWinding=pilot.capacitor;
  step(false);
  assert.equal(pilot.ammo,0);assert.equal(pilot.mountAmmo[long.mountId],long.rounds-1);
  assert.ok(pilot.capacitor>=afterWinding-.001,'release did not bill the charged energy twice');
  assert.ok(world.shots.some(s=>s.mountId===long.mountId && s.weaponId===long.id));
  pilot.weaponControls[long.mountId].cooldown=0;pilot.capacitor=100;
  for(let i=0;i<47;i++)step(true);
  clearInput(world,pilot.id);step(false);
  assert.equal(pilot.mountAmmo[long.mountId],long.rounds-1);
});

test('a Nial acquires a seeker while winding a ventral rail; magazines follow the matching physical rack',()=>{
  const {world,pilot,fit}=range('nial'),[missile,rail]=fit.weaponGroups.secondary;
  world.targets=[createDrone('aim','Range target',pilot.x,pilot.y,pilot.z+500,3000,20)];
  pilot.input={kinetic:true};
  for(let i=0;i<46;i++)updateSecondaryTrigger(world,pilot,1/30);
  assert.equal(pilot.ammo,missile.rounds-1);assert.equal(pilot.mountAmmo[rail.mountId],rail.rounds);
  assert.equal(pilot.weaponControls[rail.mountId].chargeProgress,0,'the rail is put away while the seeker is active');
  assert.equal(cycleSecondary(pilot,fit),true);
  for(let i=0;i<46;i++)updateSecondaryTrigger(world,pilot,1/30);
  assert.equal(pilot.weaponControls[rail.mountId].chargeProgress,1);
  pilot.input={kinetic:false};updateSecondaryTrigger(world,pilot,1/30);
  assert.deepEqual(world.shots.map(s=>s.mountId),[missile.mountId,rail.mountId]);
  assert.equal(world.shots[0].lockId,'aim');
  assert.equal(mountMagazine(pilot,fit,rail),rail.rounds-1);
  assert.deepEqual(carryMountAmmo(pilot,fit),{[rail.mountId]:rail.rounds-1});
  assert.equal(carryAmmo(pilot,fit),missile.rounds-1);
  const changed=replacementFit(fit,'defenseMinigun',rail.mountId);
  assert.equal(carryMountAmmo(pilot,changed)[rail.mountId],0);
  assert.equal(carryAmmo(pilot,changed),missile.rounds-1);
  assert.deepEqual(snapshot(world).pilots[0].mountAmmo,pilot.mountAmmo);
});
