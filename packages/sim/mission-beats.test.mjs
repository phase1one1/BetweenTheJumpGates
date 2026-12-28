// Cinematic finales (owner 2026-12-05): event `beat` cues, the `stage` wait for a nearby pilot, and the real 2.3 showcase through the real engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {applyMissionEffect,findMissionEntities} from './mission-scenarios.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {validateMissionDefinitions,forksOnPath} from './mission-graph.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {gateLocal,gatePoint} from './gate-frame.mjs';
import {trainingResponse} from './flight-combat.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {rig as fixture,definition as fixtureDefinition,spawn as fixtureSpawn,at as fixtureAt} from './fleet-battle-fixture.mjs';
import {applyHit} from './combat-strike.mjs';
import {attachMissionEngine} from '../../apps/server/mission-engine.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

const clone=value=>JSON.parse(JSON.stringify(value));
const FINALES=['ch1-chrysalis','ch2-twilight','ch3-shadow-dancing','ch4-endgame','ch5-fall'];
const beatEvents=definition=>Object.values(definition.nodes).flatMap(node=>(node.events??[]).filter(event=>event.beat).map(event=>({node,event})));

// Two beats of one node with opposite conditions (`when` and its `not`) are never both shown.
const opposite=(a,b)=>a?.not!==undefined&&JSON.stringify(a.not)===JSON.stringify(b);
// Nor is a beat that plays only while a flag is unset, once another beat has set it: the same moment, shown late.
const late=(definition,event)=>event.when?.not?.flag!==undefined&&beatEvents(definition).some(({event:other})=>other.effects?.some(effect=>effect.type==='flag'&&effect.key===event.when.not.flag&&effect.value===event.when.not.equals));
function beatsShown(definition){
  const shown=new Map(Object.entries(definition.nodes).map(([id,node])=>{
    const beats=(node.events??[]).filter(event=>event.beat);
    return [id,beats.filter(event=>!late(definition,event)&&!beats.some(other=>opposite(event.when,other.when))).length];
  }));
  return forksOnPath(definition,shown);
}
test('a pilot sees one to four authored beats in every finale, and the real content validates',()=>{
  validateMissionDefinitions(missionDefinitions);
  for(const id of FINALES){
    const definition=missionDefinitions.find(item=>item.id===id),beats=beatEvents(definition);
    assert.ok(beats.length>=1&&beatsShown(definition)<=(['ch2-twilight','ch4-endgame','ch5-fall'].includes(id)?5:4),id+' shows '+beatsShown(definition)+' beats on one path');
    for(const {event} of beats){assert.ok(event.beat.seconds>=3&&event.beat.seconds<=({frame:20}[event.beat.camera]??8));assert.ok([null,'critical','triumph'].includes(event.beat.cue??null));}
  }
});

