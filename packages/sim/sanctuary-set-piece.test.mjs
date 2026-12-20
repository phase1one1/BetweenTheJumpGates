// 2.3 Sanctuary: armed station, damageable Centauri battlecruiser and escort events through the real mission entry points.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {applyMissionEffect,findMissionEntities,gatePrerequisiteMet} from './mission-scenarios.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createBot,steerToward} from './combat-bot.mjs';
import {planetBody,planetDetour} from './planet-flight.mjs';
import {advanceFrontierEncounters} from './frontier-encounters.mjs';
import {applyHit,strikeContact} from './combat-strike.mjs';
import {fleetWeapons} from './fleet-roster.mjs';
import {weapons} from './flight-content.mjs';
import {batteriesOf} from './station-combat.mjs';
import {gatePoint} from './gate-frame.mjs';
import {gateApproachDistance} from './jump-timing.mjs';
import {npcLimits} from './npc-performance.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

function rig(choice='refuse',seed=1){
  const region=createRegion();seedSimRandom(region,seed);attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const home=region.get('epsilon');addPilot(home,'p0','Pilot');const p=home.pilots.get('p0');p.legalId='seat-0';Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2259;state.resolved=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows'];
  assert.ok(missionOrder(region,p,{action:'accept',missionId:'ch2-twilight',offerRevision:state.worldRevision},missionDefinitions));
  const run=state.runs.at(-1);
  while(run.node!=='sanctuaryDock'){
    const node=run.definitionSnapshot.nodes[run.node],o=node.objective;
    if(o.type==='choice'){
      if(node.at){for(const w of region.values())w.pilots.delete(p.id);region.get(node.at.systemId).pilots.set(p.id,p);Object.assign(p,{docked:true,portId:node.at.portId});}
      const option=missionSystemView(region,p,missionDefinitions).active.actions.find(a=>a.action==='choose'&&a.enabled);
      assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:option.choiceId},missionDefinitions));
    }else{
      for(const w of region.values())w.pilots.delete(p.id);const w=region.get(o.systemId);w.pilots.set(p.id,p);
      const s=o.portId&&w.sites.find(x=>x.id===o.portId);Object.assign(p,s?{docked:true,portId:o.portId,x:s.x,y:s.y,z:s.z}:{docked:false,x:o.position[0],y:o.position[1],z:o.position[2]});
      advanceMissionSystem(region,.05,missionDefinitions);
    }
  }
  assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice},missionDefinitions));
  assert.equal(run.node,'sanctuaryBattle');
  Object.assign(p,{docked:false,x:0,y:0,z:-60,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});
  return {region,state,run,p,home,driver:createFlightDriver(region,missionDefinitions,[p],{dt:1/30})};
}
const event=(run,id)=>run.definitionSnapshot.nodes.sanctuaryBattle.events.find(item=>item.id===id);
const play=(region,run,id,receipt=id)=>event(run,id).effects.forEach((effect,i)=>applyMissionEffect(region,region.missionGraph,run,effect,run.id+':test:'+receipt+':'+i));

test('blockade holds outside the gate, fires limited batteries after release, and resumes on destruction',()=>{
  const {region,run,p,home,driver}=rig(),cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
  const spawn=event(run,'warship-entry').effects[0],hold=cruiser.missionRoute.gateHoldPosition;
  const station=home.sites.find(site=>site.id==='station');
  const dx=spawn.post[0]-station.x,dz=spawn.post[2]-station.z;
  const clearance=Math.abs(dx*(hold[2]-station.z)-dz*(hold[0]-station.x))/Math.hypot(dx,dz);
  assert.ok(clearance>1200,'the ward holds off the station-to-Octurion firing line');
  assert.ok(Math.hypot(...hold.map((v,i)=>v-spawn.post[i]))>=2000,'the capitals have room between them');
  Object.assign(cruiser,{x:hold[0],y:hold[1],z:hold[2],vx:0,vy:0,vz:0,speed:0,missionHold:false});
  play(region,run,'warship-entry');
  const warship=findMissionEntities(region,run,'centauri-warship')[0];
  Object.assign(warship,{x:spawn.post[0],y:spawn.post[1],z:spawn.post[2],inTransit:false,missionGateIncoming:null,missionPost:null});
  const health=()=>warship.shield+warship.armor+warship.hull,initial=health();
  for(let i=0;i<30*5;i++)driver.step([[p,{}]]);
  assert.equal(health(),initial,'neutral through the hails');assert.equal(cruiser.npcTarget,null);
  assert.equal(cruiser.missionGateRun,undefined);
  play(region,run,'grid-opens');
  const fired=new Set();let credited=false;
  for(let i=0;i<30*20;i++){driver.step([[p,{}]]);for(const shot of home.shots)if(shot.ownerId===cruiser.id)fired.add(shot.weaponId);if(warship.damageBy?.[cruiser.id]>0)credited=true;}
  assert.ok(fired.has('gquanLaser')&&[...fired].every(id=>['gquanLaser','sentriParticle','laserPointDefense'].includes(id)),'the ward uses its fitted guns at stand-off range');
  assert.ok(credited,'the cruiser is credited with actual damage');assert.ok(health()<initial,'the batteries inflict real damage');
  assert.equal(cruiser.missionGateRun,undefined);
  warship.disabled=true;
  for(let i=0;i<30*3;i++)driver.step([[p,{}]]);
  assert.equal(cruiser.missionGateRun,undefined,'disablement does not clear the blockade');
  Object.assign(warship,{destroyed:true,hull:0});
  let nearest=Infinity;
  for(let i=0;i<30*100&&!cruiser.missionGateDone;i++){
    driver.step([[p,{}]]);nearest=Math.min(nearest,Math.hypot(cruiser.x-home.gate.x,cruiser.y-home.gate.y,cruiser.z-home.gate.z));
  }
  assert.ok(nearest<1900,'the cruiser physically advances toward the gate');
  assert.ok(cruiser.missionGateDone,'the cruiser transits after destruction');
});

