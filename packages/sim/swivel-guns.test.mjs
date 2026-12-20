// Owner 2026-12-19: on one trigger, a fixed plain projectile gun fired with a fixed beam swivels (up to SWIVEL_CONE_DEGREES)
// to the intercept of the hull point under the pilot's sight. Real hulls and the owner's real Vorchan fit, real fire path.
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput} from './flight.mjs';
import {advanceShots,fireMount,stepBursts} from './flight-combat.mjs';
import {rechargeWeapons} from './player-fire.mjs';
import {captureShipStarts} from './flight-collisions.mjs';
import {describeLoadout,flightLoadouts,resolvePilotLoadout} from './flight-content.mjs';
import {givesLead,projectileLead} from './projectile-lead.mjs';
import {SWIVEL_CONE_DEGREES,swivels,centerSight} from './fixed-weapon-sight.mjs';
import {launchFrame} from './combat-vectors.mjs';
import {leadWeapon} from '../../apps/client/lead-weapon.mjs';

const dt=1/30,O={x:3100,y:2300,z:-9200};
// The owner's Vorchan: lasers on the rails, plasma on the turret mounts, one trigger.
const VORCHAN='vorchan-fleet~laserHead~escortScreen~heavyLauncher~~~~courierDrive~fusionReactor@port-rail=laserHead,ion-turrets-1=fleet-vorchan-main-0,ion-turrets-2=fleet-vorchan-main-0';
const PLAIN='vorchan-fleet';

// A freighter crossing at `speed` m/s, `range` m ahead. The pilot aims at `aimAt` (target centre, its lead, or a lateral offset in metres).
function engage({loadout=VORCHAN,range=1000,speed=80,select=true,aimAt='hull',offset=0,seconds=3,fire=true}={}){
  const world=createWorld('epsilon');world.traffic=[];world.ambientTraffic=[];
  addPilot(world,'p','P',loadout);
  const pilot=world.pilots.get('p'),fit=resolvePilotLoadout(pilot);
  Object.assign(pilot,{...O,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,docked:false,portId:null});
  const t={id:'t',name:'T',hullId:'cargo',x:O.x-speed*seconds/2,y:O.y,z:O.z+range,yaw:Math.PI/2,pitch:0,roll:0,vx:speed,vy:0,vz:0,
    maxShield:0,shield:0,maxArmor:0,armor:0,maxHull:1e9,hull:1e9,missionEntity:true};
  world.targets=[t];
  setInput(world,'p',{seq:1,fire,pdTarget:select?'targets:t':''});
  const gun=fit.weaponGroups.primary.find(givesLead);
  const result={fit,gun,plasmaFired:0,plasmaHits:0,beamHits:0,bolts:[]};
  const seen=new Set(),imp=new Set();
  for(let i=1;i<=Math.ceil((seconds+range/700+1)/dt);i++){
    const starts=captureShipStarts(world,[]);world.tick++;
    pilot.input.fire=fire && i*dt<=seconds;pilot.inputAge=0;
    rechargeWeapons(pilot,dt);pilot.capacitor=1e6;
    t.x+=t.vx*dt;
    const sight=centerSight(pilot),lead=projectileLead(sight,pilot,t,[t.vx,0,0],gun)??t;
    const p=aimAt==='lead'?lead:{x:t.x+offset,y:t.y,z:t.z};
    pilot.yaw=Math.atan2(p.x-O.x,p.z-O.z);pilot.pitch=Math.atan2(p.y-O.y,Math.hypot(p.x-O.x,p.z-O.z));
    const before=world.serial;
    if(pilot.input.fire)fireMount(world,pilot,'primary',dt);
    stepBursts(world,pilot,dt);advanceShots(world,dt,starts,before);
    for(const s of world.shots)if(s.ownerId==='p' && s.primitive!=='beam' && !seen.has(s.id) && s.weaponId===gun.id){
      seen.add(s.id);result.plasmaFired++;result.bolts.push({...s.direction,bore:launchFrame(pilot,s.muzzle).direction});
    }
    for(const k of world.impacts){
      if(k.ownerId!=='p' || imp.has(k.id))continue;imp.add(k.id);
      if(k.targetId!=='t')continue;
      if(k.weaponId===gun.id)result.plasmaHits++;else result.beamHits++;
    }
  }
  return result;
}
const straight=r=>r.bolts.every(b=>Math.hypot(b.x-b.bore.x,b.y-b.bore.y,b.z-b.bore.z)<1e-9);

