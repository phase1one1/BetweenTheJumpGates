// P5 chapter 3, through the real entry points and the real content (missionSystemView offers, missionOrder, advanceMissionSystem,
// shared-reward settlement): 3.1's cutter and lane forks (archive, boarded gear, the secession), 3.2's manifest, every route of 3.3 forced
// by the pilot's compact (plan 9a), and the side story Holding the Pier with its callback into 3.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,plotCourse,tickRegion} from './regional.mjs';
import {addPilot,setInput,tick} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView,missionDepartureBlocked} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {boardPirate,advanceBoarding} from './boarding.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {createBot,steerToward} from './combat-bot.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {scoreOf} from './contract-score.mjs';
import {landWard,satisfyDefense} from './mission-autoplay-support.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {applyHit} from './combat-strike.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {leaving,vortexView} from './jump-fx.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {objective as guideObjective} from '../../tools/reports/write-quest-guide.mjs';
import {describeLoadout} from './flight-content.mjs';
import {chapterShips} from './mission-combat-flight.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {gateYaw} from './gate-frame.mjs';
import {gateEmergence} from './mission-routes.mjs';
import {battleView} from './fleet-battle.mjs';

function world({year=2260,resolved=[],flags={},compact,loadout}={}){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const epsilon=region.get('epsilon');addFittedPilot(epsilon,'p0','Pilot 0',loadout);const p=epsilon.pilots.get('p0');p.legalId='seat-0';
  Object.assign(p,{docked:true,portId:'station',x:0,y:0,z:-110,speed:0});p.account.credits=1000;region.missionOnline.add(p.legalId);
  applyAccessChanges(p.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true}]);
  if(compact)p.account.patrons={...(p.account.patrons??{}),compact};
  const state=initializeMissionSystem(region,missionDefinitions);state.year=year;state.resolved=[...resolved];Object.assign(state.flags,flags);
  return {region,state,pilot:p};
}
const move=(c,pilot,systemId,{portId,position=[0,0,0]}={})=>{for(const w of c.region.values())w.pilots.delete(pilot.id);c.region.get(systemId).pilots.set(pilot.id,pilot);
  const site=portId&&c.region.get(systemId).sites.find(s=>s.id===portId);Object.assign(pilot,site?{docked:true,portId,x:site.x,y:site.y,z:site.z}:{docked:false,portId:null,x:position[0],y:position[1],z:position[2]},{speed:0});};
const offer=(c,id)=>missionSystemView(c.region,c.pilot,missionDefinitions).offers.find(row=>row.id===id);
const accept=(c,id)=>missionOrder(c.region,c.pilot,{action:'accept',missionId:id,offerRevision:c.state.worldRevision},missionDefinitions);
// `path` names the leaf the way the client does ('0' for a plain objective, '0.<i>' inside `all`); a compound objective plays its fights
// first and then flies its scan: interact with that path and hold still at the contact until the scan has run its duration.
function achieve(c,run,objective,path='0'){
  if(objective.type==='all'){const kids=objective.objectives.map((child,i)=>[child,path+'.'+i]);for(const [child,at] of [...kids.filter(([k])=>k.type!=='scan'),...kids.filter(([k])=>k.type==='scan')])achieve(c,run,child,at);return;}
  const pilot=c.pilot;
  if(objective.type==='travel')move(c,pilot,objective.systemId,{position:objective.position});
  if(['dock','deliver','smuggle'].includes(objective.type))move(c,pilot,objective.systemId,{portId:objective.portId});
  if(objective.type==='escort'){move(c,pilot,objective.systemId,{position:objective.destination});for(const ship of findMissionEntities(c.region,run,objective.group)){landWard(ship,objective.destination);if(ship.missionRoute?.gateDeparture)ship.missionGateDone=true;}}
  if(objective.type==='disable')for(const ship of findMissionEntities(c.region,run,objective.group)){ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;}
  if(objective.type==='board')for(const ship of findMissionEntities(c.region,run,objective.group)){
    ship.disabled=true;ship.boardingState='disabled';ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;
    move(c,pilot,'riftwatch',{position:[ship.x,ship.y,ship.z]});const world=c.region.get('riftwatch');world.randomPrize=()=>0;
    boardPirate(world,pilot,{action:'plunder',targetId:ship.id},0);assert.equal(ship.boardingState,'boarding');advanceBoarding(world,undefined,100000);assert.equal(ship.plundered,true);
  }
  if(objective.type==='destroy'||objective.type==='down')for(const ship of findMissionEntities(c.region,run,objective.group)){ship.hull=0;ship.destroyed=true;}
  if(objective.type==='wait')run.elapsed=Math.max(run.elapsed,objective.seconds);
  if(objective.type==='defend')satisfyDefense(c.region,pilot,run,objective);
  if(objective.type==='scan'){const ship=findMissionEntities(c.region,run,objective.group)[0];move(c,pilot,objective.systemId,{position:[ship.x,ship.y,ship.z]});if(path==='0'){missionOrder(c.region,pilot,{action:'interact',runId:run.id,runRevision:run.revision},missionDefinitions);run.scanElapsed=objective.duration;}
    else{const at=run.node;assert.ok(missionOrder(c.region,pilot,{action:'interact',objectiveId:path,runId:run.id,runRevision:run.revision},missionDefinitions),c.state.notice);
      const done=()=>run.node!==at||run.scans?.[path]?.elapsed>=objective.duration;
      for(let t=0;t<objective.duration+4&&!done();t+=.5)advanceMissionSystem(c.region,.5,missionDefinitions);
      assert.ok(done(),'the compound scan '+path+' ran its duration');}}
}
function arriveForIntercept(c,pilot=c.pilot,systemId='riftwatch'){
  move(c,pilot,systemId);
  advanceMissionSystem(c.region,.05,missionDefinitions);
}
// Plays the accepted run to its end (node -> choice id, else the first enabled choice; `hooks[node]` runs before the node's objective).
function play(c,picks={},hooks={}){
  const run=c.state.runs.at(-1),visited=[];
  for(let i=0;i<200&&run.stage==='active';i++){
    const node=run.definitionSnapshot.nodes[run.node];if(visited.at(-1)!==run.node)visited.push(run.node);
    if(node.objective.type==='all'&&node.objective.objectives.some(item=>item.type==='wait'&&item.until)){
      const travel=node.objective.objectives.find(item=>item.type==='travel');assert.ok(travel,'the opening combat beat has a travel marker');achieve(c,run,travel);
      const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot]);
      for(let frame=0;frame<30*360&&run.node===visited.at(-1);frame++)driver.step([[c.pilot,{}]]);
      continue;
    }
    if(node.objective.type==='choice'){
      if(node.at)move(c,c.pilot,node.at.systemId,{portId:node.at.portId});
      if(node.departureChoice)assert.ok(missionOrder(c.region,c.pilot,{action:'requestDeparture',runId:run.id,runRevision:run.revision},missionDefinitions));
      const options=missionSystemView(c.region,c.pilot,missionDefinitions).active.actions.filter(a=>a.action==='choose'&&a.enabled);
      const pick=picks[run.node]?options.find(a=>a.choiceId===picks[run.node]):options[0];assert.ok(pick,run.definitionId+'/'+run.node+' has '+picks[run.node]);
      assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:pick.choiceId},missionDefinitions),c.state.notice);continue;
    }
    if(node.enterOnArrival&&run.clockStart===undefined)arriveForIntercept(c,c.pilot,node.enterOnArrival);
    if(hooks[run.node])hooks[run.node](run);else achieve(c,run,node.objective);
    advanceMissionSystem(c.region,.05,missionDefinitions);
  }
  assert.notEqual(run.stage,'active',run.definitionId+' stuck at '+run.node);
  const claim=run.rewardV2?.frozen?.claims?.[c.pilot.legalId];if(claim?.finish?.kind==='dock')move(c,c.pilot,claim.finish.systemId,{portId:claim.finish.portId});
  collectSharedRewards(c.region,run,c.pilot);
  return {run,visited};
}
const chapters12=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight'];

test('3.3 lost outbound case requires a fresh Babylon 5 arrival, including the pinned airborne scene',()=>{
  for(const legacy of [false,true]){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'});
    assert.ok(accept(c,'ch3-shadow-dancing'));const run=c.state.runs.at(-1);
    run.node='sorel';run.history=[{node:'sorel',at:0}];
    if(legacy){
      run.definitionVersion--;run.definitionSnapshot.version--;
      run.definitionSnapshot.nodes.packageLost={title:'The package never arrived',text:'The case was lost on the way.',objective:{type:'choice'},choices:[{id:'slost',label:'Tell Morden',next:'failure'}]};
      delete run.definitionSnapshot.nodes.packageLostDebrief;
    }
    move(c,c.pilot,'gorash');advanceMissionSystem(c.region,.05,missionDefinitions);
    assert.equal(run.node,'packageLost');
    if(legacy){ // Model a v7 save already showing the old scene on load.
      run.definitionSnapshot.nodes.packageLost={title:'The package never arrived',text:'The case was lost on the way.',objective:{type:'choice'},choices:[{id:'slost',label:'Tell Morden',next:'failure'}]};
      delete run.definitionSnapshot.nodes.packageLostDebrief;
      run.definitionSnapshot=JSON.parse(JSON.stringify(run.definitionSnapshot));
      advanceMissionSystem(c.region,.05,missionDefinitions);
    }
    const view=missionSystemView(c.region,c.pilot,missionDefinitions).active;
    assert.equal(view.objectiveType,'dock');assert.ok(!view.actions.some(action=>['choose','retryStep'].includes(action.action)));
    move(c,c.pilot,'epsilon',{portId:'station'});advanceMissionSystem(c.region,.05,missionDefinitions);
    assert.equal(run.node,'packageLostDebrief');
    assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'slost'},missionDefinitions));
    assert.equal(run.stage,'failure');assert.equal(c.state.year,2261);
  }
});

function scanDefenseWreck(c,run){
  const node=run.definitionSnapshot.nodes.secede,item=node.optional.objective;
  const [ship]=findMissionEntities(c.region,run,item.group);
  move(c,c.pilot,'epsilon',{position:[ship.x,ship.y,ship.z+20]});
  assert.ok(missionOrder(c.region,c.pilot,{action:'interact',objectiveId:'optional',runId:run.id,runRevision:run.revision},missionDefinitions));
  for(let t=0;t<=item.duration;t+=.25)advanceMissionSystem(c.region,.25,missionDefinitions);
  assert.equal(run.optionalProgress?.status,'complete');
}