test('an armed holding ward brakes before reporting that it is on station',()=>{
  const {region,run,p,driver}=rig();
  const ward=findMissionEntities(region,run,'narn-cruiser')[0],goal=ward.missionRoute.gateHoldPosition;
  Object.assign(ward,{x:goal[0]-150,y:goal[1],z:goal[2],vx:40,vy:0,vz:0,speed:40,missionHold:false});
  let onPost,ticksOnPost=0;
  for(let i=0;i<30*15;i++){
    driver.step([[p,{}]]);
    if(ward.status!=='Holding for hostile destruction')continue;
    onPost??=[ward.x,ward.y,ward.z];
    assert.equal(ward.speed,0);
    assert.ok(Math.hypot(ward.x-onPost[0],ward.y-onPost[1],ward.z-onPost[2])<1);
    ticksOnPost++;
  }
  assert.ok(ticksOnPost>30,'the ward settles for at least one second');
});

test('a pinned flank-only blockade still uses its original firing rules',()=>{
  const {region,run,p,home,driver}=rig(),ward=findMissionEntities(region,run,'narn-cruiser')[0];
  const post=event(run,'warship-entry').effects[0].post;
  Object.assign(ward.missionRoute,{batteriesOnly:true,gateHoldPosition:[post[0]-850,post[1],post[2]]});
  delete ward.missionRoute.holdWeapons;
  Object.assign(ward,{x:post[0]-850,y:post[1],z:post[2],missionHold:false});
  play(region,run,'warship-entry');play(region,run,'grid-opens');
  const warship=findMissionEntities(region,run,'centauri-warship')[0];
  Object.assign(warship,{x:post[0],y:post[1],z:post[2],inTransit:false,missionGateIncoming:null,missionPost:null});
  const guns=new Set();
  for(let i=0;i<30*8;i++){
    driver.step([[p,{}]]);
    for(const shot of home.shots)if(shot.ownerId===ward.id)guns.add(shot.weaponId);
  }
  assert.ok(guns.has('sentriParticle')&&!guns.has('gquanLaser'),'the old blockade still uses only flank guns and point defence');
});

test('Alpha Leader and her wingmate share the escort screen’s green markers, including on a pinned flight',()=>{
  const {region,run,home}=rig('bounty');
  play(region,run,'alpha-launch');
  const pair=findMissionEntities(region,run,'alpha-lead'),wing=findMissionEntities(region,run,'alpha-wing');
  assert.equal(pair.length,2);
  assert.ok(wing.length);
  const traffic=trafficSnapshot(home);
  for(const ship of [...pair,...wing]){
    assert.equal(ship.missionRole,'protect',ship.name);
    assert.equal(traffic.find(row=>row.id===ship.id)?.missionRole,'protect',ship.name);
  }
  delete pair[1].missionRole;// a lead already in space when an older run was saved
  const marker=()=>trafficSnapshot(home).find(row=>row.id===pair[1].id)?.missionRole;
  assert.equal(marker(),'protect');
  pair[1].disabled=true;
  assert.equal(marker(),undefined);
});

test('blockade escorts protect their ward against all fighter groups and ignore the capital',()=>{
  const {region,run,p,driver}=rig('bounty'),ward=findMissionEntities(region,run,'narn-cruiser')[0];
  play(region,run,'alpha-launch');play(region,run,'warship-entry');play(region,run,'warship');play(region,run,'wave');play(region,run,'reserve');
  const lead=findMissionEntities(region,run,'alpha-lead')[0],wing=findMissionEntities(region,run,'alpha-wing')[0];
  const capital=findMissionEntities(region,run,'centauri-warship')[0],fighter=findMissionEntities(region,run,'centauri-reserve')[0];
  for(const group of ['centauri-wave','centauri-wave-b','centauri-reserve'])for(const ship of findMissionEntities(region,run,group))if(ship!==fighter)ship.destroyed=true;
  Object.assign(ward,{x:5000,y:2000,z:5000,missionHold:true});
  Object.assign(lead,{x:5000,y:2000,z:5000});Object.assign(wing,{x:6500,y:2000,z:5000});
  Object.assign(fighter,{x:6700,y:2000,z:5000,missionHold:false,missionHostile:true});
  Object.assign(capital,{x:5100,y:2000,z:5000,inTransit:false,missionGateIncoming:null,missionHold:false,missionHostile:true,missionPost:null});
  for(let i=0;i<30;i++)driver.step([[p,{}]]);
  assert.equal(lead.npcTarget,null,'lead pair stays close to the ward and ignores the capital');
  assert.equal(wing.npcTarget,fighter.id,'wider wing intercepts a reserve fighter');
  Object.assign(fighter,{x:5500,y:2000,z:5000,shield:0,armor:0,hull:Math.max(1,fighter.maxHull*.1)});
  for(let i=0;i<30;i++)driver.step([[p,{}]]);
  assert.equal(lead.npcTarget,fighter.id,'lead pair joins against a nearby damaged fighter');
});

