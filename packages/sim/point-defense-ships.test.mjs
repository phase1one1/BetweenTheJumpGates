import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {advanceShots,createDrone,launchLaneMissile} from './flight-combat.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {serviceOrder} from './port-services.mjs';
import {describeWeapon} from './catalog-presentation.mjs';
import {startTestDuel} from './pilot-duels.fixture.mjs';
import {duelView,requestDuel} from './pilot-duels.mjs';
import {resolvePilotLoadout,weapons} from './flight-content.mjs';
import {mountControl} from './mount-controls.mjs';
import {pinReferencePointDefense} from './point-defense-reference.mjs';
pinReferencePointDefense(); // engine bookkeeping test: certain hits and the previous lock and cycle times (owner 2026-11-29)

function setup(outfit='defenseLaser'){
 const world=createWorld('epsilon');addPilot(world,'pilot','Pilot');const pilot=world.pilots.get('pilot');
 Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=500;
 serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:outfit},world);
 if(outfit==='defenseMinigun')serviceOrder(pilot,{id:2,action:'rearm',quantity:100},world);
 Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
 const drone=createDrone('target','Target',4500,0,4680,200,15);world.targets=[drone];return{world,pilot,drone};
}
// The stock chin Lumen is also on the primary trigger: `c.mute` keeps it from firing so only the turret's damage is measured.
// `c.pd` counts the turret's own shots, so a test can tell the turret from the Lumen.
const mutePrimary=c=>{const fit=resolvePilotLoadout(c.pilot);for(const gun of fit.weaponGroups.primary)mountControl(c.pilot,fit,gun).cooldown=999;};
const input=(c,seq,fields={})=>{
 setInput(c.world,c.pilot.id,{seq,...fields});if(c.mute)mutePrimary(c);tick(c.world,1/30);
 c.seen??=new Set();c.pd??=0;
 for(const s of c.world.shots)if(s.ownerId===c.pilot.id && weapons[s.weaponId]?.pointDefense && !c.seen.has(s.id)){c.seen.add(s.id);c.pd++;}
};
// New ship-fire rule (owner, 2026-11-27): primary trigger held AND a ship selected.
const aim={fire:true,pdTarget:'targets:target'};

test('both point-defense mounts fire at the selected ship on the primary trigger and consume their normal resources',()=>{
 for(const outfit of ['defenseLaser','defenseMinigun']){
  const c=setup(outfit);c.mute=true;const beforeShield=c.drone.shield,beforeEnergy=c.pilot.capacitor,beforeAmmo=c.pilot.ammo;
  for(let i=1;i<=20&&c.drone.shield===beforeShield;i++)input(c,i,aim);assert.ok(c.drone.shield<beforeShield,outfit+' must hit ship');
  assert.ok(c.pilot.capacitor<beforeEnergy,outfit+' uses capacitor');
  if(outfit==='defenseMinigun')assert.equal(c.pilot.ammo,beforeAmmo-1);
  assert.equal(c.world.impacts.filter(i=>i.targetId==='target').length,1,'one shot causes one impact');
  assert.ok(c.world.shots.some(s=>s.ownerId===c.pilot.id && s.weaponId=== (outfit==='defenseLaser'?'laserPointDefense':'minigunPointDefense')));
 }
});

test('incoming missile takes precedence over held ship fire, then ship fire resumes',()=>{
 const c=setup();c.mute=true;c.drone.aggressor=c.pilot.id;assert.ok(launchLaneMissile(c.world,{id:'raider',x:4500,y:0,z:4300},c.pilot));const missile=c.world.shots.at(-1),before=c.drone.shield;
 for(let i=1;i<=60 && c.world.shots.includes(missile);i++)input(c,i,aim);
 assert.ok(!c.world.shots.includes(missile),'automatic intercept should finish');assert.equal(c.drone.shield,before,'ship fire cannot steal a tracked missile cycle');
 for(let i=61;i<=100 && c.drone.shield===before;i++)input(c,i,aim);assert.ok(c.drone.shield<before,'ship fire resumes after the threat');
});

