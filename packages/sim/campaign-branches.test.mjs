// Campaign branches (mission design plan 9a). One pilot plays every definition that declares `chapter`, in chapter order with its side
// stories, through the real entry points (missionSystemView offers and leads, missionOrder, advanceMissionSystem, shared-reward
// settlement), across seeds, in four profiles:
//  - order: every fork takes its ◇ option;   - ambition: every fork takes its ◆ option;
//  - mixed: a seeded pick at every fork, then the leader's broker (both on a tie) declined with "Not yet";
//  - fail: every mission is failed at its first objective that can fail, and the run still goes on.
// No soft-lock: while a chapter definition is unplayed there is always an eligible chapter offer or a lead; every choice node has an
// enabled option; every objective node, once met (or failed), moves on. Pull is settled per the plan (success +2 to the chosen side,
// failure +1 to each side). Pilot movement and combat are teleported and staged, as in mission-autoplay; the point is the campaign
// graph, not flight. Covers only the chapters that exist so far, and grows as chapters land.
import {caseUses} from './venue-word-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {sceneOf,offerOf} from './mission-offers.mjs';
import {findMissionEntities,missionPilotKey,cargoPickupLocation,wardGateHop} from './mission-scenarios.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {addPilot,setInput} from './flight.mjs';
import {landWard,place,newRegion,satisfyDefense,holdAttention} from './mission-autoplay-support.mjs';
import {openEndPosition} from './cover-pilot.mjs';
import {rng} from './aim-assist-eval.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {hover} from './fleet-battle-fixture.mjs';

const SEEDS=10;
// The catalog walked. The self-check at the end swaps in a broken copy to prove the soft-lock check fires, then restores it.
let definitions,chapterDefinitions,byId;
// The compact scenes are not chapter work to finish: they are played after chapter 2 closes, by the broker the pull brought.
// Retired stories are never offered (ch4 plan item 7), so they are not work to finish. Nor is a flight apart from the campaign (`apart`): it starts from the Journal.
function useCatalog(catalog){definitions=catalog;chapterDefinitions=catalog.filter(definition=>definition.chapter!==undefined&&definition.kind!=='compact'&&!definition.retired&&!definition.apart);byId=new Map(catalog.map(definition=>[definition.id,definition]));}
useCatalog(missionDefinitions);
const profiles=['order','ambition','mixed','fail'];
const FAILURE_FLIES_ON=new Set(['ch5-fall','ch5-no-answer']);