test('the station carries heavy batteries in content, and they are silent without an order',()=>{
  const batteries=batteriesOf('epsilon','station');
  assert.ok(batteries.length>=4);assert.deepEqual(batteriesOf('epsilon','surface'),[]);
  const {region,run,p,home,driver}=rig();
  play(region,run,'warship-entry');
  const warship=findMissionEntities(region,run,'centauri-warship')[0];
  assert.equal(warship.killableBy,undefined);assert.ok(!warship.invulnerable);
  for(let i=0;i<30*15;i++)driver.step([[p,{}]]);
  assert.equal(home.shots.filter(shot=>String(shot.ownerId).startsWith('station:')).length,0,'no order: the batteries stay silent');
});

test('pilot fire can disable or destroy the Centauri warship without blocking the fighter wave',()=>{
  for(const finish of ['disabled','destroyed']){
    const {region,run,p,home,driver}=rig(),cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
    Object.assign(cruiser,gatePoint(home.gate,0,0,-4300),{missionHold:false});
    let warship;
    for(let i=0;i<30*15&&(!warship||warship.inTransit);i++){
      driver.step([[p,{}]]);
      warship??=findMissionEntities(region,run,'centauri-warship')[0];
    }
    assert.ok(warship&&!warship.inTransit,'the warship emerges');
    // Exercise the same strike path as a pilot shot while keeping the fight deterministic.
    const hit=weapon=>strikeContact(home,warship,p.id,weapon,0,{},warship,p.account,p.legalId);
    const before=warship.shield+warship.armor+warship.hull;
    hit(fleetWeapons.omegaLaser);
    assert.ok(warship.shield+warship.armor+warship.hull<before,'pilot fire gets through');
    for(let i=0;i<100&&!warship.disabled&&!warship.destroyed;i++)hit(fleetWeapons.omegaLaser);
    assert.ok(warship.disabled&&warship.hull>0,'a pilot can disable the battlecruiser');
    if(finish==='destroyed'){
      for(let i=0;i<100&&!warship.destroyed;i++)hit(fleetWeapons.omegaLaser);
      assert.ok(warship.destroyed,'a pilot can finish the disabled battlecruiser');
    }
    for(let i=0;i<30*30&&!run.receipts.some(r=>r.endsWith(':event:wave'));i++)driver.step([[p,{}]]);
    assert.ok(run.receipts.some(r=>r.endsWith(':event:warship-'+(finish==='disabled'?'disabled':'down'))),finish+' is reported');
    assert.ok(findMissionEntities(region,run,'centauri-wave').some(ship=>!ship.missionHold),'the fighters engage regardless of the warship’s condition');
    for(const group of ['centauri-wave','centauri-wave-b'])for(const ship of findMissionEntities(region,run,group))Object.assign(ship,{destroyed:true,hull:0});
    if(finish==='disabled'){
      for(let i=0;i<30*15;i++)driver.step([[p,{}]]);
      assert.equal(run.node,'sanctuaryBattle','disabling alone never completes the escort');
      for(let i=0;i<100&&!warship.destroyed;i++)hit(fleetWeapons.omegaLaser);
      assert.ok(warship.destroyed,'the disabled warship must actually be destroyed');
    }
    for(let i=0;i<30*120&&run.node==='sanctuaryBattle';i++)driver.step([[p,{}]]);
    assert.equal(run.node,'cruiserEscaped','the cruiser can still reach the gate');
  }
});

test('gate prerequisites require every actual kill, including after wreck cleanup',()=>{
  const run={groups:{foes:{ids:['a','b'],outcomes:{a:{destroyed:true},b:{disabled:true}}}}};
  assert.equal(gatePrerequisiteMet(run,'missing'),false);
  assert.equal(gatePrerequisiteMet(run,'foes'),false);
  run.groups.foes.outcomes.b={destroyed:true,despawned:true};assert.equal(gatePrerequisiteMet(run,'foes'),false);
  run.groups.foes.outcomes.b={destroyed:true,departed:true};assert.equal(gatePrerequisiteMet(run,'foes'),false);
  run.groups.foes.outcomes.b={destroyed:true,escaped:true};assert.equal(gatePrerequisiteMet(run,'foes'),false);
  run.groups.foes.outcomes.b={destroyed:true};assert.equal(gatePrerequisiteMet(run,'foes'),true);
  assert.equal(gatePrerequisiteMet(run,undefined),true,'older routes do not change');
});

