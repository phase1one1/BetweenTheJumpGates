// P5 chapter 5 (2262 · The Wheel of Fire, re-planned on Season 5: docs/plans/chapters/ch5-season5.md), through the real entry points and
// the real content (missionSystemView offers, missionOrder, advanceMissionSystem, shared-reward settlement): 5.1's year turn, both forks and
// the run for the gate; 5.3 The Ragged Edge's gate and fork; 5.5's chase (disabled, broken up or departed), its calls and both forks;
// 5.6's fork, the crowning, the coda (escort, ledger of lives, last fork, frames; read earlier flags with safe defaults) and the replay of a
// save that finished the campaign; the retired Objects at Rest; and the side story A place at the remembrance. The battles' engine
// behaviour (shroud, withdrawal, ward, linked collapse) is in chapter5-battle-mechanics.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {createRegion,locate,requestJump} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {applyMissionEffect,findMissionEntities} from './mission-scenarios.mjs';
import {landWard} from './mission-autoplay-support.mjs';
import {extraTriggerMet} from './event-triggers.mjs';
import {gateLocal,gatePoint} from './gate-frame.mjs';
import {gateApproachDistance} from './jump-timing.mjs';
import {gateStop} from './mission-routes.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {rangerQualified} from './white-star.mjs';
import {licenseLevel} from './faction-duty.mjs';
import {gateDir} from './gate-frame.mjs';
import {arrivalPose} from './gate-run.mjs';
import {gateExitSpeed,gateSlots} from './jump-timing.mjs';
import {steerToward} from './combat-bot.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {seedSimRandom} from './sim-random.mjs';

const def=id=>missionDefinitions.find(m=>m.id===id);
test('chapter five encounter cues follow the battle, blockade and first real controller mark',()=>{
  for(const [id,key,name,hint] of [['ch5-ragged-edge','raid','resolved','shadow'],['ch5-fall','line','unmasked','smear']]){
    const definitionSnapshot=def(id),node=definitionSnapshot.nodes[key];
    const event=node.events.find(e=>e.id===name);
    assert.equal(node.music,'battle');
    // 5.6's hint is also what brings the ship out, so nobody can have unmasked it before.
    const warning=node.events.find(e=>e.id===hint),brings=warning.effects?.find(e=>e.type==='spawn'&&e.group==='dark');
    if(!brings)assert.equal(warning.unless,name);
    const region=createRegion(),run={id,stage:'active',node:key,members:[],groups:{},receipts:[],definitionSnapshot};
    applyMissionEffect(region,{},run,brings??node.enter.find(e=>e.group==='dark'),'controller');
    const [ship]=findMissionEntities(region,run,'dark');
    ship.hull*=.6;
    assert.equal(extraTriggerMet(region,run,event.trigger),false,'damage alone cannot identify the controller');
    ship.hull=ship.maxHull;
    ship.designatedSeconds=node.designation.holdSeconds;
    run.designations=[{id:ship.id}];
    assert.equal(extraTriggerMet(region,run,event.trigger),true,'a full-health marked contact is identified');
  }
  const landing=def('ch5-movements').nodes.landing;
  assert.equal(landing.music,'silent','no music on the way down');
  // Every shot at Centauri Prime is a ship's own: nothing falls out of an empty sky any more.
  for(const node of Object.values(def('ch5-movements').nodes))assert.ok(!node.fallingFire&&![...node.enter??[],...(node.events??[]).flatMap(e=>e.effects)].some(e=>e.type==='bodyStrike'));
});

// Everything before chapter 5 is resolved: chapters 1-4 and whatever 5.1 names as its gate.
const before=[...new Set([...missionDefinitions.filter(m=>m.kind==='campaign'&&m.chapter&&m.chapter<5).map(m=>m.id),...def('ch5-tragedy').requirements.resolved,'ch5-cheap-seats'])];
function world({year=2262,resolved=[...before,'ch5-tragedy','ch5-ragged-edge','ch5-movements'],flags={},pull,fit}={}){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,5));region.missionOnline=new Set();
  const epsilon=region.get('epsilon');addPilot(epsilon,'p0','Pilot 0',fit);const p=epsilon.pilots.get('p0');p.legalId='seat-0';
  Object.assign(p,{docked:true,portId:'station',x:0,y:0,z:-110,speed:0});p.account.credits=1000;region.missionOnline.add(p.legalId);
  applyAccessChanges(p.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true},{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
  if(pull)p.account.pull={...pull};
  const state=initializeMissionSystem(region,missionDefinitions);state.year=year;state.resolved=[...resolved];state.completed=[...resolved];Object.assign(state.flags,flags);
  return {region,state,pilot:p};
}
const move=(c,pilot,systemId,{portId,position=[0,0,0]}={})=>{for(const w of c.region.values())w.pilots.delete(pilot.id);c.region.get(systemId).pilots.set(pilot.id,pilot);
  const site=portId&&c.region.get(systemId).sites.find(s=>s.id===portId);Object.assign(pilot,site?{docked:true,portId,x:site.x,y:site.y,z:site.z}:{docked:false,portId:null,x:position[0],y:position[1],z:position[2]},{speed:0});};