// `path` names the leaf as the client does ('0', or '0.<i>' inside `all`); a scan inside a compound objective is started with that id.
function satisfy(region,pilot,run,item,path='0'){
  switch(item.type){
    case 'all':item.objectives.forEach((child,i)=>satisfy(region,pilot,run,child,path+'.'+i));return;
    case 'any':satisfy(region,pilot,run,item.objectives[0],leafObjectives(item.objectives[0]).length>1?path+'.0':path);return;
    case 'travel':place(region,pilot,item.systemId,{position:item.position});return;
    case 'defend':satisfyDefense(region,pilot,run,item);return;
    case 'dock':case 'deliver':case 'smuggle':{
      // An open end that waits for ships to reach a point (`until` an event on their range): nothing flies here, so set them at the finish.
      const waits=item.position&&item.until?.eventFired&&run.definitionSnapshot.nodes[run.node].events?.find(event=>event.id===item.until.eventFired)?.trigger.group;
      if(waits){for(const ship of findMissionEntities(region,run,waits))Object.assign(ship,{x:item.position[0],y:item.position[1],z:item.position[2]});advanceMissionSystem(region,.05,definitions);}
      place(region,pilot,item.systemId,item.portId?{portId:item.portId}:{position:openEndPosition(region,run,item,pilot)});
      // An open end that waits for a timed line: nothing flies here, so its flight clock is set, and the pilot leaves the cover for the finish once the line is said.
      if(item.until?.eventFired&&!waits){const node=run.node,after=run.definitionSnapshot.nodes[node].events.find(event=>event.id===item.until.eventFired).after;run.flightElapsed=Math.max(run.flightElapsed??0,after);advanceUntil(region,run,120,()=>run.node!==node||run.stage!=='active',()=>{place(region,pilot,item.systemId,{position:openEndPosition(region,run,item,pilot)});});}
      return;}
    case 'supply':(pilot.account.commodityCargo??={})[item.commodityId]=item.quantity;if(item.commodityId==='ore')pilot.account.ore=item.quantity;place(region,pilot,item.systemId,{portId:item.portId});return;
    case 'escort':{const ships=findMissionEntities(region,run,item.group);place(region,pilot,item.systemId,{position:item.destination});for(const ship of ships){landWard(ship,item.destination);if(ship.missionRoute?.gateDeparture||wardGateHop(run.definitionSnapshot,run.node,item))ship.missionGateDone=true;}return;}// stage the completed crossing; flight is covered separately
    case 'destroy':for(const ship of findMissionEntities(region,run,item.group)){ship.hull=0;ship.destroyed=true;}return;
    case 'disable':case 'down':for(const ship of findMissionEntities(region,run,item.group)){ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;}return;
    case 'board':for(const ship of findMissionEntities(region,run,item.group)){ship.disabled=true;ship.plundered=true;}return;
    case 'wait':{
      const node=run.node,{timeout,lure}=run.definitionSnapshot.nodes[node];
      if(!item.position&&!item.until){run.elapsed=Math.max(run.elapsed,item.seconds);return;}
      if(item.position)place(region,pilot,item.systemId,{position:item.position});
      // A wait that ends on an event lasts as long as its step may; with a `lure` the pilot keeps the hunters' attention meanwhile.
      advanceUntil(region,run,(item.until?timeout??Math.max(item.seconds,240):item.seconds)+1,()=>run.node!==node||run.stage!=='active',()=>{if(lure)holdAttention(region,pilot,run,lure);});
      return;
    }
    case 'scan':{const ship=findMissionEntities(region,run,item.group)[0],at=item.position??[ship.x,ship.y,ship.z];place(region,pilot,item.systemId,{position:at});
      if(path==='0'){missionOrder(region,pilot,{action:'interact',runId:run.id,runRevision:run.revision},definitions);run.scanElapsed=item.duration;return;}
      assert.ok(missionOrder(region,pilot,{action:'interact',objectiveId:path,runId:run.id,runRevision:run.revision},definitions),region.missionGraph.notice);run.scans[path].elapsed=item.duration;return;}
    default:throw Error('campaign walk does not know objective '+item.type);
  }
}