test('the real sanctuary cruiser holds safely at the gate until the warship is destroyed',()=>{
  for(const choice of ['refuse','bounty']){
    const {region,run,p,home,driver}=rig(choice),cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
    delete cruiser.missionRoute.gateHoldPosition;// exercise a pinned route already at the gate
    const stop=gatePoint(home.gate,0,0,-gateApproachDistance);
    Object.assign(cruiser,stop,{vx:0,vy:0,vz:0,speed:0,missionHold:false,missionGateApproach:{phase:'stage',x:1200,y:0}});
    for(let i=0;i<30*3;i++)driver.step([[p,{}]]);
    assert.equal(cruiser.missionGateRun,undefined,'no request while the enemy has not spawned');
    play(region,run,'warship-entry');const warship=findMissionEntities(region,run,'centauri-warship')[0];
    Object.assign(warship,{inTransit:false,missionGateIncoming:null,disabled:true});
    for(let i=0;i<30*3;i++)driver.step([[p,{}]]);
    assert.equal(cruiser.missionGateRun,undefined,'a disabled enemy is not destroyed');
    assert.equal(cruiser.missionGateDone,undefined);assert.equal(run.node,'sanctuaryBattle');
    assert.match(cruiser.status,/Holding for hostile destruction/);
    Object.assign(warship,{destroyed:true,hull:0,disabled:false});
    let started=false;
    for(let i=0;i<30*8&&!cruiser.missionGateDone;i++){driver.step([[p,{}]]);if(cruiser.missionGateRun)started=true;}
    assert.ok(started&&cruiser.missionGateDone,'the gate run resumes promptly after the kill');
  }
});

test('a route prerequisite also blocks a ship using its own jump point',()=>{
  const {region,run,p,home,driver}=rig(),ship=findMissionEntities(region,run,'narn-cruiser')[0];
  delete ship.missionRoute.gateHoldPosition;// exercise the legacy own-point route at the gate
  const stop=gatePoint(home.gate,0,0,-gateApproachDistance);
  Object.assign(ship,stop,{hullId:'white-star',vx:0,vy:0,vz:0,speed:0,missionHold:false,missionGateApproach:{phase:'stage',x:1200,y:0}});
  for(let i=0;i<30*2;i++)driver.step([[p,{}]]);
  assert.equal(ship.missionVortex,undefined,'no own jump point while the group is absent');
  play(region,run,'warship-entry');const warship=findMissionEntities(region,run,'centauri-warship')[0];
  Object.assign(warship,{destroyed:true,hull:0});
  for(let i=0;i<30*3&&!ship.missionVortex;i++)driver.step([[p,{}]]);
  assert.equal(ship.missionVortex?.kind,'depart','the own jump point opens after destruction');
});

test('bombardment hits the station, then the grid fires on the warship only and destroys it',t=>{
  const {region,run,p,home,driver}=rig();
  play(region,run,'warship-entry');play(region,run,'grid-opens');
  const warship=findMissionEntities(region,run,'centauri-warship')[0],cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
  assert.ok(run.bombard&&!run.stationFire);
  const impacts=new Set();let armedAt,downAt,disabledAt,stray=0,ownHull=0;
  const laserIds=new Set();let pairedPulse=false,pulseImpact=false;
  for(let i=0;i<30*90&&!downAt;i++){
    driver.step([[p,{}]]);
    const gridShots=home.shots.filter(shot=>shot.ownerId.startsWith('station:'));
    for(const shot of gridShots)if(weapons[shot.weaponId].primitive==='beam')laserIds.add(shot.weaponId);
    const pulseShots=gridShots.filter(shot=>shot.birthTick===home.tick&&shot.weaponId==='b5GridPulse');
    if(pulseShots.length===2){
      assert.notEqual(pulseShots[0].x,pulseShots[1].x,'each pulse comes from a different barrel');
      pairedPulse=true;
    }
    pulseImpact||=home.impacts?.some(impact=>impact.weaponId==='b5GridPulse'&&impact.targetId===warship.id);
    for(const impact of home.impacts??[]){if(impact.ownerId===warship.id&&String(impact.targetId).startsWith('station'))impacts.add(impact.id);if(String(impact.ownerId).startsWith('station:')&&impact.targetId==='station')ownHull++;}
    if(!armedAt&&impacts.size){play(region,run,'station-fires');armedAt=driver.seconds;}
    if(warship.disabled&&!warship.destroyed)disabledAt??=driver.seconds;
    for(const shot of home.shots)if(String(shot.ownerId).startsWith('station:')&&findMissionEntities(region,run,'narn-cruiser')[0]!==cruiser)stray++;
    if(warship.destroyed||warship.hull<=0)downAt=driver.seconds;
  }
  assert.ok(impacts.size>0,'the warship\'s shots land on the station');
  assert.equal(laserIds.size,2,'both grid beam profiles fire during the real encounter');
  for(const id of laserIds)assert.equal(weapons[id].color,'#ff302e','Babylon 5 beams use the red render profile');
  assert.notEqual(weapons.omegaLaser.color,weapons.b5GridLaser.color,'Omega lasers keep their own color');
  assert.notEqual(weapons.octurionLaser.color,weapons.b5GridHeavyLaser.color,'Octurion lasers keep their own color');
  assert.ok(pairedPulse&&pulseImpact,'the station fires twin projectiles and they can reach the warship');
  assert.ok(armedAt&&downAt,'the grid destroys the warship');
  const took=downAt-armedAt;
  t.diagnostic('grid engagement: destruction after '+took.toFixed(1)+' s; '+(disabledAt===undefined?'never disabled':'disabled at '+(disabledAt-armedAt).toFixed(1)+' s'));
  assert.ok(took>8&&took<90,'the veteran warship survives an exchange, but the grid can finish it: '+took.toFixed(1)+' s');
  assert.equal(stray,0);
  assert.equal(ownHull,0,'a battery fires from its own hull: Babylon 5 never blocks its own beams');
  assert.equal(cruiser.invulnerable,undefined);assert.ok(cruiser.hull>0,'the grid never fired on the cruiser');
});

