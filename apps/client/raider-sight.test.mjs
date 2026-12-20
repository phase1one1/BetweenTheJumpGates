import assert from 'node:assert/strict';
import test from 'node:test';
import {laserSightPoint} from './laser-sight.mjs';
import {addPilot,createWorld} from '../../packages/sim/flight.mjs';
import {createDrone,fireMount,launchFrame} from '../../packages/sim/flight-combat.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {createFlightMotion} from './flight-motion.mjs';

test('laser sight and fired pulse agree on a close and distant raider during a bank',()=>{
  for(const depth of [55,410]) {
    const world=createWorld();addPilot(world,'a','Ada');
    const pilot=world.pilots.get('a');
    Object.assign(pilot,{x:1900,y:700,z:0,yaw:.74,pitch:-.28,roll:.82});
    const weapon=describeLoadout(pilot.loadoutId).primary, muzzle=launchFrame(pilot,weapon.offset);
    const axis=muzzle.direction;
    const r=createDrone('escort-raider-0','Raider',muzzle.x+axis.x*depth,muzzle.y+axis.y*depth,muzzle.z+axis.z*depth,36,14);
    Object.assign(r,{escortRaider:true,hullId:'kestrel',yaw:-1.3,pitch:.12});world.targets=[r];
    const sight=laserSightPoint(muzzle,weapon,[r]);
    fireMount(world,pilot,'primary',.1);
    const hit=world.impacts.find(i=>i.targetId===r.id);
    assert.ok(hit);
    for(const k of ['x','y','z'])assert.ok(Math.abs(sight[k]-hit[k])<1e-6);
    r.x+=Math.cos(pilot.yaw)*22;r.z-=Math.sin(pilot.yaw)*22;
    pilot.energyCooldown=0;world.impacts=[];
    fireMount(world,pilot,'primary',.1);
    assert.ok(!world.impacts.some(i=>i.targetId===r.id));
  }
});

test('a withdrawing raider is drawn at the present and stops extrapolating when disabled',()=>{
  const motion=createFlightMotion();
  // 100 m/s along x; snapshots every 60 ms (older hosts: receipt-time stamps).
  function ingest(time,disabled=false){
    motion.ingest({pilots:[],targets:[{id:'r',escortRaider:true,x:disabled?60:time/10,y:0,z:200,disabled}]},'pilot',time);
  }
  for(let t=0;t<=480;t+=60)ingest(t);
  assert.ok(Math.abs(motion.frame(500).remote('targets','r').x-50)<.5);
  for(let t=540;t<=900;t+=60)ingest(t,true);
  assert.equal(motion.frame(920).remote('targets','r').x,60);
});

test('a grazing ray clips either raised tail fin at the visible outward angle',()=>{
  const raider={escortRaider:true,hullId:'kestrel',x:0,y:0,z:0};
  const weapon={range:80,radius:.05};
  for(const side of [-1,1]){
    const muzzle={x:side*6.6,y:3.35,z:-25,direction:{x:0,y:0,z:1}};
    const hit=laserSightPoint(muzzle,weapon,[raider]);
    assert.ok(hit.z< -5 && hit.z> -14);
    muzzle.x=side*4.9;
    assert.ok(laserSightPoint(muzzle,weapon,[raider]).z>=0);
  }
});