// Keep authored timed spawns, holds and departures on the simulation clock.
// These steps still stage pilot movement and gunfire, like the rest of the sweep.
function advanceUntil(region,run,seconds,ready,beforeTick=()=>{}){
  const node=run.node;
  for(let i=0;i<seconds*2&&run.stage==='active'&&run.node===node&&!ready();i++){
    beforeTick();
    advanceMissionSystem(region,.5,definitions);
  }
  assert.ok(ready(),run.definitionId+'/'+node+' did not reach its staged encounter condition');
}
function authoredEncounter(region,pilot,run,node){
  const nodeId=run.node;
  const finish=()=>run.stage!=='active'||run.node!==nodeId;
  const fired=id=>run.receipts.includes(run.id+':'+nodeId+':event:'+id);
  switch(run.definitionId+'/'+nodeId){
    case 'ch4-apotheosis/run': {
      // Nobody tows Night Scale here: she is left behind and the mission goes on.
      advanceUntil(region,run,node.timeout+5,finish);
      for(const id of ['debris','left-behind'])assert.ok(fired(id),'Ventari missed '+id);
      assert.equal(run.node,node.onSuccess);
      return true;
    }
    case 'ch4-into-the-fire/convergence': {
      advanceUntil(region,run,32,finish);
      assert.ok(fired('detonate')||fired('fallback'),'Sheridan gives the order');
      assert.equal(run.node,'screen');
      return true;
    }
    case 'ch4-into-the-fire/challenge': {
      // The step ends when the ancients have gone. Allow time for the last ships to leave.
      advanceUntil(region,run,node.events.find(event=>event.id==='ancients-leave').after+20,finish);
      for(const id of ['killer-strike','death-cloud','second-missile','sheridan-pivot','lorien','ancients-leave'])
        assert.ok(fired(id),'Coriana missed '+id);
      assert.equal(run.node,region.missionGraph.flags['ch4.screenOutcome']==='held'?'quiet':'relieved');
      return true;
    }
    case 'side-proxima/blockade': {
      const item=node.objective;
      place(region,pilot,item.systemId,{position:item.position});
      advanceUntil(region,run,30,()=>findMissionEntities(region,run,item.group).length>0&&!run.groups[item.group].pendingLaunch?.length);
      satisfyDefense(region,pilot,run,{...item,seconds:0});
      advanceUntil(region,run,item.seconds+15,finish);
      for(const id of ['pollux-launch','pollux-impact'])assert.ok(fired(id),'Proxima missed '+id);
      assert.equal(run.node,node.onSuccess);
      return true;
    }
    case 'side-proxima/recall': {
      advanceUntil(region,run,node.objective.seconds+5,finish);
      assert.ok(fired('heracles-recalls'),'Heracles surrenders');
      return true;
    }
    case 'side-proxima/rescue': {
      const items=leafObjectives(node.objective);
      for(const item of items.filter(item=>item.type==='down'))satisfy(region,pilot,run,item);
      const escort=items.find(item=>item.type==='escort'),[cutter]=findMissionEntities(region,run,escort.group);
      assert.ok(cutter,'Mercy Bell launched');
      advanceUntil(region,run,90,finish,()=>place(region,pilot,escort.systemId,{position:[cutter.x+200,cutter.y,cutter.z]}));
      for(const id of ['alpha-pickup','earthforce-pickup'])assert.ok(fired(id),'Proxima missed '+id);
      assert.equal(run.node,node.onSuccess);
      return true;
    }
    case 'ch4-darkness-light/line': {
      const group=node.designation.groups[0],systemId=run.groups[group].systemId;
      const [target]=findMissionEntities(region,run,group);
      place(region,pilot,systemId,{position:[target.x,target.y,target.z]});
      advanceUntil(region,run,30,()=>fired('marked'),()=>{
        hover(pilot,target);
        assert.ok(setInput(region.get(systemId),pilot.id,{seq:pilot.seq+1,pdTarget:'traffic:'+target.id}));
      });
      satisfy(region,pilot,run,node.objective);
      return true;
    }
    case 'ch4-darkness-light/withdraw':
      satisfy(region,pilot,run,node.objective);
      advanceUntil(region,run,10,finish);
      assert.ok(fired('jump-clear'),'Marcus opened the fleet’s jump points');
      assert.equal(run.node,node.onSuccess);
      return true;
    case 'ch4-darkness-light/corps':
      advanceUntil(region,run,120,finish);
      assert.ok(fired('handoff'),'Ninth Hour took the pod after clearing the gate');
      assert.equal(run.node,node.onSuccess);
      return true;
    case 'ch4-endgame/grid': {
      advanceUntil(region,run,30,()=>fired('scorched-earth'));
      // Stage the player and wing kills, leaving the last North American platform to the actual Apollo sequence.
      for(const group of ['grid','grid-west','grid-east'])satisfy(region,pilot,run,{type:'down',group});
      advanceUntil(region,run,5,finish);
      assert.equal(run.node,node.onSuccess);
      return true;
    }
    case 'ch4-endgame/closing': {
      advanceUntil(region,run,50,finish);
      for(const id of ['ramming','apollo-arrives','apollo-shot','grid-dark'])assert.ok(fired(id),'Endgame missed '+id);
      assert.equal(run.node,node.onSuccess);
      return true;
    }
    default:return false;
  }
}