// Passive combat outcomes and branch-specific reinforcement timing are exercised by the seeded flights below.
test('a mid-fight run survives a JSON round trip with its station orders',()=>{
  const {region,run,p,driver}=rig();
  play(region,run,'warship-entry');play(region,run,'grid-opens');
  for(let i=0;i<30*3;i++)driver.step([[p,{}]]);
  const copy=JSON.parse(JSON.stringify(run));
  assert.deepEqual(Object.keys(copy.bombard).sort(),Object.keys(run.bombard).sort());
  assert.ok(Object.values(copy.bombard.cool).every(Number.isFinite));
  assert.ok(Number.isFinite(copy.flightElapsed)&&copy.flightElapsed>0);
});

const alive=(region,run,group)=>findMissionEntities(region,run,group).filter(ship=>!ship.destroyed&&ship.hull>0&&!ship.disabled);
// The whole battle node, flown idle or by the fighting bot (it fights the nearest Centauri fighter to the cruiser, else flies to the cruiser).
function flyBattle(choice,seed,mode,each=()=>{}){
  const rigged=rig(choice,seed),{region,run,p,driver}=rigged,bot=createBot({tracking:false});
  for(let i=0;i<30*600&&run.node==='sanctuaryBattle';i++){
    let cmd={};
    if(mode!=='idle'){
      const cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
      const foes=['centauri-scouts','centauri-wave-b'].flatMap(g=>alive(region,run,g)).filter(ship=>ship.missionHostile);
      if(cruiser)foes.sort((a,b)=>Math.hypot(a.x-cruiser.x,a.y-cruiser.y,a.z-cruiser.z)-Math.hypot(b.x-cruiser.x,b.y-cruiser.y,b.z-cruiser.z));
      if(mode==='fight'&&foes.length&&Math.hypot(p.x-foes[0].x,p.y-foes[0].y,p.z-foes[0].z)<9000)cmd=bot.step(p,{hostiles:[foes[0]],dt:1/30});
      else if(cruiser){const aim=planetDetour(p,cruiser)??cruiser,a=steerToward(p,aim),d=Math.hypot(p.x-cruiser.x,p.y-cruiser.y,p.z-cruiser.z);cmd={turn:a.turn,look:a.look,thrust:d>800&&a.angle<.5?1:0,brake:d<600||a.angle>1};}
    }
    driver.step([[p,cmd]]);each(rigged);
  }
  return rigged;
}

test('bounty: an intervening pilot can save the cruiser',t=>{
  let held=0,damage=0,lastHull='unseen',warshipState='unseen';
  const fight=flyBattle('bounty',1,'fight',({region,run})=>{
    const ward=findMissionEntities(region,run,'narn-cruiser')[0],warship=findMissionEntities(region,run,'centauri-warship')[0];
    if(ward?.status==='Holding for hostile destruction')held+=1/30;
    damage=Math.max(damage,warship?.damageBy?.[ward?.id]??0);
    if(ward)lastHull=Math.round(ward.hull)+'/'+Math.round(ward.maxHull);
    if(warship)warshipState=warship.destroyed?'destroyed':warship.disabled?'disabled':'alive';
  });
  t.diagnostic('seed 1: elapsed '+fight.driver.seconds.toFixed(1)+' s, cruiser hull '+lastHull+', warship '+warshipState);
  t.diagnostic('hold '+held.toFixed(1)+' s; cruiser damage '+damage.toFixed(1));
  assert.equal(fight.run.node,'cruiserEscaped','an active escort can still save it');
  assert.ok(held>=2&&damage>0,'the cruiser holds and contributes fire during the real battle');
});

test('through the set piece the station keeps firing until it destroys the warship',t=>{
  let warship,cruiserLimit=0,cruiserSpeed=0,held=0,damage=0,lastHull='unseen',downAt,gateAt;
  const {run,region,driver,p}=flyBattle('refuse',1,'fight',({region,run,driver})=>{
    warship??=findMissionEntities(region,run,'centauri-warship')[0];
    const cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
    if(cruiser){lastHull=Math.round(cruiser.hull)+'/'+Math.round(cruiser.maxHull);if(cruiser.status==='Holding for hostile destruction')held+=1/30;if(cruiser.missionGateRun)gateAt??=driver.seconds;}
    if(warship){damage=Math.max(damage,warship.damageBy?.[cruiser?.id]??0);if(warship.destroyed)downAt??=driver.seconds;}
    if(cruiser?.status==='Withdrawing to the jumpgate'){
      cruiserLimit=npcLimits(cruiser).speedLimit;
      cruiserSpeed=Math.max(cruiserSpeed,cruiser.speed);
    }
  });
  t.diagnostic('refusal seed 1: node '+run.node+' at '+driver.seconds.toFixed(1)+' s; hold '+held.toFixed(1)+' s; cruiser damage '+damage.toFixed(1)+'; hull '+lastHull+'; warship down '+(downAt?.toFixed(1)??'unseen')+' s; gate '+(gateAt?.toFixed(1)??'unseen')+' s');
  assert.ok(cruiserSpeed>55*shipSpeedScale&&cruiserSpeed<=cruiserLimit,'the damaged cruiser outruns its previous escort pace within the hull limit');
  assert.ok(warship,'the warship came through the gate');
  assert.equal(warship.hullId,'octurion','the owner’s choice of hull');
  // Let the grid finish if the cruiser jumped first: the order outlives the node.
  for(let i=0;i<30*60&&!warship.destroyed;i++)driver.step([[p,{}]]);
  assert.ok(warship.destroyed&&warship.hull<=0,'destroyed: hull '+warship.hull);
  assert.equal(run.node,'cruiserEscaped','active solo escort survives the champion');
  assert.ok(region);
});