test('3.1 Severed Dreams: Franklin offers it in 2260; the secession; the kept archive; a prize for everyone, and salvage pay for scanning the wreck',()=>{
  const c=world({resolved:chapters12});
  const row=offer(c,'ch3-severed-dreams');assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'Dr. Stephen Franklin');
  assert.ok(accept(c,'ch3-severed-dreams'),c.state.notice);
  const {run}=play(c,{cutter:'disable'});
  assert.equal(c.pilot.account.missionResult.credits,run.rewardCredits+run.definitionSnapshot.nodes.secede.objective.grid.bonusCredits);
  assert.equal(run.stage,'success');assert.equal(c.state.flags['canon.b5Secession'],true);assert.equal(c.state.flags['ch3.cutter'],'disabled');
  assert.equal(c.pilot.account.missionResult.items.length,1,'one prize from Franklin’s list');
  assert.ok(c.pilot.account.missionResult.reputation.some(r=>r.faction==='minbari'&&r.amount>0));
  const b=world({resolved:chapters12});assert.ok(accept(b,'ch3-severed-dreams'));
  const scanned=play(b,{cutter:'destroy'},{secede:run=>{
    scanDefenseWreck(b,run);
    satisfyDefense(b.region,b.pilot,run,run.definitionSnapshot.nodes.secede.objective);
  }});
  assert.equal(scanned.run.stage,'success');assert.equal(b.state.flags['ch3.lane'],'boarded');
  assert.equal(b.pilot.account.missionResult.items.length,1,'the scan adds no second item');
  // Destroying the cutter pays 150 for its strongbox; the scan adds 100.
  assert.equal(b.pilot.account.missionResult.credits-c.pilot.account.missionResult.credits,250);assert.equal(b.state.flags['ch3.cutter'],'destroyed');
});

test('3.1: breaking the cutter up on the disable route loses the archive but the mission goes on',()=>{
  const c=world({resolved:chapters12});assert.ok(accept(c,'ch3-severed-dreams'));
  const {run,visited}=play(c,{cutter:'disable'},{disable:run=>{for(const ship of findMissionEntities(c.region,run,'vigil-cutter')){ship.hull=0;ship.destroyed=true;}}});
  assert.ok(visited.includes('burned'));assert.equal(run.stage,'success');assert.equal(c.state.flags['ch3.cutter'],'destroyed');
});

test('3.1: the cutter’s tag says what the pilot chose to do with it',()=>{
  for(const [order,verb] of [['disable','Disable'],['destroy','Destroy']]){
    const c=world({resolved:chapters12});assert.ok(accept(c,'ch3-severed-dreams'),c.state.notice);const run=c.state.runs.at(-1);
    for(const choiceId of ['cover',order])assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions),c.state.notice);
    const [vigil]=findMissionEntities(c.region,run,'vigil-cutter');
    assert.equal(vigil.missionAction,verb);
    assert.equal(!!vigil.takeAlive,order==='disable','only a cutter wanted alive survives the shot that disables it');
  }
});

test('3.1 Vigil grants ten flight seconds on either cutter order only after holding the pier',()=>{
  for(const order of ['disable','destroy'])for(const pier of [undefined,'petition','held']){
    const c=world({resolved:chapters12,flags:pier?{'side.pier':pier}:{}});
    assert.ok(accept(c,'ch3-severed-dreams'),c.state.notice);
    const run=c.state.runs.at(-1);
    for(const choiceId of ['cover',order])assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions),c.state.notice);
    assert.equal(run.node,order);
    const [vigil]=findMissionEntities(c.region,run,'vigil-cutter'),[shuttle]=findMissionEntities(c.region,run,'clinic-shuttle');
    const step=()=>advanceMissionSystem(c.region,.25,missionDefinitions);
    step();
    assert.equal(vigil.missionHold,pier==='held','only holding the pier earns a pause');
    assert.ok(!shuttle.missionRetiring,'the choice keeps the clinic shuttle in the lane');
    if(pier==='held'){
      for(let i=0;i<44;i++)step();
      assert.ok(vigil.missionHold,'the docked pilot has not spent the favour');
    }
    move(c,c.pilot,'epsilon',{position:[shuttle.x,shuttle.y+400,shuttle.z]});
    if(pier==='held'){
      for(let i=0;i<39;i++){
        step();
        assert.ok(vigil.missionHold&&!vigil.npcTarget&&!vigil.aggressor,'no attack for the first 9.75 flight seconds');
      }
      step();
      assert.equal(vigil.missionHold,false,'Vigil releases at ten flight seconds');
    }
    for(let i=0;i<80&&!vigil.npcTarget;i++)step();
    assert.equal(vigil.npcTarget,shuttle.id,'Vigil resumes its orders against the clinic shuttle');
  }
});

test('Holding the Pier: the cutter at Tau Ceti wants the names; a finished scan loses them, and going round it does not',()=>{
  for(const caught of [true,false]){
    const c=world({resolved:chapters12});move(c,c.pilot,'new_harbor',{portId:'harbor'});
    assert.ok(accept(c,'side-pier'),c.state.notice);const run=c.state.runs.at(-1);
    assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'petition'},missionDefinitions));
    assert.equal(run.node,'petition');
    const {objective,enter}=run.definitionSnapshot.nodes.petition,said=()=>run.hailEvents.map(hail=>hail.text).join(' ');
    move(c,c.pilot,'wayfarer',{position:[enter[0].position[0],enter[0].position[1]+5000,enter[0].position[2]]});
    advanceMissionSystem(c.region,.1,missionDefinitions);
    const [cutter]=findMissionEntities(c.region,run,objective.detectorGroup);
    assert.equal(cutter.name,'Nightwatch cutter Plain Count');assert.match(said(),/You’re carrying a list of names/);
    for(let t=0;t<13;t++)advanceMissionSystem(c.region,1,missionDefinitions);
    assert.match(said(),/Go round them/);assert.doesNotMatch(said(),/Berth two/);
    if(caught){
      for(let t=0;t<80&&run.node==='petition';t++){move(c,c.pilot,'wayfarer',{position:[cutter.x+150,cutter.y,cutter.z]});advanceMissionSystem(c.region,.1,missionDefinitions);}
      assert.match(said(),/Reading your hold now/);assert.equal(run.node,'lost');
    }else{
      const port=c.region.get('wayfarer').sites.find(site=>site.id===objective.portId);
      move(c,c.pilot,'wayfarer',{position:[port.x,port.y+900,port.z]});advanceMissionSystem(c.region,.1,missionDefinitions);
      assert.match(said(),/Berth two/);
      move(c,c.pilot,'wayfarer',{portId:objective.portId});advanceMissionSystem(c.region,.1,missionDefinitions);
      assert.equal(run.node,'cosign');
    }
  }
});

test('Holding the Pier: Joss Harrow offers it in 2260 only and Vigil recognizes the pier pilot',()=>{
  const early=world({year:2259,resolved:chapters12.slice(0,5)});move(early,early.pilot,'new_harbor',{portId:'harbor'});
  assert.notEqual(offer(early,'side-pier')?.eligible,true,'not before 2260');
  for(const pick of ['petition','hold']){
    const c=world({resolved:chapters12});move(c,c.pilot,'new_harbor',{portId:'harbor'});
    const row=offer(c,'side-pier');assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'Joss Harrow');assert.equal(row.approach,'bar');
    assert.ok(accept(c,'side-pier'),c.state.notice);const {run}=play(c,{annex:pick},{standoff:run=>{
      const {position,radius,seconds}=run.definitionSnapshot.nodes.standoff.objective;
      move(c,c.pilot,'new_harbor',{position:[position[0]+radius+10,position[1],position[2]]});
      advanceMissionSystem(c.region,1,missionDefinitions);
      assert.equal(run.holdSeconds??0,0);
      assert.equal(missionNavigationObjective(missionSystemView(c.region,c.pilot,missionDefinitions).active).systemId,'new_harbor');
      move(c,c.pilot,'new_harbor',{position});
      for(let t=0;t<seconds-1;t++)advanceMissionSystem(c.region,1,missionDefinitions);
      assert.ok(run.eventTimes['standoff:clear-mouth']<run.eventTimes['standoff:tugs-hold']);
      advanceMissionSystem(c.region,1,missionDefinitions);
      assert.equal(run.node,'vote');
    }});
    assert.equal(run.stage,'success');assert.equal(c.state.flags['side.pier'],pick==='hold'?'held':'petition');
  }
  const c=world({resolved:chapters12,flags:{'side.pier':'held','ch1.ruskHidden':true}});assert.ok(accept(c,'ch3-severed-dreams'));
  const run=c.state.runs.at(-1);missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'cover'},missionDefinitions);
  const voices=missionSystemView(c.region,c.pilot,missionDefinitions).active.voices??run.definitionSnapshot.nodes.cutter.voices;
  assert.ok(JSON.stringify(voices).includes('who blocked the pier'),'the cutter knows the pier pilot');
});

test('3.2 Ship of Tears: the manifest goes to Bester (psi heat falls) or stays in the hold (psi heat rises)',()=>{
  for(const pick of ['bester','kept']){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams']});
    const row=offer(c,'ch3-ship-of-tears');assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'Michael Garibaldi');
    assert.ok(accept(c,'ch3-ship-of-tears'),c.state.notice);
    const before=c.pilot.account.consequences?.psi?.heat??0;
    const {run}=play(c,{manifest:pick});assert.equal(run.stage,'success');
    assert.equal(c.state.flags['ch3.manifest'],pick);
    const after=c.pilot.account.consequences?.psi?.heat??0;
    if(pick==='kept')assert.ok(after>before,'heat rises');else assert.ok(after<=before,'heat does not rise');
  }
});

test('3.2 successful boarding pays both present pilots the full fee',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams']});const home=c.region.get('epsilon');addPilot(home,'p1','Pilot 1');const wing=home.pilots.get('p1');wing.legalId='seat-1';
  Object.assign(wing,{docked:true,portId:'station',speed:0});wing.account.credits=1000;c.region.missionOnline.add(wing.legalId);
  assert.ok(accept(c,'ch3-ship-of-tears'));const {run}=play(c,{manifest:'kept'});
  for(const pilot of [c.pilot,wing]){assert.equal(run.rewardV2.frozen.claims[pilot.legalId].credits,650);assert.equal(pilot.account.sharedMissionReceipts.at(-1).credits,650);}
});

