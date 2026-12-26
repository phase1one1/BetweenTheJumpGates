import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,setInput,stepPilotMotion,tick} from './flight.mjs';
import {aimError} from './aim-assist.mjs';
import {launchFrame} from './combat-math.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';
import {projectileLead} from './projectile-lead.mjs';
import {overdriveFloor,stepOverdrive} from './overdrive.mjs';
import {launchLaneMissile} from './flight-combat.mjs';
import {serviceOrder} from './port-services.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {strafeStep} from './npc-strafe.mjs';
import {cancelPilotTechnique,pilotTechniqueCooldownsForWorld,pilotTechniqueView,requestPilotTechniqueForWorld,setPilotTrainingContext,stepPilotTechniqueForWorld} from './pilot-training-runtime.mjs';
import {PILOT_TRAINING_ACTIVE_RULES} from './pilot-training.mjs';
import {changeTrainingAllocation} from './pilot-training-account.mjs';

const options={duel:false,aimAssist:true,lifecycleSafe:true};
function pilotFor(loadout){
  const world=createWorld();seedSimRandom(world,123);addPilot(world,'p','Pilot',loadout);
  const pilot=world.pilots.get('p');pilot.account.training={ranks:{'active-1':5,'active-2':5,'active-3':5},cooldowns:{}};
  pilot.input={thrust:1,strafe:0,lift:0,brake:false,turn:0,look:0,roll:0,overdrive:true};
  stepOverdrive(world,pilot,1/30);return {world,pilot};
}
test('real fighter and freighter speed and drain follow the active profile without added acceleration',()=>{
  for(const hull of ['kestrel-interceptor','frontier-hauler']){
    const trained=pilotFor(hull),plain=pilotFor(hull);
    assert.equal(requestPilotTechniqueForWorld(trained.world,trained.pilot,'secondWind',options).accepted,true);
    const a=trained.pilot.capacitor,b=plain.pilot.capacitor;
    stepOverdrive(trained.world,trained.pilot,1/30);stepOverdrive(plain.world,plain.pilot,1/30);
    assert.ok(Math.abs((a-trained.pilot.capacitor)/(b-plain.pilot.capacitor)-.67)<1e-8,hull);
    stepPilotMotion(trained.pilot,1/30);stepPilotMotion(plain.pilot,1/30);
    assert.ok(Math.abs(trained.pilot.speedLimit/plain.pilot.speedLimit-1.25)<1e-8,hull);
    assert.equal(trained.pilot.ratedAcceleration,plain.pilot.ratedAcceleration);
    for(let i=0;i<6;i++)stepPilotTechniqueForWorld(trained.world,trained.pilot,1,options);
    assert.equal(stepPilotTechniqueForWorld(trained.world,trained.pilot,0,options).state.active,null);
    stepPilotMotion(trained.pilot,1/30);assert.ok(Math.abs(trained.pilot.speedLimit/plain.pilot.speedLimit-1)<1e-8,hull);
  }
});
// A Dag'Kar missile fired from 2.5 km at a ship crossing its nose at cruise. Returns the closest pass and whether it hit.
function shipkiller({technique,rank=5,at=1.6}={}){
  const world=createWorld();world.sites=[];world.targets=[];world.traffic=[];seedSimRandom(world,7);addPilot(world,'p','Pilot','kestrel-interceptor');
  const pilot=world.pilots.get('p');
  pilot.account.training={ranks:{'cold-1':rank},cooldowns:{}};
  setPilotTrainingContext(world,()=>options);
  Object.assign(pilot,{docked:false,x:12000,y:1000,z:12000,yaw:Math.PI/2,pitch:0,vx:250,vy:0,vz:0});
  setInput(world,'p',{seq:1,thrust:1});
  world.shots=[{id:'missile-t',kind:'missile',weaponId:'dagkarMissile',primitive:'guided_projectile',ownerId:'npc',lockId:'p',npcTrafficVictim:'p',
    victimGeneration:pilot.account.shipGeneration||0,x:12000,y:1000,z:14500,direction:{x:0,y:0,z:-1},yaw:Math.PI,pitch:0,speed:790,launchSpeed:790,
    range:6384,traveled:0,interceptHealth:20,birthTick:0}];
  const health=()=>pilot.shield+pilot.armor+pilot.hull,before=health();
  let nearest=Infinity,used=false;
  for(let t=0;t<9&&world.shots.length;t+=1/30){
    if(technique&&!used&&t>=at){used=true;assert.equal(requestPilotTechniqueForWorld(world,pilot,'coldDrift').accepted,true);}
    setInput(world,'p',{seq:pilot.seq+1,thrust:1});
    tick(world,1/30);
    for(const s of world.shots)if(s.kind==='missile')nearest=Math.min(nearest,Math.hypot(s.x-pilot.x,s.y-pilot.y,s.z-pilot.z));
  }
  return {hit:health()<before-5,nearest,pilot,world};
}