test('a killableBy ship drained by its named killer is destroyed, never disabled or made a prize, also on an old pinned primus run (the retired hull spawns the Octurion)',()=>{
  for(const hullId of ['octurion','primus']){
    const {region,run,p,driver}=rig();
    // Older snapshots still carry the exclusive station flag and the private jump point.
    const spawn=event(run,'warship-entry').effects[0];
    Object.assign(spawn.ships[0],{hullId,killableBy:'station',tier:'standard'});// pinned pre-v37 encounter
    Object.assign(spawn,{position:spawn.post,post:undefined,hold:false,anchored:true,arrival:'vortex'});
    play(region,run,'warship-entry');play(region,run,'grid-opens');play(region,run,'station-fires');
    const warship=findMissionEntities(region,run,'centauri-warship')[0];
    assert.equal(warship.hullId,'octurion');
    let disabled=0,armedAt=driver.seconds,downAt;
    for(let i=0;i<30*90&&!downAt;i++){driver.step([[p,{}]]);if(warship.disabled&&!warship.destroyed)disabled++;if(warship.destroyed)downAt=driver.seconds;}
    assert.equal(disabled,0,hullId+': never disabled');
    assert.ok(downAt,hullId+': destroyed');
    assert.ok(downAt-armedAt>8&&downAt-armedAt<60,hullId+' kill time '+(downAt-armedAt).toFixed(1)+' s');
    assert.ok(!warship.boardable,hullId+': never a prize');
  }
});

test('a legacy pinned battle lets the grid finish the warship after the node ends',()=>{
  const {region,run,p,driver}=rig();
  event(run,'warship-entry').effects[0].ships[0].tier='standard';// the old version 36 spawn
  play(region,run,'warship-entry');play(region,run,'grid-opens');play(region,run,'station-fires');
  const warship=findMissionEntities(region,run,'centauri-warship')[0],cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
  delete cruiser.missionRoute.gateWaitForDestroyed;// a pre-lock version 7 save keeps its pinned route
  delete cruiser.missionRoute.gateHoldPosition;
  for(let i=0;i<30*3;i++)driver.step([[p,{}]]);
  // The cruiser jumps while the warship still lives (the owner's playtest): put it on its gate stop.
  const stop=gatePoint(region.get('epsilon').gate,0,0,-gateApproachDistance);
  Object.assign(cruiser,stop,{vx:0,vy:0,vz:0,missionHold:false});
  for(let i=0;i<30*40&&run.node==='sanctuaryBattle';i++)driver.step([[p,{}]]);
  assert.notEqual(run.node,'sanctuaryBattle','the cruiser jumped and the node ended');
  assert.ok(!warship.destroyed,'the warship outlived the node');
  assert.ok(run.stationFire,'the fire order carried over');
  for(let i=0;i<30*100&&!warship.destroyed;i++){driver.step([[p,{}]]);assert.ok(!warship.missionRetiring,'not released while the grid fires on it');}
  assert.ok(warship.destroyed&&warship.hull<=0,'the grid finished it');
});

const tallyImpacts=(home,seen,tally,ownerTest)=>{for(const im of home.impacts){if(seen.has(im.id))continue;seen.add(im.id);if(ownerTest(String(im.ownerId))&&String(im.targetId).includes(':centauri-wave:')&&im.layer!=='unarmed')tally.hits++;}};