const offer=(c,id)=>missionSystemView(c.region,c.pilot,missionDefinitions).offers.find(row=>row.id===id);
const accept=(c,id)=>missionOrder(c.region,c.pilot,{action:'accept',missionId:id,offerRevision:c.state.worldRevision},missionDefinitions);
function achieve(c,run,objective){
  const pilot=c.pilot;
  if(objective.type==='any'&&objective.objectives[0].type==='travel')objective=objective.objectives[0];
  if(objective.type==='travel')move(c,pilot,objective.systemId,{position:objective.position});
  if(['dock','deliver','smuggle'].includes(objective.type))move(c,pilot,objective.systemId,{portId:objective.portId});
  if(objective.type==='escort'){move(c,pilot,objective.systemId,{position:objective.destination});for(const ship of findMissionEntities(c.region,run,objective.group)){landWard(ship,objective.destination);if(ship.missionRoute?.gateDeparture)ship.missionGateDone=true;}}
  if(['destroy','down'].includes(objective.type))for(const ship of findMissionEntities(c.region,run,objective.group)){ship.hull=0;ship.destroyed=true;}
  if(objective.type==='disable')for(const ship of findMissionEntities(c.region,run,objective.group)){ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;}
  // Under cover until a patrol has gone by: out of its sight till then, as a hidden pilot is.
  if(objective.type==='smuggle'&&objective.until){const node=run.node;move(c,pilot,objective.systemId,{position:[0,600,1500]});for(let t=0;t<40&&run.node===node;t+=.5)advanceMissionSystem(c.region,.5,missionDefinitions);}
  if(objective.type==='smuggle'&&objective.position)move(c,pilot,objective.systemId,{position:objective.position});
  if(objective.type==='scan'){const [ship]=findMissionEntities(c.region,run,objective.group),node=run.node;
    move(c,pilot,objective.systemId??locate(c.region,pilot.id)?.systemId,{position:[ship.x,ship.y-120,ship.z]});
    for(let t=0;t<objective.duration+2&&run.node===node;t+=.5)advanceMissionSystem(c.region,.5,missionDefinitions);}
  // Every family ship gets out (the fight for them is mission-burning-sky.test.mjs).
  const {counter}=run.definitionSnapshot.nodes[run.node];
  if(counter?.departures){advanceMissionSystem(c.region,.05,missionDefinitions);run.counters[counter.id].value=counter.total;run.eventTimes[run.node+':'+objective.until.all[0].eventFired]=c.state.clock??0;return;}
  if(objective.type==='wait'&&objective.position&&!objective.noHold){move(c,pilot,objective.systemId,{position:objective.position});pilot.speed=0;run.holdSeconds=objective.seconds;}
  if(objective.type==='wait'&&objective.until?.eventFired)run.eventTimes[run.node+':'+objective.until.eventFired]=c.state.clock??0;
  if(objective.type==='wait')run.elapsed=Math.max(run.elapsed,objective.seconds,...(objective.noHold?run.definitionSnapshot.nodes[run.node].events.map(event=>event.after):[]));
  // A standoff ends well: the event it waits for has fired (the flying is ch5-standoff.test.mjs).
  for(const leg of objective.until?.any??[])if(leg.eventFired)run.eventTimes[run.node+':'+leg.eventFired]=c.state.clock??0;
  // A fleet battle's `down` legs: the test downs the listed groups outright (the battle itself is chapter5-battle-mechanics.test.mjs).
  // The yard: the pilot is beside the last ship and the row has gone as far as it goes in this step (flown in mission-movements.test.mjs).
  if(objective.type==='all')for(const leg of objective.objectives){if(leg.type==='travel')move(c,pilot,leg.systemId,{position:leg.position});if(leg.type==='wait'){run.elapsed=Math.max(run.elapsed,leg.seconds);if(leg.until?.eventFired)run.eventTimes[run.node+':'+leg.until.eventFired]=c.state.clock??0;}}
  if(objective.type==='all')for(const leg of objective.objectives)if(leg.type==='down')for(const ship of findMissionEntities(c.region,run,leg.group)){ship.hull=0;ship.destroyed=true;}
}
// Plays the accepted run to its end (node -> choice id, else the first enabled choice; `hooks[node]` runs instead of the objective).
// Returns the nodes visited and the voices the pilot saw at each choice node.
function play(c,picks={},hooks={},until){
  const run=c.state.runs.at(-1),visited=[],voices={};
  for(let i=0;i<300&&run.stage==='active';i++){
    const node=run.definitionSnapshot.nodes[run.node];if(visited.at(-1)!==run.node)visited.push(run.node);
    if(run.node===until)return {run,visited,voices};
    if(node.objective.type==='choice'){
      if(node.at)move(c,c.pilot,node.at.systemId,{portId:node.at.portId});
      if(node.page)advanceMissionSystem(c.region,.05,missionDefinitions);// the page reaches the Journal while the pilot reads it
      const view=missionSystemView(c.region,c.pilot,missionDefinitions).active;voices[run.node]=(view.voices??[]).map(v=>v.text);
      const options=view.actions.filter(a=>a.action==='choose'&&a.enabled);
      const pick=picks[run.node]?options.find(a=>a.choiceId===picks[run.node]):options[0];assert.ok(pick,run.definitionId+'/'+run.node+' has '+picks[run.node]);
      assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:pick.choiceId},missionDefinitions),c.state.notice);continue;
    }
    if(node.enterOnArrival&&run.clockStart===undefined){move(c,c.pilot,node.enterOnArrival);advanceMissionSystem(c.region,.05,missionDefinitions);}
    if(hooks[run.node])hooks[run.node](run);else achieve(c,run,node.objective);
    if(run.definitionSnapshot.nodes[run.node]!==node)continue;
    advanceMissionSystem(c.region,JSON.stringify(node.objective).includes('heardOut')?1:.05,missionDefinitions);// talk takes its time
  }
  assert.notEqual(run.stage,'active',run.definitionId+' stuck at '+run.node);
  const claim=run.rewardV2?.frozen?.claims?.[c.pilot.legalId];if(claim?.finish?.kind==='dock')move(c,c.pilot,claim.finish.systemId,{portId:claim.finish.portId});
  collectSharedRewards(c.region,run,c.pilot);
  return {run,visited,voices};
}
// The entries of Delenn's slate that these flags show.
const slate=state=>def('ch5-fall').nodes.slate.page.entries.filter(entry=>!entry.when||testMissionPredicate(entry.when,{resolved:[],completed:[],...state},{})).map(entry=>entry.id);
const heat=c=>c.pilot.account.consequences?.psi?.heat??0;

function stageTauCetiArrival(c){
  const gate=c.region.get('wayfarer').gate;
  const {x,y,z,yaw,pitch}=arrivalPose(gate,...gateSlots[0],1);
  const velocity=gateDir(gate,0,0,-gateExitSpeed);
  move(c,c.pilot,'wayfarer',{position:[x,y,z]});
  Object.assign(c.pilot,{yaw,pitch,roll:0,speed:gateExitSpeed,vx:velocity.x,vy:velocity.y,vz:velocity.z});
}

const shipHealth=pilot=>pilot.hull+pilot.armor+pilot.shield;
function flyToCutter(c,run,driver,{evade}){
  const wayfarer=c.region.get('wayfarer'),anchorage=wayfarer.sites.find(site=>site.id==='wayfarer-port');
  const lateral=gateDir(wayfarer.gate,-560,160,0);
  const outside={x:anchorage.x+lateral.x,y:anchorage.y+lateral.y,z:anchorage.z+lateral.z};
  const initialHealth=shipHealth(c.pilot),launchers=new Set(),start=driver.seconds;
  for(let i=0;i<30*70&&['chase','cutterRun'].includes(run.node)&&!c.pilot.trainingRecoverySeconds;i++){
    const round=evade&&run.node==='chase'?missionSystemView(c.region,c.pilot,missionDefinitions).active.position:null;
    const aim=steerToward(c.pilot,round?{x:round[0],y:round[1],z:round[2]}:evade&&Math.hypot(c.pilot.x-anchorage.x,c.pilot.z-anchorage.z)>1000?outside:anchorage);
    driver.step([[c.pilot,{turn:aim.turn,look:aim.look,thrust:aim.angle<.6?1:.25,strafe:evade?Math.sin(i/24)*.6:0,fire:false}]]);
    for(const shot of wayfarer.shots)if(shot.kind==='missile')launchers.add(shot.ownerId);
  }
  return {seconds:driver.seconds-start,damage:initialHealth-shipHealth(c.pilot),initialHealth,launchers};
}