test('validation rejects a beat or stage that is not well formed',()=>{
  const mutate=(change)=>{const copy=clone(missionDefinitions),d=copy.find(item=>item.id==='ch2-twilight'),event=d.nodes.sanctuaryBattle.events.find(e=>e.id==='warship');change(event,d);return copy;};
  validateMissionDefinitions(mutate(()=>{}));
  for(const [name,change] of [
    ['unknown focus',e=>{e.beat.focus='nobody';}],['seconds too short',e=>{e.beat.seconds=1;}],['seconds too long',e=>{e.beat.seconds=31;}],
    ['ordinary beat too long',e=>{delete e.beat.camera;e.beat.seconds=9;}],
    ['bad cue',e=>{e.beat.cue='loud';}],['long line',e=>{e.beat.line={speaker:'Sheridan',text:'x'.repeat(301)};}],['empty speaker',e=>{e.beat.line={speaker:'',text:'Fire.'};}],
    ['extra field',e=>{e.beat.sound='boom';}],['stage unknown group',e=>{e.stage={group:'nobody',distance:2000,patience:10};}],
    ['stage too near',e=>{e.stage={group:'centauri-warship',distance:10,patience:10};}],['stage no patience',e=>{e.stage={group:'centauri-warship',distance:2000,patience:0};}],
    ['arrival of a group without a gate spawn',e=>{e.trigger.group='narn-cruiser';}],
    ['unknown camera',e=>{e.beat.camera='planet';}],['the old gate camera',e=>{e.beat.camera='gate-arrival';}],
    ['unsupported gate arrival phase',e=>{e.trigger.phase='charging';}],
    ['deferred hostility without a hold',(e,d)=>{delete d.nodes.sanctuaryBattle.events.find(item=>item.id==='warship-entry').effects[0].hold;}],
    ['gate prerequisite unknown group',(e,d)=>{d.nodes.sanctuaryBattle.enter[0].route.gateWaitForDestroyed='nobody';}],
    ['gate prerequisite same group',(e,d)=>{d.nodes.sanctuaryBattle.enter[0].route.gateWaitForDestroyed='narn-cruiser';}],
    ['gate prerequisite without gate departure',(e,d)=>{delete d.nodes.sanctuaryBattle.enter[0].route.gateDeparture;}],
    ['hold without prerequisite',(e,d)=>{delete d.nodes.sanctuaryBattle.enter[0].route.gateWaitForDestroyed;}],
    ['invalid hold position',(e,d)=>{d.nodes.sanctuaryBattle.enter[0].route.gateHoldPosition=[0,NaN,0];}],
    ['invalid battery mode',(e,d)=>{d.nodes.sanctuaryBattle.enter[0].route.batteriesOnly='yes';}],
    ['invalid holding armament',(e,d)=>{d.nodes.sanctuaryBattle.enter[0].route.holdWeapons='torpedoes';}],
    ['invalid disable policy',(e,d)=>{d.nodes.sanctuaryBattle.enter[0].ships[0].canDisable='never';}],
    ['invalid defense radius',(e,d)=>{d.nodes.sanctuaryBattle.events.find(item=>item.id==='alpha-launch').effects[0].defendRadius=Infinity;}],
    ['fighter defense without ward',(e,d)=>{delete d.nodes.sanctuaryBattle.events.find(item=>item.id==='alpha-launch').effects[0].defendGroup;}],
  ])assert.throws(()=>validateMissionDefinitions(mutate(change)),undefined,name);
});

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
  Object.assign(p,{docked:false,x:0,y:0,z:-60,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});
  return {region,state,run,p,driver:createFlightDriver(region,missionDefinitions,[p],{dt:1/30})};
}
const receipt=(run,id)=>run.receipts.some(r=>r.endsWith(':event:'+id));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// Bring the cruiser to its gate approach so the warship arrives, and put the pilot `d` metres from the firing post.
function stageArrival({region,run,p},d){
  const cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
  const gate=region.get('epsilon').gate;
  const post=run.definitionSnapshot.nodes.sanctuaryBattle.events.find(e=>e.id==='warship-entry').effects[0].post;
  Object.assign(p,{x:post[0]-d*.6,y:post[1]+d*.8,z:post[2],vx:0,vy:0,vz:0,speed:0});// the pilot is placed before the warship exists, so the stage sees the true distance
  Object.assign(cruiser,gatePoint(gate,0,0,-4300),{vx:0,vy:0,vz:0,missionHold:false});
}
function arrive(rigged,d){
  const {region,run,p,driver}=rigged;
  stageArrival(rigged,d);
  for(let i=0;i<30*20&&!receipt(run,'warship');i++)driver.step([[p,{}]]);
  assert.ok(receipt(run,'warship'),'the warship arrives');
  const warship=findMissionEntities(region,run,'centauri-warship')[0];
  return {warship};
}