test('regression: the pilot takes down a Centauri wave fighter, and hits from an allied Starfury do damage',()=>{
  // Round 2 saw zero kills; the probe counted disabled fighters as alive. Hits land, and the wave fighters end up disabled or destroyed.
  for(const who of ['pilot','ally']){
    const {region,run,p,home,driver}=rig();
    play(region,run,'warship');play(region,run,'wave');
    // One fighter of the cruiser's wave; every other wave fighter is removed so nothing draws the wing off.
    const wave=findMissionEntities(region,run,'centauri-wave'),target=wave[0];
    for(const ship of [...findMissionEntities(region,run,'centauri-wave'),...findMissionEntities(region,run,'centauri-wave-b')])if(ship!==target){ship.destroyed=true;ship.hull=0;}
    Object.assign(target,{x:900,y:0,z:1800,vx:0,vy:0,vz:0,speed:0,...(who==='pilot'&&{missionHoldFire:true,responseDelay:999}),missionAnchored:true});
    let cmd={};const bot=createBot({tracking:false});
    if(who==='ally'){
      play(region,run,'alpha-launch');
      const ward=findMissionEntities(region,run,'narn-cruiser')[0];Object.assign(ward,{x:target.x,y:target.y,z:target.z-700,missionHold:true});
      [...findMissionEntities(region,run,'alpha-wing'),...findMissionEntities(region,run,'alpha-lead')].forEach((ship,k)=>Object.assign(ship,{x:target.x-500+k*110,y:target.y+(k%2)*70,z:target.z-700,vx:0,vy:0,vz:0}));
      Object.assign(p,{x:target.x-300,y:target.y,z:target.z-500,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});// the idle pilot stays with the wing
          }else Object.assign(p,{x:target.x,y:target.y,z:target.z-500,yaw:0,pitch:0});
    const seen=new Set(),tally={hits:0};
    for(let i=0;i<30*(who==='ally'?60:300)&&!(target.destroyed||target.disabled||target.hull<=0);i++){
      if(who==='pilot')cmd=bot.step(p,{hostiles:[target],dt:1/30});
      driver.step([[p,cmd]]);tallyImpacts(home,seen,tally,owner=>who==='pilot'?(owner==='p0'||owner.includes('seat')):owner.includes('alpha'));
    }
    assert.ok(tally.hits>0,who+': shots reach the fighter');
    // Earned support softens and leaves the kill to the pilot (SUPPORT_FINISH_FLOOR), so the wing's hits must do damage, the pilot's must finish.
    if(who==='pilot')assert.ok(target.destroyed||target.disabled||target.hull<=0,who+': the fighter is destroyed or disabled, not deflected');
    else assert.ok(target.hull+(target.armor??0)+(target.shield??0)<target.maxHull+(target.maxArmor??0)+(target.maxShield??0),who+': the hits do damage, not deflected');
  }
});

test('a guarded ward: the pilot and the wing cannot wear down the cruiser, hostile fire can',()=>{
  const {region,run,p,home}=rig();
  const cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
  assert.ok(cruiser.friendGuard);
  const weapon=fleetWeapons.omegaLaser??Object.values(fleetWeapons)[0];
  const before=cruiser.shield+cruiser.armor+cruiser.hull;
  applyHit(cruiser,weapon,0,null,{world:home,attackerId:p.id});
  assert.equal(cruiser.shield+cruiser.armor+cruiser.hull,before);
  play(region,run,'warship');play(region,run,'wave');
  const raider=findMissionEntities(region,run,'centauri-wave')[0];
  applyHit(cruiser,weapon,0,null,{world:home,attackerId:raider.id});
  assert.ok(cruiser.shield+cruiser.armor+cruiser.hull<before);
});

for(const choice of ['refuse','bounty'])for(const seed of [1,2])for(const mode of ['idle','follow','fight']){
  test(`2.3 ${choice} seed ${seed}: ${mode} pilot`,t=>{
    let ward,warship,scoutsAt,reserve=0,hold=0,gateAt,downAt,wardFire=0,reservesAttacked=false;
    const {run,driver}=flyBattle(choice,seed,mode,({region,run,driver})=>{
      ward??=findMissionEntities(region,run,'narn-cruiser')[0];
      warship??=findMissionEntities(region,run,'centauri-warship')[0];
      if(warship?.destroyed)downAt??=driver.seconds;
      if(ward.missionGateRun)gateAt??=driver.seconds;
      if(ward.status==='Holding for hostile destruction')hold+=1/30;
      wardFire=Math.max(wardFire,warship?.damageBy?.[ward.id]??0);
      if(scoutsAt===undefined&&run.groups['centauri-scouts'])scoutsAt=driver.seconds;
      reserve=Math.max(reserve,run.groups['centauri-reserve']?.ids?.length??0);
      reservesAttacked ||= run.eventTimes?.['sanctuaryBattle:reserve-attack']!==undefined;
    });
    t.diagnostic(`Outcome ${run.node} at ${driver.seconds.toFixed(1)} s, ward hull ${Math.round(ward.hull)}, ward gun damage ${Math.round(wardFire)}`);
    assert.ok(scoutsAt>0&&warship,'the hunt and the gate arrival both took place');
    assert.equal(reserve>0,choice==='bounty');
    if(choice==='bounty'&&mode!=='follow'){
      assert.equal(reservesAttacked,mode==='idle','the reserves exploit an intact strike against the cruiser');
    }
    if(mode==='fight'){
      assert.equal(run.node,'cruiserEscaped','a solo pilot can save the ward by intercepting its attackers');
      assert.ok(ward.hull>0&&hold>2&&wardFire>0,'the ward holds off the firing line and contributes real gun damage');
      assert.ok(downAt!==undefined&&gateAt>=downAt,'the warship was destroyed before the escape');
      assert.ok(driver.seconds>=200&&driver.seconds<480,'the battle retains its playable duration');
    }else{
      assert.equal(run.node,'cruiserLost');
      assert.ok(ward.destroyed&&ward.hull<=0,'hostile fire actually destroyed the cruiser');
      assert.ok(Object.keys(ward.damageBy??{}).some(id=>id.includes(':centauri-')),'measured Centauri damage');
      assert.equal(gateAt,undefined,'the ward never began its jump');
    }
  });
}