test('Cold Drift sends a guided missile to the place the drive went out, and holding course without it is hit',()=>{
  assert.equal(shipkiller().hit,true);
  const cold=shipkiller({technique:true});
  assert.equal(cold.hit,false,'nearest '+cold.nearest);
});

test('Cold Drift coasts on its last course, leaves turning and fire to the pilot, and ends on request',()=>{
  const world=createWorld();seedSimRandom(world,7);addPilot(world,'p','Pilot','kestrel-interceptor');
  const pilot=world.pilots.get('p');pilot.account.training={ranks:{'cold-1':5},cooldowns:{}};
  setPilotTrainingContext(world,()=>options);
  Object.assign(pilot,{docked:false,x:12000,y:1000,z:12000,yaw:0,pitch:0,vx:0,vy:0,vz:150});
  setInput(world,'p',{seq:1,thrust:1,turn:1});
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'coldDrift').accepted,true);
  for(let i=0;i<30;i++){setInput(world,'p',{seq:i+2,thrust:1,turn:1});tick(world,1/30);}
  assert.ok(pilot.yaw>.3,'still turns');
  assert.ok(Math.abs(pilot.vx)<1e-6&&Math.abs(pilot.vz-150)<1e-6,'keeps its course and speed');
  cancelPilotTechnique(pilot);
  setInput(world,'p',{seq:40,thrust:1});tick(world,1/30);
  assert.ok(pilot.vx>0,'the drive answers again');
});

test('Shield Transfer turns stored charge into shield under fire, never past either limit',()=>{
  const run=(rank,charge,shield)=>{
    const {world,pilot}=windPilot();
    pilot.account.training={ranks:{'transfer-1':rank},cooldowns:{}};
    Object.assign(pilot,{capacitor:charge*pilot.maxCapacitor,shield:shield*pilot.maxShield});
    const result=requestPilotTechniqueForWorld(world,pilot,'shieldTransfer');
    const charge0=pilot.capacitor,shield0=pilot.shield;
    for(let i=0;i<66;i++){pilot.shieldDelay=1.4;setInput(world,'p',{seq:pilot.seq+1});tick(world,1/30);}
    return {result,pilot,charge0,shield:(pilot.shield-shield0)/pilot.maxShield,view:pilotTechniqueView(world,pilot)};
  };
  const low=run(1,1,.2),high=run(5,1,.2);
  assert.ok(low.shield>0&&high.shield>low.shield);
  assert.ok(high.pilot.capacitor<high.charge0,'it costs charge the guns could use');
  assert.equal(high.view.technique,null);assert.ok(high.view.cooldowns.shieldTransfer>2);
  assert.equal(run(5,1,1).result.reason,'transfer');
  assert.equal(run(5,0,.2).result.reason,'transfer');
  const nearly=run(5,1,.95);assert.ok(nearly.pilot.shield<=nearly.pilot.maxShield);
  assert.ok(nearly.pilot.capacitor>high.pilot.capacitor,'a small top-up costs less');
});

function windPilot(){
  const {world,pilot}=pilotFor('kestrel-interceptor');
  Object.assign(pilot,{x:12000,y:1000,z:12000,overdrive:false,overdriveHold:0,capacitor:100});
  setPilotTrainingContext(world,()=>options);
  setInput(world,pilot.id,{seq:1});
  return {world,pilot};
}