// Fails the node's objective in the way a player could: a ward lost, the cargo lost, the clock run out.
function fail(region,pilot,run,node){
  for(const item of leafObjectives(node.objective)){
    if(['escort','disable','board'].includes(item.type))for(const ship of findMissionEntities(region,run,item.group)){ship.hull=0;ship.destroyed=true;}
    if(['deliver','smuggle'].includes(item.type))delete pilot.account.missionCargo;
  }
  // A step lost through an authored event (`failWhen`): the ships that event watches are shot down to its threshold.
  const lost=node.events?.find(event=>event.id===node.failWhen?.eventFired)?.trigger;
  if(lost?.kind==='hull')for(const ship of findMissionEntities(region,run,lost.group))Object.assign(ship,{shield:0,hull:ship.maxHull*lost.fraction*.5});
  // A step lost by hitting a ship (`failWhen` `groupDamaged`): it takes one hit, which a ship without shields takes on its hull.
  if(node.failWhen?.groupDamaged)for(const ship of findMissionEntities(region,run,node.failWhen.groupDamaged)){ship.shield*=.5;ship.hull*=.95;}
  // A step lost when a ship is shot to pieces (`failWhen` `groupDestroyed`).
  for(const group of [node.failWhen?.groupDestroyed??[]].flat())for(const ship of findMissionEntities(region,run,group)){ship.hull=0;ship.destroyed=true;}
  // A step lost by a clock of its own ships (a craft at its post, a ship at the gate) or by a count: ships do not fly in this test, so it is staged.
  const {eventFired,counter}=node.failWhen??{};
  if(eventFired&&lost?.kind!=='hull')(run.eventTimes??={})[run.node+':'+eventFired]=run.elapsed;
  // A step lost with the cargo the pilot carries (`cargoLost`): his ship went down with it.
  if(node.failWhen?.cargoLost)delete pilot.account.missionCargo;
  if(counter){advanceMissionSystem(region,.05,definitions);run.counters[counter.id].value=counter.atLeast;}
  // A step lost when nobody stood in front of the guns: its meter has run out.
  const breaks=row=>row?.standoff==='broken'||[...row?.all??[],...row?.any??[]].some(breaks);
  if(breaks(node.failWhen)){advanceMissionSystem(region,.05,definitions);run.standoff.meter=100;}
  if(node.timeout){run.elapsed=node.timeout;run.clockStart??=0;}// also a clock that waits for lift-off, which this pilot never makes
}
const canFail=node=>!!node.onFailure;

