import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,snapshot,tick} from './flight.mjs';
import {advanceShots,createDrone,fireMount,stepBursts,updateSecondaryTrigger} from './flight-combat.mjs';
import {contactDistance,launch} from './combat-strike.mjs';
import {describeLoadout,replacementFit,weapons} from './flight-content.mjs';
import {beamCone} from './beam-aim.mjs';
import {along,between,launchFrame,unit} from './combat-vectors.mjs';
import {shotProfile} from './hit-volumes.mjs';
import {fixedSightFrame} from './fixed-weapon-sight.mjs';
import {projectileLead} from './projectile-lead.mjs';

const dt=1/30;
const meridian=describeLoadout('meridian-courier');
function refit(base,outfit,...mounts){
  return mounts.reduce((fit,mount)=>{
    const next=replacementFit(fit,outfit,mount);
    assert.ok(next,'fit '+outfit+' to '+mount);
    return next;
  },base);
}
function scene(fit,x=0,z=439,system='riftwatch'){
  const world=createWorld(system);
  addPilot(world,'shooter','Shooter',fit.id);
  const pilot=world.pilots.get('shooter');
  Object.assign(pilot,{x:0,y:0,z:3000,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,capacitor:1000,docked:false});
  const target={id:'target',name:'Aurora Starfury',hullId:'aurora',x,y:0,z:pilot.z+z,yaw:Math.PI,pitch:0,roll:0,
    vx:0,vy:0,vz:0,radius:7,maxShield:0,shield:0,maxArmor:0,armor:0,maxHull:1000,hull:1000,missionEntity:true};
  world.targets=[target];
  setInput(world,pilot.id,{seq:1,pdTarget:'targets:'+target.id});
  return {world,pilot,target};
}
const xAt=(shot,z)=>shot.x+shot.direction.x/shot.direction.z*(z-shot.z);
const atMuzzle=(shot,pilot)=>{
  const muzzle=launchFrame(pilot,shot.muzzle);
  assert.deepEqual([shot.x,shot.y,shot.z],[muzzle.x,muzzle.y,muzzle.z]);
};
const lumenFit=()=>refit(meridian,'laserHead','flank');

test('two Meridian Lumens hit the Aurora from their own muzzles along the chosen line',()=>{
  const {world,pilot,target}=scene(lumenFit(),-1.7);
  fireMount(world,pilot,'primary',dt);
  assert.equal(world.impacts.filter(hit=>hit.targetId===target.id).length,2);
  assert.equal(world.shots.length,2);
  for(const shot of world.shots){
    atMuzzle(shot,pilot);
    assert.ok(Math.abs(xAt(shot,target.z))<1e-9,'preserves the pilot’s offset instead of turning onto the target centre');
  }
  assert.ok(snapshot(world).shots.every(shot=>shot.focused && shot.impact));
});

test('each confirmed pulse publishes the actual off-centre contact even when both emitters have the same weapon',()=>{
  const {world,pilot,target}=scene(lumenFit(),-1.7);
  Object.assign(target,{yaw:.5,pitch:.1,roll:-.2});
  fireMount(world,pilot,'primary',dt);
  const {shots,impacts}=snapshot(world);
  assert.equal(impacts.length,2);
  assert.equal(shots.length,2);
  for(let i=0;i<shots.length;i++){
    assert.deepEqual(shots[i].contact,[target.id,...impacts[i].localPoint]);
    assert.ok(Math.abs(shots[i].contact[1])>.25,'the manual hit is off centre');
  }
  for(const patch of [{destroyed:true},{missionDeparted:true},{shrouded:true},{withdrawal:'transit'},
    {missionGateIncoming:{phase:'waiting'}},{hullId:'kestrel'}]){
    world.targets=[target];
    for(const field of Object.keys(patch)){
      const previous=target[field];
      target[field]=patch[field];
      assert.ok(snapshot(world).shots.every(shot=>shot.contact===undefined),field);
      target[field]=previous;
    }
  }
  world.targets=[{...target}];
  assert.ok(snapshot(world).shots.every(shot=>shot.contact===undefined),'a replacement with the same ID cannot inherit a pulse');
});