test('5.1 A Tragedy of Telepaths: the dock desk passes it on after chapter 4; taking it turns the year and founds the Alliance',()=>{
  const early=world({year:2261,resolved:before.filter(id=>!def('ch5-tragedy').requirements.resolved.includes(id))});
  assert.notEqual(offer(early,'ch5-tragedy')?.eligible,true,'not before chapter 4 ends');
  const c=world({year:2261,resolved:before});
  const row=offer(c,'ch5-tragedy');assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'Mara Venn');assert.equal(row.approach,'person');
  assert.ok(accept(c,'ch5-tragedy'),c.state.notice);
  assert.equal(c.state.year,2262);assert.equal(c.state.flags['canon.allianceFounded'],true);
  const {run,visited}=play(c,{byron:'terms',runaway:'handover'});
  assert.equal(run.stage,'success');assert.deepEqual(visited,['terms','food','loaded','brown','byron','lockRun','lock','silence','lockHome','runaway','handover']);
  assert.equal(c.state.flags['ch5.byron'],'terms');assert.equal(c.state.flags['ch5.sera'],'corps');
  assert.ok(heat(c)<=0,'handing the runaway to the Corps does not raise psi heat');
  assert.deepEqual(run.pullChoices.map(row=>row.side),['ambition','ambition']);
});

test('5.1 Mokafa opens a landing scene only once the food is aboard, and the dockside acknowledgment keeps the co-op carrier',()=>{
  const c=world({year:2261,resolved:before,flags:{'side.missing':'fixer'}});
  const epsilon=c.region.get('epsilon');addPilot(epsilon,'wing','Wing');
  const wing=epsilon.pilots.get('wing');wing.legalId='seat-wing';c.region.missionOnline.add(wing.legalId);
  move(c,wing,'epsilon',{portId:'station'});
  assert.ok(accept(c,'ch5-tragedy'),c.state.notice);
  const run=()=>c.region.missionGraph.runs.at(-1);
  const view=pilot=>missionSystemView(c.region,pilot,missionDefinitions).active;
  const choose=(pilot,choiceId)=>missionOrder(c.region,pilot,{action:'choose',runId:run().id,runRevision:run().revision,choiceId},missionDefinitions);
  const step=()=>advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.ok(run().members.some(member=>member.id===wing.legalId),'the wing pilot is enrolled');
  assert.ok(choose(c.pilot,'take'));

  c.pilot.account.crates=c.pilot.cargoCapacity;
  move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});step();
  assert.equal(run().node,'food');
  assert.equal(view(c.pilot).scene?.here,undefined,'a full hold does not show the arrival dialog');
  assert.match(view(c.pilot).blockedReason,/^Free 1 hold unit to take Food crate marked ONIONS/);
  assert.equal(c.pilot.account.missionCargo,undefined);

  move(c,wing,'copper_exchange',{portId:'copper_exchange-port'});step();step();
  assert.equal(run().node,'loaded');
  const loaded=view(wing);
  assert.deepEqual(loaded.scene,{kind:'landing',systemId:'copper_exchange',portId:'copper_exchange-port',node:'loaded',here:true});
  assert.match(loaded.text,/marked ONIONS/);
  assert.ok(loaded.voices.some(voice=>voice.speaker==='Nella Orr'&&voice.text.includes('weighs more')));
  assert.ok(loaded.actions.some(action=>action.choiceId==='depart'&&action.label==='Leave for Babylon 5'&&action.enabled));
  assert.equal(wing.account.missionCargo.quantity,1);
  assert.deepEqual(wing.account.missionCargo,run().cargo['brown-food']);
  assert.equal(c.pilot.account.missionCargo,undefined);

  move(c,c.pilot,'epsilon',{portId:'station'});
  assert.equal(view(c.pilot).scene.here,false);
  assert.equal(choose(c.pilot,'depart'),false,'a remote member cannot acknowledge the Mokafa scene');
  assert.ok(choose(wing,'depart'),c.region.missionGraph.notice);
  step();
  assert.equal(run().node,'brown','the pilot already at Babylon 5 cannot deliver without the crate');
  assert.equal(run().cargo['brown-food'].carrier,wing.legalId);
  assert.equal(wing.account.missionCargo.quantity,1);
  move(c,wing,'epsilon',{portId:'station'});step();
  assert.equal(run().node,'byron');
  assert.equal(run().cargo['brown-food'].delivered,true);
  assert.equal(wing.account.missionCargo,undefined);
});

test('5.1 hiding the runaway raises psi heat and pays after the passenger goes ashore at Cutter Anchorage',()=>{
  const c=world({year:2261,resolved:before,flags:{'side.sera':'fled','ch3.manifest':'kept'}});assert.ok(accept(c,'ch5-tragedy'));
  const {run,visited,voices}=play(c,{byron:'dossier',runaway:'hide'});
  assert.equal(run.stage,'success');assert.ok(visited.includes('chase')&&visited.includes('cutterRun')&&visited.includes('ashore'));
  assert.equal(c.pilot.account.consequences.contacts.sera_tal.remembers,'+','she remembers who got her there');
  assert.equal(c.state.flags['ch5.sera'],'hidden');assert.equal(c.state.flags['ch5.byron'],'dossier');
  assert.ok(heat(c)>0,'dossier and runaway both raise psi heat (scaled by where the pilot settles)');
  assert.ok(voices.byron.some(text=>/list of telepaths/.test(text)),'Byron knows you kept the 3.2 manifest');
  assert.ok(voices.runaway.some(text=>/running errands for Byron/.test(text)),'Bester knows about the crystal');
  assert.ok(voices.ashore.some(text=>/had a song going/.test(text)),'Sera tells you about the song');
  assert.deepEqual(run.pullChoices.map(row=>row.side),['order','order']);
});