test('Second Wind starts paid forward overdrive with no keys and keeps steering manual',()=>{
  const {world,pilot}=windPilot();
  setInput(world,pilot.id,{seq:2,turn:.25});
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind').accepted,true);
  tick(world,1/30);
  assert.equal(pilot.overdrive,true);
  assert.ok(pilot.speed>0&&pilot.capacitor<100);
  assert.notEqual(pilot.yaw,0);
  const view=pilotTechniqueView(world,pilot);
  assert.equal(view.technique.forcedOverdrive,true);
  assert.ok(view.cooldowns.secondWind>PILOT_TRAINING_ACTIVE_RULES.secondWind.cooldown-1);
  assert.equal(pilot.input.thrust,0);
  assert.equal(pilot.input.overdrive,false);
});

test('normal charge refusal has no cooldown and a floor cutout cannot restart Second Wind',()=>{
  const {world,pilot}=windPilot();
  pilot.capacitor=29;
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind').reason,'overdrive');
  assert.equal(pilotTechniqueCooldownsForWorld(world,pilot).secondWind,0);
  pilot.capacitor=100;
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind').accepted,true);
  tick(world,1/30);
  pilot.capacitor=15.01;
  tick(world,1/30);
  assert.equal(pilot.overdrive,false);
  assert.equal(pilotTechniqueView(world,pilot).technique,null);
  assert.ok(pilot.capacitor>=15&&pilot.capacitor<17);
  pilot.capacitor=100;
  tick(world,1/30);
  assert.equal(pilot.overdrive,false);
  assert.ok(pilotTechniqueCooldownsForWorld(world,pilot).secondWind>PILOT_TRAINING_ACTIVE_RULES.secondWind.cooldown-1);
});

test('Second Wind respects an inbound missile’s higher point-defense reserve',()=>{
  const {world,pilot}=windPilot();
  Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=900;
  serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:'defenseLaser'},world);
  Object.assign(pilot,{docked:false,portId:null,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
  assert.ok(launchLaneMissile(world,{id:'raider',x:pilot.x,y:pilot.y,z:pilot.z-2000},pilot));
  const floor=overdriveFloor(world,pilot);
  assert.ok(floor>15);
  pilot.capacitor=floor;
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind').reason,'overdrive');
  assert.equal(pilotTechniqueCooldownsForWorld(world,pilot).secondWind,0);
  pilot.capacitor=100;
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind').accepted,true);
  tick(world,1/30);
  assert.equal(pilot.overdrive,true);
  pilot.capacitor=floor+.05;
  tick(world,1/30);
  assert.equal(pilot.overdrive,false);
  assert.equal(pilotTechniqueView(world,pilot).technique,null);
  assert.ok(pilot.capacitor>=floor);
});

test('brake, reverse, cancellation and docking drop Second Wind without a release hold',()=>{
  for(const ending of ['brake','reverse','cancel','dock']){
    const {world,pilot}=windPilot();
    assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind').accepted,true);
    tick(world,1/30);assert.equal(pilot.overdrive,true);
    if(ending==='brake')setInput(world,pilot.id,{seq:2,brake:true});
    if(ending==='reverse')setInput(world,pilot.id,{seq:2,thrust:-1});
    if(ending==='cancel')assert.equal(cancelPilotTechnique(pilot),true);
    if(ending==='dock')pilot.docked=true;
    const speed=pilot.speed;
    tick(world,1/30);
    assert.equal(pilotTechniqueView(world,pilot).technique,null,ending);
    assert.equal(pilot.overdrive,false,ending);
    assert.equal(pilot.overdriveHold,0,ending);
    if(ending==='reverse'||ending==='brake')assert.ok(pilot.speed<speed,ending);
  }
});

test('expiry stops synthetic thrust but keeps valid manually held overdrive',()=>{
  for(const manual of [false,true]){
    const {world,pilot}=windPilot();
    assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind').accepted,true);
    for(let i=0;i<181;i++){
      pilot.capacitor=100;
      if(manual)setInput(world,pilot.id,{seq:i+2,thrust:1,overdrive:true});
      tick(world,1/30);
    }
    assert.equal(pilotTechniqueView(world,pilot).technique,null);
    assert.equal(pilot.overdrive,manual);
    assert.equal(pilot.overdriveHold,0);
  }
});