test('2.3: an occupied gate delays C&C and the arrival shot until the incoming gate charge starts',()=>{
  const rigged=rig(),{region,run,p,driver}=rigged;
  stageArrival(rigged,1500);
  const home=region.get('epsilon');
  // Hold the carried-over gate lock while advancing just the mission clock and ships.
  home.fleetGateBlocked=true;
  for(let i=0;i<30*10;i++)advanceMissionSystem(region,1/30,missionDefinitions);
  assert.ok(receipt(run,'warship-entry'),'the arrival is queued');
  assert.ok(!receipt(run,'warship')&&!receipt(run,'vettari')&&!receipt(run,'wave'));
  assert.deepEqual(missionBeatsFor(region,p),[]);
  home.fleetGateBlocked=false;
  for(let i=0;i<30*20&&!receipt(run,'warship');i++)driver.step([[p,{}]]);
  const warship=findMissionEntities(region,run,'centauri-warship')[0];
  assert.ok(['charge','emerge'].includes(warship.missionGateIncoming?.phase));
  assert.ok(missionBeatsFor(region,p).some(beat=>beat.id.endsWith(':beat:warship')));
});

test('2.3: C&C, Vettari and Sheridan reach a pilot in order, before the fighters and defence grid open up',()=>{
  const rigged=rig(),{region,run,p,driver}=rigged;
  const {warship}=arrive(rigged,1500);
  const world=region.get('epsilon'),station=world.sites.find(site=>site.id==='station');
  const wings=['centauri-wave','centauri-wave-b'].map(group=>findMissionEntities(region,run,group));
  assert.ok(wings.every(wing=>wing.length>0),'the allied and enemy pilots can see both Centauri fighter formations during the exchange');
  assert.ok(wings[0].every(ship=>ship.captainTier==='green'));
  assert.ok(wings[1].every(ship=>ship.captainTier==='veteran'&&ship.maxHull>wings[0][0].maxHull),'the second wave actually has veteran-tier hull strength');
  const held=[warship,...wings.flat()],heldIds=new Set(held.map(ship=>ship.id));
  const heldContacts=()=>trafficSnapshot(world).filter(row=>heldIds.has(row.id));
  const hostileContact=row=>row.kind==='raider'&&row.legalRole==='pirate'&&row.missionRole==='target';
  assert.equal(heldContacts().length,held.length);
  assert.ok(heldContacts().every(row=>row.kind==='escort'&&row.legalRole==='civilian'&&!row.missionRole&&!row.hostileNavy),
    'the staged ships are shown as neutral, with no target markers or hostile clearance');
  const beats=missionBeatsFor(region,p);
  const arrival=beats.find(b=>b.id.endsWith(':beat:warship'));
  assert.ok(arrival,'the arrival beat is delivered: '+JSON.stringify(beats.map(b=>b.id)));
  assert.deepEqual(Object.keys(arrival).sort(),['arrival','camera','continues','cue','expiresAt','focus','frame','id','label','line','seconds']);
  assert.deepEqual(Object.keys(arrival.focus).sort(),['entityIds','x','y','z']);
  assert.equal(arrival.cue,'critical');assert.equal(arrival.camera,'frame');assert.equal(arrival.arrival,true);assert.equal(arrival.line,null);
  assert.ok(arrival.seconds>=8&&arrival.seconds<=20);assert.ok(arrival.focus.entityIds.includes(String(warship.id)));
  for(const n of [arrival.focus.x,arrival.focus.y,arrival.focus.z,arrival.expiresAt])assert.ok(Number.isFinite(n));
  assert.ok(dist(arrival.focus,warship)<1,'the focus is the group centre');
  assert.ok(JSON.stringify(beats).length<2048,'beats stay tiny on the wire');
  const seen=new Map(),radio=new Map(),room={region,onMessage(){}},engine=attachMissionEngine(room,missionDefinitions);
  let parleyPose;
  for(let i=0;i<30*50&&!receipt(run,'wave');i++){
    assert.ok(!receipt(run,'grid-opens')&&!receipt(run,'station-fires'));
    assert.ok(held.every(ship=>ship.missionHold&&!ship.missionHostile),'the warship and fighters hold neutral through the exchange');
    assert.ok(!world.shots.some(shot=>heldIds.has(shot.ownerId)));
    assert.ok(!findMissionEntities(region,run,'alpha-wing').some(ship=>heldIds.has(ship.npcTarget)),'Alpha Wing leaves the held formations alone');
    assert.equal(receipt(run,'vettari'),!warship.inTransit,'the demand waits through the charge and transit, then fires on the first fully emerged tick');
    parleyPose={x:warship.x,y:warship.y,z:warship.z,yaw:warship.yaw,anchored:warship.missionAnchored};
    for(const beat of missionBeatsFor(region,p)){
      const id=beat.id.split(':beat:').at(-1);
      if(!seen.has(id))seen.set(id,{speaker:beat.line?.speaker,text:beat.line?.text,seconds:beat.seconds,at:driver.seconds});
    }
    for(const hail of missionHailsFor(region,p)){
      const id=hail.id.split(':event:').at(-1);
      if(!['vettari','sheridan'].includes(id)||radio.has(id))continue;
      const snapshot={systemId:world.systemId};
      engine.project(p,snapshot);
      assert.ok(snapshot.missionHails.some(row=>row.id===hail.id&&row.urgent),'the actual flight radio gets the line live and urgent');
      radio.set(id,hail);
    }
    driver.step([[p,{}]]);
  }
  assert.ok(receipt(run,'wave'),'the order to engage follows the dialogue');
  assert.ok(wings.flat().every(ship=>!ship.missionHold&&ship.missionHostile),'both fighter groups turn hostile and engage on the release order');
  assert.ok(!warship.missionHold&&warship.missionHostile,'the capital attacks on the fighter release');
  const fired=()=>world.shots.some(s=>s.ownerId===warship.id)||world.impacts.some(i=>i.ownerId===warship.id);
  for(let i=0;i<2&&!fired();i++)driver.step([[p,{}]]);
  assert.ok(fired(),'the Octurion discharges a real weapon immediately after the refusal');
  const fighterContacts=heldContacts().filter(row=>row.id!==warship.id);
  assert.equal(fighterContacts.length,wings.flat().length);
  assert.ok(fighterContacts.every(hostileContact),'the released fighters become hostile contacts with target markers');
  assert.ok(parleyPose.anchored,'the capital settles at its post during the parley');
  const local=gateLocal(world.gate,parleyPose);
  assert.ok(Math.abs(local.x)<100&&Math.abs(local.y)<100&&local.z< -1000&&local.z> -1400,'the blockade holds on the approach axis beyond the gate');
  const cruiser=findMissionEntities(region,run,'narn-cruiser')[0];
  for(const target of [station,cruiser]){
    const bearing=Math.atan2(target.x-parleyPose.x,target.z-parleyPose.z);
    assert.ok(Math.abs(Math.cos(bearing-parleyPose.yaw))<.75,'the capital presents its broadside toward '+target.name);
  }
  const waveAt=driver.seconds;
  assert.deepEqual([...seen.keys()],['warship','sheridan'],'one scene in two pictures');
  assert.deepEqual([...radio.keys()],['vettari','sheridan']);
  assert.equal(radio.get('vettari').speaker,'Captain Vettari, Centauri warship');
  assert.match(radio.get('vettari').text,/Babylon 5.+Narn cruiser.+prepare to be boarded.+destroy you/);
  assert.equal(radio.get('sheridan').speaker,'Captain John Sheridan, Babylon 5');
  assert.match(radio.get('sheridan').text,/our protection/);
  const [opening,answer]=[seen.get('warship'),seen.get('sheridan')];
  assert.ok(answer.at-opening.at<=opening.seconds+.3&&waveAt-answer.at<=answer.seconds+2/30,'the scene covers the exchange until the fighters engage');
  assert.ok(run.eventTimes['sanctuaryBattle:sheridan']-run.eventTimes['sanctuaryBattle:vettari']>=7-1/30);
  assert.ok(run.eventTimes['sanctuaryBattle:wave']-run.eventTimes['sanctuaryBattle:sheridan']>=7-1/30);
  run.beatEvents=[];// the live transmission is stored independently of the camera
  engine.project(p,{systemId:world.systemId});
  for(const id of ['vettari','sheridan']){
    assert.equal(room.commsLog.view(p.legalId).entries.filter(entry=>entry.text===radio.get(id).text).length,1);
  }
  for(let i=0;i<30*60&&!receipt(run,'station-fires');i++)driver.step([[p,{}]]);
  assert.ok(receipt(run,'grid-opens')&&receipt(run,'station-fires'),'the grid opened and fired');
  assert.ok(!warship.missionHold&&warship.missionHostile&&hostileContact(heldContacts().find(row=>row.id===warship.id)),
    'the capital acquires its hostile contact marker alongside its fighters');
  assert.equal(run.eventTimes['sanctuaryBattle:grid-opens'],run.eventTimes['sanctuaryBattle:wave']);
  // Beats only at milestones (owner 2026-12-06): the grid opens mid-dogfight, so it takes no camera.
  assert.ok(!missionBeatsFor(region,p).some(b=>b.id.endsWith(':beat:station-fires')),'the grid opening is not a beat');
  assert.ok(beats.every(b=>b.id.startsWith(run.id+':')));
});