test('crosshair on a crossing freighter: the plasma swivels onto it and the lasers still hit',()=>{
  const r=engage({});
  assert.ok(r.plasmaFired>=4);
  assert.ok(r.plasmaHits>=r.plasmaFired*.8,'plasma hits '+r.plasmaHits+'/'+r.plasmaFired);
  assert.ok(r.beamHits>0);
  assert.ok(!straight(r),'the bolts left the bore');
});

test('crosshair on the old lead point still converges the plasma as before',()=>{
  const r=engage({aimAt:'lead'});
  assert.ok(r.plasmaHits>=r.plasmaFired*.8,'plasma hits '+r.plasmaHits+'/'+r.plasmaFired);
});

test('a manual offset on the hull is kept: the bolts hit the point the pilot chose',()=>{
  const r=engage({offset:6});
  assert.ok(r.plasmaHits>=r.plasmaFired*.5,'plasma hits '+r.plasmaHits+'/'+r.plasmaFired);
});

test('nothing selected, or the crosshair off the hull: the plasma fires straight down its bore',()=>{
  for(const opts of [{select:false},{offset:200},{offset:-200}]){
    const r=engage(opts);
    assert.ok(r.plasmaFired>=4);
    assert.ok(straight(r),JSON.stringify(opts));
  }
});

test('an intercept beyond the swivel cone, or out of the gun range, fires straight',()=>{
  // 450 m/s across at 1000 m needs about 30 degrees of lead, more than the cone.
  const fast=engage({speed:450,seconds:1});
  assert.ok(Math.asin(450/fast.gun.speed)*180/Math.PI>SWIVEL_CONE_DEGREES);
  assert.ok(fast.plasmaFired>0 && straight(fast));
  // Past the plasma's flight time but inside the beam's reach.
  const far=engage({range:4100,speed:20,seconds:1});
  assert.ok(far.gun.range<4100+100 && far.plasmaFired>0 && straight(far));
});

test('a stock Vorchan (no fixed beam on the trigger) and any single-type group is unchanged',()=>{
  const fit=describeLoadout(PLAIN);
  for(const w of fit.weaponGroups.primary)assert.equal(swivels(fit,{},w),false,w.id);
  const picked=leadWeapon(fit,{},undefined);
  assert.equal(picked?.mountId,fit.primary.mountId,'still shows LEAD for the main guns');
  const r=engage({loadout:PLAIN});
  assert.ok(r.plasmaFired>0 && straight(r),'crosshair on the hull, not on the lead: nothing swivels');
});

test('the mixed Vorchan swivels its plasma guns only, and shows no primary LEAD',()=>{
  const fit=describeLoadout(VORCHAN);
  for(const w of fit.weaponGroups.primary)assert.equal(swivels(fit,{},w),givesLead(w),w.id);
  assert.ok(fit.weaponGroups.primary.some(w=>swivels(fit,{},w)));
  const picked=leadWeapon(fit,{},undefined);
  assert.ok(!picked || !fit.weaponGroups.primary.includes(picked),'no lead marker for the swivelling primary group');
  assert.equal(swivels(fit,{},fit.weaponGroups.secondary[0]),false,'missiles never swivel');
});

test('the rule names no hull: another fixed beam plus plasma ship swivels the same way',()=>{
  const fit=describeLoadout('sun-hawk-warship'),plasma=fit.weaponGroups.primary.filter(givesLead);
  assert.ok(plasma.length>0 && plasma.every(w=>swivels(fit,{},w)));
  assert.equal(swivels(fit,{},fit.weaponGroups.primary.find(w=>w.primitive==='beam')),false);
  const r=engage({loadout:'sun-hawk-warship',range:1000});
  assert.ok(r.plasmaFired>0 && r.plasmaHits>=r.plasmaFired*.8,'plasma hits '+r.plasmaHits+'/'+r.plasmaFired);
  // Every swivelling weapon in the catalogue is an uncharged plain gun that shares its trigger with a fixed beam.
  for(const {id} of flightLoadouts){
    const f=describeLoadout(id);
    for(const w of [...f.weaponGroups.primary,...f.weaponGroups.secondary])if(swivels(f,{},w)){
      assert.ok(givesLead(w) && !w.chargeSeconds && !w.trackingTurret && !w.pointDefense,id+' '+w.id);
    }
  }
});