test('3.2 retains recovered evidence if the boarded courier is wrecked before the next mission tick',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams']});assert.ok(accept(c,'ch3-ship-of-tears'));const run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
  arriveForIntercept(c);
  achieve(c,run,run.definitionSnapshot.nodes.intercept.objective);const ship=findMissionEntities(c.region,run,'ledger-nine')[0];ship.hull=0;ship.destroyed=true;
  advanceMissionSystem(c.region,.05,missionDefinitions);assert.equal(run.node,'seized');
});

test('3.2 plots Sector 14 directly and begins the intercept on the first enrolled wingmate’s arrival',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams']}),home=c.region.get('epsilon');
  addPilot(home,'p1','Wing');const wing=home.pilots.get('p1');wing.legalId='seat-1';c.region.missionOnline.add(wing.legalId);
  assert.ok(accept(c,'ch3-ship-of-tears'));const run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions));
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
  const view=()=>missionSystemView(c.region,c.pilot,missionDefinitions).active;
  assert.equal(missionNavigationObjective(view()).systemId,'riftwatch');
  assert.equal(view().timerHeld,true);
  move(c,c.pilot,'wayfarer');
  advanceMissionSystem(c.region,30,missionDefinitions);
  assert.equal(run.elapsed,0);
  assert.equal(view().timerHeld,true);
  assert.equal(findMissionEntities(c.region,run,'ledger-nine').length,0);
  arriveForIntercept(c,wing);
  assert.equal(view().timerHeld,undefined);
  const [courier]=findMissionEntities(c.region,run,'ledger-nine');
  assert.equal(missionNavigationObjective(view()).entityId,courier.id);
  arriveForIntercept(c);
  assert.deepEqual(findMissionEntities(c.region,run,'ledger-nine').map(ship=>ship.id),[courier.id]);
  const [narn]=findMissionEntities(c.region,run,'narn-wing');
  const escorts=['hired-guns','hired-second'].flatMap(group=>findMissionEntities(c.region,run,group));
  Object.assign(wing,{x:narn.x+300,y:narn.y,z:narn.z,docked:false});
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.ok(escorts.some(ship=>ship.npcTarget===narn.id),'the Narn wing draws an escort');
  assert.ok(escorts.some(ship=>narn.npcTarget===ship.id),'the Narn wing engages the escorts');
  assert.ok(escorts.some(ship=>ship.aggressor===wing.id),'an escort still intercepts the nearby pilot');
});

test('3.2 how the cutter ended in 3.1 decides who deals with the second escort',()=>{
  for(const cutter of [undefined,'disabled','destroyed']){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams'],flags:cutter?{'ch3.cutter':cutter}:{}});
    assert.ok(accept(c,'ch3-ship-of-tears'));const run=c.state.runs.at(-1);
    assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
    arriveForIntercept(c);
    const [second]=findMissionEntities(c.region,run,'hired-second'),security=findMissionEntities(c.region,run,'security-fury');
    assert.equal(security.length,cutter==='disabled'?1:0,'Garibaldi sends help only when he has the archive');
    move(c,c.pilot,'riftwatch',{position:[second.x+900,second.y,second.z]});
    advanceMissionSystem(c.region,.05,missionDefinitions);advanceMissionSystem(c.region,.05,missionDefinitions);
    assert.equal(!!second.missionRetiring,cutter==='destroyed','the second escort runs only from the pilot who destroyed Vigil');
    if(security.length)assert.equal(security[0].npcTarget,second.id,'the security Starfury takes the second escort');
    assert.equal(!!findMissionEntities(c.region,run,'hired-guns')[0].missionRetiring,false,'the first escort always stays');
    assert.equal(run.node,'intercept');
  }
});

test('3.2 with both escorts down, by either end, the allies circle their men and the goal says to board the courier',()=>{
  for(const end of ['disabled','destroyed']){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams'],flags:{'ch3.cutter':'disabled'}});
    assert.ok(accept(c,'ch3-ship-of-tears'));const run=c.state.runs.at(-1);
    assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
    arriveForIntercept(c);
    const one=group=>findMissionEntities(c.region,run,group)[0],fury=one('security-fury'),narn=one('narn-wing'),courier=one('ledger-nine');
    const men=[[fury,one('hired-second')],[narn,one('hired-guns')]];
    const step=seconds=>{for(let t=0;t<seconds*10;t++)advanceMissionSystem(c.region,.1,missionDefinitions);};
    const line=()=>missionSystemView(c.region,c.pilot,missionDefinitions).active.objectives[0].line;
    const said=()=>run.hailEvents.filter(hail=>hail.id.endsWith(':event:security-done'));
    step(1);assert.equal(said().length,0);assert.match(line(),/^Disable and board/);
    for(const [,man] of men)Object.assign(man,end==='disabled'?{disabled:true,hull:man.maxHull*.08,shield:0}:{destroyed:true,hull:0});
    step(15);
    assert.equal(said().length,1);assert.match(said()[0].text,/not going anywhere.*courier is yours/);
    assert.equal(run.node,'intercept','the escorts are not the goal');
    for(const [ally,man] of men){
      const seen=new Set();let slowest=Infinity;
      for(let t=0;t<30;t++){
        step(1);slowest=Math.min(slowest,ally.speed);
        seen.add(Math.round(Math.atan2(ally.z-man.z,ally.x-man.x)*2));
        assert.ok(Math.hypot(ally.x-man.x,ally.y-man.y,ally.z-man.z)<400,ally.name+' stays by its man');
        assert.notEqual(ally.npcTarget,courier.id);
      }
      assert.ok(slowest>5&&seen.size>=3,ally.name+' keeps moving round him ('+end+', '+slowest+', '+seen.size+')');
    }
    Object.assign(courier,{disabled:true,boardingState:'disabled',hull:courier.maxHull*.08,shield:0});step(.1);
    assert.match(line(),/^Board the Courier Ledger Nine to finish this step/);
  }
});

test('3.2 the courier needs the whole time on the clock to reach its pickup',()=>{
  const node=missionDefinitions.find(row=>row.id==='ch3-ship-of-tears').nodes.intercept,spawn=node.enter.find(effect=>effect.group==='ledger-nine');
  const [a,b]=[spawn.position,spawn.route.destination],metres=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  const seconds=metres/(spawn.route.speed*shipSpeedScale);
  assert.ok(Math.ceil(seconds)>=node.timeout,'it would be gone after '+Math.round(seconds)+' s');
});

test('3.2 a courier stopped at the last moment leaves the whole clock for boarding her; one left alone is lost',()=>{
  for(const stopped of [true,false]){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams']});assert.ok(accept(c,'ch3-ship-of-tears'));const run=c.state.runs.at(-1);
    assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
    arriveForIntercept(c);
    const {timeout}=run.definitionSnapshot.nodes.intercept,left=()=>missionSystemView(c.region,c.pilot,missionDefinitions).active.timeLeft;
    const ship=findMissionEntities(c.region,run,'ledger-nine')[0],step=seconds=>{for(let t=0;t<seconds*2;t++)advanceMissionSystem(c.region,.5,missionDefinitions);};
    step(timeout-5);assert.equal(run.node,'intercept');assert.ok(left()<=6,'the chase is nearly over');
    if(stopped){Object.assign(ship,{disabled:true,boardingState:'disabled',hull:ship.maxHull*.08,shield:0});step(1);assert.ok(left()>timeout-5,'time to board her');}
    step(10);
    assert.equal(run.node,stopped?'intercept':'wreckHome');
  }
});

test('3.2 Garibaldi pays 100 cr for the recorded transponder, and says what he will do with it',()=>{
  const paid=recorded=>{
    const c=world({resolved:[...chapters12,'ch3-severed-dreams']});assert.ok(accept(c,'ch3-ship-of-tears'));
    const {run}=play(c,{manifest:'kept'},{
      intercept:run=>{if(recorded)run.optionalProgress={status:'complete'};achieve(c,run,run.definitionSnapshot.nodes.intercept.objective);},
      return:run=>{for(let t=0;t<52;t++)advanceMissionSystem(c.region,1,missionDefinitions);
        assert.equal(run.hailEvents.some(hail=>/ruin somebody’s lunch/.test(hail.text)),recorded);achieve(c,run,run.definitionSnapshot.nodes.return.objective);}});
    return c.pilot.account.missionResult.credits;
  };
  assert.equal(paid(true)-paid(false),100);
});

test('3.2 disabled courier cues the optional record once to local enrolled pilots',()=>{
  for(const destroyed of [false,true]){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams']}),home=c.region.get('epsilon');
    addPilot(home,'p1','Wing');const wing=home.pilots.get('p1');wing.legalId='seat-1';c.region.missionOnline.add(wing.legalId);
    assert.ok(accept(c,'ch3-ship-of-tears'));const run=c.state.runs.at(-1);
    assert.ok(missionOrder(c.region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions));
    assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
    arriveForIntercept(c);
    const ship=findMissionEntities(c.region,run,'ledger-nine')[0];
    for(const pilot of [c.pilot,wing])move(c,pilot,'riftwatch',{position:[ship.x+500,ship.y,ship.z]});
    advanceMissionSystem(c.region,.05,missionDefinitions);
    assert.ok(!missionHailsFor(c.region,c.pilot).some(h=>h.id.includes(':event:ledger-disabled')));
    ship.disabled=true;ship.hull=destroyed?0:Math.max(1,ship.maxHull*.08);ship.destroyed=destroyed;ship.shield=0;
    // Four seconds, so that a recording being made then has time to finish.
    advanceMissionSystem(c.region,.05,missionDefinitions);for(let t=0;t<5;t++)advanceMissionSystem(c.region,1,missionDefinitions);
    for(const pilot of [c.pilot,wing])assert.equal(missionHailsFor(c.region,pilot).filter(h=>h.id.includes(':event:ledger-disabled')).length,destroyed?0:1);
    advanceMissionSystem(c.region,.05,missionDefinitions);
    if(!destroyed)assert.equal(missionHailsFor(c.region,c.pilot).filter(h=>h.id.includes(':event:ledger-disabled')).length,1);
  }
});