test('automatic point defense intercepts a finite capital-rack missile',()=>{
 const c=setup('defenseLaser'),fit=fleetFits.omega; // 2026-11-27: missiles speed up in flight; the single-round minigun no longer kills a capital-rack missile in time
 Object.assign(c.pilot,{x:4500,y:0,z:4500,yaw:0});
 const capital={id:'omega-rack',name:'Omega rack',kind:'escort',hullId:'omega',x:4500,y:0,z:6100,yaw:Math.PI,pitch:0,
  vx:0,vy:0,vz:0,hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
  aggressor:c.pilot.id,alertSeconds:28,responseDelay:1000};
 // One rack is already empty: the remaining independent mount still fires
 // and can be intercepted without an unrelated paired missile hitting.
 capital.npcSecondaryMounts=fit.secondaryRack.mounts.map((mount,index)=>({mountId:mount.id,ammo:index===0?1:0,cooldown:0}));
 capital.npcSecondaryAmmo=1;
 c.world.traffic.push(capital);
 let missile,destroyed=false;const pilotHits=[];
 for(let i=1;i<=180;i++){
  input(c,i,{});
  for(const impact of c.world.impacts)if(impact.targetId===c.pilot.id)pilotHits.push(impact.weaponId);
  missile ??= c.world.shots.find(shot=>shot.npcCapitalMissile);
  destroyed ||= !!missile && c.world.impacts.some(impact=>impact.targetId==='missile-'+missile.id && impact.layer==='destruction');
  if(missile && !c.world.shots.includes(missile))break;
 }
 assert.ok(missile,'capital rack should produce a visible guided missile');
 assert.equal(capital.npcSecondaryAmmo,0,'intercepted ordnance remains spent');
 assert.equal(c.world.shots.includes(missile),false,'point defense should remove the incoming missile');
 assert.ok(destroyed,JSON.stringify({impacts:c.world.impacts.filter(impact=>impact.targetId==='missile-'+missile.id),shield:c.pilot.shield}));
 // The Omega's own hull railguns (default loadout, 2026-11-29) shoot at the pilot at this range; only the missile must not land.
 assert.ok(missile.weaponId,'the missile carries the weapon id its hit would report');
 assert.ok(!pilotHits.includes(missile.weaponId),'the intercepted missile cannot hit the pilot: '+pilotHits.join(','));
});

test('manual fire respects empty ammo, unpowered defenses, and works alongside primary',()=>{
 const dry=setup('defenseMinigun');dry.mute=true;dry.pilot.ammo=0;const shield=dry.drone.shield;for(let i=1;i<=15;i++)input(dry,i,aim);assert.equal(dry.drone.shield,shield);
 const off=setup();off.mute=true;off.pilot.allocation.defenses=0;off.pilot.input={...off.pilot.input,...aim};const before=off.drone.shield;advanceShots(off.world,1/30);assert.equal(off.drone.shield,before);
 const both=setup();let primary=false,defense=false;for(let i=1;i<=20;i++){input(both,i,aim);primary ||= both.world.shots.some(s=>s.weaponId!=='laserPointDefense'&&s.ownerId===both.pilot.id);defense ||= both.world.shots.some(s=>s.weaponId==='laserPointDefense');}assert.ok(primary&&defense,'both groups fire with tracking acquisition');
});

test('catalog describes manual ship fire, priority and damage',()=>{
 const stats=describeWeapon('laserPointDefense').stats;assert.match(stats.find(s=>s.label==='Ship fire').value,/primary trigger/);assert.equal(stats.find(s=>s.label==='Damage to ships').value,'8 HP');assert.equal(stats.find(s=>s.label==='Intercept strength').value,'1');
});

test('turret never fires on a ship by itself, even an attacker; selected plus primary held fires off the nose',()=>{
 for(const outfit of ['defenseLaser','defenseMinigun']){
  const c=setup(outfit);c.mute=true;Object.assign(c.drone,{x:4660,z:4500,aggressor:null});const before=c.drone.shield;
  for(let i=1;i<=12;i++)input(c,i,{});assert.equal(c.drone.shield,before,'neutral must not be attacked');
  c.drone.aggressor=c.pilot.id;for(let i=13;i<=35;i++)input(c,i,{});assert.equal(c.drone.shield,before,outfit+' must not fire at an attacker unprompted');
  for(let i=36;i<=50;i++)input(c,i,{pdTarget:'targets:target'});assert.equal(c.drone.shield,before,outfit+' needs the trigger as well as a selection');
  for(let i=51;i<=70;i++)input(c,i,{fire:true});assert.equal(c.drone.shield,before,outfit+' needs a selection as well as the trigger');
  for(let i=71;i<=95&&c.drone.shield===before;i++)input(c,i,aim);
  assert.ok(c.drone.shield<before,outfit+' fires at the selected ship off the nose');
  assert.ok(c.world.impacts.some(i=>i.targetId==='target'));assert.ok(c.world.shots.some(s=>s.ownerId===c.pilot.id&&s.direction.x>.9));
 }
});