test('a stock drone publishes its local impact even without a hull identifier',()=>{
  const {world,pilot}=scene(meridian);
  const drone=createDrone('drone','Target drone',0,0,pilot.z+240,1000,18);
  world.targets=[drone];
  setInput(world,pilot.id,{seq:2});
  fireMount(world,pilot,'primary',dt);
  const {shots,impacts}=snapshot(world);
  assert.equal(drone.hullId,undefined);
  assert.equal(shots.length,1);
  assert.deepEqual(shots[0].contact,[drone.id,...impacts[0].localPoint]);
});

test('a manually aimed pulse without a selected target can still publish a hull contact',()=>{
  const {world,pilot,target}=scene(meridian);
  setInput(world,pilot.id,{seq:2});
  fireMount(world,pilot,'primary',dt);
  const [shot]=snapshot(world).shots;
  assert.equal(shot.focused,undefined);
  assert.equal(shot.contact[0],target.id);
});

test('centered sight converges both wing guns even when both parallel muzzles miss',()=>{
  const fit=refit(describeLoadout('white-star-ranger'),'laserHead','port-wing','starboard-wing');
  const {world,pilot,target}=scene(fit);
  const wings=fit.weaponGroups.primary.filter(w=>w.id==='lumen');
  assert.equal(wings.length,2);
  for(const wing of wings){
    const muzzle=launchFrame(pilot,wing.offset),profile=shotProfile(world,pilot.id,wing);
    assert.equal(contactDistance(muzzle,muzzle.direction,target,wing.range,profile.radius,undefined,true,beamCone(profile)),Infinity);
  }
  fireMount(world,pilot,'primary',dt);
  assert.equal(world.shots.filter(shot=>shot.weaponId==='lumen' && shot.impact && shot.focused).length,2);
});

test('off-target, unselected and out-of-range fire keeps the original parallel directions',()=>{
  for(const mode of ['off-axis','unselected','out of range','shrouded']){
    const {world,pilot,target}=scene(lumenFit());
    if(mode==='off-axis')pilot.yaw=.2;
    if(mode==='unselected')setInput(world,pilot.id,{seq:2});
    if(mode==='out of range')target.z+=20_000;
    if(mode==='shrouded')target.shrouded=true;
    fireMount(world,pilot,'primary',dt);
    assert.equal(world.shots.length,2,mode);
    for(const shot of world.shots)assert.deepEqual(shot.direction,launchFrame(pilot,shot.muzzle).direction,mode);
    assert.ok(snapshot(world).shots.every(shot=>!Object.hasOwn(shot,'focused')),mode);
  }
});

test('a nearer structure takes both converging pulses',()=>{
  const {world,pilot,target}=scene(lumenFit());
  const blocker={...target,id:'blocker',z:target.z-100,boxes:[{x:0,y:0,z:0,hx:10,hy:10,hz:2}]};
  world.targets.push(blocker);
  fireMount(world,pilot,'primary',dt);
  assert.equal(target.hull,target.maxHull);
  assert.deepEqual(world.impacts.map(hit=>hit.targetId),[blocker.id,blocker.id]);
  assert.ok(world.impacts.every(hit=>hit.layer==='structure'));
  assert.ok(snapshot(world).shots.every(shot=>shot.impact && !Object.hasOwn(shot,'contact')));
});

test('a held beam follows the focus only while the pilot holds the target inside the shared sight',()=>{
  const fit=refit(describeLoadout('white-star-ranger'),'laserHead','port-wing');
  const {world,pilot}=scene(fit);
  fireMount(world,pilot,'primary',dt);
  const held=world.shots.find(shot=>shot.sustained);
  assert.ok(held.focused);
  pilot.yaw=.2;
  advanceShots(world,dt);
  assert.equal(held.focused,false);
  assert.deepEqual(held.direction,launchFrame(pilot,held.muzzle).direction);
});