test('3.2 optional transponder record is a single moving scan and freezes on boarding or loss',()=>{
  for(const mode of ['solo-board','wing-board','disabled-board','interrupted-board','skip-loss','record-loss']){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams']});
    const home=c.region.get('epsilon');addPilot(home,'p1','Wing');const wing=home.pilots.get('p1');wing.legalId='seat-1';
    Object.assign(wing,{docked:true,portId:'station',speed:0});c.region.missionOnline.add(wing.legalId);
    assert.ok(accept(c,'ch3-ship-of-tears'));const run=c.state.runs.at(-1);
    if(mode!=='solo-board')assert.ok(missionOrder(c.region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions));
    assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
    arriveForIntercept(c,mode==='wing-board'?wing:c.pilot);
    const ship=findMissionEntities(c.region,run,'ledger-nine')[0],actor=mode==='wing-board'?wing:c.pilot;
    if(mode==='disabled-board'){ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;}
    move(c,actor,'riftwatch',{position:[ship.x+500,ship.y,ship.z]});actor.speed=300;
    const actions=missionSystemView(c.region,actor,missionDefinitions).active.actions.filter(a=>a.objectiveId==='optional');
    assert.equal(actions.length,1);assert.equal(actions[0].enabled,true);
    if(mode!=='skip-loss'){
      assert.ok(missionOrder(c.region,actor,{action:'interact',runId:run.id,runRevision:run.revision,objectiveId:'optional'},missionDefinitions));
      advanceMissionSystem(c.region,2,missionDefinitions);
      if(mode==='interrupted-board'){actor.x=ship.x+1000;advanceMissionSystem(c.region,.1,missionDefinitions);assert.equal(run.scans.optional.interrupted,true);}
      else {if(mode!=='disabled-board'){ship.x+=574;actor.x+=600;}advanceMissionSystem(c.region,2,missionDefinitions);assert.equal(run.optionalProgress.status,'complete');assert.equal(run.scans.optional.actor,actor.legalId);}
    }
    if(mode.endsWith('loss')){ship.hull=0;ship.destroyed=true;}
    else achieve(c,run,run.definitionSnapshot.nodes.intercept.objective);
    advanceMissionSystem(c.region,.05,missionDefinitions);
    assert.equal(run.node,mode.endsWith('loss')?'wreckHome':'seized');
    const expected=['solo-board','wing-board','disabled-board','record-loss'].includes(mode)?'complete':'failed';
    assert.equal(run.history.find(row=>row.node==='intercept').optional.status,expected);
  }
});

test('Mind War damaged ferry hail reaches enrolled local pilots once, only while operational',()=>{
  for(const state of ['solo-damaged','damaged','disabled','destroyed']){
    const c=world({year:2258,resolved:['ch1-firing-line']});move(c,c.pilot,'new_harbor',{portId:'harbor'});
    const harbor=c.region.get('new_harbor');addPilot(harbor,'p1','Wing');const wing=harbor.pilots.get('p1');wing.legalId='seat-1';
    Object.assign(wing,{docked:true,portId:'harbor'});c.region.missionOnline.add(wing.legalId);
    assert.ok(accept(c,'ch1-mind-war'));let run=c.state.runs.at(-1);
    assert.ok(missionOrder(c.region,wing,{action:state!=='solo-damaged'?'helpAndTrack':'leave',runId:run.id,runRevision:run.revision},missionDefinitions));// everyone joins automatically; the solo case steps out
    for(const choiceId of ['fly','later'])assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions));
    move(c,c.pilot,'new_harbor',{position:[350,80,950]});move(c,wing,'new_harbor',{position:[400,80,950]});
    const ferry=findMissionEntities(c.region,run,'quiet-ash')[0],raider=findMissionEntities(c.region,run,'lane-raiders')[0];
    raider.hull=0;raider.destroyed=true;ferry.hull-=1;
    if(state==='disabled'){ferry.disabled=true;ferry.hull=Math.max(1,ferry.maxHull*.1);}
    if(state==='destroyed'){ferry.hull=0;ferry.destroyed=true;}
    advanceMissionSystem(c.region,.05,missionDefinitions);
    const receipt=run.id+':depart:event:ferry-hit';
    const fired=state.endsWith('damaged');assert.equal(run.receipts.includes(receipt),fired);
    for(const pilot of [c.pilot,wing])assert.equal(missionHailsFor(c.region,pilot).filter(h=>h.speaker==='Quiet Ash bridge').length,fired&&(pilot===c.pilot||state==='damaged')?1:0);
    if(fired){
      const {text}=missionHailsFor(c.region,c.pilot).find(h=>h.speaker==='Quiet Ash bridge');
      assert.match(text,/Get that raider off us/);assert.match(text,/holding course for the gate/);
      c.region.missionGraph=structuredClone(c.region.missionGraph);run=c.region.missionGraph.runs.at(-1);
      advanceMissionSystem(c.region,.05,missionDefinitions);assert.equal(run.receipts.filter(r=>r===receipt).length,1);
      assert.equal(run.hailEvents.filter(h=>h.speaker==='Quiet Ash bridge').length,1);
    }
  }
});

test('3.3 every route, forced by compact: Vorlon flies with the Army of Light, Shadow faces Morden’s favour, unaligned pulls people out',()=>{
  const routes={vorlon:{first:'quill',end:['vafter'],picks:[{line:'formation'},{line:'broke'}]},shadow:{first:'shadowBrief',end:['sorelEscaped','civiliansEscaped'],picks:[{choose:'deliver'},{morden:'refuse',choose:'turn'}]},
    none:{first:'sheridan',end:['nafter'],picks:[{drift:'rescue'},{drift:'salvage'}]}};
  for(const [compact,route] of Object.entries(routes))for(const picks of route.picks){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:compact==='none'?undefined:compact});
    const row=offer(c,'ch3-shadow-dancing');assert.ok(row.eligible,row.blockedReason);assert.equal(row.resident,'John Sheridan');
    assert.ok(accept(c,'ch3-shadow-dancing'),c.state.notice);
    const {run,visited}=play(c,picks);
    assert.equal(run.stage,'success',compact+' '+JSON.stringify(picks)+' '+visited.join('>'));
    assert.equal(visited[1],route.first,compact+' route opens with '+route.first+' ('+visited.join('>')+')');
    assert.ok(route.end.some(id=>visited.includes(id)),compact+' ends at its scene');
    for(const other of Object.values(routes))if(other!==route)assert.ok(!visited.includes(other.first),compact+' never enters another route');
    assert.equal(c.state.year,2261,'the year turns');assert.equal(c.state.flags['canon.shadowsRevealed'],true);
    assert.ok(['formation','broke','delivered','turned','rescue','salvage'].includes(c.state.flags['ch3.patronRoute']));
  }
});

test('3.3 a single surviving boat earns a rescue report without credit for the lost boats',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears']});
  assert.ok(accept(c,'ch3-shadow-dancing'));
  const {run,visited}=play(c,{drift:'rescue'},{rescue:run=>{
    for(const ship of [...findMissionEntities(c.region,run,'pods').slice(1),...findMissionEntities(c.region,run,'last-boat')]){ship.hull=0;ship.destroyed=true;}
    achieve(c,run,run.definitionSnapshot.nodes.rescue.objective);
  }});
  assert.ok(visited.includes('quiet')&&visited.includes('nafter'));
  assert.equal(run.stage,'success');
});

test('3.3 the rescue fails when no boat is in after six minutes',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears']});
  assert.ok(accept(c,'ch3-shadow-dancing'));
  const {run,visited}=play(c,{drift:'rescue'},{rescue:run=>{run.elapsed=run.definitionSnapshot.nodes.rescue.timeout;}});
  assert.ok(visited.includes('podsLost'));
  assert.equal(run.stage,'failure');
});

test('3.3 failure still turns the year: the unaligned pods are lost',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears']});assert.ok(accept(c,'ch3-shadow-dancing'));
  const {run}=play(c,{drift:'rescue'},{rescue:run=>{for(const ship of [...findMissionEntities(c.region,run,'pods'),...findMissionEntities(c.region,run,'last-boat')]){ship.hull=0;ship.destroyed=true;}}});
  assert.equal(run.stage,'failure');assert.equal(c.state.year,2261);
});

function spireRun(compact='vorlon',withWing=false,loadout){
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact,loadout});
  seedSimRandom(c.region,3603);
  if(withWing){
    const home=c.region.get('epsilon');addPilot(home,'wing','Wing');
    c.wing=home.pilots.get('wing');c.wing.legalId='wing-seat';c.region.missionOnline.add(c.wing.legalId);
    move(c,c.wing,'epsilon',{portId:'station'});
  }
  assert.ok(accept(c,'ch3-shadow-dancing'));
  c.run=c.state.runs.at(-1);
  c.order=(args,pilot=c.pilot)=>missionOrder(c.region,pilot,{...args,runId:c.run.id,runRevision:c.run.revision},missionDefinitions);
  if(c.wing)assert.ok(c.order({action:'helpAndTrack'},c.wing));
  c.choose=choiceId=>assert.ok(c.order({action:'choose',choiceId}),c.region.missionGraph.notice);
  c.tick=seconds=>advanceMissionSystem(c.region,seconds,missionDefinitions);
  c.tick(.05);
  c.choose(compact==='vorlon'?'muster':'go');
  c.spire=c.region.get('silent_spire');
  c.view=()=>missionSystemView(c.region,c.pilot,missionDefinitions).active;
  c.ships=group=>findMissionEntities(c.region,c.run,group);
  c.arrive=()=>{
    const {objective}=c.run.definitionSnapshot.nodes[c.run.node];
    move(c,c.pilot,'silent_spire',{position:objective.position});
    c.tick(.05);
  };
  c.fly=(input={})=>{
    setInput(c.spire,c.pilot.id,{seq:(c.pilot.seq??0)+1,...input});
    tick(c.spire,1/30);
    c.tick(1/30);
  };
  return c;
}

test('both Sector 83 routes plot from Babylon 5 and stage the encounter on arrival',()=>{
  for(const [compact,node,group,next] of [['vorlon','vmuster','shadow-line','line'],['none','field','neshara','hold']]){
    const c=spireRun(compact);
    assert.equal(c.run.node,node);
    const destination=missionNavigationObjective(c.view()).systemId;
    assert.equal(destination,'silent_spire');
    assert.ok(plotCourse(c.region.get('epsilon'),c.pilot.id,{destination}));
    const {path,auto}=c.pilot.course;
    assert.equal(path[0],'epsilon');assert.equal(path.at(-1),'silent_spire');assert.ok(auto);
    assert.ok(path.includes('wayfarer')&&path.includes('riftwatch'),'Tau Ceti and Sector 14 remain automatic hops');
    c.tick(30);
    assert.equal(c.ships(group).length,0,'the fleet waits for real-space arrival');
    c.arrive();
    assert.equal(c.run.node,next);
    if(compact==='vorlon'){
      const reveal=missionBeatsFor(c.region,c.pilot).find(beat=>beat.id.endsWith(':shadow-line-seen'));
      assert.equal(reveal?.camera,'frame');
      assert.deepEqual(reveal?.focus.entityIds,c.ships('shadow-line').map(ship=>ship.id));
    }
  }
});