test('room adapter fails closed without lifecycle, duel, target and assist contracts',()=>{
  const {world,pilot}=pilotFor('kestrel-interceptor');
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind',{}).accepted,false);
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'dogfightAssist',options).reason,'target');
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'focusedMeditation',{...options,aimAssist:false}).accepted,false);
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind',options).accepted,true);
  assert.equal(stepPilotTechniqueForWorld(world,pilot,1,{...options,lifecycleSafe:false}).released,true);
  assert.equal(pilotTechniqueCooldownsForWorld(world,pilot).secondWind,PILOT_TRAINING_ACTIVE_RULES.secondWind.cooldown-1);
});
test('in-flight refund waits for the real active technique and retains its cooldown',()=>{
  const {world,pilot}=pilotFor('kestrel-interceptor');
  pilot.account.training={xp:3510,revision:0,ranks:{'active-1':1},cooldowns:{},resets:1,resetChapters:[1]};
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind',options).accepted,true);
  const request={revision:0,action:'reset'};
  assert.equal(changeTrainingAllocation(pilot,request,{activeTechnique:!!pilotTechniqueView(world,pilot).technique}).ok,false);
  const remaining=pilotTechniqueCooldownsForWorld(world,pilot).secondWind;
  assert.equal(cancelPilotTechnique(pilot),true);
  assert.equal(changeTrainingAllocation(pilot,request,{activeTechnique:!!pilotTechniqueView(world,pilot).technique}).ok,true);
  assert.equal(pilot.account.training.cooldowns.secondWind,remaining);
  assert.equal(pilotTechniqueCooldownsForWorld(world,pilot).secondWind,remaining);
});
test('flight tick validates the real selected fighter, cancels on handoff and keeps cooldown through docking and reload',()=>{
  const {world,pilot}=pilotFor('kestrel-interceptor');
  Object.assign(pilot,{x:12000,y:1000,z:12000,overdrive:false});
  const foe={id:'foe',hullId:'sentri',hull:100,x:12000,y:1000,z:13950,vx:0,vy:0,vz:450,yaw:0,pitch:0,missionEntity:true,missionHostile:true};
  world.targets=[foe];
  const weapon=resolvePilotLoadout(pilot).primary;
  assert.equal(projectileLead(launchFrame(pilot,weapon.offset),pilot,foe,[0,0,foe.vz],weapon),undefined,'fitted gun cannot hit from inside the 2 km skill range');
  setPilotTrainingContext(world,()=>options);
  setInput(world,pilot.id,{seq:1,thrust:1,pdTarget:'targets:foe'});
  assert.equal(pilotTechniqueCooldownsForWorld(world,pilot).dogfightAssist,0);
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'dogfightAssist').accepted,true);
  tick(world,1/30);assert.equal(pilotTechniqueView(world,pilot).technique.slot,'dogfightAssist');
  assert.ok(pilotTechniqueView(world,pilot).technique.helm);
  setInput(world,pilot.id,{seq:2,pdTarget:'targets:foe'});
  tick(world,1/30);
  assert.equal(pilotTechniqueView(world,pilot).technique.slot,'dogfightAssist','releasing the old input does not cancel the helm');
  const yaw=pilot.yaw;
  setInput(world,pilot.id,{seq:3,turn:-.5,pdTarget:'targets:foe'});
  setInput(world,pilot.id,{seq:4,pdTarget:'targets:foe'});
  tick(world,1/30);
  assert.ok(pilot.yaw<yaw,'the manual takeover input is applied in the same tick');
  assert.equal(pilotTechniqueView(world,pilot).technique,null);
  assert.ok(pilotTechniqueCooldownsForWorld(world,pilot).dogfightAssist>44);
  const saved=structuredClone(pilot.account.training);pilot.docked=true;tick(world,1/30);
  assert.ok(pilot.account.training.cooldowns.dogfightAssist<saved.cooldowns.dogfightAssist);
  const replacement={...pilot,account:{...pilot.account,training:saved}};
  assert.equal(pilotTechniqueView(world,replacement).technique,null);
  assert.equal(pilotTechniqueCooldownsForWorld(world,replacement).dogfightAssist,saved.cooldowns.dogfightAssist);
});
test('mission-held or retired fighters, protected fighters and changed permissions do not retain control',()=>{
  const {world,pilot}=pilotFor('kestrel-interceptor');
  Object.assign(pilot,{x:12000,y:1000,z:12000,overdrive:false});
  pilot.input={...pilot.input,thrust:0,overdrive:false,pdTarget:'targets:foe'};
  const foe={id:'foe',hullId:'starfury',hull:100,x:12400,y:1000,z:12800,vx:0,vy:0,vz:0,yaw:0,pitch:0,kind:'raider',missionEntity:true,missionHostile:false,missionHold:true};
  world.targets=[foe];
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'dogfightAssist',options).accepted,false);
  Object.assign(foe,{missionHostile:true,missionHold:false,killableBy:'station'});
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'dogfightAssist',options).accepted,false);
  delete foe.killableBy;assert.equal(requestPilotTechniqueForWorld(world,pilot,'dogfightAssist',options).accepted,true);
  assert.equal(cancelPilotTechnique(pilot),true);assert.equal(cancelPilotTechnique(pilot),false);
  assert.ok(pilotTechniqueCooldownsForWorld(world,pilot).dogfightAssist>0);
});