test('5.1 a White Star can fly through the Black Omega pursuit to Cutter Anchorage without killing the carrier',t=>{
  const c=world({year:2261,resolved:before,fit:'white-star-ranger'});seedSimRandom(c.region,7948);
  assert.ok(accept(c,'ch5-tragedy'));
  const {run}=play(c,{byron:'dossier',runaway:'hide'},{},'run');
  const cFlight=createFlightDriver(c.region,missionDefinitions,[c.pilot]);
  cFlight.step([[c.pilot,{interact:true}]]);cFlight.step([[c.pilot,{interact:false}]]);
  assert.equal(c.pilot.docked,false,'undocks normally from Babylon 5');
  const departure=findMissionEntities(c.region,run,'departure-flight');
  assert.equal(departure.length,2,'Black Omega intercepts the pilot after departure');
  assert.ok(departure.every(ship=>ship.hullId==='psi-starfury'&&ship.missionHostile));
  const epsilon=c.region.get('epsilon');
  const departureIds=new Set(departure.map(ship=>ship.id));
  const departureHealth=shipHealth(c.pilot);
  let departureMissile=false,lowestDepartureHealth=departureHealth;
  requestJump(epsilon,c.pilot.id,{destination:'new_harbor'});
  assert.ok(c.pilot.gateStage,c.pilot.jumpMessage);
  for(let i=0;i<30*60&&(locate(c.region,c.pilot.id)===epsilon||c.pilot.jump)&&!c.pilot.trainingRecoverySeconds;i++){
    cFlight.step();
    departureMissile||=epsilon.shots.some(shot=>shot.kind==='missile'&&departureIds.has(shot.ownerId));
    lowestDepartureHealth=Math.min(lowestDepartureHealth,shipHealth(c.pilot));
  }
  assert.ok(departureMissile,'the flight fires guided missiles at the departing White Star');
  assert.equal(locate(c.region,c.pilot.id).systemId,'new_harbor','the White Star makes the Epsilon gate under pressure');
  t.diagnostic('Epsilon gate crossed in '+cFlight.seconds.toFixed(1)+' s; peak net damage '+(departureHealth-lowestDepartureHealth).toFixed(1)+' HP.');

  // Stage the inter-system jump. Fly the playable intercept from the real Tau Ceti arrival point using the HUD marker.
  stageTauCetiArrival(c);cFlight.step();
  assert.equal(run.node,'chase');
  const hounds=findMissionEntities(c.region,run,'hounds');
  const [carrier]=findMissionEntities(c.region,run,'pursuit-carrier');
  assert.equal(hounds.length,3);assert.equal(findMissionEntities(c.region,run,'marsh').length,1,'four fighters, one of them Daniel Marsh');
  assert.ok(hounds.every(ship=>ship.hullId==='psi-starfury'&&ship.missionHostile));
  assert.equal(carrier.hullId,'hyperion');
  assert.ok(!carrier.inTransit&&!carrier.missionVortex,'the Hyperion is already on station');
  const view=()=>missionSystemView(c.region,c.pilot,missionDefinitions).active;
  const marker=missionNavigationObjective(view()), wayfarer=c.region.get('wayfarer');
  const anchorage=wayfarer.sites.find(site=>site.id==='wayfarer-port');
  assert.equal(marker.systemId,'wayfarer');
  assert.ok(Math.hypot(view().position[0]-carrier.x,view().position[2]-carrier.z)>1500,'the marker leads round the carrier');
  assert.ok(Math.hypot(view().position[0]-anchorage.x,view().position[2]-anchorage.z)>1500,'and the Anchorage comes after it');
  const {seconds,damage,initialHealth,launchers}=flyToCutter(c,run,cFlight,{evade:true});
  assert.equal(run.node,'drop','a fitted solo ship can evade and reach Cutter’s approach');
  assert.ok(c.pilot.hull>0&&!c.pilot.trainingRecoverySeconds);
  assert.ok(hounds.some(ship=>launchers.has(ship.id)),'the Black Omega fit fired guided missiles before the pilot reached safety');
  assert.ok(damage>0,'the pursuit landed hits on the escaping White Star');
  t.diagnostic('Cutter approach reached in '+seconds.toFixed(1)+' s. Net damage: '+damage.toFixed(1)+' of '+initialHealth.toFixed(1)+' total HP.');
  assert.ok([...hounds,...departure].every(ship=>ship.missionHoldFire&&!ship.aggressor));
  assert.equal(carrier.hull,carrier.maxHull,'escapes without firing on the carrier');
  assert.ok(carrier.missionHoldFire&&!carrier.missionVortex);
  assert.ok(hounds.every(ship=>ship.missionRecoverGroup===carrier.missionGroup));
  for(let i=0;i<5;i++)cFlight.step();
  assert.ok([...hounds,...departure].every(ship=>ship.missionRetiring&&!ship.missionHostile&&!ship.aggressor));
  const {run:finished}=play(c);
  assert.equal(finished.stage,'success');
  assert.equal(c.state.flags['ch5.sera'],'hidden');
});

test('5.1 a straight-line flight takes fire on the Cutter Anchorage approach',t=>{
  const c=world({year:2261,resolved:before,fit:'white-star-ranger'});seedSimRandom(c.region,7948);
  assert.ok(accept(c,'ch5-tragedy'));
  const {run}=play(c,{byron:'dossier',runaway:'hide'},{},'run');
  stageTauCetiArrival(c);
  const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot]);
  driver.step();
  assert.equal(run.node,'chase');
  const {seconds,damage,initialHealth}=flyToCutter(c,run,driver,{evade:false});
  assert.ok(damage>0,'Black Omega lands hits on a pilot running straight for the port');
  t.diagnostic('Straight approach ended at '+run.node+' after '+seconds.toFixed(1)+' s. Net damage: '+damage.toFixed(1)+' of '+initialHealth.toFixed(1)+' total HP.');
});

test('5.1 lingering under the Tau Ceti carrier’s guns gets the pilot shot down, and that is not arriving',t=>{
  const c=world({year:2261,resolved:before,fit:'white-star-ranger'});seedSimRandom(c.region,7948);
  assert.ok(accept(c,'ch5-tragedy'));
  const {run}=play(c,{byron:'terms',runaway:'hide'},{},'run');
  stageTauCetiArrival(c);
  const cFlight=createFlightDriver(c.region,missionDefinitions,[c.pilot]);
  cFlight.step();
  const [carrier]=findMissionEntities(c.region,run,'pursuit-carrier'),hounds=findMissionEntities(c.region,run,'hounds');
  assert.equal(run.node,'chase');
  const wayfarer=c.region.get('wayfarer'),initialHealth=c.pilot.hull+c.pilot.armor+c.pilot.shield;
  const generation={...run.nodeShips};let carrierFired=false, damaged=false;
  for(let i=0;i<30*56&&run.node==='chase';i++){
    cFlight.step([[c.pilot,{brake:true,fire:false}]]);
    carrierFired||=wayfarer.shots.some(shot=>shot.ownerId===carrier.id);
    damaged||=c.pilot.hull+c.pilot.armor+c.pilot.shield<initialHealth;
  }
  assert.ok(carrierFired&&damaged,'pursuit carrier opens fire and the stationary pilot takes damage');
  assert.equal(run.node,'shotDown');assert.notEqual(c.pilot.account.shipGeneration??0,Object.values(generation)[0],'the pilot lost the ship');
  t.diagnostic('Stationary pilot shot down in '+cFlight.seconds.toFixed(1)+' s.');
  assert.ok(hounds.every(ship=>ship.missionHoldFire&&!ship.aggressor));
  assert.ok(carrier.missionHoldFire&&!carrier.missionVortex);
  for(let i=0;i<5;i++)cFlight.step();
  assert.ok(hounds.every(ship=>ship.missionRetiring&&!ship.missionHostile&&!ship.aggressor));
  const {run:finished,visited}=play(c);assert.ok(!visited.includes('drop'));assert.match(finished.epilogue,/shot you down/);
  assert.equal(finished.stage,'success','the delivery still succeeds');
  assert.equal(c.state.flags['ch5.sera'],'corps');
});