test('Sector 83 fleet keeps its fire orders through either answer to the Third Mercy fork',()=>{
  for(const pick of ['formation','broke']){
    const c=spireRun();c.arrive();c.choose(pick);
    const enemies=c.ships('shadow-line'),allies=[...c.ships('army'),...c.ships('army-wing')];
    assert.equal(enemies.length,2);assert.ok(enemies.every(ship=>!ship.invulnerable&&!ship.missionRetiring));
    assert.equal(allies.length,5);assert.ok(allies.every(ship=>ship.invulnerable&&!ship.missionRetiring&&ship.missionAttackGroup==='shadow-line'));
    const full=allies.map(ship=>ship.hull+ship.armor+ship.shield);
    const positions=ships=>ships.map(({x,y,z})=>[x,y,z]);
    const posts=positions(c.ships('army')),attackStarts=positions(enemies);
    const allyIds=new Set(allies.map(ship=>ship.id)),enemyIds=new Set(enemies.map(ship=>ship.id));
    let alliedDamage=false;
    const [darting,held]=enemies,crossings=enemies.map(()=>new Set());
    assert.ok(held.missionAnchored&&!darting.missionAnchored);
    for(let i=0;i<30*16;i++){
      c.fly();
      // Measure sideways velocity relative to the anchored line, excluding the withdrawal.
      enemies.forEach((ship,k)=>{
        if(ship.missionRetiring)return;
        const target=allies[0],dx=target.x-ship.x,dz=target.z-ship.z;
        const across=(ship.vx*dz-ship.vz*dx)/Math.max(1,Math.hypot(dx,dz));
        if(Math.abs(across)>100)crossings[k].add(Math.sign(across));
      });
      alliedDamage ||= c.spire.impacts.some(hit=>allyIds.has(hit.ownerId)&&enemyIds.has(hit.targetId)&&['shield','armor','hull'].includes(hit.layer));
    }
    assert.equal(crossings[0].size,2,'the free battlecrab darts both ways across the line');
    assert.equal(crossings[1].size,0,'the other stands still, as Delenn says: a telepath holds it');
    assert.ok(alliedDamage,'allied weapons inflict damage on the local detachment');
    assert.deepEqual(allies.map(ship=>ship.hull+ship.armor+ship.shield),full);
    assert.deepEqual(positions(c.ships('army')),posts,'the battle line keeps its firing positions');
    assert.notDeepEqual(positions(enemies),attackStarts,'the battlecrabs move while they attack');
    if(pick==='formation'){
      assert.ok(missionHailsFor(c.region,c.pilot).some(line=>/hospital ship Third Mercy/.test(line.text)),'she calls while the pilot holds');
      const view=c.view(),item=c.run.definitionSnapshot.nodes.formation.objective;
      assert.deepEqual(view.position,item.position,'the waypoint stays on the line marker');
      assert.equal(missionNavigationObjective(view).entityId,undefined);
      assert.match(view.objectives[0].line,/Defend the marked line/);
      assert.match(view.objectives[0].progress,/0% combat contribution/);
      assert.match(guideObjective(item),/marked line at Sector 83/);
    }
  }
});

test('3.3: a Drazi ship is lost beside the line in front of the pilot, whichever way they answer, and the line is no longer whole',()=>{
  for(const pick of ['formation','broke']){
    const c=spireRun();c.arrive();c.choose(pick);
    const [hawk]=c.ships('league');assert.equal(hawk.name,'Drazi Sun-Hawk');
    assert.ok(Math.hypot(hawk.x-c.pilot.x,hawk.y-c.pilot.y,hawk.z-c.pilot.z)<2500,'near enough to matter');
    c.tick(1);assert.ok(!hawk.destroyed);
    for(let i=0;i<30*4&&!hawk.destroyed;i++)c.fly();
    assert.ok(hawk.destroyed);
    const shot=missionBeatsFor(c.region,c.pilot).find(beat=>beat.id.endsWith(':league-lost'));
    assert.equal(shot?.camera,'frame');assert.ok(shot.label);
    c.tick(.2);const {battle}=battleView(c.region,c.spire,c.pilot);assert.ok(battle.allies<1,JSON.stringify(battle));
  }
});

test('3.3: Ivanova tells a pilot who keeps firing on the fleet once, whichever ship it is; a stray burst says nothing',()=>{
  const c=spireRun(),heard=new Set();
  move(c,c.pilot,'silent_spire',{position:gateEmergence('silent_spire')});c.tick(.05);
  assert.equal(c.run.node,'vmuster');
  const [cruiser]=c.ships('army'),[star]=c.ships('army-wing');
  const shot=(ship,share)=>applyHit(ship,{damage:(ship.maxHull+ship.maxArmor+ship.maxShield)*share,damageType:'energy',fullRange:1e9,range:1e9,endDamage:1},0,ship,{world:c.spire,attackerId:c.pilot.id});
  const listen=seconds=>{for(let i=0;i<seconds*30;i++){c.fly();for(const line of missionHailsFor(c.region,c.pilot))if(/that’s one of ours/.test(line.text))heard.add(line.id);}};
  shot(cruiser,.5);listen(8);assert.equal(heard.size,0);
  for(const ship of [cruiser,star])for(let i=0;i<14;i++){shot(ship,.01);listen(.5);}
  assert.equal(c.run.node,'vmuster');assert.equal(heard.size,1);
});

test('the chapter’s benchmark ship wins solo and with an idle wingmate, while allied fire alone fails',t=>{
  for(const [active,wing] of [[false,false],[true,false],[true,true]]){
    const c=spireRun('vorlon',wing,chapterShips[3][0]),bot=createBot({tracking:false});
    const item=c.run.definitionSnapshot.nodes.formation.objective;
    const [x,y,z]=item.position,goal={x,y,z};
    const weapon=describeLoadout(c.pilot.loadoutId).primary;
    move(c,c.pilot,'silent_spire',{position:gateEmergence('silent_spire')});
    c.pilot.yaw=gateYaw(c.spire.gate,Math.PI);
    for(let i=0;i<30*65&&c.run.node==='vmuster';i++)c.fly(bot.step(c.pilot,{goal,hold:180}));
    assert.equal(c.run.node,'line','the pilot flew from the gate to the marked muster point');
    assert.ok(c.ships(item.group).some(ship=>!leaving(ship)&&Math.hypot(ship.x-x,ship.y-y,ship.z-z)<item.radius+weapon.range),
      'an actionable fight remains within reach of the defense line after arrival');
    c.choose('formation');
    let frames=0;
    for(;frames<=30*91&&c.run.node==='formation';frames++){
      const damage=c.run.defenseDamage?.[item.group]?.[c.pilot.legalId]??0;
      const hostiles=active&&damage<item.minDamage?c.ships(item.group).filter(ship=>!leaving(ship)):[];// the bot leads its own shots
      c.fly(bot.step(c.pilot,{hostiles,goal,standoff:1500,hold:200}));
    }
    const damage=c.run.defenseDamage?.[item.group]??{};
    t.diagnostic('Pilot fire '+active+', wingmate '+wing+' reached '+c.run.node+' at '+(frames/30).toFixed(1)+' s, '+Math.round(damage[c.pilot.legalId]??0)+' credited damage'
      +' · pilot hull '+Math.round(c.pilot.hull)+' · distance '+Math.round(Math.hypot(c.pilot.x-x,c.pilot.y-y,c.pilot.z-z))
      +' · attackers '+Object.values(c.run.groups[item.group].outcomes).map(ship=>ship.departed?'departed':ship.destroyed?'destroyed':ship.disabled?'disabled':Math.round(ship.hull+ship.armor+ship.shield)+' hp').join(', '));
    assert.equal(c.run.node,active?'quiet':'lineLost');
    if(wing)assert.equal(damage[c.wing.legalId],undefined);
    assert.equal(c.run.history.find(row=>row.node==='formation').completed.outcome,active?'success':'failure');
    if(!active){
      assert.ok(frames/30>=c.run.definitionSnapshot.nodes.formation.timeout);
      assert.ok(Object.values(c.run.groups[item.group].outcomes).every(ship=>!ship.departed&&!ship.destroyed&&!ship.disabled),'the battlecrabs wait for a pilot who fights');
    }
  }
});

test('3.3: however long the fleet has fought alone, both battlecrabs are there for a pilot who comes late, and leave once they have fought',()=>{
  const c=spireRun(),army={...fleetWeapons.sharlinNeutron,damage:100000};
  move(c,c.pilot,'silent_spire',{position:gateEmergence('silent_spire')});c.tick(.05);
  assert.equal(c.run.node,'vmuster');
  const crabs=c.ships('shadow-line'),pool=ship=>ship.hull+ship.armor+ship.shield,share=ship=>pool(ship)/(ship.maxHull+ship.maxArmor+ship.maxShield);
  const allies=()=>{for(const ship of crabs)for(let i=0;i<3;i++)applyHit(ship,army,0,null,{world:c.spire,attackerId:c.ships('army')[0].id});c.tick(.05);};
  allies();
  assert.ok(crabs.every(ship=>!ship.destroyed&&!ship.disabled&&!vortexView(ship)&&Math.abs(share(ship)-.34)<.01),'beaten down to the point of leaving, and still there');
  c.arrive();assert.equal(c.run.node,'line');allies();
  // What he does before he has chosen counts for half: the rest is fought on the line, and they are still there for it.
  for(let i=0;i<40;i++){allies();applyHit(crabs[1],{...army,damage:8},0,null,{world:c.spire,attackerId:c.pilot.id});}
  assert.equal(c.run.defenseDamage['shadow-line'][c.pilot.legalId],30);assert.ok(crabs.every(ship=>!vortexView(ship)));
  c.choose('formation');allies();
  assert.ok(crabs.every(ship=>!vortexView(ship)));
  // The fleet cannot do it for the pilot, but a pilot's own fire counts from the first hit.
  for(let i=0;i<40&&(c.run.defenseDamage?.['shadow-line']?.[c.pilot.legalId]??0)<60;i++){
    allies();applyHit(crabs[1],{...army,damage:8},0,null,{world:c.spire,attackerId:c.pilot.id});
  }
  assert.equal(c.run.defenseDamage['shadow-line'][c.pilot.legalId],60);
  c.tick(.05);assert.ok(crabs.every(ship=>vortexView(ship)?.kind==='depart'),'now nothing holds them');
  c.tick(5);c.tick(c.run.definitionSnapshot.nodes.formation.objective.seconds);
  assert.equal(c.run.node,'quiet');
  assert.ok(!missionBeatsFor(c.region,c.pilot).some(beat=>beat.id.endsWith(':line-goes')),'no shot of the empty place they left');
});