test('a pulse burst reads the manual sight again for its following shots',()=>{
  const {world,pilot}=scene(refit(meridian,'precisionEmitter','chin','flank'));
  fireMount(world,pilot,'primary',dt);
  assert.equal(world.shots.filter(shot=>shot.focused).length,2);
  pilot.yaw=.2;
  stepBursts(world,pilot,.12);
  assert.equal(world.shots.length,4);
  for(const shot of world.shots.slice(2))assert.deepEqual(shot.direction,launchFrame(pilot,shot.muzzle).direction);
});

for(const [name,outfit,group] of [['pulse bolts','pulseHead','primary'],['charged rails','railgun','secondary']]){
  test(name+' use moving-target lead and inherit velocity while flying unguided',()=>{
    const fit=refit(meridian,outfit,'chin','flank');
    const {world,pilot,target}=scene(fit,0,1200);
    const fire=()=>{
      if(group==='primary')fireMount(world,pilot,group,dt);
      else{
        setInput(world,pilot.id,{seq:2,kinetic:true,pdTarget:'targets:'+target.id});
        for(let i=0;i<120;i++)updateSecondaryTrigger(world,pilot,dt);
        setInput(world,pilot.id,{seq:3,kinetic:false,pdTarget:'targets:'+target.id});
        updateSecondaryTrigger(world,pilot,dt);
      }
    };
    // Exactly aimed in the shooter’s frame. The pilot and target both move sideways in world space.
    pilot.vx=70;
    target.vx=190;
    const speed=fit.weaponGroups[group][0].speed;
    target.x=-(target.vx-pilot.vx)*(target.z-pilot.z)/speed;
    fire();
    assert.equal(world.shots.length,2);
    const directions=new Map();
    for(const shot of world.shots){
      atMuzzle(shot,pilot);
      assert.equal(shot.lockId,null);
      const t=(target.z-shot.z)/(shot.direction.z*shot.speed);
      const point=along(shot,shot.direction,t*shot.speed);
      assert.ok(Math.abs(point.x-(target.x+target.vx*t))<.02);
      assert.ok(Math.abs(point.y-target.y)<.02);
      directions.set(shot.id,shot.direction);
    }
    target.x+=300;
    world.tick++;
    advanceShots(world,dt);
    assert.equal(world.shots.length,2);
    for(const shot of world.shots)assert.deepEqual(shot.direction,directions.get(shot.id));
  });
}