test('5.1 the runaway is the cadet when Sera went to the Corps; a slow run gets caught; lost food fails',()=>{
  const c=world({year:2261,resolved:before,flags:{'side.sera':'lawful'}});assert.ok(accept(c,'ch5-tragedy'));
  const {run,visited}=play(c,{cadet:'hide'},{run:run=>{run.elapsed=181;}});
  assert.ok(visited.includes('cadet')&&!visited.includes('runaway'));assert.ok(visited.includes('stopped'));
  assert.equal(run.stage,'success','the food reached Brown Sector');assert.equal(c.state.flags['ch5.sera'],'corps');
  // The chase has its own end when the time runs out with the pilot still flying.
  const slow=world({year:2261,resolved:before});assert.ok(accept(slow,'ch5-tragedy'));
  const chased=play(slow,{runaway:'hide'},{chase:run=>{run.elapsed=run.definitionSnapshot.nodes.chase.timeout+1;}});
  assert.ok(chased.visited.includes('caught')&&!chased.visited.includes('shotDown'));assert.equal(slow.state.flags['ch5.sera'],'corps');
  assert.equal(slow.pilot.account.consequences.contacts?.sera_tal,undefined,'the Corps has her: nobody says that she remembers the captain');
  const lost=world({year:2261,resolved:before});assert.ok(accept(lost,'ch5-tragedy'));
  const failed=play(lost,{},{brown:()=>{delete lost.pilot.account.missionCargo;}});
  assert.equal(failed.run.stage,'failure');assert.ok(failed.visited.includes('hungry'));assert.equal(lost.state.year,2262,'the year has turned anyway');
});

// The wait off the pier runs on its own clock.
const waited={signal:run=>{run.elapsed=Math.max(run.elapsed,91);}};
test('5.3 The Ragged Edge: Garibaldi offers it after 5.2 and never after 5.5; the convoy fight, the flask fork, Drazi regard',()=>{
  assert.notEqual(offer(world({resolved:[...before,'ch5-tragedy']}),'ch5-ragged-edge')?.eligible,true,'5.3 waits for 5.2');
  const c=world({resolved:[...before,'ch5-tragedy','ch5-veil']});
  const row=offer(c,'ch5-ragged-edge');assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'Michael Garibaldi');
  assert.notEqual(offer(c,'ch5-movements')?.eligible,true,'5.5 waits for the missions before it');
  const late=world({resolved:[...before,'ch5-tragedy','ch5-veil','ch5-movements']});assert.notEqual(offer(late,'ch5-ragged-edge')?.eligible,true,'a save past 5.5 never gets 5.3');
  assert.ok(accept(c,'ch5-ragged-edge'),c.state.notice);
  const {run,visited,voices}=play(c,{flask:'keep'},waited);
  assert.equal(run.stage,'success');assert.deepEqual(visited,['raids','zagros','witness','signal','back','button','convoy','raid','home','flask','thanks']);
  assert.equal(c.state.flags['ch5.flask'],'kept');assert.equal(c.state.flags['ch5.convoy'],'clean');
  assert.equal(run.groups.dark?.ids.length,1,'the dark ship was there');assert.ok(voices.thanks.some(text=>/I’m handling it/.test(text)));
  assert.deepEqual(run.pullChoices.map(row=>row.side),['ambition']);
  const t2=world({resolved:[...before,'ch5-tragedy','ch5-veil']});assert.ok(accept(t2,'ch5-ragged-edge'));
  assert.equal(play(t2,{flask:'tell'},waited).run.stage,'success');assert.equal(t2.state.flags['ch5.flask'],'told');
  // Losing Green Ninth fails the run.
  const f=world({resolved:[...before,'ch5-tragedy','ch5-veil']});assert.ok(accept(f,'ch5-ragged-edge'));
  const lost=play(f,{},{...waited,raid:run=>{for(const ship of findMissionEntities(f.region,run,'freighter')){ship.hull=0;ship.destroyed=true;}}});
  assert.equal(lost.run.stage,'failure');assert.ok(lost.visited.includes('lost'));assert.equal(f.state.flags['ch5.flask'],undefined);
});

for(const reason of ['late','scattered'])test('5.3 '+reason+' leaves Green Ninth alive in the failure report',()=>{
  const c=world({resolved:[...before,'ch5-tragedy','ch5-veil']});assert.ok(accept(c,'ch5-ragged-edge'));
  const {run,visited}=play(c,{},{...waited,raid:run=>{
    if(reason==='late')run.elapsed=421;
    else for(const group of ['rangers','freighter'])for(const ship of findMissionEntities(c.region,run,group)){
      ship.shield=0;ship.hull=1;
    }
  }});
  assert.equal(run.stage,'failure');assert.ok(visited.includes(reason)&&!visited.includes('lost'));
  assert.equal(c.state.flags['ch5.convoy'],reason);
  assert.doesNotMatch(def('ch5-ragged-edge').nodes[reason].text,/forty|breaks up/);
});

const before55=[...before,'ch5-tragedy','ch5-veil','ch5-ragged-edge','ch5-no-answer'];
test('5.5 Movements of Fire and Shadow: Vir offers it after 5.4; both forks set their flags, and both answers fly out',()=>{
  const c=world({resolved:before55,flags:{'ch5.flask':'kept'}});
  const row=offer(c,'ch5-movements');assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'Vir Cotto');
  assert.ok(accept(c,'ch5-movements'),c.state.notice);
  const {run,visited}=play(c,{pod:'inquiry',fall:'registry'});
  assert.equal(run.stage,'success',visited.join(' '));
  assert.deepEqual(visited,['raids','passage','denied','yard','aboard','hunt','desk','carry','pod','approach','lift','landing','fall','liftoff','registry']);
  assert.equal(c.state.flags['ch5.pod'],'inquiry');assert.equal(c.state.flags['ch5.restitution'],'public');assert.equal(c.state.flags['ch5.remnant'],undefined);
  assert.equal(c.state.flags['ch5.palace'],'burning','the palace court burns');
  assert.equal(c.pilot.account.missionResult.items.length,1,'a Unique auxiliary component');
  const b=world({resolved:before55,flags:{'ch5.flask':'told','ch4.patronAnswer':'obeyed','ch3.patronRoute':'delivered','ch4.longNight':'fee'}});
  assert.ok(accept(b,'ch5-movements'));
  const family=play(b,{pod:'varo',fall:'family'});
  assert.equal(family.run.stage,'success');assert.ok(family.visited.includes('deskTold')&&!family.visited.includes('desk'),'somebody answers the desk');
  assert.deepEqual(family.visited.slice(-3),['fall','liftoff','settled']);
  assert.equal(b.state.flags['ch5.restitution'],'family');assert.equal(b.state.flags['ch5.pod'],'varo');assert.equal(b.state.flags['ch5.remnant'],true,'a former Shadow-sworn pilot is greeted at the court');
  // One voice for the lieutenant, one for the family ships, one from the court: Vasca speaks before the hooded figure.
  assert.ok(family.voices.fall.some(text=>/running from here/.test(text))&&!family.voices.fall.some(text=>/hooded figure/.test(text)));assert.equal(family.voices.fall.length,3);
  assert.ok(family.voices.settled.some(text=>/still using their tools/.test(text)),'Sorel lived and writes');
  assert.ok(b.pilot.account.credits>c.pilot.account.credits,'the ambition forks pay');
});