test('3.3: a pilot who stops both battlecrabs on the way in, near or far, only has to hold the line',()=>{
  for(const far of [false,true]){
    const c=spireRun(),shot={...fleetWeapons.sharlinNeutron,damage:100000};
    move(c,c.pilot,'silent_spire',{position:gateEmergence('silent_spire')});c.tick(.05);
    const crabs=c.ships('shadow-line'),item=c.run.definitionSnapshot.nodes.formation.objective;
    if(far)move(c,c.pilot,'silent_spire',{position:item.position.map((v,i)=>v+(i?0:item.radius+400))});
    for(const ship of crabs)for(let i=0;i<8&&ship.hull>0;i++)applyHit(ship,shot,0,null,{world:c.spire,attackerId:c.pilot.id});
    c.tick(.05);assert.ok(Object.values(c.run.groups['shadow-line'].outcomes).every(ship=>ship.disabled||ship.destroyed||!(ship.hull>0)));
    c.arrive();c.choose('formation');assert.equal(c.run.node,'formation');
    c.tick(item.seconds-5);assert.equal(c.run.node,'formation','the time on the line is still asked');
    c.tick(6);assert.equal(c.run.node,'quiet',far?'from outside the area':'from inside it');
  }
});

test('3.3: Third Mercy is in the sky before the pilot must choose, is the same ship on both roads, and is nobody’s prize',()=>{
  for(const [pick,node] of [['formation','formation'],['broke','breakout']]){
    const c=spireRun();c.arrive();assert.equal(c.run.node,'line');c.tick(.05);
    const [mercy]=c.ships('third-mercy'),at=[mercy.x,mercy.y,mercy.z];
    assert.ok(missionBeatsFor(c.region,c.pilot).some(beat=>beat.id.endsWith(':mercy-burns')&&beat.focus.entityIds[0]===mercy.id));
    for(let i=0;i<60;i++)c.fly();
    assert.ok(Math.hypot(mercy.x-at[0],mercy.y-at[1],mercy.z-at[2])<5,'she waits while the pilot decides');
    const hull=mercy.hull;applyHit(mercy,{...fleetWeapons.sharlinNeutron},0,null,{world:c.spire,attackerId:c.pilot.id});assert.equal(mercy.hull,hull,'the pilot cannot hurt her');
    c.choose(pick);c.fly();
    assert.equal(c.run.node,node);assert.deepEqual(c.ships('third-mercy').map(ship=>ship.id),[mercy.id]);
    if(pick==='formation'){
      assert.ok(mercy.disabled);
      const row=trafficSnapshot(c.spire).find(ship=>ship.id===mercy.id);assert.equal(row.boardable,undefined,'no boarding panel');
      assert.equal(c.view().placeName,undefined,'the place in the line keeps its own name');
    }else{for(let i=0;i<90;i++)c.fly();assert.ok(Math.hypot(mercy.x-at[0],mercy.y-at[1],mercy.z-at[2])>20,'she sets off');}
  }
});

test('a docked defender cannot finish, even with confirmed combat contribution',()=>{
  const c=spireRun();c.arrive();c.choose('formation');
  const item=c.run.definitionSnapshot.nodes.formation.objective;
  applyHit(c.ships(item.group)[0],{...fleetWeapons.sharlinNeutron,damage:1},0,null,{world:c.spire,attackerId:c.pilot.id});
  assert.ok(c.run.defenseDamage[item.group][c.pilot.legalId]>0);
  assert.match(c.view().objectives[0].progress,/[1-9]% combat contribution/);
  satisfyDefense(c.region,c.pilot,c.run,item);
  assert.ok(c.run.defenseDamage[item.group][c.pilot.legalId]>=item.minDamage);
  move(c,c.pilot,'silent_spire',{portId:'silent_spire-port'});c.tick(.05);
  assert.equal(c.run.node,'formation');
  c.tick(c.run.definitionSnapshot.nodes.formation.timeout);
  assert.equal(c.run.node,'lineLost');
});

test('mortal Shadow ships charge their own jump point and remain damageable',()=>{
  const c=spireRun();c.arrive();c.choose('formation');
  const [first,second]=c.ships('shadow-line'),gun={...fleetWeapons.sharlinNeutron,damage:100000};
  (c.run.defenseDamage??={})['shadow-line']={[c.pilot.legalId]:60};// the pilot has done their share
  // Leave both at damaged but operational hull, then let the real movement step order the jump.
  for(const ship of [first,second])Object.assign(ship,{armor:0,shield:0,hull:ship.maxHull*.3});
  c.tick(.05);
  assert.equal(vortexView(first)?.kind,'depart');assert.equal(vortexView(second)?.kind,'depart');
  assert.equal(first.npcTarget,null);assert.equal(first.missionHoldFire,true);
  applyHit(first,gun,0,null,{world:c.spire,attackerId:c.pilot.id});
  assert.equal(first.hull,0,'the charge imposes no floor on the hull');
  first.destroyed=true;
  c.tick(.05);
  c.spire.traffic=JSON.parse(JSON.stringify(c.spire.traffic.filter(ship=>ship.id!==first.id)));
  c.tick(4);
  assert.equal(c.run.groups['shadow-line'].outcomes[first.id].destroyed,true);
  assert.ok(!c.run.groups['shadow-line'].outcomes[first.id].departed);
  assert.equal(c.run.groups['shadow-line'].outcomes[second.id].departed,true);
  c.tick(c.run.definitionSnapshot.nodes.formation.objective.seconds);
  assert.equal(c.run.node,'quiet','the saved destroyed outcome and the retained jump-out both count');

  const lost=spireRun();lost.arrive();lost.choose('formation');
  const [retiring]=lost.ships('shadow-line');
  lost.tick(lost.run.definitionSnapshot.nodes.formation.timeout);
  assert.equal(lost.run.node,'lineLost');
  assert.ok(retiring.missionRetiring&&vortexView(retiring)?.kind==='depart','an operational crab retires through its own jump point');
});

test('3.3 dockside decision gates launch, spawns once, and requires a participating return to Babylon 5',t=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'}),home=c.region.get('epsilon');
  addPilot(home,'wing','Wing');const wing=home.pilots.get('wing');wing.legalId='wing';Object.assign(wing,{docked:true,portId:'station'});c.region.missionOnline.add('wing');
  assert.ok(accept(c,'ch3-shadow-dancing'));let run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions));
  for(let steps=0;run.node!=='choose'&&steps<30;steps++){
    const node=run.definitionSnapshot.nodes[run.node];
    if(node.objective.type==='choice'){
      if(node.at)move(c,c.pilot,node.at.systemId,{portId:node.at.portId});
      const choice=node.choices[0];assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice.id},missionDefinitions));
    }else{if(run.node==='sorel')move(c,wing,'gorash',{portId:'gorash-port'});achieve(c,run,node.objective);advanceMissionSystem(c.region,.05,missionDefinitions);}
  }
  assert.equal(run.node,'choose','the handoff reaches the departure decision');
  // What the pilot must know before choosing: both ships, where each is heading, and that only one can be covered.
  for(const said of [/Black Glass/,/Last Light/,/clamps stay locked/,/copy of the codes/,/you can cover one/])assert.match(run.definitionSnapshot.nodes.choose.text,said);
  assert.equal(missionDepartureBlocked(c.region,c.pilot),true,'raw departure input is gated');
  assert.equal(findMissionEntities(c.region,run,'screen-shadow').length,0);
  const action=(name,extra={})=>missionOrder(c.region,c.pilot,{action:name,runId:run.id,runRevision:run.revision,...extra},missionDefinitions);
  assert.equal(action('choose',{choiceId:'turn'}),false,'choice cannot be sent before a request');run=c.region.missionGraph.runs.at(-1);
  assert.ok(action('requestDeparture'));assert.ok(action('requestDeparture'),'repeat request is idempotent');
  const revision=run.revision;assert.ok(missionOrder(c.region,wing,{action:'requestDeparture',runId:run.id,runRevision:revision},missionDefinitions));assert.equal(run.revision,revision,'another pilot’s request does not stale the first answer');
  move(c,wing,'epsilon',{portId:'station'});
  assert.ok(action('choose',{choiceId:'turn'}));assert.equal(action('choose',{choiceId:'turn'}),false,'duplicate choice cannot spawn another encounter');run=c.region.missionGraph.runs.at(-1);
  assert.equal(missionDepartureBlocked(c.region,c.pilot),false,'a confirmed choice clears departure');
  assert.equal(findMissionEntities(c.region,run,'screen-shadow').length,0,'reading the decision does not start combat');
  const travel=run.definitionSnapshot.nodes.screen.objective;move(c,wing,'gorash',{position:travel.position});advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(run.node,'screen','an airborne wing cannot trigger the chooser’s launch');assert.equal(findMissionEntities(c.region,run,'screen-shadow').length,0);
  move(c,wing,'epsilon',{portId:'station'});move(c,c.pilot,'gorash',{position:travel.position});advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(findMissionEntities(c.region,run,'screen-shadow').length,1);
  assert.equal(run.node,'launchConvoy');assert.equal(run.definitionSnapshot.nodes.launchConvoy.objective.seconds,0);
  assert.ok(!missionSystemView(c.region,c.pilot,missionDefinitions).active.actions.some(action=>action.action==='choose'),'the immediate launch transition asks for no answer');
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(run.node,'coverCivilians');const shadow=findMissionEntities(c.region,run,'screen-shadow')[0],resolute=findMissionEntities(c.region,run,'evac-screen')[0];
  for(const ship of [resolute,shadow,...findMissionEntities(c.region,run,'civilian-screen'),...findMissionEntities(c.region,run,'last-light')])t.diagnostic(`${ship.name}: shield ${ship.shield}/${ship.maxShield}; armor ${ship.armor}/${ship.maxArmor}; hull ${ship.hull}/${ship.maxHull}`);
  for(const ship of [resolute,shadow,...findMissionEntities(c.region,run,'civilian-screen'),...findMissionEntities(c.region,run,'last-light')])assert.deepEqual([ship.shield,ship.armor,ship.hull],[ship.maxShield,ship.maxArmor,ship.maxHull],ship.name+' begins at its full fitted defenses');
  assert.deepEqual([resolute.maxShield,shadow.maxShield,...findMissionEntities(c.region,run,'civilian-screen').map(s=>s.maxShield)],[0,0,19,19]);assert.ok(findMissionEntities(c.region,run,'last-light')[0].maxShield>0,'the evacuation freighter carries its hull class shield');
  assert.equal(shadow.missionAttackGroup,'evac-screen');shadow.disabled=true;resolute.armor-=1;advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.ok(!missionHailsFor(c.region,c.pilot).some(h=>h.id.includes('target-last-light')),'stopped battlecrab cannot produce a false switch hail');
  const ferry=findMissionEntities(c.region,run,'last-light')[0];ferry.destroyed=true;ferry.hull=0;advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(run.node,'civiliansLost');assert.equal(c.region.missionGraph.year,2260);advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(run.node,'civiliansLost','wing already docked at Babylon 5 cannot complete return');
  move(c,c.pilot,'epsilon',{portId:'station'});advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(run.node,'civilianLostDebrief');move(c,c.pilot,'gorash');
  assert.equal(action('choose',{choiceId:'lost'}),false,'report requires presence at Babylon 5');run=c.region.missionGraph.runs.at(-1);
  move(c,c.pilot,'epsilon',{portId:'station'});assert.ok(action('choose',{choiceId:'lost'}));assert.equal(run.stage,'failure');assert.equal(c.region.missionGraph.year,2261);
});