function play(region,pilot,definition,profile,random,log){
  const graph=()=>region.missionGraph,run=()=>graph().runs.at(-1);
  const offer=offerOf(definition);
  place(region,pilot,offer.systemId,{portId:offer.portId});
  const row=missionSystemView(region,pilot,definitions).offers.find(entry=>entry.id===definition.id);
  assert.ok(row?.here&&row.eligible&&row.resident,definition.id+' is offered by a resident at its venue ('+JSON.stringify(row&&{here:row.here,eligible:row.eligible,reason:row.blockedReason})+')');
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph().worldRevision},definitions),graph().notice);
  const before={...pilot.account.pull};let failed=false;
  for(let step=0;step<400&&run().stage==='active';step++){
    const id=run().node,node=run().definitionSnapshot.nodes[id];
    if(node.objective.type==='choice'){
      const scene=sceneOf(run().definitionSnapshot,id);
      if(scene.kind==='landing')place(region,pilot,scene.systemId,{portId:scene.portId});
      else{const pickup=cargoPickupLocation(run());if(pickup&&[...(node.choices??[])].some(c=>[...(c.effects??[]),...(run().definitionSnapshot.nodes[c.next]?.enter??[])].some(e=>e.type==='cargo'&&!e.register)))place(region,pilot,pickup.systemId,{portId:pickup.portId});}
      if(node.departureChoice)assert.ok(missionOrder(region,pilot,{action:'requestDeparture',runId:run().id,runRevision:run().revision},definitions),graph().notice);
      const options=missionSystemView(region,pilot,definitions).active.actions.filter(item=>item.action==='choose'&&item.enabled);
      assert.ok(options.length,definition.id+'/'+id+' has no enabled option (soft-lock)');
      const pick=profile==='order'?options.find(o=>o.pull==='order'):profile==='ambition'?options.find(o=>o.pull==='ambition'):null;
      const option=pick??options[Math.floor(random()*options.length)];
      assert.ok(missionOrder(region,pilot,{action:'choose',runId:run().id,runRevision:run().revision,choiceId:option.choiceId},definitions),graph().notice);
      log.push(definition.id+'/'+id+'>'+option.choiceId);continue;
    }
    // Arrive before staging outcomes so the encounter has spawned its ships.
    if(node.enterOnArrival&&run().clockStart===undefined&&node.objective.type!=='dock'){
      const gate=region.get(node.enterOnArrival).gate;
      place(region,pilot,node.enterOnArrival,{position:[gate.x,gate.y,gate.z]});
      advanceMissionSystem(region,.05,definitions);
    }
    // Every objective that can fail is failed (a failed side objective such as 2.3's tender may still lead on to the main one).
    if(profile==='fail'&&canFail(node)){failed=true;fail(region,pilot,run(),node);}
    else if(!authoredEncounter(region,pilot,run(),node))satisfy(region,pilot,run(),node.objective);
    const was=id+':'+run().revision;
    // A step that also ends by itself, on an event of its own clock, is given that time.
    const ownEnd=/"eventFired"/.test(JSON.stringify(node.objective))?Math.max(0,...(node.events??[]).filter(event=>event.trigger.kind==='elapsed').map(event=>event.after)):0;
    for(let tick=0;tick<4+(failed?0:ownEnd*2+4)&&run().stage==='active'&&run().node===id;tick++){
      advanceMissionSystem(region,.5,definitions);
      // Setting the clock forward brings on the ships that join later in the step: they go down like the first.
      if(!failed&&run().node===id&&node.objective.type==='all')for(const item of node.objective.objectives)if(item.type==='down'||item.type==='destroy')satisfy(region,pilot,run(),item);
    }
    assert.ok(run().stage!=='active'||run().node!==id||was!==id+':'+run().revision,definition.id+'/'+id+' did not move on once its objective was '+(failed?'failed':'met')+' (soft-lock)');
    assert.notEqual(run().node===id&&run().stage==='active',true,definition.id+'/'+id+' has no reachable exit');
  }
  assert.notEqual(run().stage,'active',definition.id+' never ended');
  // Settlement: go to the claim's finish berth and collect, as a player does.
  const claim=run().rewardV2?.frozen?.claims?.[missionPilotKey(pilot)];
  if(claim?.finish?.kind==='dock')place(region,pilot,claim.finish.systemId,{portId:claim.finish.portId});
  collectSharedRewards(region,run(),pilot);
  const forks=(run().pullChoices??[]).length,gained=pilot.account.pull.order+pilot.account.pull.ambition-before.order-before.ambition;
  assert.equal(gained,2*forks,definition.id+': every fork settles 2 pull (success +2 to its side, failure +1 to each)');
  if(run().stage==='success'&&profile==='order')assert.equal(pilot.account.pull.ambition,before.ambition,definition.id+': an all-◇ success adds no ◆');
  if(run().stage==='success'&&profile==='ambition')assert.equal(pilot.account.pull.order,before.order,definition.id+': an all-◆ success adds no ◇');
  // A failure was injected only if the path taken had an objective that can fail (a fork may lead round every failable node).
  return {stage:run().stage,injected:failed};
}