test('5.5 an unanswered call costs the Rangers\u2019 trust, an answered one brings a White Star, and without the 5.3 choice neither happens',()=>{
  const outcome=flask=>{const c=world({resolved:before55,flags:flask?{'ch5.flask':flask}:{}});assert.ok(accept(c,'ch5-movements'));
    const {run,visited}=play(c,{},{},'pod'),loss=(run.members[0].reputation??[]).filter(row=>row.faction==='ranger');
    return {visited,loss:loss.reduce((sum,row)=>sum+row.amount,0),why:loss.map(row=>row.reason).join(' ')};};
  const kept=outcome('kept'),told=outcome('told'),unset=outcome();
  assert.ok(kept.loss<0);assert.ok(kept.visited.includes('desk'));
  assert.equal(told.loss,0);assert.ok(told.visited.includes('deskTold')&&!told.visited.includes('desk'));
  assert.equal(unset.loss,0);assert.ok(unset.visited.includes('desk')&&!unset.visited.includes('deskTold'));
  const groups=id=>JSON.stringify(def('ch5-movements').nodes[id]);
  assert.ok(groups('deskTold').includes('white-star')&&!groups('desk').includes('white-star'),'the White Star comes only when somebody answers');
  assert.match(groups('desk'),/too drunk to answer a call/);
});

test('5.5 Garibaldi speaks to a pilot who was at the Delta Pavonis gate, by what they did in 5.4, and never more than three voices are heard',()=>{
  const heard=flags=>{const c=world({resolved:before55,flags:{'ch5.convoy':'clean','ch1.raiderLog':'londo',...flags}});assert.ok(accept(c,'ch5-movements'));
    return (missionSystemView(c.region,c.pilot,missionDefinitions).active.voices??[]).map(voice=>voice.speaker+': '+voice.text);};
  const at=lines=>lines.filter(line=>line.startsWith('Garibaldi'));
  for(const gate of ['medlab','home']){
    const kept=heard({'ch5.gatePods':gate,'ch5.flask':'kept'}),told=heard({'ch5.gatePods':gate,'ch5.flask':'told'});
    assert.equal(at(kept).length,1);assert.match(at(kept)[0],/Did you hear it ring/);
    assert.equal(at(told).length,1);assert.match(at(told)[0],/Zack says you were at Delta Pavonis/);
    assert.ok(kept.length<=3&&told.length<=3,'three voices at most');
  }
  for(const flask of ['kept','told',undefined]){const skipped=heard({'ch5.flask':flask});assert.equal(at(skipped).length,0,'No Answer skipped');assert.ok(skipped.length<=3);}
  assert.equal(at(heard({'ch5.gatePods':'home'})).length,0,'no 5.4 choice');
});

test('5.5 the ship breaking up or leaving by the gate fails the hunt, each with its own end',()=>{
  const c=world({resolved:before55});assert.ok(accept(c,'ch5-movements'));
  const {run,visited}=play(c,{},{hunt:run=>{for(const ship of findMissionEntities(c.region,run,'writ')){ship.hull=0;ship.destroyed=true;}}});
  assert.equal(run.stage,'failure');assert.ok(visited.includes('broken')&&!visited.includes('escaped'));assert.equal(c.state.flags['ch5.pod'],undefined);
  assert.match(run.epilogue,/Nobody has to believe a doctor/);
  const d=world({resolved:before55});assert.ok(accept(d,'ch5-movements'));
  const left=play(d,{},{hunt:run=>{for(let t=0;t<400&&run.node==='hunt';t+=.5)advanceMissionSystem(d.region,.5,missionDefinitions);}});
  assert.equal(left.run.stage,'failure');assert.ok(left.visited.includes('escaped'),'without a shot fired at her she leaves by the gate');assert.match(left.run.epilogue,/ship got away/);
});

test('5.5 the fleets come sooner for a pilot who sold the column log, and the grid is off before the first shot',()=>{
  const arrival=log=>{const c=world({resolved:before55,flags:log?{'ch5.columnLog':log}:{}});assert.ok(accept(c,'ch5-movements'));
    const {run}=play(c,{},{},'lift');let came=null,first=null;
    for(let t=0;t<60&&run.node==='lift';t+=.5){if(came===null&&findMissionEntities(c.region,run,'narn-1').length)came=t;
      if(first===null&&Array.isArray(run.bombard)&&run.bombard.some(order=>order.aims))first=run.bombard.find(order=>order.group==='narn-1').aims[0];advanceMissionSystem(c.region,.5,missionDefinitions);}
    assert.ok(Object.keys(run.eventTimes).some(key=>/grid$/.test(key)));assert.ok(first,'the cruisers fire on the ground');return {came,away:Math.hypot(...first)};};
  const sold=arrival('nakesh'),kept=arrival(null);assert.ok(sold.came<kept.came);assert.ok(sold.away>kept.away+800,'and on the shipyards first');
});
test('every step that is flown says in one line what to do',()=>{
  for(const id of ['ch5-movements','ch5-fall'])for(const [key,node] of Object.entries(def(id).nodes)){
    if(node.objective.type==='choice')continue;
    assert.ok(node.instruction,id+' '+key);
  }
});
test('Movements follows No Answer, and no save is left without a way to it',()=>{
  const at=resolved=>world({resolved:[...before,'ch5-tragedy',...resolved]});
  const waiting=at(['ch5-ragged-edge']);assert.notEqual(offer(waiting,'ch5-movements')?.eligible,true);assert.equal(offer(waiting,'ch5-no-answer')?.eligible,true,'No Answer is open');
  assert.equal(offer(at(['ch5-ragged-edge','ch5-no-answer']),'ch5-movements')?.eligible,true);
  // The rule No Answer closes on is that Movements is over: nothing else may take it off the board first.
  const {requirements}=def('ch5-no-answer');assert.deepEqual(requirements.resolved,['ch5-ragged-edge']);assert.deepEqual(requirements.when,{not:{resolved:'ch5-movements'}});
  // A save that has Movements under way already keeps its run, and one that finished it goes on to the finale.
  assert.equal(offer(at(['ch5-ragged-edge','ch5-movements']),'ch5-fall')?.eligible,true);
});