test('3.3 Black Glass and its interceptors launch with their fitted defenses',t=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'});assert.ok(accept(c,'ch3-shadow-dancing'));
  play(c,{choose:'deliver'},{coverSorel:run=>{
    const interceptors=findMissionEntities(c.region,run,'sorel-interceptors');
    assert.deepEqual(interceptors.map(ship=>ship.captainTier),['standard','standard']);
    for(const ship of [...findMissionEntities(c.region,run,'sorel-courier'),...interceptors]){
      t.diagnostic(`${ship.name}: shield ${ship.shield}/${ship.maxShield}; armor ${ship.armor}/${ship.maxArmor}; hull ${ship.hull}/${ship.maxHull}`);
      assert.deepEqual([ship.shield,ship.armor,ship.hull],[ship.maxShield,ship.maxArmor,ship.maxHull]);if(interceptors.includes(ship))assert.equal(ship.maxShield,0);
    }
    achieve(c,run,run.definitionSnapshot.nodes.coverSorel.objective);
  }});
});

test('3.3 cooperative recovery assigns the case to the actual boarder and requires that carrier at Babylon 5',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'}),home=c.region.get('epsilon');
  addPilot(home,'wing','Wing');const wing=home.pilots.get('wing');wing.legalId='wing-seat';c.region.missionOnline.add(wing.legalId);
  move(c,wing,'epsilon',{portId:'station'});assert.ok(accept(c,'ch3-shadow-dancing'));
  let run=c.state.runs.at(-1);assert.ok(missionOrder(c.region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions));
  const credits=()=>[c.pilot.account.credits,wing.account.credits];
  const scores=()=>[scoreOf(run,c.pilot.legalId),scoreOf(run,wing.legalId)];
  const before=credits();let cargo,beforeHandoff;
  const result=play(c,{choose:'deliver'},{
    sorel:run=>{move(c,c.pilot,'gorash',{portId:'gorash-port'});move(c,wing,'gorash',{portId:'gorash-port'});},
    coverSorel:run=>{const ship=findMissionEntities(c.region,run,'sorel-courier')[0];ship.hull=1;ship.disabled=true;ship.boardingState='disabled';},
    recoverSorelCase:run=>{
      const ship=findMissionEntities(c.region,run,'sorel-courier')[0],world=c.region.get('gorash');
      beforeHandoff=scores();
      const view=missionSystemView(c.region,c.pilot,missionDefinitions,{run}).active;
      assert.equal(view.targetId,ship.id);assert.equal(view.objectives[0].objectiveType,'recover');assert.ok(!view.actions.some(action=>action.action==='retryStep'));
      move(c,wing,'gorash',{position:[ship.x,ship.y,ship.z]});
      wing.account.missionCargo={id:'existing',runId:'other',quantity:1};boardPirate(world,wing,{action:'plunder',targetId:ship.id},0);assert.equal(ship.boardingState,'disabled');delete wing.account.missionCargo;
      const capacity=wing.cargoCapacity;wing.cargoCapacity=0;boardPirate(world,wing,{action:'plunder',targetId:ship.id},0);assert.equal(ship.boardingState,'disabled');wing.cargoCapacity=capacity;
      boardPirate(world,wing,{action:'plunder',targetId:ship.id},0);assert.equal(ship.boardingState,'boarding');
      move(c,wing,'gorash',{position:[ship.x+1000,ship.y,ship.z]});advanceBoarding(world,undefined,4000);assert.equal(ship.boardingState,'disabled');
      move(c,wing,'gorash',{position:[ship.x,ship.y,ship.z]});boardPirate(world,wing,{action:'plunder',targetId:ship.id},5000);wing.account.shipGeneration=(wing.account.shipGeneration??0)+1;advanceBoarding(world,undefined,9000);assert.equal(ship.boardingState,'disabled');assert.equal(wing.account.missionCargo,undefined);
      boardPirate(world,wing,{action:'plunder',targetId:ship.id},10000);advanceBoarding(world,undefined,14000);
      cargo=wing.account.missionCargo;assert.equal(cargo.id,'sorel-recovered-case');assert.equal(cargo.carrier,wing.legalId);assert.equal(run.carrier,wing.legalId);assert.equal(run.recoveryReceipts.length,1);
      assert.equal(ship.lootManifest,undefined);assert.deepEqual(credits(),before);assert.deepEqual(scores(),beforeHandoff);
      boardPirate(world,c.pilot,{action:'plunder',targetId:ship.id},15000);assert.equal(run.recoveryReceipts.length,1);
    },
    deliverSorelCase:run=>{
      assert.deepEqual(scores(),[beforeHandoff[0],beforeHandoff[1]+200]);
      move(c,c.pilot,'epsilon',{portId:'station'});advanceMissionSystem(c.region,.05,missionDefinitions);assert.equal(run.node,'deliverSorelCase');
      assert.deepEqual(scores(),[beforeHandoff[0],beforeHandoff[1]+200]);
      assert.deepEqual(credits(),before);
      move(c,wing,'epsilon',{portId:'station'});
    }
  });
  assert.equal(result.run.stage,'success');assert.ok(result.visited.includes('sorelRecoveryDebrief'));assert.equal(wing.account.missionCargo,undefined);assert.equal(cargo.quantity,1);
  assert.deepEqual(scores(),[beforeHandoff[0],beforeHandoff[1]+400]);
  for(let i=0;i<2;i++)collectSharedRewards(c.region,run,wing);
  assert.deepEqual(credits(),before.map(amount=>amount+1100));
  assert.equal(wing.account.sharedMissionReceipts.filter(receipt=>receipt.runId===run.id).length,1);
});

test('3.3 destruction before handoff or loss of the recovered case leads to the loss report',()=>{
  for(const mode of ['destroyed','carrier-lost']){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'});assert.ok(accept(c,'ch3-shadow-dancing'));
    const result=play(c,{choose:'deliver'},{
      coverSorel:run=>{const ship=findMissionEntities(c.region,run,'sorel-courier')[0];ship.hull=1;ship.disabled=true;ship.boardingState='disabled';},
      recoverSorelCase:run=>{
        const ship=findMissionEntities(c.region,run,'sorel-courier')[0],world=c.region.get('gorash');
        if(mode==='destroyed'){ship.hull=0;ship.destroyed=true;ship.boardingState='scuttled';return;}
        move(c,c.pilot,'gorash',{position:[ship.x,ship.y,ship.z]});boardPirate(world,c.pilot,{action:'plunder',targetId:ship.id},0);advanceBoarding(world,undefined,4000);
      },
      deliverSorelCase:()=>{c.pilot.account.shipGeneration=(c.pilot.account.shipGeneration??0)+1;}
    });
    assert.equal(result.run.stage,'failure');assert.ok(result.visited.includes('sorelLostDebrief'));assert.ok(!result.visited.includes('sorelRecoveryDebrief'));
  }
});

test('3.3 expired escort does not turn the cooperative courier into a prize',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'});assert.ok(accept(c,'ch3-shadow-dancing'));
  const result=play(c,{choose:'deliver'},{coverSorel:run=>{
    const ship=findMissionEntities(c.region,run,'sorel-courier')[0],world=c.region.get('gorash');
    run.elapsed=360;advanceMissionSystem(c.region,.05,missionDefinitions);assert.equal(run.node,'sorelLost');
    Object.assign(ship,{hull:1,disabled:true,boardingState:'disabled'});move(c,c.pilot,'gorash',{position:[ship.x,ship.y,ship.z]});
    boardPirate(world,c.pilot,{action:'plunder',targetId:ship.id},0);assert.equal(ship.boardingState,'disabled');assert.equal(ship.lootManifest,undefined);
  }});
  assert.equal(result.run.stage,'failure');
});

test('3.3 Resolute takes the opening attack before the battlecrab switches to Last Light in either branch',()=>{
  for(const [choice,node,hail] of [['deliver','coverSorel',null],['turn','coverCivilians','target-last-light']]){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'});assert.ok(accept(c,'ch3-shadow-dancing'));
    play(c,{choose:choice},{[node]:run=>{
      const shadow=findMissionEntities(c.region,run,'screen-shadow')[0],resolute=findMissionEntities(c.region,run,'evac-screen')[0];
      assert.equal(shadow.missionAttackGroup,'evac-screen');resolute.armor-=1;
      advanceMissionSystem(c.region,.05,missionDefinitions);advanceMissionSystem(c.region,.05,missionDefinitions);
      assert.equal(shadow.missionAttackGroup,'last-light');assert.equal(missionHailsFor(c.region,c.pilot).some(h=>h.id.includes('target-last-light')),!!hail);
      achieve(c,run,run.definitionSnapshot.nodes[node].objective);
    }});
  }
});