// Which broker approaches this pilot in its social area: an eligible offer, by a resident, with approach 'broker'.
function compactOffers(region,pilot){
  const out={};
  for(const side of ['vorlon','shadow']){
    const definition=byId.get('compact-'+side),offer=offerOf(definition);
    place(region,pilot,offer.systemId,{portId:offer.portId});
    const row=missionSystemView(region,pilot,definitions).offers.find(entry=>entry.id===definition.id);
    out[side]=!!(row?.eligible&&row.here&&row.resident&&row.approach==='broker');
  }
  return out;
}
function playCompact(region,pilot,id,choiceId){
  const offer=offerOf(byId.get(id)),graph=region.missionGraph;place(region,pilot,offer.systemId,{portId:offer.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:graph.worldRevision},definitions),graph.notice);
  const run=graph.runs.at(-1);
  assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},definitions),graph.notice);
  collectSharedRewards(region,run,pilot);
  return run.stage;
}
// The compact scenes (plan 3.2), played the moment chapter 2 closes and before chapter 3: all ◇ brings Kosh and signs, all ◆ brings
// Morden and signs; a mixed or failed run brings the leader's broker (both on a tie) and says "Not yet", so 3.3 takes the unaligned route.
function brokerStep(region,pilot,profile,seed){
  const brokers=compactOffers(region,pilot),{order,ambition}=pilot.account.pull;
  const comes=(own,other)=>own>=12||own>0&&own>=other;
  const expected={order:{vorlon:true,shadow:false},ambition:{vorlon:false,shadow:true}}[profile]??{vorlon:comes(order,ambition),shadow:comes(ambition,order)};
  if(profile==='mixed'||profile==='fail')assert.ok(expected.vorlon||expected.shadow,'someone always comes from 2260');
  assert.deepEqual(brokers,expected,profile+' seed '+seed+' brokers (pull '+order+'/'+ambition+')');
  if(profile==='order'||profile==='ambition'){
    const side=profile==='order'?'vorlon':'shadow';
    assert.equal(playCompact(region,pilot,'compact-'+side,'sign'),'success');
    assert.equal(pilot.account.patrons.compact,side,profile+' seed '+seed+' signs the '+side+' compact');
    assert.deepEqual(pilot.account.missionResult.permits,[side],'the reward screen shows the permit');
    assert.deepEqual(compactOffers(region,pilot),{vorlon:false,shadow:false},'one compact at a time');
  }else{
    for(const side of ['vorlon','shadow'])if(expected[side])assert.equal(playCompact(region,pilot,'compact-'+side,'notYet'),'success');
    assert.equal(pilot.account.patrons?.compact,undefined);
    assert.deepEqual(compactOffers(region,pilot),expected,'Not yet keeps the offer open');
  }
}
// A side arc that names `canon.ancientsDeparted` in its gate closes for good once the ancients leave (ch4 plan item 5): leaving it unplayed is the design, not a soft-lock.
// So is a mission offered only until a later one is resolved (`when:{not:{resolved}}`), as long as no mission needs it.
function closedUnplayed(definition,graph){
  const when=definition.requirements?.when,until=(when?.all??[when]).map(row=>row?.not?.resolved).find(Boolean);
  if(caseUses(when).length)return true;// a gossip case opens it: a pilot who never solves the case is never offered it
  if(until&&graph.resolved.includes(until)&&!definitions.some(other=>JSON.stringify(other.requirements??{}).includes('"'+definition.id+'"')))return true;
  return definition.kind==='arc'&&JSON.stringify(definition.requirements?.when??{}).includes('canon.ancientsDeparted')&&graph.flags['canon.ancientsDeparted']===true;
}
function campaign(profile,seed){
  const random=rng(seed*104729+profile.length),region=newRegion(),world=region.get('epsilon');
  addPilot(world,'captain','Captain');const pilot=world.pilots.get('captain');pilot.legalId='seat:captain';pilot.account.credits=5000;
  Object.assign(pilot,{docked:true,portId:'station'});
  advanceMissionSystem(region,0,definitions);
  const graph=()=>region.missionGraph,log=[],outcomes={};let brokered=false;
  // Every other pilot is one who solves the gossip cases, and flies the missions they open too.
  if(seed%2===0)pilot.account.word={held:{},cases:Object.fromEntries(definitions.flatMap(row=>caseUses(row.requirements?.when)).map(({id})=>[id,{tries:0,hints:[],solved:'right',at:2258}]))};
  for(let round=0;round<chapterDefinitions.length+2;round++){
    if(!brokered&&graph().resolved.includes('ch2-twilight')){brokerStep(region,pilot,profile,seed);brokered=true;}
    const view=missionSystemView(region,pilot,definitions);
    const open=chapterDefinitions.filter(definition=>!graph().resolved.includes(definition.id)&&!closedUnplayed(definition,graph()));
    if(!open.length)break;
    const offered=view.offers.filter(row=>row.eligible&&byId.get(row.id)?.chapter!==undefined&&byId.get(row.id).kind!=='compact'&&!graph().resolved.includes(row.id));
    // Soft-lock check: something unplayed is always reachable through an offer or a lead.
    assert.ok(offered.length||view.leads.length,profile+' seed '+seed+': '+open.map(d=>d.id).join(', ')+' unplayed with no offer and no lead');
    // Story first (the lowest chapter's campaign mission), side stories in a seeded order.
    const lowest=Math.min(...offered.map(row=>byId.get(row.id).chapter));
    const story=offered.filter(row=>byId.get(row.id).kind==='campaign'&&byId.get(row.id).chapter===lowest);
    const side=offered.filter(row=>byId.get(row.id).kind!=='campaign');
    const pool=story.length&&(random()<.5||!side.length)?story:side.length?side:story;
    assert.ok(pool.length,profile+' seed '+seed+': no eligible chapter offer although '+open.map(d=>d.id).join(', ')+' are unplayed (leads: '+view.leads.map(l=>l.text).join(' / ')+')');
    const next=byId.get(pool[Math.floor(random()*pool.length)].id);
    outcomes[next.id]=play(region,pilot,next,profile,random,log);
  }
  return {region,pilot,graph,outcomes,log};
}

