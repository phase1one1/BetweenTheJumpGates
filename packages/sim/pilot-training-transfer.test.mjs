// Shield Transfer and banked resets, through the sim's own entry points.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {flightLoadouts,resolvePilotLoadout} from './flight-content.mjs';
import {damageAtRange} from './combat-strike.mjs';
import {interceptReserve} from './point-defense.mjs';
import {pilotCapacitorMax,refreshTrainingPower} from './pilot-training-power.mjs';
import {pilotTechniqueCooldownsForWorld,pilotTechniqueView,requestPilotTechniqueForWorld,setPilotTrainingContext,stepPilotTechniqueForWorld,stepShieldTransfer} from './pilot-training-runtime.mjs';
import {changeTrainingAllocation} from './pilot-training-account.mjs';
import {FREE_RESET_LEVEL} from './pilot-training-resets.mjs';
import {applyPilotTrainingWeapon,pilotTrainingWeaponKind,pilotTrainingXpForLevel} from './pilot-training.mjs';

function flying(loadout='meridian-courier',ranks={'transfer-1':5},extra={}){
  const world=createWorld();seedSimRandom(world,5);addPilot(world,'p','Pilot',loadout);
  setPilotTrainingContext(world,()=>({duel:false,aimAssist:true,lifecycleSafe:true}));
  const pilot=world.pilots.get('p');pilot.account.training={ranks,cooldowns:{},...extra};
  refreshTrainingPower(pilot,resolvePilotLoadout(pilot),{});
  Object.assign(pilot,{docked:false,x:12000,y:6000,z:12000,yaw:0,pitch:0,vx:0,vy:0,vz:0,
    capacitor:pilotCapacitorMax(pilot),shield:pilot.maxShield*.05});
  return {world,pilot};
}
const press=({world,pilot})=>requestPilotTechniqueForWorld(world,pilot,'shieldTransfer');
function flow({world,pilot},seconds=2.2){
  for(let t=0;t<seconds;t+=.05){stepPilotTechniqueForWorld(world,pilot,.05);stepShieldTransfer(pilot,.05);}
}
function fullPress(loadout,ranks){
  const c=flying(loadout,ranks),shield=c.pilot.shield,charge=c.pilot.capacitor;
  assert.equal(press(c).accepted,true);flow(c);
  return {shield:c.pilot.shield-shield,charge:charge-c.pilot.capacitor,max:pilotCapacitorMax(c.pilot)};
}

test('a full press spends about half the capacitor, and a bigger capacitor gives more shield',()=>{
  const small=fullPress('omega-fleet',{'transfer-1':5}),banks=fullPress('omega-fleet',{'transfer-1':5,'charge-1':5});
  for(const run of [small,banks])assert.ok(run.charge<=run.max/2+1e-6&&run.charge>run.max*.47,'half of maximum');
  assert.ok(banks.shield>small.shield);
  const low=fullPress('omega-fleet',{'transfer-1':1});
  assert.ok(low.shield<small.shield&&Math.abs(low.charge-small.charge)<1e-6,'rank changes the yield, not the price');
});

test('a transfer leaves the point-defense reserve, ends there, and is refused with nothing to spare',()=>{
  const c=flying('white-star-ranger'),{world,pilot}=c;
  world.shots.push({id:9001,kind:'missile',lockId:'p',npcLaneMissile:true,x:pilot.x,y:pilot.y,z:pilot.z+900,direction:{x:0,y:0,z:-1},speed:1});
  const reserve=interceptReserve(world,pilot);
  assert.ok(reserve>0);
  pilot.capacitor=reserve+10;
  assert.equal(press(c).accepted,true);flow(c);
  assert.ok(Math.abs(pilot.capacitor-reserve)<1e-6);
  assert.equal(pilotTechniqueView(world,pilot).technique,null,'the guns come back once nothing can move');
  flow(c,5);
  assert.equal(press(c).reason,'transfer');
  world.shots.length=0;
  assert.equal(press(c).accepted,true);
});