test('selected target is fired on only while the primary trigger is held; the secondary trigger alone does nothing; stale/foreign keys cannot direct fire',()=>{
 const c=setup();c.mute=true;Object.assign(c.drone,{x:4660,z:4500,aggressor:null});const before=c.drone.shield;
 for(let i=1;i<=10;i++)input(c,i,{pdTarget:'targets:target'});assert.equal(c.drone.shield,before);
 for(let i=11;i<=20;i++)input(c,i,{pdTarget:'targets:target',kinetic:true});assert.equal(c.drone.shield,before,'secondary trigger alone must not fire the turret at ships');
 for(let i=21;i<=40&&c.drone.shield===before;i++)input(c,i,aim);assert.ok(c.drone.shield<before);
 const d=setup();d.mute=true;Object.assign(d.drone,{x:4660,z:4500,aggressor:null});const untouched=d.drone.shield;
 for(let i=1;i<=25;i++)input(d,i,{pdTarget:'traffic:target',fire:true});assert.equal(d.drone.shield,untouched);
 input(d,26,{pdTarget:'targets:'+('x'.repeat(200)),fire:false});assert.equal(d.pilot.input.pdTarget,'');
});

test('point-defense tracking will not shoot through another ship',()=>{
 const c=setup();c.drone.aggressor=c.pilot.id;const blocker=createDrone('blocker','Civilian',4500,0,4590,200,20);blocker.aggressor=null;c.world.targets.unshift(blocker);
 const before=c.drone.shield,blockerBefore=blocker.shield;for(let i=1;i<=30;i++)input(c,i,{});
 assert.equal(c.drone.shield,before);assert.equal(blocker.shield,blockerBefore);
});

test('selected tracking respects blocker and clears stale or missing input',()=>{
 const c=setup();c.mute=true;const blocker=createDrone('blocker','Civilian',4500,0,4590,200,20);c.world.targets.unshift(blocker);
 const before=c.drone.shield,other=blocker.shield;
 for(let i=1;i<=20;i++)input(c,i,aim);assert.equal(c.drone.shield,before);assert.equal(blocker.shield,other);
 input(c,21,{fire:false});assert.equal(c.pilot.input.pdTarget,'');
 setInput(c.world,c.pilot.id,{seq:22,...aim});for(let i=0;i<60;i++)tick(c.world,1/30);assert.ok(!c.pilot.input.fire);assert.ok(!c.pilot.input.pdTarget);
});

test('laser ship defense yields about half sustained close shield damage of Lumen under the same powered reactor',()=>{
 const runs=[];
 for(const outfit of ['laserHead','defenseLaser']){
  const c=setup(outfit);c.mute=outfit!=='laserHead';Object.assign(c.drone,{shield:100000,maxShield:100000,hull:100000,maxHull:100000,aggressor:'pilot',responseDelay:9999});
  for(let i=1;i<=1800;i++){input(c,i,outfit==='laserHead'?{fire:true}:aim);c.drone.responseDelay=9999;c.drone.aggressor='pilot';}
  runs.push(100000-c.drone.shield);
 }
 assert.ok(runs[1]/runs[0]>.4&&runs[1]/runs[0]<.6,'equal 60s energy-limited damage: '+runs.join('/'));
});

test('shield recharge still leaves Guardian near half Lumen over a sustained authorized duel',()=>{
 const damage=[];
 for(const outfit of ['laserHead','defenseLaser']){
  const c=setup(outfit);c.mute=outfit!=='laserHead';c.world.targets=[];addPilot(c.world,'other','Other');const victim=c.world.pilots.get('other');
  Object.assign(victim,{docked:false,x:4500,y:0,z:4680,yaw:Math.PI,pitch:0,roll:0,shield:100000,maxShield:100000});
  startTestDuel(c.world,c.pilot,victim);
  for(let i=1;i<=1800;i++)input(c,i,{fire:true,pdTarget:outfit==='laserHead'?'':'pilots:other'});
  damage.push(100000-victim.shield);
 }
 assert.ok(damage[1]/damage[0]>.4&&damage[1]/damage[0]<.6,'60s duel with shield regeneration: '+damage.join('/'));
});

test('manual point-defense fire observes player combat permission and duel surrender',()=>{
 const c=setup();c.mute=true;c.world.targets=[];addPilot(c.world,'other','Other');const other=c.world.pilots.get('other');Object.assign(other,{docked:false,x:4500,y:0,z:4680,yaw:Math.PI,pitch:0,roll:0});
 const shield=other.shield,pick={fire:true,pdTarget:'pilots:other'};for(let i=1;i<=20;i++)input(c,i,pick);assert.equal(other.shield,shield,'noncombatant is protected');
 const region=startTestDuel(c.world,c.pilot,other);
 for(let i=21;i<=60 && other.shield===shield;i++)input(c,i,pick);assert.ok(other.shield<shield,'consenting duel opponent can be hit');
 const {id,revision}=duelView(region,c.pilot);assert.ok(requestDuel(region,c.pilot,{action:'surrender',duelId:id,revision}));
 const after=other.shield;for(let i=61;i<=90;i++)input(c,i,pick);assert.equal(other.shield,after,'surrender ends authorization');
});