for(const profile of profiles)test('campaign branches: '+profile+' over '+SEEDS+' seeds reaches the end of every landed chapter with no soft-lock',t=>{
  const paths=new Set();
  for(let seed=1;seed<=SEEDS;seed++){
    const {graph,outcomes,pilot,region,log}=campaign(profile,seed);
    assert.deepEqual(chapterDefinitions.filter(d=>!graph().resolved.includes(d.id)&&!closedUnplayed(d,graph())).map(d=>d.id),[],profile+' seed '+seed+' left chapter missions unplayed');
    // 5.6 is the campaign finale: a broken line still flies the coda to the campaign's end (reduced fee), so it ends in success.
    for(const [id,{stage,injected}] of Object.entries(outcomes))assert.equal(stage,profile==='fail'&&injected&&!FAILURE_FLIES_ON.has(id)?'failure':'success',profile+' seed '+seed+' '+id);
    if(profile==='fail')assert.ok(Object.values(outcomes).filter(row=>row.stage==='failure').length>=6,profile+' seed '+seed+': most missions were failed');
    // The year turns at the end of chapters 1, 2, 3 and 5.1 on every path (chapters 4 and 5 are landed, so the whole campaign is
    // played: 2262 is the last year). Chapters 4 and 5 replaced the old Giants, Witness and Peace missions (2026-12-03).
    assert.equal(graph().year,2262,profile+' seed '+seed+' year');
    assert.ok(graph().resolved.includes('ch5-fall'),profile+' seed '+seed+': the last chapter is resolved');
    // Blue Sector access comes from 1.1 on every path, so What an elder owes was always reachable.
    assert.ok(pilot.account.consequences.access.epsilon.includes('blue'),profile+' seed '+seed+' Blue Sector');
    if(profile==='order')assert.equal(pilot.account.pull.ambition,0,'all ◇');
    if(profile==='ambition')assert.equal(pilot.account.pull.order,0,'all ◆');
    // 3.3 takes the route of the compact signed after chapter 2: Vorlon (Neris Quill), Shadow (Morden), or unaligned (Sheridan).
    const route={order:'quill',ambition:'morden'}[profile]??'sheridan';
    assert.ok(log.some(entry=>entry.startsWith('ch3-shadow-dancing/'+route+'>')),profile+' seed '+seed+' 3.3 route '+route);
    assert.equal(graph().flags['canon.shadowsRevealed'],true,'the Shadows are revealed on every path');
    paths.add(log.join(' '));
  }
  t.diagnostic(paths.size+' distinct choice paths over '+SEEDS+' seeds');
});

test('the soft-lock check fires: a mission that needs a zone nothing opens is stranded',()=>{
  const broken=structuredClone(missionDefinitions);
  broken.find(d=>d.id==='side-elder').requirements.access={stationId:'epsilon',zone:'command'};
  useCatalog(broken);
  try{assert.throws(()=>campaign('order',1),/side-elder/);}
  finally{useCatalog(missionDefinitions);}
});