test('3.3 both ships and both threat sets exist in either branch, and the uncovered ship flies on its own and is remembered if lost',()=>{
  for(const [choice,node,covered,uncovered,flagKey] of [['deliver','coverSorel','sorel-courier','last-light','ch3.lastLightLost'],['turn','coverCivilians','last-light','sorel-courier','ch3.blackGlassLost']]){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'});assert.ok(accept(c,'ch3-shadow-dancing'));
    play(c,{choose:choice},{[node]:run=>{
      for(const group of ['sorel-courier','sorel-interceptors','last-light','civilian-screen','screen-shadow','evac-screen'])assert.ok(findMissionEntities(c.region,run,group).length,group+' spawns in '+node);
      const interceptors=findMissionEntities(c.region,run,'sorel-interceptors');
      assert.equal(interceptors.length,2);
      const route=run.groups['sorel-courier'].config.route;
      assert.equal(!!route.independent,covered==='last-light');assert.equal(!!route.departs,covered==='last-light');
      // The uncovered ship moves with the pilot far away.
      const ship=findMissionEntities(c.region,run,uncovered)[0],begin=[ship.x,ship.z];
      move(c,c.pilot,'gorash',{position:[ship.x+9000,0,ship.z+9000]});
      for(let i=0;i<30;i++)advanceMissionSystem(c.region,.1,missionDefinitions);
      assert.ok(Math.hypot(ship.x-begin[0],ship.z-begin[1])>20,uncovered+' flies its route unescorted');
      ship.hull=0;ship.destroyed=true;advanceMissionSystem(c.region,.1,missionDefinitions);advanceMissionSystem(c.region,.1,missionDefinitions);
      assert.equal(c.state.flags[flagKey],true,'the loss is recorded');
      achieve(c,run,run.definitionSnapshot.nodes[node].objective);
    }});
  }
});

test('3.3 covering Sorel, an unharmed Last Light runs the gate alone and leaves it without being counted lost',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'});assert.ok(accept(c,'ch3-shadow-dancing'));
  play(c,{choose:'deliver'},{coverSorel:run=>{
    const ship=findMissionEntities(c.region,run,'last-light')[0],route=run.groups['last-light'].config.route;
    assert.ok(route.independent&&route.gateDeparture&&!route.departs,'uncovered Last Light departs on its own');
    move(c,c.pilot,'gorash',{position:[ship.x-9000,0,ship.z+9000]});
    for(let i=0;i<1200&&findMissionEntities(c.region,run,'last-light').length;i++)advanceMissionSystem(c.region,.5,missionDefinitions);
    assert.equal(findMissionEntities(c.region,run,'last-light').length,0,'Last Light leaves at the gate');
    assert.equal(run.groups['last-light'].outcomes[ship.id].exit.kind,'gate');
    assert.notEqual(c.state.flags['ch3.lastLightLost'],true,'a ferry that left the system is not recorded as lost');
    achieve(c,run,run.definitionSnapshot.nodes.coverSorel.objective);
  }});
});

test('3.3 either Shadow escort can fail without claiming that it escaped',()=>{
  for(const [choice,node,group,ending] of [['deliver','coverSorel','sorel-courier','sorelLost'],['turn','coverCivilians','last-light','civiliansLost']]){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'});
    assert.ok(accept(c,'ch3-shadow-dancing'));
    const {run,visited}=play(c,{choose:choice},{[node]:run=>{for(const ship of findMissionEntities(c.region,run,group)){ship.hull=0;ship.destroyed=true;}}});
    assert.equal(run.stage,'failure');assert.ok(visited.includes(ending));assert.equal(c.state.year,2261);
  }
});

test('3.3 two pilots share the civilian decision and fly cover for Last Light',()=>{
  const c=world({resolved:[...chapters12,'ch3-severed-dreams','ch3-ship-of-tears'],compact:'shadow'}),home=c.region.get('epsilon');
  addPilot(home,'p1','Pilot 1');const wing=home.pilots.get('p1');wing.legalId='seat-1';Object.assign(wing,{docked:true,portId:'station'});c.region.missionOnline.add(wing.legalId);
  assert.ok(accept(c,'ch3-shadow-dancing'));const run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions));
  let fired=false;
  const result=play(c,{choose:'turn'},{sorel:()=>{move(c,c.pilot,'gorash',{portId:'gorash-port'});move(c,wing,'gorash',{portId:'gorash-port'});},coverCivilians:()=>{
    const ward=findMissionEntities(c.region,run,'last-light')[0];
    move(c,c.pilot,'gorash',{position:[ward.x-80,ward.y,ward.z-100]});move(c,wing,'gorash',{position:[ward.x+80,ward.y,ward.z-100]});
    const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot,wing]),bots=[createBot({tracking:false}),createBot({tracking:false})];
    for(let i=0;i<30*240&&run.node==='coverCivilians';i++){
      const enemies=findMissionEntities(c.region,run,'screen-shadow').filter(s=>!s.destroyed&&!s.disabled&&s.hull>0);
      const commands=[c.pilot,wing].map((pilot,j)=>{
        if(enemies.length){const command=bots[j].step(pilot,{hostiles:enemies,dt:1/30});fired ||= !!command.fire;return [pilot,command];}
        const aim=steerToward(pilot,ward),distance=Math.hypot(pilot.x-ward.x,pilot.y-ward.y,pilot.z-ward.z);
        return [pilot,{turn:aim.turn,look:aim.look,thrust:distance>350&&aim.angle<.5?.6:0,brake:distance<250||aim.angle>1}];
      });
      driver.step(commands);
    }
    assert.notEqual(run.node,'coverCivilians','real flight resolved the escort from its first approach');
  }});
  assert.ok(fired,'at least one pilot fired at the battlecrab');assert.equal(result.run.stage,'success');
  assert.equal(c.state.flags['ch3.patronRoute'],'turned');assert.ok(result.visited.includes('civiliansEscaped'));
  assert.equal(run.rewardV2.frozen.claims[wing.legalId].credits,700,'wing shares the civilian result');
});

test('3.1 losing the scan target closes the optional job and the defense keeps running',()=>{
  const c=world({resolved:chapters12});assert.ok(accept(c,'ch3-severed-dreams'));
  const result=play(c,{cutter:'destroy'},{secede:run=>{
    const [ship]=findMissionEntities(c.region,run,'prize');
    ship.hull=0;ship.destroyed=true;
    advanceMissionSystem(c.region,.05,missionDefinitions);
    assert.equal(run.node,'secede');
    assert.equal(run.optionalProgress?.status,'failed');
    satisfyDefense(c.region,c.pilot,run,run.definitionSnapshot.nodes.secede.objective);
  }});
  assert.equal(result.run.stage,'success');
  assert.equal(c.state.flags['ch3.lane'],'held','no scan, no salvage');
});

test('3.1 prize: ramming the drifting Starfury does not break it, so the scan can still finish',()=>{
  const c=world({resolved:chapters12});assert.ok(accept(c,'ch3-severed-dreams'));
  const result=play(c,{cutter:'destroy'},{secede:run=>{
    const ship=findMissionEntities(c.region,run,'prize')[0],hull=ship.hull;
    move(c,c.pilot,'epsilon',{position:[ship.x,ship.y,ship.z+60]});
    const world=c.region.get('epsilon');
    let bumped=0;for(let i=0;i<30;i++){Object.assign(c.pilot,{x:ship.x,y:ship.y,z:ship.z+20,vx:0,vy:0,vz:-200,speed:200,hull:c.pilot.maxHull,armor:c.pilot.maxArmor,shield:c.pilot.maxShield});tickRegion(c.region,1/30);bumped+=c.pilot.lastCollision?.damage>0?1:0;}
    assert.ok(bumped>0,'the pilot really hit the hulk');
    assert.ok(!ship.destroyed&&ship.hull>0,'the derelict survives the contact');assert.ok(world.traffic.includes(ship));assert.equal(ship.hull,hull);
    scanDefenseWreck(c,run);
    satisfyDefense(c.region,c.pilot,run,run.definitionSnapshot.nodes.secede.objective);
  }});
  assert.equal(result.run.stage,'success');
});

test('3.2 two more hired ships come from the pickup while the team is crossing, at a set distance from the courier wherever she stopped',()=>{
  for(const along of [500,9000]){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams']});assert.ok(accept(c,'ch3-ship-of-tears'));const run=c.state.runs.at(-1);
    assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
    arriveForIntercept(c);const [ship]=findMissionEntities(c.region,run,'ledger-nine');ship.x+=along;
    Object.assign(ship,{disabled:true,hull:Math.max(1,ship.maxHull*.08),shield:0});
    for(let i=0;i<20&&!run.groups['hired-late'];i++)advanceMissionSystem(c.region,1,missionDefinitions);
    const late=findMissionEntities(c.region,run,'hired-late');assert.ok(late.length>=2,run.node+' '+run.elapsed+' '+JSON.stringify(run.eventTimes));
    for(const other of late){const gap=Math.hypot(other.x-ship.x,other.y-ship.y,other.z-ship.z);assert.ok(gap>3500&&gap<5200,'they start '+Math.round(gap)+' m away');}
  }
});

test('3.2 the Narn wing does not ask for a transponder recording that is already made, and a lost courier gets an answer on the radio',()=>{
  for(const recorded of [true,false]){
    const c=world({resolved:[...chapters12,'ch3-severed-dreams']});assert.ok(accept(c,'ch3-ship-of-tears'));const run=c.state.runs.at(-1);
    assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
    arriveForIntercept(c);const [ship]=findMissionEntities(c.region,run,'ledger-nine');move(c,c.pilot,'riftwatch',{position:[ship.x+500,ship.y,ship.z]});
    if(!recorded)move(c,c.pilot,'riftwatch',{position:[ship.x+3000,ship.y,ship.z]});
    if(recorded){assert.ok(missionOrder(c.region,c.pilot,{action:'interact',runId:run.id,runRevision:run.revision,objectiveId:'optional'},missionDefinitions));for(let i=0;i<3;i++)advanceMissionSystem(c.region,2,missionDefinitions);assert.equal(run.optionalProgress.status,'complete');}
    Object.assign(ship,{disabled:true,hull:Math.max(1,ship.maxHull*.08),shield:0});for(let i=0;i<7;i++)advanceMissionSystem(c.region,1,missionDefinitions);
    const said=missionHailsFor(c.region,c.pilot).filter(hail=>hail.id.includes(':event:ledger-disabled'));
    assert.equal(said.length,1);assert.equal(/transponder/.test(said[0].text),!recorded);
    Object.assign(ship,{hull:0,destroyed:true});advanceMissionSystem(c.region,.05,missionDefinitions);advanceMissionSystem(c.region,.05,missionDefinitions);
    assert.equal(run.node,'wreckHome');assert.ok(missionHailsFor(c.region,c.pilot).some(hail=>/no manifest/.test(hail.text)));
  }
});