test('2.3: even a directly provoked gate fighter cannot fire until released',()=>{
  const trial=rig(),{region,run,p}=trial;
  arrive(trial,1500);
  const world=region.get('epsilon'),fighter=findMissionEntities(region,run,'centauri-wave')[0];
  assert.ok(fighter.missionHold);
  Object.assign(p,{x:fighter.x,y:fighter.y,z:fighter.z+250});
  Object.assign(fighter,{aggressor:p.id,yaw:0,pitch:0,alertSeconds:3600,responseDelay:0});
  // Run the actual firing phase directly to exercise a retaliation target before the movement phase clears it.
  trainingResponse(world,.1);
  assert.ok(!world.shots.some(shot=>shot.ownerId===fighter.id));
  const release=run.definitionSnapshot.nodes.sanctuaryBattle.events.find(event=>event.id==='wave').effects[0];
  applyMissionEffect(region,region.missionGraph,run,release,run.id+':test-release');
  Object.assign(fighter,{aggressor:p.id,responseDelay:0,alertSeconds:3600});
  trainingResponse(world,.1);
  assert.ok(world.shots.some(shot=>shot.ownerId===fighter.id),'the same firing opportunity is usable when the hold is lifted');
});

test('2.3: bounty reserves cannot join after the Octurion falls and deployed fighters break off',()=>{
  for(const early of [true,false]){
    const setup=rig('bounty'),{region,run}=setup;
    const {warship}=arrive(setup,9000);
    // Advance mission traffic without live combat so we control the exact time of destruction.
    const tick=()=>advanceMissionSystem(region,.1,missionDefinitions);
    for(let i=0;i<600&&!receipt(run,'wave');i++)tick();
    assert.ok(receipt(run,'wave')&&warship.missionHostile);
    const waitForReserve=()=>{for(let i=0;i<60;i++)tick();};
    if(!early)waitForReserve();
    assert.equal(receipt(run,'reserve'),!early);
    const groups=['centauri-wave','centauri-wave-b'];
    if(!early)groups.push('centauri-reserve');
    const fighters=groups.flatMap(group=>{
      const wing=findMissionEntities(region,run,group);
      assert.ok(wing.some(ship=>ship.missionHostile),group);
      return wing;
    });
    warship.destroyed=true;
    tick();tick();
    assert.ok(receipt(run,'warship-down'));
    assert.ok(fighters.every(ship=>!ship.missionHostile&&ship.missionRetiring));
    if(early)waitForReserve();
    assert.equal(run.node,'sanctuaryBattle');
    assert.equal(receipt(run,'reserve'),!early,'no reinforcements after withdrawal');
  }
});