test('a new press of the initially held axis takes over even between flight ticks',()=>{
  const {world,pilot}=pilotFor('kestrel-interceptor');
  Object.assign(pilot,{x:12000,y:1000,z:12000,overdrive:false});
  world.targets=[{id:'foe',hullId:'sentri',hull:100,x:12000,y:1000,z:13000,vx:0,vy:0,vz:0,yaw:0,pitch:0,missionEntity:true,missionHostile:true}];
  setPilotTrainingContext(world,()=>options);
  setInput(world,pilot.id,{seq:1,thrust:1,pdTarget:'targets:foe'});
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'dogfightAssist').accepted,true);
  tick(world,1/30);
  assert.ok(pilotTechniqueView(world,pilot).technique);
  setInput(world,pilot.id,{seq:2,pdTarget:'targets:foe'});
  setInput(world,pilot.id,{seq:3,thrust:1,pdTarget:'targets:foe'});
  tick(world,1/30);
  assert.equal(pilotTechniqueView(world,pilot).technique,null);
});

test('a pilot entering another world loses active control but can use a different ready skill',()=>{
  const {world,pilot}=pilotFor('kestrel-interceptor');
  const arrival=createWorld();
  assert.equal(requestPilotTechniqueForWorld(world,pilot,'secondWind',options).accepted,true);
  stepPilotTechniqueForWorld(arrival,pilot,1/30,options);
  assert.equal(pilotTechniqueView(arrival,pilot).technique,null);
  assert.ok(pilotTechniqueCooldownsForWorld(arrival,pilot).secondWind>PILOT_TRAINING_ACTIVE_RULES.secondWind.cooldown-1);
  assert.equal(requestPilotTechniqueForWorld(arrival,pilot,'focusedMeditation',options).accepted,true);
  assert.equal(pilotTechniqueView(arrival,pilot).technique.slot,'focusedMeditation');
});