function fireAtCrossingAurora(hz,velocity,{blocker=false,intercept=false,mixed=false,yawOffset=0}={}){
  const step=1/hz;
  const fit=mixed ? refit(refit(meridian,'railgun','chin'),'railgun_u','flank') : refit(meridian,'railgun','flank');
  const {world,pilot,target}=scene(fit,0,3000,'epsilon');
  world.traffic=[];
  world.ambientTraffic=[];
  Object.assign(pilot,{x:3100,y:2300,z:-13300});
  Object.assign(target,{x:pilot.x,y:pilot.y,z:pilot.z+3000});
  target.missionHoldFire=true;
  const rail=fit.weaponGroups.secondary.find(weapon=>weapon.chargeSeconds);
  let seq=1;
  const advance=kinetic=>{
    setInput(world,pilot.id,{seq:++seq,pdTarget:'targets:'+target.id,kinetic});
    tick(world,step);
  };
  for(let i=0;i<Math.ceil(1.5*hz);i++)advance(true);
  // Prescribe a constant crossing course and align the real sight to the
  // projectile lead at the end pose, when the trigger release is resolved.
  let releasing=true,missile;
  world.flyPilot=()=>{
    target.vx=velocity;
    target.x+=target.vx*step;
    if(!releasing)return;
    releasing=false;
    for(let i=0;i<5;i++){
      const sight=fixedSightFrame(fit,pilot,rail);
      const lead=projectileLead(sight,pilot,target,[velocity,0,0],rail);
      pilot.yaw=Math.atan2(lead.x-sight.x,lead.z-sight.z);
      pilot.pitch=Math.atan2(lead.y-sight.y,Math.hypot(lead.x-sight.x,lead.z-sight.z));
    }
    pilot.yaw+=yawOffset;
    if(intercept){
      const muzzle=launchFrame(pilot,rail.offset),from=along(muzzle,muzzle.direction,150);
      const weapon=weapons.capitalMissile;
      missile=launch(world,from,unit(between(from,muzzle)),'capitalMissile','missile-launcher',weapon.speed,weapon.range);
    }
  };
  if(blocker)world.targets.push({...target,id:'blocker',z:pilot.z+80,boxes:[{x:0,y:0,z:0,hx:20,hy:20,hz:2}]});
  advance(false);
  const launches=world.shots.filter(shot=>shot.primitive==='charged_projectile' && shot.ownerId===pilot.id).map(shot=>({...shot}));
  const shot=launches.find(shot=>shot.weaponId===rail.id);
  const railIds=fit.weaponGroups.secondary.filter(weapon=>weapon.chargeSeconds).map(weapon=>weapon.id);
  const impactsThisTick=()=>world.impacts.filter(hit=>hit.tick===world.tick && railIds.includes(hit.weaponId));
  const hits=impactsThisTick();
  for(let i=0;i<hz;i++){
    advance(false);
    hits.push(...impactsThisTick());
  }
  return {shot,launchTravel:shot?.traveled,launches,hits,target,missileId:missile?.id};
}

for(const hz of [30,60])for(const velocity of [240,360]){
  test(`a centered Tungsten hits a shieldless Aurora crossing at ${velocity} m/s from 3 km at ${hz} Hz`,()=>{
    const {shot,launchTravel,hits,target}=fireAtCrossingAurora(hz,velocity);
    assert.ok(shot,'the charged Tungsten fired');
    assert.deepEqual(hits.map(hit=>hit.targetId),[target.id]);
    assert.ok(target.hull<target.maxHull);
    assert.equal(launchTravel,0,'the projectile is placed at the muzzle on release');
  });
}

test('the first swept interval stops a Tungsten on a nearby obstruction',()=>{
  const {launchTravel,hits,target}=fireAtCrossingAurora(30,360,{blocker:true});
  assert.equal(launchTravel,0);
  assert.deepEqual(hits.map(hit=>hit.targetId),['blocker']);
  assert.equal(target.hull,target.maxHull);
});

test('a new Tungsten round can intercept a missile starting with its first flight interval',()=>{
  const {shot,launchTravel,hits,missileId}=fireAtCrossingAurora(30,360,{intercept:true});
  assert.ok(shot,'the charged Tungsten was still present at launch');
  assert.equal(launchTravel,0);
  assert.deepEqual(hits.map(hit=>[hit.targetId,hit.tick]),[['missile-'+missileId,shot.birthTick+1]]);
});

test('a Tungsten aimed outside the visible hull can still miss',()=>{
  const {launchTravel,hits,target}=fireAtCrossingAurora(30,360,{yawOffset:.004});
  assert.equal(launchTravel,0);
  assert.deepEqual(hits,[]);
  assert.equal(target.hull,target.maxHull);
});

test('a mixed rail fit launches both slugs from their muzzles at their own speeds',()=>{
  for(const hz of [30,60]){
    const {shot,launches,hits,target}=fireAtCrossingAurora(hz,360,{mixed:true});
    assert.equal(launches.length,2);
    assert.ok(launches.every(launch=>launch.traveled===0 && launch.birthTick===shot.birthTick));
    assert.ok(launches.some(launch=>launch.speed>shot.speed));
    assert.deepEqual(hits.map(hit=>[hit.targetId,hit.weaponId]),[[target.id,shot.weaponId]],'the aim is centered on the Tungsten lead');
  }
});