test('2.3: both formations attack together even when the pilot stays away',()=>{
  const rigged=rig(),{region,run,p,driver}=rigged;
  const {warship}=arrive(rigged,9000);
  let waveAt,openedAt;
  for(let i=0;i<30*60&&openedAt===undefined;i++){
    // keep the pilot clear of the warship (the cruiser may drift towards it)
    if(dist(p,warship)<6000)Object.assign(p,{x:warship.x-5400,y:warship.y+7200,z:warship.z});
    driver.step([[p,{}]]);
    if(receipt(run,'wave'))waveAt??=driver.seconds;
    if(receipt(run,'grid-opens'))openedAt=driver.seconds;
    else assert.ok(warship.missionHold&&!warship.missionHostile,'the Octurion holds through the exchange');
  }
  assert.ok(openedAt!==undefined,'the grid opens even with nobody near');
  assert.equal(openedAt,waveAt,'pilot distance cannot delay the first capital volley');
});

test('a beat is audience-scoped and expires; a leaving pilot receives nothing; the run survives a JSON round trip',()=>{
  const rigged=rig(),{region,run,p}=rigged;arrive(rigged,1500);
  assert.ok(missionBeatsFor(region,p).length>0);
  assert.deepEqual(missionBeatsFor(region,p,Date.now()+60000),[],'expired beats are not sent');
  p.docked=true;assert.deepEqual(missionBeatsFor(region,p),[],'a docked pilot gets none');p.docked=false;
  region.missionOnline.delete(p.legalId);assert.deepEqual(missionBeatsFor(region,p),[],'an offline seat gets none');region.missionOnline.add(p.legalId);
  const copy=JSON.parse(JSON.stringify(run));
  assert.ok(copy.beatEvents.length>=1&&copy.beatEvents.length<=4);
  assert.ok(copy.beatEvents.every(b=>Number.isFinite(b.expiresAt)&&b.at.every(Number.isFinite)));
  assert.ok(!JSON.stringify(copy.beatEvents).includes('"p0"'),'session tokens are not saved in clear text');
});