// Owner playtest 2026-12-04: three scouts, spawned by the pilot's approach, and a cruiser that always gets going.
const planetClear=ship=>Math.hypot(ship.x-planetBody.x,ship.y-planetBody.y,ship.z-planetBody.z)>planetBody.radius+planetBody.clearance;
const near=(p,ship,d)=>Object.assign(p,{docked:false,x:ship.x+d*.6,y:ship.y+d*.8,z:ship.z,vx:0,vy:0,vz:0,speed:0});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('refused path: no scouts while the pilot is far from the cruiser, three of them once within 3 km, clear of the planet',()=>{
  const {region,run,p,driver}=rig('refuse',1),cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
  assert.ok(dist(p,cruiser)>9000,'the pilot launches far from the cruiser');
  for(let i=0;i<30*45;i++)driver.step([[p,{}]]);
  assert.equal(findMissionEntities(region,run,'centauri-scouts').length,0,'the ward has a head start if the pilot stays at B5');
  near(p,cruiser,3600);for(let i=0;i<30*3;i++)driver.step([[p,{}]]);
  assert.equal(findMissionEntities(region,run,'centauri-scouts').length,0,'still outside 3 km');
  near(p,cruiser,2800);for(let i=0;i<30*3&&!findMissionEntities(region,run,'centauri-scouts').length;i++)driver.step([[p,{}]]);
  const scouts=findMissionEntities(region,run,'centauri-scouts');
  assert.equal(scouts.length,3);
  for(const scout of scouts){
    assert.ok(planetClear(scout),'spawned clear of the planet');
    const d=dist(scout,cruiser);assert.ok(d>2600&&d<4600,'a few km from the cruiser: '+d.toFixed(0));
  }
  assert.ok(cruiser.missionHold,'the cruiser waits to be spotted');
});

test('bounty path keeps its timed hunt: scouts appear without the pilot nearby',()=>{
  const {region,run,p,driver}=rig('bounty',1);
  for(let i=0;i<30*90&&!findMissionEntities(region,run,'centauri-scouts').length;i++)driver.step([[p,{}]]);
  assert.equal(findMissionEntities(region,run,'centauri-scouts').length,3);
});

test('scouts shot down (or disabled) before spotting still release the cruiser, and the warship follows',()=>{
  for(const mix of ['destroyed','disabled']){
    const {region,run,p,driver}=rig('refuse',1),cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
    near(p,cruiser,2800);for(let i=0;i<30*3&&!findMissionEntities(region,run,'centauri-scouts').length;i++)driver.step([[p,{}]]);
    const scouts=findMissionEntities(region,run,'centauri-scouts');assert.equal(scouts.length,3);
    scouts.forEach((scout,k)=>{if(mix==='disabled'&&k>0)Object.assign(scout,{disabled:true,speed:0,vx:0,vy:0,vz:0});else Object.assign(scout,{destroyed:true,hull:0});});
    for(let i=0;i<30*3;i++)driver.step([[p,{}]]);
    const receipts=run.receipts.filter(r=>r.includes(':event:'));
    assert.ok(receipts.some(r=>r.endsWith(':scouts-down')),mix+': scouts-down fired');
    assert.ok(!receipts.some(r=>r.endsWith(':spotted')),mix+': before any spotting');
    assert.ok(!cruiser.missionHold,mix+': the cruiser runs');
    for(let i=0;i<30*150&&!findMissionEntities(region,run,'centauri-warship').length;i++)driver.step([[p,{}]]);
    assert.equal(findMissionEntities(region,run,'centauri-warship').length,1,mix+': the warship comes through');
  }
});

test('scouts-down never repeats the release or the hail once the cruiser was spotted',()=>{
  const {region,run,p,driver}=rig('refuse',1),cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
  near(p,cruiser,2800);for(let i=0;i<30*120&&!run.receipts.some(r=>r.endsWith(':event:spotted'));i++)driver.step([[p,{}]]);
  assert.ok(run.receipts.some(r=>r.endsWith(':event:spotted')),'the scouts spotted it');
  for(const scout of findMissionEntities(region,run,'centauri-scouts'))Object.assign(scout,{destroyed:true,hull:0});
  for(let i=0;i<30*5;i++)driver.step([[p,{}]]);
  assert.ok(!run.receipts.some(r=>r.endsWith(':event:scouts-down')));
});

test('no random frontier encounter launches while the set piece\'s ships are alive, and one launches once they are gone',()=>{
  const {region,run,p,home,driver}=rig('refuse',1);
  driver.step([[p,{}]]);
  assert.ok(findMissionEntities(region,run,'alpha-wing').length>0,'the real escort has launched');
  for(let i=0;i<30*400;i++)advanceFrontierEncounters(home,1/30,()=>{});
  assert.ok(!home.frontierEncounter&&!home.frontierSequence,'the frontier scheduler holds while the mission ships are present');
  for(const ship of home.traffic??[])if(ship.missionEntity)Object.assign(ship,{destroyed:true,hull:0});
  for(let i=0;i<30*400&&!home.frontierSequence;i++)advanceFrontierEncounters(home,1/30,()=>{});
  assert.ok(home.frontierSequence>0,'Epsilon\'s predictable upper bound still holds once the scene is clear');
});