test('5.6 The Fall of Centauri Prime: Sheridan offers it after 5.5; the battle, the crowning, then the coda in order; no flags read safely',()=>{
  const c=world({resolved:[...before,'ch5-tragedy','ch5-ragged-edge','ch5-movements']});
  assert.notEqual(offer(c,'ch5-objects-at-rest')?.eligible,true,'Objects at Rest is retired');
  const row=offer(c,'ch5-fall');assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'John Sheridan');
  assert.ok(accept(c,'ch5-fall'),c.state.notice);
  const {run,visited,voices}=play(c,{conduct:'rangers',forward:'who'},{descent:run=>{
    const [flagship]=findMissionEntities(c.region,run,'flagship');
    achieve(c,run,run.definitionSnapshot.nodes.descent.objective);
    advanceMissionSystem(c.region,.05,missionDefinitions);
    assert.equal(run.node,'landing','the descent still completes at the corridor');
    assert.ok(!flagship.missionDeparted,'the President’s ship does not have to jump before launching the shuttle');
  }});
  assert.equal(run.stage,'success');
  assert.deepEqual(visited,['muster','conduct','approach','line','sender','standoff','silence','descent','landing','crowning','months','departures','farewell','escort','crossing','return','slate','forward','frame2262']);
  assert.deepEqual(slate(c.state).sort(),['gkar-gone','marcus','you'],'only what everyone reads when nothing it asks about was set');
  assert.ok(c.pilot.account.keptPages?.some(page=>page.id==='delenns-slate'),'the slate is kept in the Journal');
  assert.equal(c.state.flags['canon.londoEmperor'],true);assert.equal(c.state.flags['canon.centauriWithdrawn'],true);assert.equal(c.state.flags['ch5.conduct'],'rangers');
  assert.ok(voices.frame2262.some(text=>/border is closed/.test(text)),'the coda reads the crowning');
  assert.equal(run.groups.wingmate?.ids.length,1,'Delenn’s wingmate flies with you');
  assert.deepEqual(run.pullChoices.map(row=>row.side),['order','order']);
  assert.equal(c.state.flags['ch5.forward'],'who');assert.equal(rangerQualified(c.pilot.account),true,'Delenn’s commission: the White Star');
  assert.equal(licenseLevel(c.pilot.account,'minbar'),4);
});

test('5.6 the coda reads the whole campaign; the court pays; "What I want" is an order for a warship and licenses the Nial',()=>{
  const flags={'ch5.flask':'kept','ch4.darkness':'franklin','ch1.report':'company','ch1.ionaRegistered':false,'ch4.testimony':'full','ch4.coopSurvivors':'half','ch5.restitution':'family','ch4.longNight':'council',
    'side.kindness':'kept','side.foundry':'shortage','side.pier':'held','ch3.patronRoute':'delivered','ch5.sera':'hidden','ch5.remnant':true,'side.remembrance':'sold','ch5.byron':'dossier','ch3.lastLightLost':true,'ch4.coriana':'stood','side.body':'rite'};
  const c=world({flags,pull:{order:2,ambition:30}});const start=c.pilot.account.credits;
  assert.ok(accept(c,'ch5-fall'));
  const {run,voices}=play(c,{conduct:'court',forward:'want'});assert.equal(run.stage,'success');
  const has=(node,pattern)=>assert.ok(voices[node].some(text=>pattern.test(text)),node+' shows '+pattern);
  const page=slate(c.state);
  for(const id of ['jessa-none','iona-free','rusk-told','edda-kept','oren-shortage','joss-held','hadrik','last-light','mine-half','harin-council','spine-free','byron-crystal','runaway-hidden','vestara-quiet','varo','unsigned','palace','garibaldi-kept','list-missing','you'])assert.ok(page.includes(id),'the slate names '+id);
  has('departures',/five hundred I paid you/);has('crowning',/palace remembers/);
  has('frame2262',/company’s version/);
  assert.equal(c.state.flags['ch5.forward'],'want');assert.equal(rangerQualified(c.pilot.account),false);
  assert.equal(licenseLevel(c.pilot.account,'minbar'),4,'the Nial licence');assert.ok(c.pilot.account.credits>=start+1500+150,'the purse and the court’s fee');
  assert.equal(run.groups.wingmate?.ids.length??0,0,'no Ranger wingmate under the court’s conduct');
  const order=[...(c.pilot.account.items??[]),...(c.pilot.account.locker?.items??[]),...Object.values(c.pilot.account.lockers??{}).flat(),...(c.pilot.account.rewardLedger?.pending??[]).map(row=>row.item)].find(item=>item?.choice?.change);
  assert.equal(order?.choice.maxValueCr,7200,'the order is waiting for the pilot');
});

test('5.6 reads every 5.3 outcome: Green Ninth’s escort flies only for a clean convoy, and the flask line follows told or kept',()=>{
  const cases=[[{'ch5.convoy':'clean','ch5.flask':'told'},1,/you were right to/],[{'ch5.convoy':'close','ch5.flask':'kept'},0,/mind the store/],
    ...['lost','late','scattered'].map(result=>[{'ch5.convoy':result},0,null])];
  for(const [flags,ninth,line] of cases){
    const c=world({flags});assert.ok(accept(c,'ch5-fall'),c.state.notice);let escort=null;
    const {run,voices}=play(c,{conduct:'rangers',forward:'who'},{approach:run=>{escort=run.groups.ninth?.ids.length??0;achieve(c,run,run.definitionSnapshot.nodes.approach.objective);}});
    const label=JSON.stringify(flags);
    assert.equal(run.stage,'success',label);assert.equal(escort,ninth,label+': Green Ninth’s escort');
    if(line)assert.ok(voices.muster.some(text=>line.test(text)),label+': muster shows the flask line');
    else assert.ok(!voices.muster.some(text=>/you were right to|mind the store/.test(text)),label+': no flask line without the fork');
  }
});

test('5.6 reads the 5.5 pod: Varo’s crew flies with the pilot, or the inquiry shuts the first wing off once',()=>{
  for(const pod of ['varo','inquiry',undefined]){
    const c=world({flags:pod?{'ch5.pod':pod}:{}});assert.ok(accept(c,'ch5-fall'),c.state.notice);
    let seen=false;
    play(c,{conduct:'rangers',forward:'who'},{line:run=>{
      seen=true;
      assert.equal(findMissionEntities(c.region,run,'senn').length,pod==='varo'?1:0,pod);
      const first=findMissionEntities(c.region,run,'drones'),later=findMissionEntities(c.region,run,'drones2');
      assert.ok(first.length&&first.every(ship=>!ship.disabled));
      run.elapsed=Math.max(run.elapsed,32);advanceMissionSystem(c.region,.05,missionDefinitions);
      assert.equal(first.every(ship=>ship.disabled),pod==='inquiry',pod);
      assert.ok(later.every(ship=>!ship.disabled),'the later wings keep flying');
      const [lead]=findMissionEntities(c.region,run,'drone-lead');
      assert.ok(lead.sectorGuard&&!lead.disabled,'the lead fighter is left for the pilots');
      achieve(c,run,run.definitionSnapshot.nodes.line.objective);
    }});
    assert.ok(seen);
  }
});