test('energy guns and railgun winding hold while it flows; missiles keep firing',()=>{
  const fired=(loadout,transfer)=>{
    const c=flying(loadout),{world,pilot}=c;
    const drone=world.targets[0];Object.assign(drone,{x:pilot.x,y:pilot.y,z:pilot.z+900,hp:1e9,hull:1e9,vx:0,vy:0,vz:0});
    world.targets.length=1;
    if(transfer)assert.equal(press(c).accepted,true);
    const ids=new Set();let wound=0;
    for(let i=0;i<50;i++){
      pilot.shield=pilot.maxShield*.05;pilot.capacitor=pilotCapacitorMax(pilot);
      Object.assign(drone,{x:pilot.x,y:pilot.y,z:pilot.z+900});
      setInput(world,'p',{seq:pilot.seq+1,fire:true,kinetic:true});tick(world,.05);
      for(const shot of world.shots)if(shot.ownerId==='p')ids.add(shot.weaponId);
      wound=Math.max(wound,...Object.values(pilot.weaponControls??{}).map(s=>s.chargeProgress??0),pilot.chargeProgress??0);
      if(i===37)break;// still inside the two seconds
    }
    return {ids,wound};
  };
  const free=fired('kestrel-interceptor',false),held=fired('kestrel-interceptor',true);
  assert.ok(free.ids.has('pulse')&&free.ids.has('seeker'));
  assert.ok(!held.ids.has('pulse')&&held.ids.has('seeker'),[...held.ids].join());
  assert.ok(fired('meridian-courier',false).wound>0);
  const rail=fired('meridian-courier',true);
  assert.equal(rail.wound,0);assert.equal(rail.ids.size,0);
});

test('Shield Transfer is ready again after its short cooldown, and a longer saved one is cut to it',()=>{
  const c=flying();
  assert.equal(press(c).accepted,true);
  const cooldown=pilotTechniqueCooldownsForWorld(c.world,c.pilot).shieldTransfer;
  assert.equal(cooldown,5);
  flow(c,cooldown-.2);c.pilot.shield=0;c.pilot.capacitor=50;
  assert.equal(press(c).reason,'cooldown');
  flow(c,.3);assert.equal(press(c).accepted,true);
  const old=flying('meridian-courier',{'transfer-1':1},{cooldowns:{shieldTransfer:40}});
  assert.equal(pilotTechniqueCooldownsForWorld(old.world,old.pilot).shieldTransfer,cooldown);
});

test('port resets are free below the level limit only; after that a banked one is spent anywhere',()=>{
  const at=(level,docked,resets=0)=>{
    const pilot={docked,hull:100,account:{training:{xp:pilotTrainingXpForLevel(level),revision:0,ranks:{'beam-1':1},cooldowns:{},resets}}};
    return {result:changeTrainingAllocation(pilot,{revision:0,action:'reset'}),left:pilot.account.training.resets};
  };
  assert.deepEqual([at(FREE_RESET_LEVEL-1,true,2).result.ok,at(FREE_RESET_LEVEL-1,true,2).left],[true,2]);
  assert.equal(at(FREE_RESET_LEVEL,true).result.ok,false);
  assert.match(at(FREE_RESET_LEVEL,true).result.reason,/banked/);
  assert.deepEqual([at(FREE_RESET_LEVEL,true,3).result.ok,at(FREE_RESET_LEVEL,true,3).left],[true,2]);
  assert.deepEqual([at(FREE_RESET_LEVEL,false,3).result.ok,at(FREE_RESET_LEVEL,false,3).left],[true,2]);
  assert.equal(at(2,false).result.ok,false);
});

test('Beam alignment never lowers any fitted beam at any range, and lifts the starter gun',()=>{
  const beams=new Map(flightLoadouts.flatMap(fit=>[...fit.weaponGroups.primary,...fit.weaponGroups.secondary])
    .filter(weapon=>pilotTrainingWeaponKind(weapon)==='beam').map(weapon=>[weapon.id,weapon]));
  for(const [id,weapon] of beams)for(const ranks of [{'beam-1':5},{'beam-1':5,'beam-2':5}]){
    const trained=applyPilotTrainingWeapon(weapon,ranks,{kind:'beam'});
    for(let range=0;range<=weapon.range;range+=25)assert.ok(damageAtRange(trained,range)>=damageAtRange(weapon,range)-1e-9,id+' at '+range);
  }
  const lumen=beams.get('lumen'),trained=applyPilotTrainingWeapon(lumen,{'beam-1':5},{kind:'beam'});
  assert.ok(damageAtRange(trained,lumen.fullRange*1.4)>damageAtRange(lumen,lumen.fullRange*1.4));
});
