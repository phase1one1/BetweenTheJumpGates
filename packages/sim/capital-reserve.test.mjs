import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot,setInput,tick} from './flight.mjs';
import {createDrone} from './flight-combat.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';

const cruisers=['vorchan','hyperion','tloth','tinashi'];
test('factory tracking turrets sustain fire with the main guns at default power',()=>{
  for(const hull of ['omega','omega-hybrid','gquan','octurion','nova',...cruisers]){
    const world=createWorld('epsilon');
    world.ambientTraffic=[];world.traffic=[];
    addPilot(world,'p','Test',hull+'-fleet');
    const p=world.pilots.get('p');
    Object.assign(p,{x:6000,y:500,z:1000,yaw:0,pitch:0,roll:0});
    const target=createDrone('aim','Target',6000,500,2500,100000,70);
    target.missionHoldFire=true;
    world.targets=[target];
    const fit=resolvePilotLoadout(p);
    const battery=fit.weaponGroups.primary.filter(g=>g.trackingTurret||g.id==='fleet-'+hull+'-main');
    assert.equal(battery.find(g=>g.trackingTurret)?.name,'Lumen tracking turret',hull);
    const fired=new Set();
    for(let i=0;i<1800;i++){
      setInput(world,p.id,{seq:i+1,fire:true,pdTarget:'targets:aim'});
      tick(world,1/30);
      if(i>=1500)for(const shot of world.shots)if(shot.ownerId===p.id)fired.add(shot.mountId);
    }
    assert.ok(p.capacitor>p.maxCapacitor/2,hull+' has charge in reserve');
    for(const gun of battery)assert.ok(fired.has(gun.mountId),hull+' '+gun.mountId);
  }
});

for(const hull of ['omega',...cruisers])test(hull+' under low recharge keeps firing its main battery alongside a tracking turret',()=>{
  const world=createWorld('epsilon');
  world.ambientTraffic=[];world.traffic=[];
  addPilot(world,'p','Test',hull+'-fleet');
  const p=world.pilots.get('p');
  const guns=resolvePilotLoadout(p).weaponGroups.primary;
  const turret=guns.find(g=>g.trackingTurret);
  const main=guns.filter(g=>g.id==='fleet-'+hull+'-main');
  assert.ok(turret&&main.length);
  Object.assign(p,{docked:false,x:6000,y:500,z:1000,yaw:0,pitch:0,roll:0,capacitor:0,capacitorRechargeScale:2});
  const target=createDrone('aim','Target',6000,500,2500,100000,70);
  Object.assign(target,{shield:0,maxShield:0,armor:0,maxArmor:0,missionHoldFire:true});
  world.targets=[target];
  const shots=new Map();
  for(let i=0;i<1800;i++){
    setInput(world,p.id,{seq:i+1,fire:true,pdTarget:'targets:aim'});
    tick(world,1/30);
    if(i>=900)for(const shot of world.shots)if(shot.ownerId===p.id)shots.set(shot.id,shot.mountId);
  }
  const active=new Set(shots.values());
  assert.ok(active.has(turret.mountId),'tracking turret fires');
  for(const gun of main)assert.ok(active.has(gun.mountId),gun.mountId+' fires');
});