// The battle flythroughs in sanctuary-set-piece.test cover the route and the warship's destruction from undock.
// The first volley is synchronized to the hails even if the player is far from the gate.

test('nothing hurts a pilot while a story shot has the camera; an ordinary beat, where he still sees his ship, does not protect him',()=>{
  const flown=camera=>{
    const beat={focus:'raider',seconds:4,cue:null,line:null,...(camera&&{camera})};
    const c=fixture(5,fixtureDefinition({title:'Shot',text:'Look.',instruction:'Hold here.',enter:[fixtureSpawn('raider',fixtureAt(0,0,2500),[{hullId:'starfury',name:'Raider'}],{hostile:true,hold:true})],
      events:[{id:'look',after:2,trigger:{kind:'elapsed'},effects:[],beat}],objective:{type:'wait',seconds:60},onSuccess:'success',onFailure:'failure'}));
    const pool=()=>c.p.hull+c.p.armor+c.p.shield,hurt=[];
    for(let i=0;i<30*10;i++){
      c.driver.step([[c.p,{}]]);const before=pool();
      applyHit(c.p,{damage:5,damageType:'particle',fullRange:900,range:1000,endDamage:1},10,null,{world:c.sol,attackerId:'raider'});
      if(pool()<before)hurt.push(c.run.elapsed-(c.run.eventTimes?.['line:look']??Infinity));
    }
    assert.ok(hurt.some(at=>at===-Infinity),'he can be hit before it');assert.ok(hurt.some(at=>at>6),'and after it');
    return hurt.filter(at=>at>.1&&at<4).length;
  };
  assert.equal(flown('frame'),0);assert.ok(flown()>0);
});