test('Dogfight Assist flies the fitted ship behind a moving fighter and holds its actual sight',()=>{
  for(const [hull,turning,fullMomentum] of [
    ['kestrel-interceptor',false,false],['frontier-hauler',true,false],['kestrel-interceptor',false,true],
  ]){
    const world=createWorld();seedSimRandom(world,12);world.fullMomentum=fullMomentum;
    addPilot(world,'p','Pilot',hull);
    const pilot=world.pilots.get('p'),dt=1/30;
    Object.assign(pilot,{x:12000,y:6000,z:10000,vx:30,vy:-45,vz:60,roll:.85,flightAssist:false});
    pilot.account.training={ranks:{'active-2':5},cooldowns:{}};
    const [vx,vy,vz]=turning?[75,10,140]:[-105,25,140];
    const target={id:'foe',hullId:'starfury',hull:100,x:pilot.x+(turning?-400:550),y:pilot.y+230,z:pilot.z+1050,
      vx,vy,vz,yaw:Math.atan2(vx,vz),pitch:Math.atan2(vy,Math.hypot(vx,vz)),legalRole:'pirate'};
    world.targets=[target];
    const sternDistance=()=>Math.hypot(
      pilot.x-target.x+Math.sin(target.yaw)*Math.cos(target.pitch)*350,
      pilot.y-target.y+Math.sin(target.pitch)*350,
      pilot.z-target.z+Math.cos(target.yaw)*Math.cos(target.pitch)*350);
    const initial=sternDistance(),weapon=resolvePilotLoadout(pilot).primary;
    const send=seq=>setInput(world,'p',{seq,pdTarget:'targets:foe',flightAssist:false});
    setPilotTrainingContext(world,()=>options);send(0);
    assert.equal(requestPilotTechniqueForWorld(world,pilot,'dogfightAssist').accepted,true,hull);
    let aimed=0;
    for(let i=1;i<=330;i++){
      send(i);tick(world,dt);
      if(turning)strafeStep(target,{x:13000,y:5950,z:12200},dt,{speed:160,turnRate:1});
      else {target.x+=target.vx*dt;target.y+=target.vy*dt;target.z+=target.vz*dt;}
      if(i<330)assert.equal(pilotTechniqueView(world,pilot).technique?.slot,'dogfightAssist',`${hull} tick ${i}`);
      const muzzle=launchFrame(pilot,weapon.offset);
      const aim=weapon.primitive==='beam'?target:projectileLead(muzzle,pilot,target,[target.vx,target.vy,target.vz],weapon);
      if(i>150 && aim && aimError(pilot,muzzle,aim).angle<.035)aimed+=dt;
      assert.ok(Math.hypot(target.x-pilot.x,target.y-pilot.y,target.z-pilot.z)>200,'cleared the target hull');
      assert.equal(pilot.lastCollision??null,null);
      assert.equal(world.shots.length,0,'the helm never fires');
    }
    assert.ok(sternDistance()<initial*.25,`${hull} closed from ${initial} to ${sternDistance()} m from the stern goal`);
    assert.ok(aimed>3,`${hull} held the firing sight for ${aimed}s after acquiring the target`);
    assert.equal(pilot.flightAssist,false,'the pilot keeps their handling setting');
    assert.equal(pilotTechniqueView(world,pilot).technique,null);
  }
});
test('real fitted hulls apply passive movement ranks and the private snapshot predicts the same motion',()=>{
  for(const hull of ['kestrel-interceptor','frontier-hauler']){
    const ranks={'drive-1':5,'drive-2':5,'jets-1':5,'jets-2':5,'veteran-1':5,'veteran-2':5};
    const baseline=pilotFor(hull).pilot,trained=pilotFor(hull).pilot,predicted=pilotFor(hull).pilot;
    baseline.account.training.ranks={};trained.account.training.ranks=ranks;
    delete predicted.account.training;predicted.training={ranks};
    for(const p of [baseline,trained,predicted]){p.overdrive=false;p.input={...p.input,overdrive:false,turn:.5};}
    stepPilotMotion(baseline,.1);stepPilotMotion(trained,.1);stepPilotMotion(predicted,.1);
    assert.ok(trained.speedLimit>baseline.speedLimit,hull+' speed');
    assert.ok(trained.vz>baseline.vz,hull+' thrust');
    assert.ok(Math.abs(trained.yaw)>Math.abs(baseline.yaw),hull+' turn');
    for(const key of ['x','y','z','vx','vy','vz','yaw','speedLimit'])assert.equal(predicted[key],trained[key],hull+' prediction '+key);
    for(const p of [baseline,trained]){p.vx=0;p.vy=0;p.vz=100;p.yaw=0;p.pitch=0;p.roll=0;p.input={...p.input,turn:0,thrust:0,brake:true};}
    stepPilotMotion(baseline,.1);stepPilotMotion(trained,.1);
    assert.ok(trained.speed<baseline.speed,hull+' braking');
    for(const p of [baseline,trained]){p.vx=p.vy=p.vz=0;p.input={...p.input,brake:false,strafe:1};}
    stepPilotMotion(baseline,.1);stepPilotMotion(trained,.1);
    assert.ok(trained.vx>baseline.vx,hull+' lateral');
    for(const p of [baseline,trained]){p.vx=100;p.vy=p.vz=0;p.input={...p.input,strafe:0};}
    stepPilotMotion(baseline,.1);stepPilotMotion(trained,.1);
    assert.ok(Math.abs(trained.vx)<Math.abs(baseline.vx),hull+' drift correction');
  }
});