test('5.6 a save that finished the campaign as Objects at Rest replays the battle and ends at the crowning, without the coda',()=>{
  const c=world({resolved:[...before,'ch5-tragedy','ch5-movements','ch5-objects-at-rest'],flags:{'ch5.forward':'who'}});
  const row=offer(c,'ch5-fall');assert.ok(row.eligible,row.blockedReason);assert.ok(accept(c,'ch5-fall'));
  const {run,visited}=play(c);
  assert.equal(run.stage,'success');assert.deepEqual(visited.slice(-3),['crowning','months','replayEnd']);assert.equal(c.state.flags['ch5.forward'],'who','the last fork stands');
  // A lost line: canon happens without the pilot, and the run still flies the coda (last fork, campaign end) for a reduced fee.
  const f=world();assert.ok(accept(f,'ch5-fall'));const purse=f.pilot.account.credits;
  const lost=play(f,{},{line:run=>{run.wardStrain={flagship:1e6};}});
  assert.equal(lost.run.stage,'success');assert.ok(lost.visited.includes('broken'));assert.ok(!lost.visited.includes('crowning'));
  assert.equal(lost.visited.at(-1),'frame2262','the coda still ends the campaign');assert.ok(f.state.flags['ch5.forward'],'the last fork is still asked');
  assert.equal(f.state.flags['canon.londoEmperor'],true);assert.equal(f.state.flags['ch5.lineBroken'],true);
  assert.ok(f.pilot.account.credits<purse+1500,'a broken line pays less than the full purse');
});

test('the retired Objects at Rest: a run accepted before it was retired finishes on its stored definition',()=>{
  // Accept it from the catalogue as it was before 2026-12-05 (not retired), then play it against today's catalogue.
  const old=missionDefinitions.map(d=>d.id==='ch5-objects-at-rest'?(({retired,...rest})=>rest)(structuredClone(d)):d);
  const pinned=old.find(d=>d.id==='ch5-objects-at-rest'),escort=pinned.nodes.escort;
  pinned.version=6;
  escort.enter.find(effect=>effect.group==='whitestar').route={destination:gateStop('epsilon'),speed:40,independent:true,gateDeparture:true};
  escort.objective.destination=gateStop('epsilon');
  const c=world();
  assert.notEqual(offer(c,'ch5-objects-at-rest')?.eligible,true,'never offered today');
  assert.ok(missionOrder(c.region,c.pilot,{action:'accept',missionId:'ch5-objects-at-rest',offerRevision:c.state.worldRevision},old),c.state.notice);
  const {run,visited}=play(c,{forward:'who'},{escort:run=>{
    const [ship]=findMissionEntities(c.region,run,'whitestar'),gate=c.region.get('epsilon').gate;
    Object.assign(ship,gatePoint(gate,0,0,-gateApproachDistance),{missionGateApproach:{phase:'stage'}});
    move(c,c.pilot,'epsilon',{position:[ship.x,ship.y,ship.z]});
    advanceMissionSystem(c.region,.1,missionDefinitions);
    assert.equal(run.node,'escort','the stored objective waits for physical departure');
    assert.equal(ship.missionVortex?.kind,'depart','the stored gate route uses the White Star drive');
    advanceMissionSystem(c.region,3.1,missionDefinitions);
    assert.equal(run.node,'return','a legacy objective accepts the completed jump');
  }});
  assert.equal(run.stage,'success');assert.equal(visited.at(-1),'frameLast');assert.ok(!visited.includes('pageYear'),'the stored definition, not the coda');
  assert.equal(c.state.flags['ch5.forward'],'who');assert.equal(rangerQualified(c.pilot.account),true);
});

test('A place at the remembrance: Leth Oran offers it in 2262 only; the list keeps or sells a name; a lost case fails',()=>{
  const early=world({year:2261,resolved:before});assert.notEqual(offer(early,'side-remembrance')?.eligible,true,'not before 2262');
  for(const pick of ['rite','sold']){
    const c=world({resolved:[...before,'ch5-tragedy'],flags:{'ch3.lastLightLost':true}});
    const row=offer(c,'side-remembrance');assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'Leth Oran');
    assert.ok(accept(c,'side-remembrance'),c.state.notice);const {run,voices}=play(c,{list:pick});
    assert.equal(run.stage,'success');assert.equal(c.state.flags['side.remembrance'],pick);assert.ok(voices.list.some(text=>/Last Light/.test(text)));
    assert.deepEqual([run.groups.runner?.ids.length,run.groups.thieves?.ids.length],[1,1],'grave-goods thieves at Copper Exchange');
  }
  const c=world({resolved:[...before,'ch5-tragedy']});assert.ok(accept(c,'side-remembrance'));
  const {run,visited}=play(c,{},{thieves:run=>{(run.eventTimes??={})['thieves:away']=run.elapsed;advanceMissionSystem(c.region,.05,missionDefinitions);}});
  assert.equal(run.stage,'failure');assert.ok(visited.includes('lost'));
});

// What the live missions write, so a line that waits for a value nobody writes any more shows up.
const flagsWritten=()=>{const out=new Map(),add=(k,v)=>(out.get(k)??out.set(k,new Set()).get(k)).add(v);
  const walk=v=>{if(!v||typeof v!=='object')return;if(v.type==='flag')add(v.key,v.value);for(const x of Object.values(v))walk(x);};
  for(const d of missionDefinitions)if(!d.retired)walk(d.nodes);return out;};
test('5.6 every remembered line can still play in a new campaign, and a save with the older answers keeps its own',()=>{
  const written=flagsWritten();
  const possible=when=>!when||(when.any?when.any.some(possible):when.all?when.all.every(possible):when.not?true:
    when.flag===undefined||when.equals===undefined||when.equals===false||!!written.get(when.flag)?.has(when.equals));
  for(const id of ['ch5-fall','ch5-objects-at-rest'])for(const [name,node] of Object.entries(def(id).nodes))for(const voice of node.voices??[])
    assert.ok(possible(voice.when),id+'/'+name+': '+voice.text);
  for(const entry of def('ch5-fall').nodes.slate.page.entries)assert.ok(possible(entry.when),'slate: '+entry.id);
  const [coriana]=def('sleeping-in-light').apart.pages;
  const lines=(node,flags)=>node.voices.filter(v=>testMissionPredicate(v.when,{flags,resolved:[],completed:[]},{})).map(v=>v.speaker+': '+v.text);
  for(const [flags,wanted] of [[{'ch1.ruskHidden':true},{'ch4.testimony':'full'}],[{'ch1.ruskHidden':false},{'ch4.testimony':'sanitized'}]]){
    const rusk=flags=>slate({flags}).filter(id=>/rusk/.test(id)),now=rusk(flags),old=rusk(wanted);
    assert.equal(now.length,1);assert.deepEqual(now,old);
  }
  // The testimony is the later answer, so it decides when a save has both.
  assert.deepEqual(slate({flags:{'ch1.ruskHidden':false,'ch4.testimony':'full'}}),slate({flags:{'ch4.testimony':'full'}}));
  for(const answer of ['close','center','vorlonFlank','shadowFlank','bounty','stayed','line','stood','wrecks'])assert.equal(lines(coriana,{'ch4.coriana':answer}).length,1,answer);
});

test('5.6 turning a page is not listed as something the pilot chose',()=>{
  const c=world();assert.ok(accept(c,'ch5-fall'));play(c,{conduct:'rangers',forward:'who'});
  const {choices}=c.pilot.account.missionResult;
  assert.ok(choices.length>=2,'the real answers stay');
  assert.ok(!choices.some(row=>/Turn the page|^Continue$/.test(row.label??row.text??row)),JSON.stringify(choices));
});
