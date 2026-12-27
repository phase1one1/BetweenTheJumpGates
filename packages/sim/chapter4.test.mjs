// Chapter 4 (2261), through the real entry points and the real content (missionSystemView offers, missionOrder, advanceMissionSystem,
// the flight driver for the timed set piece and shared-reward settlement): every route and fork of 4.1-4.5 and The Long Night, their
// failure exits, and 4.1's planet-killer sequence in order (arrival, second looter wave, the strike and its canon flag, the vortex exit).
import test from 'node:test';
import {landWard,satisfyDefense} from './mission-autoplay-support.mjs';
import assert from 'node:assert/strict';
import {bulletinsHeld} from './story-quiet.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {createRegion,regionalState} from './regional.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {addPilot,setInput,tick} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities,markMissionDeparted,neededGroupNames} from './mission-scenarios.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {boardPirate,advanceBoarding} from './boarding.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {gateEmergence,landmarkPoint} from './mission-routes.mjs';
import {callsHeld} from './story-quiet.mjs';
import {applyHit,strikeContact} from './combat-strike.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {fireTrafficWeapon} from './npc-firing.mjs';
import {weapons} from './flight-content.mjs';
import {blastDamage,BLAST_WARNING_SECONDS} from './ship-blast.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {systemBodies} from './system-bodies.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {steerToward} from './combat-bot.mjs';
import {portById} from './port-services.mjs';
import {leadText} from './mission-venue.mjs';

const chapters123=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight','ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing'];
const after41=[...chapters123,'ch4-apotheosis'],after42=[...after41,'ch4-long-night'],after43=[...after42,'ch4-into-the-fire'];
// 4.1 Apotheosis, The Long Night (arc), 4.2 Into the Fire, 4.3 No Surrender (side-proxima), 4.4 Darkness and Light, 4.5 Endgame.
const afterFire=[...after41,'ch4-into-the-fire'],afterProxima=[...afterFire,'side-proxima'],afterDarkness=[...afterProxima,'ch4-darkness-light'];

function world({year=2261,resolved=chapters123,flags={},compact,fit}={}){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,4));region.missionOnline=new Set();
  const epsilon=region.get('epsilon');addPilot(epsilon,'p0','Pilot 0',fit);const p=epsilon.pilots.get('p0');p.legalId='seat-0';
  Object.assign(p,{docked:true,portId:'station',x:0,y:0,z:-110,speed:0});p.account.credits=1000;region.missionOnline.add(p.legalId);
  applyAccessChanges(p.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true},{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
  if(compact)p.account.patrons={...(p.account.patrons??{}),compact};
  const state=initializeMissionSystem(region,missionDefinitions);state.year=year;state.resolved=[...resolved];Object.assign(state.flags,flags);
  return {region,state,pilot:p};
}
const move=(c,pilot,systemId,{portId,position=[0,0,0]}={})=>{for(const w of c.region.values())w.pilots.delete(pilot.id);c.region.get(systemId).pilots.set(pilot.id,pilot);
  const site=portId&&c.region.get(systemId).sites.find(s=>s.id===portId);Object.assign(pilot,site?{docked:true,portId,x:site.x,y:site.y,z:site.z}:{docked:false,portId:null,x:position[0],y:position[1],z:position[2]},{speed:0});};
const offer=(c,id)=>missionSystemView(c.region,c.pilot,missionDefinitions).offers.find(row=>row.id===id);
test('the Ventari count acknowledges the actual fate of Night Scale',()=>{
  const hails=missionDefinitions.find(m=>m.id==='ch4-apotheosis').nodes.strike.events.filter(h=>h.id.startsWith('count'));
  for(const destroyed of [true,false])for(const colony of ['listed','silent']){
    const run={groups:{'coop-night-scale':{ids:['ship'],outcomes:{ship:{destroyed,hull:destroyed?0:10,departed:!destroyed}}}}};
    assert.deepEqual(hails.filter(h=>testMissionPredicate(h.when,{flags:{'ch4.colony':colony}},run)).map(h=>h.id),[(destroyed?'count-lost':'count')+(colony==='silent'?'-half':'')]);
  }
});
test('the Ventari manifest gives one line for each ship, and its numbers follow the answer at the dock, not the losses on the way',()=>{
  const {voices}=missionDefinitions.find(m=>m.id==='ch4-apotheosis').nodes.count,transports=['coop-long-tare','coop-second-shift','coop-night-scale'];
  const shown=(colony,lost)=>{
    const run={groups:Object.fromEntries(transports.map(id=>[id,{ids:[id],outcomes:{[id]:{destroyed:id===lost,hull:id===lost?0:10,departed:id!==lost}}}]))},slots=new Set();
    return voices.filter(voice=>{if(slots.has(voice.slot)||voice.when&&!testMissionPredicate(voice.when,{flags:{'ch4.colony':colony}},run))return false;slots.add(voice.slot);return true;}).map(voice=>voice.text);
  };
  for(const [colonies,numbers] of [[['warned','relayed','listed','drill'],['Three hundred and eleven','Two hundred and eighty-three','Two hundred and six']],
    [['silent','jammed','paying'],['A hundred and fifty-five','A hundred and forty-two','A hundred and three']]])
    for(const colony of colonies)for(const lost of [undefined,...transports]){
      const lines=shown(colony,lost);assert.equal(lines.length,3);
      lines.forEach((line,i)=>{assert.ok(line.startsWith(numbers[i]+' aboard.'),colony+': '+line);assert.equal(/Did not land/.test(line),transports[i]===lost);});
    }
});
const accept=(c,id)=>missionOrder(c.region,c.pilot,{action:'accept',missionId:id,offerRevision:c.state.worldRevision},missionDefinitions);
const step=(c,dt=.05)=>advanceMissionSystem(c.region,dt,missionDefinitions);
function achieve(c,run,objective){
  const pilot=c.pilot;
  if(objective.type==='all')for(const child of objective.objectives)achieve(c,run,child);
  if(objective.type==='any')achieve(c,run,objective.objectives[0]);
  if(objective.type==='travel')move(c,pilot,objective.systemId,{position:objective.position});
  if(['dock','deliver','smuggle'].includes(objective.type))move(c,pilot,objective.systemId,{portId:objective.portId});
  if(objective.type==='escort'){move(c,pilot,objective.systemId,{position:objective.destination});for(const ship of findMissionEntities(c.region,run,objective.group)){landWard(ship,objective.destination);if(ship.missionRoute?.gateDeparture)ship.missionGateDone=true;}}
  if(objective.type==='disable')for(const ship of findMissionEntities(c.region,run,objective.group)){ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;}
  if(objective.type==='down')for(const ship of findMissionEntities(c.region,run,objective.group))if(ship.missionHostile)ship.disabled=true;
  if(objective.type==='destroy')for(const ship of findMissionEntities(c.region,run,objective.group)){ship.hull=0;ship.destroyed=true;}
  if(objective.type==='board'){const systemId=run.groups[objective.group].systemId,world=c.region.get(systemId);
    for(const ship of findMissionEntities(c.region,run,objective.group)){
      ship.disabled=true;ship.boardingState='disabled';ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;
      move(c,pilot,systemId,{position:[ship.x,ship.y,ship.z]});world.randomPrize=()=>0;
      boardPirate(world,pilot,{action:'plunder',targetId:ship.id},0);assert.equal(ship.boardingState,'boarding',ship.name+' is boarded');advanceBoarding(world,undefined,100000);assert.equal(ship.plundered,true);
    }}
  if(objective.type==='wait')run.elapsed=Math.max(run.elapsed,objective.seconds);
  if(objective.type==='scan'){const ship=findMissionEntities(c.region,run,objective.group)[0];assert.ok(ship,'scan target '+objective.group+' is in space');
    move(c,pilot,objective.systemId,{position:[ship.x,ship.y,ship.z]});missionOrder(c.region,pilot,{action:'interact',runId:run.id,runRevision:run.revision},missionDefinitions);run.scanElapsed=objective.duration;}
}
// A step that only shows something ends with its own last event.
function showStep(c,run,node,target){
  for(let i=0;i<40&&run.node!==target&&run.definitionSnapshot.nodes[run.node]===node&&node.objective.until?.eventFired;i++)step(c,.5);
}
// Plays the accepted run to its end (node -> choice id, else the first enabled choice; `hooks[node]` replaces the node's objective).
function play(c,picks={},hooks={}){
  const run=c.state.runs.at(-1),visited=[];
  for(let i=0;i<200&&run.stage==='active';i++){
    const node=run.definitionSnapshot.nodes[run.node];if(visited.at(-1)!==run.node)visited.push(run.node);
    if(node.objective.type==='choice'){
      if(node.at)move(c,c.pilot,node.at.systemId,{portId:node.at.portId});
      const options=missionSystemView(c.region,c.pilot,missionDefinitions).active.actions.filter(a=>a.action==='choose'&&a.enabled);
      const pick=picks[run.node]?options.find(a=>a.choiceId===picks[run.node]):options[0];assert.ok(pick,run.definitionId+'/'+run.node+' has '+picks[run.node]);
      assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:pick.choiceId},missionDefinitions),c.state.notice);continue;
    }
    if(node.enterOnArrival&&run.clockStart===undefined){move(c,c.pilot,node.enterOnArrival);step(c);}
    if(hooks[run.node])hooks[run.node](run);else achieve(c,run,node.objective);
    step(c);
    showStep(c,run,node);
  }
  assert.notEqual(run.stage,'active',run.definitionId+' stuck at '+run.node);
  const claim=run.rewardV2?.frozen?.claims?.[c.pilot.legalId];if(claim?.finish?.kind==='dock')move(c,c.pilot,claim.finish.systemId,{portId:claim.finish.portId});
  collectSharedRewards(c.region,run,c.pilot);
  return {run,visited};
}
const destroyAll=(c,run,group)=>{for(const ship of findMissionEntities(c.region,run,group)){ship.hull=0;ship.destroyed=true;}};
// The fixed-step flight test checks convergence. Here we advance just the
// mission clock and stage combat so every compact and settlement can be checked.
const corianaHooks=c=>({
  convergence:run=>{for(let i=0;i<65&&run.node==='convergence';i++)step(c,.5);},
  screen:run=>{for(const name of ['shadow-lead','vorlon-lead'])destroyAll(c,run,name);run.elapsed=150;step(c);},
  challenge:run=>{
    assert.equal(run.history.filter(row=>row.node==='convergence').length,1);
    const departure=run.definitionSnapshot.nodes.challenge.events.find(e=>e.id==='ancients-leave');
    while(run.elapsed<departure.after&&run.node==='challenge')step(c,.5);
    assert.equal(run.node,'challenge','wait for the fleet to leave');
    for(let i=0;i<20&&run.node==='challenge';i++)step(c,.5);
    assert.notEqual(run.node,'challenge','recorded departures release the finale');
  }
});

test('chapter 4 offers: Sheridan, Ha’Rin, Ves’Tara, Ivanova and Delenn, each after the one before, in 2261 only; the retired Endgame side is never offered',()=>{
  const c=world();
  for(const id of ['ch4-long-night','ch4-into-the-fire','side-proxima','side-endgame','ch4-darkness-light','ch4-endgame'])assert.notEqual(offer(c,id)?.eligible,true,id+' waits for its predecessor');
  const first=offer(c,'ch4-apotheosis');assert.ok(first.eligible,first.blockedReason);assert.equal(first.resident,'John Sheridan');assert.equal(first.zone,'command');
  const early=world({year:2260});assert.notEqual(offer(early,'ch4-apotheosis')?.eligible,true,'not in 2260');
  const rows=[['ch4-long-night',after41,'copper_exchange','copper_exchange-port','Ha’Rin','bar'],['ch4-into-the-fire',after41,'copper_exchange','copper_exchange-port','Ves’Tara','bar'],
    ['side-proxima',afterFire,'epsilon','station','Susan Ivanova','person'],['ch4-darkness-light',afterProxima,'epsilon','station','Susan Ivanova','person'],['ch4-endgame',afterDarkness,'epsilon','station','Delenn','person']];
  for(const [id,resolved,systemId,portId,resident,approach] of rows){
    const w=world({resolved});move(w,w.pilot,systemId,{portId});
    const row=offer(w,id);assert.ok(row?.eligible,id+': '+row?.blockedReason);assert.equal(row.resident,resident);assert.equal(row.approach,approach);
  }
  const freed=world({resolved:after41,flags:{'canon.narnFreed':true}});move(freed,freed.pilot,'copper_exchange',{portId:'copper_exchange-port'});
  assert.notEqual(offer(freed,'ch4-long-night')?.eligible,true,'The Long Night closes once Narn is free');
  const late=world({year:2262,resolved:after43});assert.notEqual(offer(late,'side-proxima')?.eligible,true,'the Earth stories close in 2262');
  const retired=world({resolved:afterDarkness});assert.equal(offer(retired,'side-endgame'),undefined,'the retired side is not listed');assert.equal(accept(retired,'side-endgame'),false,'and cannot be accepted');
  // A save that flew Into the Fire before 4.1 was required keeps going: 4.1 has closed, and nothing waits for it.
  const past=[...chapters123,'ch4-into-the-fire'],gone=world({resolved:past,flags:{'canon.ancientsDeparted':true}});assert.notEqual(offer(gone,'ch4-apotheosis')?.eligible,true);
  assert.ok(offer(gone,'side-proxima')?.eligible,'4.3 opens without 4.1');
  // Chapter 5 now waits for the new finale.
  assert.notEqual(offer(world({resolved:afterDarkness}),'ch5-tragedy')?.eligible,true,'5.1 waits for 4.5');
});

test('4.1 every route and fork reaches success and writes its flags; noisy options fill the bunks',()=>{
  const cases=[[undefined,'order','decideN','list','listed','full'],[undefined,'order','decideN','paying','paying','half'],
    ['vorlon','orderV','decideV','silent','silent','half'],['vorlon','orderV','decideV','warn','warned','full'],
    ['shadow','orderS','decideS','jam','jammed','half'],['shadow','orderS','decideS','relay','relayed','full']];
  for(const [compact,order,decide,pick,colony,survivors] of cases){
    const c=world({compact,flags:pick==='jam'?{'secret.ch3.blackShipStopped':true}:{}});assert.ok(accept(c,'ch4-apotheosis'),c.state.notice);
    const before=c.pilot.account.credits;
    // Night Scale is brought through on a tow (chapter4-pilot-acts.test.mjs flies it); here she has simply jumped when the climb ends.
    const {run,visited}=play(c,{[decide]:pick},{burn:run=>{run.elapsed=Math.max(run.elapsed,90);for(const group of ['coop-long-tare','coop-second-shift','coop-night-scale'])for(const ship of findMissionEntities(c.region,run,group))markMissionDeparted(ship);}});
    assert.equal(run.stage,'success',compact+'/'+pick);assert.ok(visited.indexOf('order')>=0&&visited.indexOf('order')<=visited.indexOf(order)&&visited.includes(decide),visited.join(','));
    assert.equal(c.state.flags['ch4.colony'],colony);assert.equal(c.state.flags['ch4.coopSurvivors'],survivors);
    const extra={jam:250+100,silent:240,paying:300}[pick]??0;// Sorel's fee and prior-service bonus; Quill's money; the fares
    assert.equal(c.pilot.account.credits-before,720+extra,pick+' pays what its card says');
  }
});

test('Apotheosis presents the evacuation orders before Quill’s message and the two italic thoughts before Kel’Rosh speaks',()=>{
  const c=world({compact:'vorlon'});assert.ok(accept(c,'ch4-apotheosis'));
  const run=advanceTo(c,'decideV');
  assert.deepEqual(run.history.filter(row=>row.node).map(row=>row.node),['call','order','orderV','belt','decideV']);
  const view=missionSystemView(c.region,c.pilot,missionDefinitions).active;
  const paragraphs=view.text.split('\n\n');
  assert.deepEqual(view.italicParagraphs,[1,2]);
  assert.match(paragraphs[0],/^Kel’Rosh is the cooperative’s weighmaster/);
  assert.equal(paragraphs[1],'The Vorlons are coming for Ventari. Sheridan sent me to get people out. Quill’s people already know where to board. Everyone else is still reporting for shift.');
  assert.equal(paragraphs[2],'Kel’Rosh can warn the whole cooperative over the shift channel. More families would make it onto the ships, and every looter listening would know where to find them. If I keep quiet, we’ll have an easier escort and empty bunks.');
  assert.match(paragraphs[3],/^Kel’Rosh: “You’ve got a face like a pilot with news/);
});

test('4.1 losing all three transports fails the evacuation',()=>{
  const c=world();assert.ok(accept(c,'ch4-apotheosis'));
  const {run,visited}=play(c,{decideN:'paying'},{gate:run=>{for(const group of ['coop-long-tare','coop-second-shift','coop-night-scale'])destroyAll(c,run,group);}});
  assert.ok(visited.includes('lost'));assert.equal(run.stage,'failure');assert.equal(c.state.flags['ch4.coopSurvivors'],'none');
});

test('4.1 the planet-killer sequence fires in order: arrival, second wave, strike and flag, then it leaves by its own jump point',()=>{
  const c=world();assert.ok(accept(c,'ch4-apotheosis'));const run=c.state.runs.at(-1);
  for(let i=0;i<40&&run.node!=='gate';i++){
    const node=run.definitionSnapshot.nodes[run.node];
    if(node.objective.type==='choice'){if(node.at)move(c,c.pilot,node.at.systemId,{portId:node.at.portId});
      const choiceId=run.node==='decideN'?'list':node.choices[0].id;assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions),c.state.notice);continue;}
    achieve(c,run,node.objective);step(c);
  }
  assert.equal(run.node,'gate');
  // The first two transports are made untouchable, so the clock and not the fight decides when the node ends. Night Scale is left behind.
  for(const group of ['coop-long-tare','coop-second-shift'])for(const ship of findMissionEntities(c.region,run,group))ship.invulnerable=true;
  const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot]);
  const seen={};const mark=(key,value)=>{if(value&&seen[key]===undefined)seen[key]=driver.seconds;};
  while(run.stage==='active'&&run.node!=='home'&&driver.seconds<240){
    driver.step([]);
    mark('pk',run.groups.pk&&findMissionEntities(c.region,run,'pk').length>0);
    mark('looters2',!!run.groups.looters2);
    mark('strike',c.state.flags['canon.karDeshDestroyed']===true);
    mark('strikeNode',run.node==='strike');
    mark('pkGone',seen.pk!==undefined&&findMissionEntities(c.region,run,'pk').filter(ship=>!ship.destroyed).length===0);
  }
  assert.equal(run.node,'home',JSON.stringify(seen));
  // The mission's own clock: `burn` starts when `gate`'s wait is over, and its events are timed from there.
  const nodes=run.definitionSnapshot.nodes,burns=nodes.gate.objective.seconds,after=id=>burns+nodes.burn.events.find(event=>event.id===id).after;
  assert.ok(seen.pk>=burns-1&&seen.pk<burns+5,'the planet-killer arrives as burn begins: '+seen.pk);
  assert.ok(seen.looters2>=after('looters-two')-1&&seen.looters2<after('looters-two')+5,'the noisy option brings the second wave: '+seen.looters2);
  assert.ok(seen.strike>=after('strike')-1&&seen.strike<=after('strike')+15,'the strike sets canon.karDeshDestroyed after its charge: '+seen.strike);
  assert.ok(seen.pk<seen.looters2&&seen.looters2<seen.strike&&seen.strike<seen.strikeNode,JSON.stringify(seen));
  assert.ok(seen.pkGone>seen.strike,'the planet-killer leaves after the strike: '+JSON.stringify(seen));
});

test('The Long Night: the picket variant follows Dar’Keth and the war lane; both registry forks reach success',()=>{
  const cases=[[{'secret.ch2.deserterSpared':true},'picket','council'],[{'secret.ch2.deserterSpared':true,'ch2.lane':'warLane'},'picketFiled','fee'],
    [{'secret.ch2.deserterSpared':false},'picketWatched','council'],[{'secret.ch2.deserterSpared':false,'ch2.lane':'warLane'},'picketWatchedFiled','fee']];
  for(const [flags,picket,pick] of cases){
    const c=world({resolved:after41,flags});move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});
    assert.ok(accept(c,'ch4-long-night'),c.state.notice);
    const {run,visited}=play(c,{registry:pick});
    assert.equal(run.stage,'success');assert.deepEqual(visited.slice(0,2),['crates',picket]);
    assert.equal(c.state.flags['canon.narnFreed'],true);assert.equal(c.state.flags['ch4.longNight'],pick);
    assert.ok(visited.includes(pick==='council'?'councilEnd':'lineEnd'));
    // The council meets on the ground: the run ends, and pays, on a pad with no services.
    if(pick==='council'){
      assert.equal(c.pilot.portId,'narn-surface');assert.equal(portById.get('narn-surface').kind,'planet');
      assert.ok(c.pilot.account.missionResult.credits>=760,'the fee is paid there');
    }
  }
});

test('The Long Night: a live shuttle can hail at timeout, a lost shuttle cannot award the registry',()=>{
  for(const ending of ['timeout','destroyed','destroyedAtTimeout']){
    const c=world({resolved:after41});
    move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});
    assert.ok(accept(c,'ch4-long-night'),c.state.notice);
    const {run,visited}=play(c,{registry:'fee'},{stranded:run=>{
      if(ending!=='destroyed')run.elapsed=run.definitionSnapshot.nodes.stranded.timeout;
      if(ending!=='timeout')destroyAll(c,run,'shuttle');
    }});
    assert.equal(run.stage,'success',ending);
    assert.equal(c.state.flags['canon.narnFreed'],true);
    const result=c.pilot.account.missionResult;
    if(ending==='timeout'){
      assert.ok(visited.includes('registry'));
      assert.equal(c.state.flags['ch4.longNight'],'fee');
      assert.equal(result.art,'fee');
      assert.ok(result.credits>run.rewardCredits);
    }else{
      assert.ok(visited.includes('clinicOnly')&&!visited.includes('registry'),ending);
      assert.equal(c.state.flags['ch4.longNight'],undefined);
      assert.equal(result.credits,run.rewardCredits);
      assert.equal(result.art,'clinic');
      assert.match(run.epilogue,/registry lost/);
    }
  }
});

test('The Long Night: seized crates fail the run, and Narn is freed all the same',()=>{
  const c=world({resolved:after41});move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});assert.ok(accept(c,'ch4-long-night'));
  const seize=run=>{delete run.cargo['clinic-medicine'];};
  const {run,visited}=play(c,{},{picket:seize,picketWatched:seize});
  assert.ok(visited.includes('seized'));assert.equal(run.stage,'failure');assert.equal(c.state.flags['canon.narnFreed'],true);
  assert.deepEqual(c.pilot.account.missionResult.dispatches.map(row=>row.id),['narn-liberation'],'the news is on this result');
});

test('4.2 every route and fork records the patron answer and the ancient fleets depart',()=>{
  const cases=[['vorlon','lastOrderV','stand','vorlonFlank','obeyed'],['vorlon','lastOrderV','stay','close','defied'],
    ['shadow','lastOrderS','stand','shadowFlank','obeyed'],['shadow','lastOrderS','stay','close','defied'],
    [undefined,'lastOrderN','line','center','unsworn'],[undefined,'lastOrderN','wrecks','bounty','unsworn']];
  for(const [compact,fork,pick,coriana,answer] of cases){
    const c=world({resolved:after42,compact});move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});
    assert.ok(accept(c,'ch4-into-the-fire'),c.state.notice);
    const {run,visited}=play(c,{[fork]:pick},corianaHooks(c));
    assert.equal(run.stage,'success',fork+'/'+pick);assert.ok(visited.includes(fork)&&visited.includes('screen')&&visited.includes('challenge'),visited.join(','));
    assert.equal(c.state.flags['ch4.coriana'],coriana);assert.equal(c.state.flags['ch4.patronAnswer'],answer);
    assert.equal(c.state.flags['canon.ancientsDeparted'],true);assert.equal(c.state.flags['ch4.screenOutcome'],'held');
    const won=c.pilot.account.missionResult.items.map(item=>item.name),gift={vorlon:'Harmonic crystal core',shadow:'Veil phase drive'}[compact];
    assert.equal(won.length,1,'the patron’s gift or one prize from the list, never both');
    assert.equal(won.includes(gift),answer==='obeyed','the parting gift only for the sworn who stood');
    assert.equal(c.pilot.account.credits,2100+(pick==='wrecks'?100:answer==='obeyed'?200:0),'base pay plus the fleet bonus and any flank fee');
  }
});

test('4.2 leaving a flight leader alive leaves the fleet in charge of Sheridan’s escort',()=>{
  const c=world({resolved:after42});move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});assert.ok(accept(c,'ch4-into-the-fire'));
  const {run,visited}=play(c,{},{...corianaHooks(c),screen:run=>{run.elapsed=run.definitionSnapshot.nodes.screen.timeout;}});
  assert.ok(visited.includes('challenge')&&visited.includes('relieved'));assert.equal(run.stage,'failure');assert.equal(c.state.flags['ch4.screenOutcome'],'absent');
  assert.equal(c.state.flags['canon.ancientsDeparted'],true);assert.equal(c.pilot.account.credits,1000,'failure pays no fee');
  assert.match(run.epilogue,/flight leader/);
});

function startProxima(){
  const c=world({resolved:after43});
  assert.ok(accept(c,'side-proxima'),c.state.notice);
  const run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},missionDefinitions));
  step(c,200);
  assert.equal(run.node,'blockade');
  assert.equal(run.groups.heracles,undefined,'the approach does not start the battle clock');
  move(c,c.pilot,'proxima',{position:gateEmergence('proxima')});
  step(c);
  return {...c,run,proxima:c.region.get('proxima')};
}
const proximaShips=(c,group)=>findMissionEntities(c.region,c.run,group);
const proximaEvent=(c,id)=>c.run.receipts.some(receipt=>receipt.endsWith(':event:'+id));
function fireOnGroup(c,group){
  for(const ship of proximaShips(c,group)){
    for(let i=0;i<80&&ship.hull>0;i++)applyHit(ship,weapons.furyPulse,100,null,{world:c.proxima,attackerId:c.pilot.id});
    assert.equal(ship.hull,0,ship.name);
  }
}
function flyScreen(c,resolveScreen=pilot=>fireOnGroup(pilot,'loyal'),dt=.25){
  const item=c.run.definitionSnapshot.nodes.blockade.objective;
  move(c,c.pilot,'proxima',{position:item.position});
  while(c.run.elapsed-(c.run.clockStart??0)<22)step(c,dt);
  const [carrier]=proximaShips(c,'heracles');
  assert.equal(proximaShips(c,'loyal').length,2);
  assert.ok(proximaShips(c,'loyal').every(ship=>ship.carrierId===carrier.id),'the first wave launched from Heracles');
  resolveScreen(c,item);
  for(let i=0;i<180/dt&&['blockade','recall'].includes(c.run.node);i++)step(c,dt);
}
function flyRescue(c,{lost}={}){
  if(lost)destroyAll(c,c.run,lost);
  const [cutter]=proximaShips(c,'rescue-cutter');
  move(c,c.pilot,'proxima',{position:[cutter.x,cutter.y,cutter.z]});
  fireOnGroup(c,'rescue-attackers');
  // The actual NPC route carries the cutter to the pods and the safe lane.
  for(let i=0;i<4500&&c.run.node==='rescue';i++){
    move(c,c.pilot,'proxima',{position:[cutter.x+200,cutter.y,cutter.z]});
    tick(c.proxima,1/30);
    step(c,1/30);
  }
}

test('No Surrender: accepting the surrender or taking the prize (with its hardware)',()=>{
  for(const pick of ['accept','prize']){
    const c=startProxima();flyScreen(c);assert.equal(c.run.node,'rescue');flyRescue(c);
    assert.equal(c.run.node,'frigate');
    const {run,visited}=play(c,{surrender:pick});
    assert.equal(run.stage,'success');assert.ok(visited.includes(pick==='accept'?'standDown':'prize'));
    assert.equal(c.state.flags['side.proxima'],pick==='accept'?'surrendered':'prize');
    assert.equal(c.pilot.account.missionResult.items.length,pick==='prize'?1:0);
    assert.match(run.epilogue,/five pilots home alive/);
  }
});
test('No Surrender: losing Marrow Point before boarding keeps the rescue fee but gives no hardware',()=>{
  const c=startProxima();flyScreen(c);flyRescue(c);
  assert.equal(c.run.node,'frigate');
  const {run,visited}=play(c,{surrender:'prize'},{prize:run=>{
    assert.notEqual(c.state.flags['side.proxima'],'prize','claiming the prize is not a successful boarding');
    destroyAll(c,run,'stray');
  }});
  assert.ok(visited.includes('prize')&&visited.includes('wrecked'));
  assert.equal(run.stage,'success');
  assert.notEqual(c.state.flags['side.proxima'],'prize');
  const result=c.pilot.account.missionResult;
  assert.equal(result.credits,run.definitionSnapshot.rewards.credits);
  assert.equal(result.items.length,0);
  assert.match(run.epilogue,/five pilots home alive/);
});


test('No Surrender: the sector keeps patrols from settling Marrow Point before the pilot can act',()=>{
  const c=startProxima();flyScreen(c);flyRescue(c);
  assert.equal(c.run.node,'frigate');
  const [ship]=proximaShips(c,'stray');
  const health=()=>ship.shield+ship.armor+ship.hull,before=health();
  applyHit(ship,weapons.furyPulse,100,null,{world:c.proxima,attackerId:'patrol-proxima-0-2'});
  assert.equal(health(),before);
  applyHit(ship,weapons.furyPulse,100,null,{world:c.proxima,attackerId:c.pilot.id});
  assert.ok(health()<before);
});

test('No Surrender: both carriers launch, Alpha covers the second wave and the flank switches to active destroyers',()=>{
  const c=startProxima();
  const ship=id=>proximaShips(c,id)[0];
  const until=id=>{
    for(let i=0;i<300&&!proximaEvent(c,id);i++)step(c,.25);
    assert.ok(proximaEvent(c,id),id);
  };
  move(c,c.pilot,'proxima',{position:c.run.definitionSnapshot.nodes.blockade.objective.position});
  until('pollux-launch');
  assert.match(ship('nemesis').npcTarget,/:whitestars-flank:/);
  assert.equal(ship('alpha').missionAttackGroup,'loyal');
  fireOnGroup(c,'loyal');
  until('alpha-turns');
  for(let i=0;i<12;i++)step(c,.25);
  const wing=proximaShips(c,'loyal-reinforcements');
  assert.equal(wing.length,2);
  assert.ok(wing.every(f=>f.carrierId===ship('pollux').id&&!f.invulnerable));
  assert.equal(ship('alpha').missionAttackGroup,'loyal-reinforcements');
  until('flank-turns');
  assert.equal(ship('whitestars-flank').missionAttackGroup,'nemesis');
  until('nemesis-surrenders');
  assert.equal(ship('whitestars-flank').missionAttackGroup,'heracles');
  until('heracles-recalls');
  for(const key of ['heracles','alpha','whitestars','whitestars-flank']){
    assert.equal(ship(key).npcTarget,null,key);
    assert.ok(ship(key).missionCeased,key);
  }
});

test('No Surrender: consent to fire precedes fighter launches, then the scripted losses and recalls hold across step sizes',()=>{
  for(const dt of [.125,.25]){
    const c=startProxima(),{run,proxima}=c;
    assert.equal(proximaShips(c,'whitestars')[0].missionVortex.kind,'arrive');
    assert.equal(proximaShips(c,'loyal').length,0);
    const [heracles]=proximaShips(c,'heracles');
    const [furies]=proximaShips(c,'furies');
    const [pollux]=proximaShips(c,'pollux');
    const hull=pollux.hull;
    assert.equal(applyHit(pollux,weapons.furyPulse,100,null,{world:proxima,attackerId:c.pilot.id}),'shield');
    assert.equal(pollux.hull,hull);
    while(!proximaEvent(c,'stand-down-hail'))step(c,dt);
    assert.equal(heracles.npcTarget,null);
    while(!proximaEvent(c,'heracles-opens-fire'))step(c,dt);
    assert.equal(proximaShips(c,'loyal').length,0,'no fighter can be hit before free fire');
    step(c,dt);
    assert.match(heracles.npcTarget,/:whitestars:/);
    assert.equal(furies.npcTarget,null);
    flyScreen(c,undefined,dt);
    assert.equal(run.node,'rescue');
    assert.ok(proximaEvent(c,'pollux-launch'));
    assert.ok(proximaEvent(c,'white-star-crippled'));
    assert.ok(proximaEvent(c,'pollux-impact'));
    assert.ok(proximaEvent(c,'heracles-recalls'));
    assert.equal(Object.values(run.groups.pollux.outcomes)[0].destroyed,true);
    assert.equal(Object.values(run.groups['whitestar-hit'].outcomes)[0].destroyed,true);
    assert.equal(c.proxima.impacts.filter(impact=>impact.layer==='destruction'&&impact.blastRadius===0).length,2);
    assert.equal(blastDamage(c.proxima.impacts.find(impact=>impact.layer==='destruction'),furies),0);
  }
});

test('No Surrender: silencing Heracles pays once, sends the White Stars in and decides nothing',()=>{
  const credits={};
  for(const silenced of [true,false]){
    const c=startProxima(),{run}=c;
    flyScreen(c,()=>{
      fireOnGroup(c,'loyal');
      if(!silenced)return;
      const [heracles]=proximaShips(c,'heracles');
      assert.ok(heracles.invulnerable&&heracles.partsRecover>0);
      heracles.partWear={launchers:1};
      step(c,.25);
      assert.ok(proximaEvent(c,'heracles-silenced'));
      assert.ok(proximaShips(c,'whitestars').every(ship=>ship.missionAttackGroup==='heracles'));
    });
    assert.equal(run.node,'rescue');
    assert.ok(proximaEvent(c,'heracles-recalls'),'she surrenders on time either way');
    credits[silenced]=run.sharedBonus??0;
  }
  assert.equal(credits[true]-credits[false],100);
});

test('No Surrender: the collision and rescue survive real fleet avoidance and a stalled drift',()=>{
  for(const stalled of [false,true]){
    const c=startProxima(),{run,proxima}=c,dt=1/30;
    move(c,c.pilot,'proxima',{position:run.definitionSnapshot.nodes.blockade.objective.position});
    while(run.elapsed-(run.clockStart??0)<22)step(c,.25);
    fireOnGroup(c,'loyal');
    let observed=false;
    // The flight step also resolves contact with nearby traffic and rocks.
    for(let i=0;i<95/dt&&['blockade','recall'].includes(run.node);i++){
      tick(proxima,dt);
      step(c,dt);
      if(!observed&&proximaEvent(c,'white-star-crippled')){
        observed=true;
        const [ship]=proximaShips(c,'whitestar-hit');
        assert.ok(ship.crippled&&!ship.destroyed);
        if(stalled)Object.assign(ship,{vx:0,vy:0,vz:0,speed:0});
      }
    }
    assert.ok(observed&&proximaEvent(c,'pollux-impact'));
    assert.equal(run.node,'rescue');
  }
});

test('No Surrender: drawing fire earns most of the share, and one hit the rest; drawing fire alone never does',()=>{
  const c=startProxima();
  flyScreen(c,({run,proxima,pilot},item)=>{
    const [craft]=proximaShips(c,'loyal');
    Object.assign(craft,{aggressor:pilot.id,missionHoldFire:false,missionHold:false});
    const weapon={...weapons.furyPulse,id:'furyPulse',battery:[{id:'m',offset:[0,0,0]}]};
    const count=Math.ceil(item.minDamage/item.drawFireCredit);
    assert.ok(Number.isSafeInteger(count)&&count>0);
    const credit=()=>run.defenseDamage?.loyal?.[pilot.legalId]??0;
    for(let i=0;i<count*2;i++)fireTrafficWeapon(proxima,craft,pilot,weapon);
    assert.equal(credit(),item.drawFireCap);assert.ok(credit()<item.minDamage,'never the whole share');
    applyHit(craft,weapons.furyPulse,100,null,{world:proxima,attackerId:pilot.id});
    assert.equal(credit(),item.minDamage);
    destroyAll(c,run,'loyal');
  });
  assert.equal(c.run.node,'rescue');
});

test('No Surrender: nobody surrenders to an idle pilot, and there is somebody left to fight until the stated deadline',()=>{
  const c=startProxima(),seconds=()=>c.run.elapsed-(c.run.clockStart??0);
  const view=()=>missionSystemView(c.region,c.pilot,missionDefinitions).active;
  assert.equal(view().clockLabel,'Cutter can wait');
  assert.match(c.run.definitionSnapshot.nodes.blockade.text,/3 minutes 40 seconds/);
  assert.equal(c.run.definitionSnapshot.nodes.blockade.timeout,220);
  move(c,c.pilot,'proxima',{position:c.run.definitionSnapshot.nodes.blockade.objective.position});
  while(seconds()<40)step(c,.25);
  destroyAll(c,c.run,'loyal');// Alpha did it all; Pollux’s own wing is not shot down, it leaves when she goes
  while(seconds()<150)step(c,.25);
  assert.equal(c.run.defenseDamage?.loyal?.[c.pilot.legalId]??0,0);
  assert.equal(c.run.node,'blockade');
  const last=proximaShips(c,'loyal-last');
  assert.ok(proximaShips(c,'loyal-reinforcements').every(ship=>ship.hull>0),'nobody shot the second wing down');
  assert.equal(last.length,2);assert.ok(last.every(ship=>ship.missionHostile&&ship.hull>0&&!ship.missionDeparted));
  const [alpha]=proximaShips(c,'alpha'),before=last[0].shield+last[0].armor+last[0].hull;
  applyHit(last[0],weapons.furyPulse,100,null,{world:c.proxima,attackerId:alpha.id});
  assert.equal(last[0].shield+last[0].armor+last[0].hull,before,'Alpha cannot take them from the pilot');
  assert.ok(!c.run.history.some(row=>row.node==='recall'));
  step(c,80);
  assert.equal(c.run.node,'missedScreen');
  assert.ok(bulletinsHeld(c.proxima,c.pilot,null),'no report of another battle over the moment of defeat');
  assert.equal(play(c).run.stage,'failure');
});

test('No Surrender: a late pilot who does their part on the last wing gets the surrender next',()=>{
  const c=startProxima(),seconds=()=>c.run.elapsed-(c.run.clockStart??0);
  move(c,c.pilot,'proxima',{position:c.run.definitionSnapshot.nodes.blockade.objective.position});
  while(seconds()<40)step(c,.25);
  destroyAll(c,c.run,'loyal');destroyAll(c,c.run,'loyal-reinforcements');
  while(seconds()<120)step(c,.25);
  assert.equal(c.run.node,'blockade');
  assert.ok(bulletinsHeld(c.proxima,c.pilot,null),'other battles are not reported during the screen');
  assert.equal(missionSystemView(c.region,c.pilot,missionDefinitions).active.area.inside,2500,'the panel says how far inside the screen the pilot is');
  fireOnGroup(c,'loyal-last');step(c,.25);
  assert.equal(c.run.node,'recall');assert.ok(!proximaEvent(c,'heracles-recalls'));
  for(let i=0;i<80&&c.run.node==='recall';i++)step(c,.25);
  assert.ok(proximaEvent(c,'heracles-recalls'));assert.equal(c.run.node,'rescue');
});

test('No Surrender: a pod lost in the lane lowers the tally and a disabled cutter fails',()=>{
  const single=startProxima();flyScreen(single);flyRescue(single,{lost:'alpha-pods'});
  assert.equal(single.run.node,'frigate');
  assert.equal(proximaEvent(single,'alpha-pickup'),false);
  assert.equal(proximaEvent(single,'earthforce-pickup'),true);
  const {run}=play(single,{surrender:'accept'});
  assert.match(run.epilogue,/three Earthforce pilots home alive/);

  for(const cause of ['disabled','destroyed','empty']){
    const c=startProxima();flyScreen(c);
    assert.equal(c.run.node,'rescue');
    if(cause==='empty'){
      destroyAll(c,c.run,'alpha-pods');
      destroyAll(c,c.run,'earthforce-pods');
    }else if(cause==='disabled')proximaShips(c,'rescue-cutter')[0].disabled=true;
    else destroyAll(c,c.run,'rescue-cutter');
    step(c);
    assert.equal(c.run.node,'rescueLost');
    assert.equal(play(c).run.stage,'failure');
  }
});

// The retired side-endgame is covered by the offer test above. Its hearing still runs from saved definitions.

test('4.1 the fleets remain available through the ceasefire and the ancient departure',()=>{
  const definition=missionDefinitions.find(item=>item.id==='ch4-into-the-fire');
  const {screen}=definition.nodes;
  for(const group of [...screen.battle.allies,...screen.battle.enemies,'drazi','interceptor','shadow-killer','vorlon-killer'])
    assert.ok(neededGroupNames(definition,'challenge').has(group),'challenge names '+group);
});

// ---------------- 4.3 Between the Darkness and the Light and 4.4 Endgame (civil-war plan) ----------------
// Plays the accepted run until it reaches `target` (same rules as play), leaving the run there.
function advanceTo(c,target,picks={},hooks={}){
  const run=c.state.runs.at(-1);
  for(let i=0;i<200&&run.stage==='active'&&run.node!==target;i++){
    const node=run.definitionSnapshot.nodes[run.node];
    if(node.objective.type==='choice'){
      if(node.at)move(c,c.pilot,node.at.systemId,{portId:node.at.portId});
      const options=missionSystemView(c.region,c.pilot,missionDefinitions).active.actions.filter(a=>a.action==='choose'&&a.enabled);
      const pick=picks[run.node]?options.find(a=>a.choiceId===picks[run.node]):options[0];
      assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:pick.choiceId},missionDefinitions),c.state.notice);continue;
    }
    if(node.enterOnArrival&&run.clockStart===undefined){move(c,c.pilot,node.enterOnArrival);step(c);}
    if(hooks[run.node])hooks[run.node](run);else achieve(c,run,node.objective);
    step(c);
    showStep(c,run,node,target);
  }
  assert.equal(run.node,target,'reached '+target);
  return run;
}
const alive=ship=>!ship.destroyed&&ship.hull>0;
const openLine=c=>run=>{step(c);run.elapsed=10;step(c);};
const finishLine=c=>run=>{openLine(c)(run);destroyAll(c,run,'hybrids');step(c);};
// The cover node's work: the destroyer that shot her dies, the one with the telepath is crippled into a derelict (its hull trigger).
const finishCover=c=>run=>{destroyAll(c,run,'wing3-lead');destroyAll(c,run,'rear');for(const ship of findMissionEntities(c.region,run,'spine')){ship.hull=Math.min(ship.hull,ship.maxHull*.2);ship.shield=0;ship.armor=0;}run.elapsed=10;step(c);};
const finishWithdrawal=c=>run=>{destroyAll(c,run,'wing4');step(c);step(c,3.1);};

test('4.3 both pod forks reach success: Ivanova’s ship is crippled but never hurt, the telepath goes to Franklin or the Corps, Marrow Point flies only if she surrendered',()=>{
  for(const [pick,proxima] of [['franklin','surrendered'],['corps','prize']]){
    const c=world({resolved:afterProxima,flags:{'side.proxima':proxima,'ch3.lane':'held'}});assert.ok(accept(c,'ch4-darkness-light'),c.state.notice);
    const before=c.pilot.account.credits;let flagHull,support;
    const {run,visited}=play(c,{pod:pick},{
      line:run=>{support=findMissionEntities(c.region,run,'support').length;flagHull=findMissionEntities(c.region,run,'flagship')[0].hull;
        assert.equal(findMissionEntities(c.region,run,'fleet').length,5);assert.equal(findMissionEntities(c.region,run,'hybrids').length,2);finishLine(c)(run);},
      cover:run=>{const [flagship]=findMissionEntities(c.region,run,'flagship');
        assert.ok(flagship.crippled&&flagship.invulnerable,'the flagship is crippled and still invulnerable');assert.equal(flagship.hull,flagHull,'and loses no hull');
        assert.equal(c.state.flags['canon.ivanovaWounded'],true);finishCover(c)(run);
        const [spine]=findMissionEntities(c.region,run,'spine');assert.ok(spine&&alive(spine)&&spine.disabled&&spine.crippled,'the spine destroyer is a derelict, not a wreck');},
      withdraw:finishWithdrawal(c),
      corps:run=>{
        const [ship]=findMissionEntities(c.region,run,'corpsShip');
        assert.ok(ship.missionGateIncoming);
        for(let i=0;i<1200&&run.node==='corps';i++)step(c,.1);
        assert.equal(run.groups.corpsShip.outcomes[ship.id].exit?.kind,'gate');
      }});
    assert.equal(run.stage,'success',pick+': '+visited.join(','));
    assert.equal(support,proxima==='surrendered'?1:0,'Marrow Point flies only after the surrender');
    assert.ok(visited.includes(pick==='franklin'?'franklin':'corps'),visited.join(','));
    assert.equal(c.state.flags['ch4.darkness'],pick);assert.equal(c.state.flags['ch4.flagshipCovered'],'clean');
    assert.ok(c.pilot.account.credits>=before+1000+(pick==='corps'?300:0),'the fee, and the Corps’ thanks');
  }
});

test('4.3 the screen keeps moving and takes on the destroyers if the first wing falls before a mark',()=>{
  const c=world({resolved:afterProxima,flags:{'side.proxima':'surrendered'}});assert.ok(accept(c,'ch4-darkness-light'));
  const run=advanceTo(c,'line'),group=name=>findMissionEntities(c.region,run,name);
  openLine(c)(run);
  destroyAll(c,run,'wing');
  const [support]=group('support'),[flagship]=group('flagship');
  const position=ship=>[ship.x,ship.y,ship.z];
  const allies=[...group('fleet'),flagship,support],before=allies.map(position);
  for(let i=0;i<20;i++)step(c);
  for(const [index,ship] of allies.entries()){
    assert.ok(!ship.missionHold);
    assert.notDeepEqual(position(ship),before[index],ship.name+' moves without a mark');
    if(ship!==support)assert.ok(group('hybrids').some(target=>target.id===ship.npcTarget));
  }
  assert.equal(support.missionDefendGroup,'flagship');
});

test('4.4 the fleet’s fire only counts on a destroyer a pilot has marked, and the wing leader at her ship is the pilots’ alone',()=>{
  const c=world({resolved:afterProxima});assert.ok(accept(c,'ch4-darkness-light'));
  const run=advanceTo(c,'line'),sol=c.region.get('sol'),group=name=>findMissionEntities(c.region,run,name);
  const health=ship=>ship.hull+ship.armor+ship.shield,weapon=Object.values(weapons).find(item=>item.damage>0&&item.range>0&&!item.shieldPulse);
  const hurts=(ship,by)=>{const before=health(ship);applyHit(ship,weapon,10,null,{world:sol,attackerId:by.id});return health(ship)<before;};
  openLine(c)(run);
  const [hybrid]=group('hybrids'),[fleetShip]=group('fleet'),[flagship]=group('flagship');
  destroyAll(c,run,'wing');step(c);
  assert.equal(fleetShip.missionAttackGroup,'hybrids','the fleet takes on the destroyers without a mark');
  assert.ok(!hurts(hybrid,fleetShip)&&!hurts(hybrid,flagship),'and does them no harm');
  assert.ok(hurts(hybrid,c.pilot),'a pilot’s own fire counts');
  Object.assign(hybrid,{designatedSeconds:5,designatedMultiplier:2.5});
  assert.ok(hurts(hybrid,fleetShip),'a mark opens it to the fleet');
  destroyAll(c,run,'hybrids');step(c);
  assert.equal(run.node,'cover');
  assert.ok(['rear','spine','wing3','wing3-lead'].every(name=>group(name).every(ship=>ship.missionHold)),'nobody moves while the hit on Ivanova plays');
  step(c);run.elapsed=7;step(c);step(c);
  assert.ok(['rear','spine','wing3','wing3-lead'].every(name=>group(name).every(ship=>!ship.missionHold)));
  const [lead]=group('wing3-lead'),[other]=group('wing3'),[spine]=group('spine');
  assert.equal(fleetShip.npcTarget,group('rear')[0].id,'the fleet goes for the ship that hit her');
  Object.assign(spine,{designatedSeconds:5,designatedMultiplier:2.5});step(c);
  assert.equal(fleetShip.npcTarget,spine.id,'a mark on the other destroyer turns the fleet onto it');
  assert.ok(!hurts(lead,fleetShip)&&hurts(other,fleetShip)&&hurts(lead,c.pilot));
  destroyAll(c,run,'rear');for(const ship of group('spine'))Object.assign(ship,{hull:ship.maxHull*.2,shield:0,armor:0});
  run.elapsed=20;step(c);step(c);
  assert.equal(run.node,'cover','her ship is not safe while the leader flies');
  destroyAll(c,run,'wing3-lead');step(c);step(c);
  assert.equal(run.node,'withdraw');
});

test('4.3 frames the ambush, loses a White Star, redirects the fighting fleet on a mark, and keeps Clark’s fighters hostile through the jump',()=>{
  const c=world({resolved:afterProxima});assert.ok(accept(c,'ch4-darkness-light'));
  const run=advanceTo(c,'line'),sol=c.region.get('sol'),group=name=>findMissionEntities(c.region,run,name);
  const [hybrid]=group('hybrids');
  step(c);
  const reveal=missionBeatsFor(c.region,c.pilot).find(beat=>beat.id.endsWith(':hybrid-reveal'));
  assert.ok(reveal?.focus.entityIds.includes(hybrid.id),'the camera receives the reveal and frames the hybrids');
  assert.match(reveal.line.speaker,/Ivanova/);
  assert.ok(hybrid.missionHold);
  run.elapsed=10;step(c);
  const [loss]=group('screen');
  assert.ok(loss.destroyed&&loss.hull===0,'a mortal White Star is lost as the battle opens');
  assert.ok(sol.impacts.some(hit=>hit.layer==='destruction'&&hit.targetId===loss.id),'the regular destruction event reaches flight');
  assert.ok(regionalState(c.region,c.pilot.id).crippleBeams.some(beam=>beam.id.includes(':line:')));
  const [fleetLead]=group('fleet');
  const [flagship]=group('flagship');
  step(c,1);
  assert.ok(!fleetLead.missionHold&&group('wing').some(ship=>ship.id===fleetLead.npcTarget),'the fleet intercepts without a mark');
  assert.ok(group('hybrids').some(ship=>ship.id===flagship.npcTarget),'Ivanova engages immediately');
  Object.assign(c.pilot,{x:hybrid.x,y:hybrid.y,z:hybrid.z-1000,yaw:0,pitch:0,input:{pdTarget:'traffic:'+hybrid.id}});
  Object.assign(hybrid,{missionHold:true});
  step(c,5.9);
  assert.ok(fleetLead.missionAttackGroup==='wing'&&!(hybrid.designatedSeconds>0),'a short lock keeps the fighter screen in place');
  step(c,.2);
  assert.ok(fleetLead.missionAttackGroup==='hybrids'&&hybrid.designatedSeconds>0,'six seconds redirects the fleet');
  hybrid.missionHold=false;step(c);
  assert.equal(fleetLead.npcTarget,hybrid.id,'the fleet focuses on the marked ship');
  destroyAll(c,run,'hybrids');step(c);
  assert.equal(run.node,'cover');
  step(c);
  const hit=missionBeatsFor(c.region,c.pilot).find(beat=>beat.id.endsWith(':flagship-hit'));
  step(c);
  assert.ok(regionalState(c.region,c.pilot.id).crippleBeams.some(beam=>beam.id.includes(':cover:')));
  run.elapsed=7;step(c);step(c);
  assert.equal(fleetLead.npcTarget,group('rear')[0].id,'the survivors engage the ship that hit Ivanova');
  destroyAll(c,run,'rear');step(c);step(c);
  assert.equal(fleetLead.npcTarget,group('spine')[0].id,'the survivors switch targets to disable the last destroyer');
  assert.ok(hit?.focus.entityIds.includes(flagship.id), 'the camera receives the hit and frames Ivanova’s ship');
  finishCover(c)(run);
  assert.equal(run.node,'withdraw');
  step(c);
  assert.equal(run.node,'withdraw');
  assert.equal(flagship.missionVortex,undefined,'the covering pilot has to clear the Thunderbolts');
  const wait=missionSystemView(c.region,c.pilot,missionDefinitions).active.objectives.find(row=>row.objectiveType==='wait');
  assert.match(wait.line,/Ivanova.*jump out/);
  assert.doesNotMatch(wait.text,/Hold position/);
  assert.ok(!group('wing4').some(ship=>ship.id===fleetLead.npcTarget),'nobody sends the fleet after the last two: they are the pilot’s');
  assert.ok(group('wing4').every(ship=>Math.hypot(ship.x-flagship.x,ship.y-flagship.y,ship.z-flagship.z)<3500),'they start near her, where the pilot can reach them');
  assert.ok(group('spine').every(ship=>ship.missionAction!=='Scan'));
  const [loyalist]=group('wing');
  assert.ok(loyalist.missionHostile&&loyalist.missionAttackGroup==='flagship'&&loyalist.npcTarget===flagship.id);
  destroyAll(c,run,'wing4');step(c);
  assert.equal(flagship.missionVortex,undefined,'the picture comes first');
  step(c,2);step(c);
  assert.equal(flagship.missionVortex?.kind,'depart');
  const position=[flagship.x,flagship.y,flagship.z];
  step(c,2);
  assert.notDeepEqual([flagship.x,flagship.y,flagship.z],position,'the hurt ship physically enters the jump point');
  assert.ok(loyalist.missionHostile&&loyalist.npcTarget===flagship.id,'loyalists keep the flagship as their target during departure');
  step(c,1.1);
  assert.equal(run.node,'wreck');
  assert.ok([flagship,...group('fleet')].every(ship=>ship.missionDeparted),'every surviving White Star jumps before the pilot turns to the wreck');
  step(c);
  assert.ok(!sol.traffic.some(ship=>ship.missionRun===run.id&&ship.hullId==='white-star'&&alive(ship)),'no surviving White Star stays in Sol');
});

test('4.3 the line breaks when the fleet falls, or when the fighters get through to her ship; the failed step can be retried',()=>{
  const c=world({resolved:afterProxima});assert.ok(accept(c,'ch4-darkness-light'));
  const run=advanceTo(c,'line');
  destroyAll(c,run,'fleet');step(c);
  assert.equal(run.node,'broken','the fallen line fails the battle');
  const retry=missionSystemView(c.region,c.pilot,missionDefinitions).active.actions.find(a=>a.action==='retryStep');assert.ok(retry,'Try again from the line');
  assert.ok(missionOrder(c.region,c.pilot,{action:'retryStep',runId:run.id,runRevision:run.revision},missionDefinitions),c.state.notice);
  assert.equal(run.node,'line');
  assert.ok(findMissionEntities(c.region,run,'fleet').every(alive),'retry reforms the White Star line');
  assert.ok(findMissionEntities(c.region,run,'hybrids').every(ship=>alive(ship)&&ship.missionHold),'retry restages the hybrid attack');
  const w=world({resolved:afterProxima});assert.ok(accept(w,'ch4-darkness-light'));
  const r=advanceTo(w,'cover',{},{line:finishLine(w)});
  for(const ship of findMissionEntities(w.region,r,'flagship'))ship.wardStrain=1e5;
  step(w);step(w);
  assert.equal(r.node,'overrun','a strained ward fails the cover separately from losing the fleet');
  assert.equal(findMissionEntities(w.region,r,'flagship')[0].destroyed??false,false,'Ivanova’s ship is never destroyed');
  assert.ok(missionOrder(w.region,w.pilot,{action:'retryStep',runId:r.id,runRevision:r.revision},missionDefinitions),w.state.notice);
  step(w);
  assert.equal(r.node,'cover','the previous attempt’s strain cannot immediately fail a retry');
});

test('4.4 the woman is cut out of the wreck only while a pilot holds beside it, and shooting it to pieces loses her',()=>{
  for(const spared of [true,false]){
    const c=world({resolved:afterProxima});assert.ok(accept(c,'ch4-darkness-light'));
    const run=advanceTo(c,'wreck',{},{line:finishLine(c),cover:finishCover(c),withdraw:finishWithdrawal(c)});
    assert.equal(missionBeatsFor(c.region,c.pilot).some(beat=>beat.id.endsWith(':cadiz')),false);
    const [wreck]=findMissionEntities(c.region,run,'spine'),view=()=>missionSystemView(c.region,c.pilot,missionDefinitions).active;
    assert.ok(alive(wreck)&&wreck.disabled);
    Object.assign(c.pilot,{x:wreck.x,y:wreck.y,z:wreck.z-2500,speed:0,vx:0,vy:0,vz:0});step(c,20);
    assert.equal(run.node,'wreck','nobody fetches her from a distance');
    if(!spared){destroyAll(c,run,'spine');step(c);step(c);assert.notEqual(run.node,'wreck');assert.notEqual(run.node,'pod');assert.equal(play(c).run.stage,'success');assert.equal(c.state.flags['ch4.darkness'],undefined);continue;}
    Object.assign(c.pilot,{z:wreck.z-1700});step(c,.5);step(c,.5);
    assert.ok(missionBeatsFor(c.region,c.pilot).some(beat=>beat.id.endsWith(':cadiz')),'one look at her on the way in');
    assert.equal(run.scans?.['0']?.elapsed??0,0,'before the hold begins');
    const beside=()=>Object.assign(c.pilot,{x:wreck.x,y:wreck.y,z:wreck.z-300,speed:0,vx:0,vy:0,vz:0});
    beside();step(c,.5);step(c,.5);
    assert.match(view().objectives[0].line,/survivor/);assert.ok(view().scans.some(row=>row.task),'the bar says what is being done');
    for(let i=0;i<60&&run.node==='wreck';i++){beside();step(c,.5);}
    assert.equal(run.node,'pod');
  }
});

const endgamePlatforms=['grid','grid-west','grid-east','grid-final'];
const endgameShips=(c,run,group)=>findMissionEntities(c.region,run,group);
const endgameEvent=(run,id)=>Number.isFinite(run.eventTimes?.[run.node+':'+id]);
const gridInProgress=run=>run.node==='grid'||run.node==='closing';
function stageGridWin(c,run){
  for(const group of endgamePlatforms.slice(0,3))destroyAll(c,run,group);
  run.elapsed=run.definitionSnapshot.nodes.grid.events.find(event=>event.id==='scorched-earth').after;
  for(let i=0;i<120&&gridInProgress(run);i++)step(c,.5);
  assert.equal(run.node,'quiet','the canonical finale follows the staged combat win');
}

test('4.4 Mars needs one transport and a stopped interceptor, in either order',()=>{
  for(const outcome of ['disable','destroy','timeout','lost']){
    const c=world({resolved:afterDarkness});assert.ok(accept(c,'ch4-endgame'));
    const run=advanceTo(c,'chorus'),group=name=>endgameShips(c,run,name);
    const [lead]=group('mars-lead'),fighters=[lead,...group('mars-wing'),...group('mars-third')];
    assert.equal(fighters.length,4);
    step(c,4.9);
    assert.ok(fighters.every(ship=>ship.missionHold&&!ship.missionHostile));
    step(c,2);
    assert.ok(fighters.every(ship=>!ship.missionHold&&ship.missionHostile&&ship.missionAttackGroup==='chorus'));
    const [lost,survivor]=group('chorus');
    lost.hull=0;lost.destroyed=true;
    if(outcome==='destroy'||outcome==='lost'){
      destroyAll(c,run,'mars-lead');step(c);
      assert.equal(run.node,'chorus','the lead alone is not enough');
    }
    if(outcome==='lost')destroyAll(c,run,'chorus');
    else{
      const {destination}=run.definitionSnapshot.nodes.chorus.objective.objectives.find(item=>item.type==='escort');
      [survivor.x,survivor.y,survivor.z]=destination;
      move(c,c.pilot,'sol',{position:destination});
    }
    step(c);
    if(outcome==='disable'||outcome==='timeout'){
      assert.equal(run.node,'chorus','a transport alone is not enough');
      if(outcome==='disable')lead.disabled=true;
      else run.elapsed=run.definitionSnapshot.nodes.chorus.timeout;
      step(c);
    }
    assert.equal(run.node,outcome==='lost'||outcome==='timeout'?'chorusLost':'wake',outcome);
    if(run.node!=='wake')continue;
    const destroyers=group('mars-hybrids');assert.equal(destroyers.length,2);
    let shot;for(let i=0;i<16&&run.node==='wake';i++){step(c,.5);shot??=missionBeatsFor(c.region,c.pilot).find(beat=>beat.id.endsWith(':reaches-out'));}
    assert.deepEqual([...shot.focus.entityIds].sort(),destroyers.map(ship=>ship.id).sort(),'both destroyers are in the picture');
    assert.equal(run.node,'paymaster','and the paymaster calls after it');assert.ok(destroyers.every(ship=>ship.crippled),'they have gone dark');
  }
});

test('4.5 over Earth nobody from Mars is left, and the panel guards the White Stars, then the Agamemnon',()=>{
  const c=world({resolved:afterDarkness,flags:{'ch4.darkness':'franklin','ch3.manifest':'kept'}});assert.ok(accept(c,'ch4-endgame'));
  const run=advanceTo(c,'earth',{paymaster:'hold'});step(c);
  for(const name of ['chorus','mars-wing','mars-third','mars-fury','late-shift'])
    assert.ok(endgameShips(c,run,name).every(ship=>ship.missionDepart||ship.missionRetiring||ship.missionDeparted||ship.destroyed||ship.disabled),name+' goes home');
  const nodes=run.definitionSnapshot.nodes;assert.deepEqual([nodes.grid.guard,nodes.closing.guard],[['alliance'],['flagship']]);
  for(const name of ['grid','grid-west','grid-east','grid-final'])assert.ok(nodes.grid.enter.find(effect=>effect.group===name).ships.every(ship=>ship.noBoarding),name+' is no prize');
});

test('4.3 decides who flies at Mars in 4.4: a Resistance Starfury joins, or one hunter goes home; an idle pilot still loses',()=>{
  for(const pod of ['franklin','corps',undefined]){
    const c=world({resolved:afterDarkness,flags:pod?{'ch4.darkness':pod}:{}});assert.ok(accept(c,'ch4-endgame'));
    const run=advanceTo(c,'chorus'),group=name=>endgameShips(c,run,name);
    assert.equal(group('mars-fury').length,pod==='franklin'?1:0,pod);
    step(c,8);
    const [third]=group('mars-third');
    assert.ok(third.missionHostile,'every hunter attacks first');
    step(c,8);
    assert.equal(!!(third.missionDepart||third.missionRetiring||third.missionDeparted),pod==='corps',pod+': only the Corps pilot leaves');
    assert.ok(group('mars-wing').every(ship=>ship.missionHostile),'the rest keep hunting');
    run.elapsed=run.definitionSnapshot.nodes.chorus.timeout;step(c);
    assert.equal(run.node,'chorusLost',pod+': help is not a win');
  }
});

test('4.4 three sectors fire outward and the remote wings fight their own platforms after Crosby, leaving an idle pilot’s sector unfinished',t=>{
  const c=world({resolved:afterDarkness,fit:'white-star-ranger'});seedSimRandom(c.region,4422);
  assert.ok(accept(c,'ch4-endgame'));
  const run=advanceTo(c,'grid',{paymaster:'hold'}),sol=c.region.get('sol');
  const earth=systemBodies('sol').find(body=>body.id==='earth'),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const groups=endgamePlatforms.map(group=>endgameShips(c,run,group));
  assert.deepEqual(groups.map(group=>group.length),[2,2,1,1]);
  for(const platform of groups.flat())assert.ok(distance(platform,earth)>earth.radius+900,'platform stays above the atmosphere');
  assert.ok(distance(groups[0][0],groups[1][0])>2500&&distance(groups[0][0],groups[2][0])>2500,'distant sectors are separate from the player’s pair');
  assert.ok(distance(groups[2][0],groups[3][0])<1200,'Apollo’s final target shares the North America arc');
  const [agamemnon]=endgameShips(c,run,'flagship');
  assert.equal(agamemnon.hullId,'omega');assert.ok(agamemnon.invulnerable);
  assert.ok(!sol.traffic.some(ship=>ship.missionRun===run.id&&/Ivanova/.test(ship.name)));
  assert.equal(regionalState(c.region,c.pilot.id).chargeBeams,undefined);
  const shotOwners=new Set(),outwardOwners=new Set(),wardStarts=new Map(),remoteWings=['defectors','earth-screen'];
  for(const group of remoteWings)for(const ship of endgameShips(c,run,group))wardStarts.set(ship.id,{x:ship.x,y:ship.y,z:ship.z});
  const wings=remoteWings.map(group=>endgameShips(c,run,group));
  let initialCharge,westAt,northAt,innerAt,ramming=false,centreAlive=false;
  for(let i=0;i<1900&&gridInProgress(run);i++){
    tick(sol,.1);step(c,.1);
    for(const shot of sol.shots){
      shotOwners.add(shot.ownerId);
      if(!endgameEvent(run,'scorched-earth')&&shot.kind==='missile')outwardOwners.add(shot.ownerId);
    }
    if(!initialCharge&&endgameEvent(run,'scorched-earth'))initialCharge=regionalState(c.region,c.pilot.id).chargeBeams;
    westAt??=run.eventTimes?.['grid:west-dark'];
    northAt??=run.eventTimes?.['grid:north-outer-dark'];
    innerAt??=run.eventTimes?.['grid:inner-disabled'];
    if(run.node==='grid')centreAlive=groups[0].some(ship=>!ship.disabled&&alive(ship));
    ramming||=endgameEvent(run,'ramming');
  }
  for(const group of groups.slice(0,3))assert.ok(group.some(ship=>outwardOwners.has(ship.id)),'every sector fired real missiles before the order');
  assert.equal(initialCharge?.length,4);
  assert.ok(initialCharge.every(charge=>charge.age<.2),'the inward countdown starts on Crosby’s warning');
  for(const [index,group] of remoteWings.entries()){
    const ships=wings[index];
    assert.ok(ships.some(ship=>distance(ship,wardStarts.get(ship.id))>400),'the remote wing flew '+group);
    assert.ok(ships.some(ship=>shotOwners.has(ship.id)),'the remote wing fought '+group);
  }
  t.diagnostic('West sector '+westAt?.toFixed(1)+' s; North America outer '+northAt?.toFixed(1)+' s, inner disabled '+innerAt?.toFixed(1)+' s.');
  assert.ok(westAt&&northAt,'the remote wings finish their own sectors within the charge');
  assert.ok(innerAt>northAt,'the north wing then disables the inner platform');
  assert.equal(run.node,'glassed','an idle pilot cannot leave the centre sector to the fleet');
  assert.ok(centreAlive,'at least one centre platform was still live as the clock expired');
  assert.ok(groups.flat().every(ship=>ship.disabled||!alive(ship)),'no suspended hostile platform after timeout');
  assert.ok(endgameShips(c,run,'alliance').some(ship=>ship.missionDepart),'surviving escorts withdraw');
  assert.equal(ramming,false,'the last platform is not resolved while the local work remains');
});

test('4.4 player impacts damage ordinary West wing destroyers while protecting Agamemnon',()=>{
  const c=world({resolved:afterDarkness,fit:'aurora-standard'});
  assert.ok(accept(c,'ch4-endgame'));
  const run=advanceTo(c,'grid',{paymaster:'hold'}),sol=c.region.get('sol');
  const west=endgameShips(c,run,'defectors').filter(ship=>ship.name.includes('destroyer'));
  assert.equal(west.length,2);
  const [flagship]=endgameShips(c,run,'flagship');
  const contacts=trafficSnapshot(sol);
  for(const ship of [...west,flagship]){
    assert.equal(!!contacts.find(row=>row.id===ship.id).storyProtected,ship===flagship);
    const health=()=>ship.shield+ship.armor+ship.hull,before=health();
    strikeContact(sol,ship,c.pilot.id,weapons.trainer,100,{},ship,c.pilot.account);
    assert.equal(health()<before,ship!==flagship,ship.name);
  }
});

test('4.4 an unmarked pilot hit brings in the centre wing and their real fire can take down a platform',t=>{
  const c=world({resolved:afterDarkness,fit:'aurora-standard'});seedSimRandom(c.region,4422);
  assert.ok(accept(c,'ch4-endgame'));
  const run=advanceTo(c,'grid',{paymaster:'hold'}),sol=c.region.get('sol');
  const grid=endgameShips(c,run,'grid'),wing=endgameShips(c,run,'alliance');
  const fired=new Set();
  let struck=false;
  for(let i=0;i<1500&&run.node==='grid';i++){
    if(!struck&&endgameEvent(run,'scorched-earth')){
      const target=grid[0],before=target.shield;
      applyHit(target,weapons.trainer,100,target,{world:sol,attackerId:c.pilot.id,attacker:c.pilot});
      assert.ok(target.shield<before&&target.hull===target.maxHull);
      struck=true;
    }
    tick(sol,.1);step(c,.1);
    if(endgameEvent(run,'centre-assist')){
      for(const ship of wing)if(grid.some(target=>target.id===ship.npcTarget)&&sol.shots.some(shot=>shot.ownerId===ship.id))fired.add(ship.id);
      if(grid.some(ship=>ship.disabled||!alive(ship)))break;
    }
  }
  t.diagnostic('Unmarked assist at '+run.eventTimes?.['grid:centre-assist']?.toFixed(1)+' s, first centre down at '+run.elapsed.toFixed(1)+' s.');
  assert.ok(struck&&!endgameEvent(run,'centre-fire'));
  assert.equal(fired.size,wing.length,'all escorts engaged without a scan lock');
  assert.ok(grid.some(ship=>ship.disabled||!alive(ship)),'wing fire cleared a platform after a single shield hit');
});

test('4.4 a pilot can fly the centre pair, designate a target and finish with the fleet',t=>{
  const c=world({resolved:afterDarkness,fit:'white-star-ranger'});seedSimRandom(c.region,4422);
  assert.ok(accept(c,'ch4-endgame'));
  const run=advanceTo(c,'grid',{paymaster:'hold'}),sol=c.region.get('sol');
  const grid=endgameShips(c,run,'grid');
  let sequence=0,marked=false,fired=false,recovered=false,centreAt;
  for(let i=0;i<1900&&gridInProgress(run);i++){
    const target=grid.find(ship=>!ship.disabled&&!ship.destroyed&&ship.hull>0);
    const beforeWarning=!endgameEvent(run,'scorched-earth');
    if(target&&!c.pilot.docked){
      const aim=steerToward(c.pilot,target);
      const engage=!beforeWarning&&aim.distance<1700&&aim.angle<.22;
      const brake=aim.distance<1050||aim.angle>1;
      setInput(sol,c.pilot.id,{seq:++sequence,turn:aim.turn,look:aim.look,thrust:brake?0:aim.distance>1400?1:.3,brake,
        strafe:Math.sin(i/8)*.7,fire:engage,kinetic:engage,pdTarget:'traffic:'+target.id});
      fired||=engage;
    }else if(!c.pilot.docked)setInput(sol,c.pilot.id,{seq:++sequence,brake:true});
    tick(sol,.1);step(c,.1);
    marked||=endgameEvent(run,'centre-fire');
    centreAt??=run.eventTimes?.['grid:centre-dark'];
    recovered||=!!c.pilot.trainingRecoverySeconds;
  }
  t.diagnostic('Centre '+centreAt?.toFixed(1)+' s; stage '+run.node+'; pilot recovery '+recovered+'.');
  assert.ok(fired&&marked,'our pilot’s real inputs let the White Stars attack the centre');
  assert.equal(run.node,'quiet','the centre pilot and two independent wings can beat the countdown without shooting Apollo’s platform');
  assert.equal(recovered,false,'the combat-fit pilot survived');
});

test('4.4 the Agamemnon runs nose-in, Apollo fires the final shot, and the ship and charge resume from JSON-shaped state',()=>{
  const c=world({resolved:afterDarkness,fit:'white-star-ranger'});assert.ok(accept(c,'ch4-endgame'));
  const run=advanceTo(c,'grid',{paymaster:'hold'}),sol=c.region.get('sol');
  const [final]=endgameShips(c,run,'grid-final');
  const [agamemnon]=endgameShips(c,run,'flagship');
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const before=final.hull+final.armor+final.shield;
  const loyalist=endgameShips(c,run,'grid-wing')[0],source={world:sol,attackerId:c.pilot.id,attacker:c.pilot};
  applyHit(final,weapons.trainer,100,final,{world:sol,attackerId:loyalist.id,attacker:loyalist});
  assert.equal(final.hull+final.armor+final.shield,before,'stray loyalist fire stays outside this sector');
  applyHit(final,weapons.trainer,100,final,source);
  assert.ok(final.hull+final.armor+final.shield<before,'pilot hits damage the inner platform');
  applyHit(final,{...weapons.trainer,damage:1e6},100,final,source);
  assert.ok(final.disabled&&final.crippled&&!final.boardable&&alive(final),'only the scripted finish remains');
  const floor=final.hull;
  applyHit(final,weapons.trainer,100,final,source);
  assert.equal(final.hull,floor,'no damage farming after disable');
  boardPirate(sol,c.pilot,{action:'plunder',targetId:final.id},0);
  assert.notEqual(final.boardingState,'boarding');
  for(const group of endgamePlatforms.slice(0,3))destroyAll(c,run,group);
  const inward=run.definitionSnapshot.nodes.grid.events.find(event=>event.id==='scorched-earth');
  run.elapsed=run.definitionSnapshot.nodes.grid.timeout-.1;step(c);
  assert.equal(run.node,'closing','clearing all three sectors just before the deadline gives Apollo time to fire');
  assert.equal(run.chargeBeams.length,4);
  const initialRange=distance(agamemnon,final);
  for(let i=0;i<60&&(!agamemnon.missionPost||agamemnon.speed===0);i++)step(c,.1);
  assert.ok(endgameEvent(run,'ramming')&&agamemnon.missionHoldFire&&agamemnon.speed>0);
  const saved=JSON.parse(JSON.stringify({post:agamemnon.missionPost,postSpeed:agamemnon.missionPostSpeed,charges:run.chargeBeams}));
  Object.assign(agamemnon,{missionPost:saved.post,missionPostSpeed:saved.postSpeed});run.chargeBeams=saved.charges;
  assert.ok(run.chargeBeams.some(charge=>charge.node==='closing'&&charge.group==='grid-final'));
  assert.ok(run.chargeBeams.filter(charge=>charge.node==='grid').every(charge=>charge.startedAt>=inward.after));
  let apollo, shot, shotRange;
  for(let i=0;i<500&&run.node==='closing';i++){
    const previousRange=distance(agamemnon,final);
    step(c,.1);
    apollo??=endgameShips(c,run,'apollo')[0];
    shot??=run.crippleBeams?.find(beam=>beam.from===apollo?.id&&beam.to===final.id);
    if(shot&&shotRange===undefined){
      assert.ok(distance(agamemnon,final)<previousRange,'Agamemnon is still closing when Apollo fires');
      assert.ok(agamemnon.speed>=saved.postSpeed*.99,'Agamemnon holds her ramming speed through the rescue');
      // The client still draws the zero-hull platform for the entire reactor warning.
      const clearance=distance(agamemnon,final)-hullBound(shipBoxes(agamemnon))-hullBound(shipBoxes(final));
      assert.ok(clearance>saved.postSpeed*BLAST_WARNING_SECONDS,
        'the bow must stay clear until breakup (clearance '+Math.round(clearance)+' m)');
    }
    if(shot)shotRange??=distance(apollo,final);
    else assert.ok(!final.destroyed,'the reserved platform still charges before Apollo’s shot');
  }
  assert.equal(apollo?.hullId,'omega');assert.ok(apollo?.invulnerable&&shot);
  assert.ok(shotRange<=3500,'the normal approach puts Apollo in range at the shot');
  assert.ok(distance(agamemnon,final)<initialRange-300,'Agamemnon visibly closed on the platform');
  assert.ok(agamemnon.hull===agamemnon.maxHull&&final.destroyed,'Apollo’s shot prevents the collision');
  assert.equal(run.node,'quiet');
});

test('4.4 a displaced Apollo still finishes the grid on either exit, and withdraws after a loss',()=>{
  for(const timeout of [false,true]){
    const c=world({resolved:afterDarkness});assert.ok(accept(c,'ch4-endgame'));
    const run=advanceTo(c,'closing',{paymaster:'hold'},{grid:run=>{
      for(const group of endgamePlatforms.slice(0,3))destroyAll(c,run,group);
      run.elapsed=run.definitionSnapshot.nodes.grid.events.find(event=>event.id==='scorched-earth').after;
    }});
    for(let i=0;i<400&&!endgameEvent(run,'apollo-arrives');i++)step(c,.1);
    const [apollo]=endgameShips(c,run,'apollo'),[final]=endgameShips(c,run,'grid-final');
    assert.ok(apollo&&alive(final));
    apollo.x=final.x+11000;
    if(timeout)run.elapsed=run.definitionSnapshot.nodes.closing.timeout;
    let shot=false;
    for(let i=0;i<110&&run.node==='closing';i++){
      step(c,.1);
      if(run.crippleBeams?.some(beam=>beam.from===apollo.id&&beam.to===final.id)){
        assert.ok(Math.abs(apollo.x-final.x)>3500);
        shot=true;
      }
    }
    assert.equal(run.node,timeout?'glassed':'quiet');
    assert.ok(final.destroyed);if(timeout)assert.ok(apollo.missionDepart);
    if(!timeout)assert.ok(shot,'Apollo delivered the final blow despite its displacement');
  }
});

test('4.4 Babylon 5 landing opens the debrief, preserves earlier testimony and settles only the Mars fork and mission fee',()=>{
  const cases=[['hold',undefined],['payroll',undefined],['hold','full'],['payroll','sanitized']];
  for(const [mars,record] of cases){
    const flags=record?{'ch4.testimony':record}:{};
    const c=world({resolved:afterDarkness,flags:{'ch4.darkness':'franklin','ch4.flagshipCovered':'close','ch1.ruskHidden':true,...flags}});assert.ok(accept(c,'ch4-endgame'),c.state.notice);
    const before=c.pilot.account.credits;
    let crippled;
    const run=advanceTo(c,'weeks',{paymaster:mars},{grid:run=>{
      crippled=findMissionEntities(c.region,run,'mars-hybrids').every(ship=>ship.crippled&&ship.invulnerable);
      stageGridWin(c,run);}});
    assert.ok(crippled,'the telepaths silenced the Mars destroyers');
    move(c,c.pilot,'epsilon');step(c);
    assert.equal(run.node,'weeks','arrival in the system does not open the debrief');
    move(c,c.pilot,'epsilon',{portId:'station'});step(c);
    assert.equal(run.node,'marcus','landing opens the debrief directly');
    assert.equal(run.definitionSnapshot.nodes.testimony,undefined);
    const scene=missionSystemView(c.region,c.pilot,missionDefinitions).active;
    assert.equal(scene.scene.here,true);
    assert.deepEqual(scene.actions.filter(a=>a.action==='choose').map(a=>a.choiceId),['done']);
    assert.match(scene.text,/Clark.*Scorched Earth.*Marcus Cole/s);
    const {events,hails}=run.definitionSnapshot.nodes.weeks,inFlight=[events[0].hail.text,hails[0].text];
    // The way home tells what the pilot could not see, not the battle again.
    assert.match(inFlight[0],/Number One.*Mars has a government/);
    assert.match(inFlight[1],/Lefcourt.*Apollo.*Academy.*sent him to stop us.*saved John/);
    assert.match(scene.voices.map(voice=>voice.text).join(' '),/left it while we were still fighting.*alien machine.*moves life.*gave her all of his.*going to live/);
    assert.doesNotMatch(JSON.stringify(scene.voices),/Clean Ledger|paymaster|Rusk|Varo Senn/);
    play(c,{marcus:'done'});
    assert.equal(run.stage,'success');
    assert.equal(c.state.flags['ch4.mars'],mars==='hold'?'held':'payroll');
    assert.equal(c.state.flags['ch4.testimony'],record,'earlier testimony is neither awarded nor overwritten');
    for(const key of ['canon.marsFreed','canon.earthLiberated','canon.clarkDead','canon.marcusDied'])assert.equal(c.state.flags[key],true,key);
    const result=c.pilot.account.missionResult;
    assert.equal(c.pilot.account.credits-before,1200+(mars==='payroll'?400:0));
    assert.equal(result.art,'earth');
    assert.deepEqual(result.pull,mars==='hold'?{order:2,ambition:0}:{order:0,ambition:2});
    assert.deepEqual(result.reputation,[{faction:'civilian',amount:mars==='hold'?8:-3},{faction:'earth',amount:4},{faction:'minbari',amount:2}]);
    assert.ok(result.remembers.every(({contactId})=>contactId!=='tomas_rusk'&&contactId!=='varo_senn'));
  }
});

test('4.4 failure does not decide canon: Head home from glassed or chorusLost writes the same chapter 5 history as success',()=>{
  const def=missionDefinitions.find(d=>d.id==='ch4-endgame');
  for(const nodeId of ['glassed','chorusLost']){
    const choice=def.nodes[nodeId].choices[0],keys=(choice.effects??[]).filter(e=>e.type==='flag'&&e.value===true).map(e=>e.key);
    assert.equal(choice.next,'failure');
    for(const key of ['canon.earthLiberated','canon.clarkDead','canon.marcusDied'])assert.ok(keys.includes(key),nodeId+' sets '+key);
    assert.ok(!/until you stop it/.test(choice.epilogue??''),nodeId+' epilogue');
  }
  assert.ok((def.nodes.chorusLost.choices[0].effects??[]).some(e=>e.key==='canon.marsFreed'),'Mars rises anyway');
});

test('4.4 every ending opens chapter 5: a won and a lost grid both resolve the finale, write the history and put 5.1 on offer',()=>{
  for(const ending of ['success','failure']){
    const c=world({resolved:afterDarkness});assert.ok(accept(c,'ch4-endgame'),c.state.notice);
    assert.notEqual(offer(c,'ch5-tragedy')?.eligible,true,'5.1 waits while the finale runs');
    const {run,visited}=play(c,{paymaster:'hold'},{grid:run=>{if(ending==='success')stageGridWin(c,run);else run.elapsed=run.definitionSnapshot.nodes.grid.timeout;}});
    assert.equal(run.stage,ending,visited.join(','));
    const result=c.pilot.account.missionResult;
    if(ending==='failure'){
      assert.ok(result.effects.includes(run.definitionSnapshot.nodes.grid.timeoutImpact));
      assert.match(result.epilogue,/Rescue crews/);
      assert.equal(result.choices.at(-1).label,'Head home');
    }else{
      assert.doesNotMatch(result.epilogue??'',/Rescue crews/);
      assert.ok(!result.effects?.includes(run.definitionSnapshot.nodes.grid.timeoutImpact));
    }
    for(const key of ['canon.marsFreed','canon.earthLiberated','canon.clarkDead'])assert.equal(c.state.flags[key],true,ending+' sets '+key);
    move(c,c.pilot,'epsilon',{portId:'station'});
    const row=offer(c,'ch5-cheap-seats');assert.ok(row?.eligible,ending+': '+(row?.blockedReason??'no 5.0 offer'));
    assert.notEqual(offer(c,'ch5-tragedy')?.eligible,true,'5.1 follows 5.0');
  }
});

test('4.4 the clock runs out: the fleet saves Earth and a retry restores the platforms and clock',()=>{
  const c=world({resolved:afterDarkness});assert.ok(accept(c,'ch4-endgame'));
  const run=advanceTo(c,'grid',{paymaster:'hold'});
  const grid=run.definitionSnapshot.nodes.grid;
  run.elapsed=grid.events.find(event=>event.id==='scorched-earth').after;step(c);
  assert.equal(run.chargeBeams?.length,4,'Crosby’s warning starts all surviving batteries’ charges');
  destroyAll(c,run,'grid-wing');destroyAll(c,run,'grid');
  run.elapsed=grid.timeout;step(c);
  assert.equal(run.node,'glassed');assert.ok(!run.bodyStrikes?.length,'no simulated body strike on the shared planet');
  const cleanup=c.region.get('sol').impacts.filter(hit=>hit.detonateTick!==undefined&&run.groups['grid-final'].ids.includes(hit.targetId));
  assert.ok(cleanup.length&&cleanup.every(hit=>hit.blastRadius===0),'debrief explosions cannot hit the pilot or a restarted grid');
  const reason=missionSystemView(c.region,c.pilot,missionDefinitions).active.failureReason;
  assert.match(reason,/West defence platform/);
  assert.doesNotMatch(reason,/Centre/);
  assert.match(run.definitionSnapshot.nodes.glassed.text,/Apollo draws alongside and destroys the last platform/);
  for(let i=0;i<20;i++)step(c,.5);
  const retry=missionSystemView(c.region,c.pilot,missionDefinitions).active.actions.find(a=>a.action==='retryStep');assert.ok(retry,'Retry the grid');
  assert.ok(missionOrder(c.region,c.pilot,{action:'retryStep',runId:run.id,runRevision:run.revision},missionDefinitions),c.state.notice);
  step(c);
  assert.equal(run.node,'grid');
  assert.equal(endgamePlatforms.flatMap(group=>endgameShips(c,run,group)).filter(alive).length,6,'six platforms stand again');
  assert.equal(run.chargeBeams?.length,0,'retry begins with the outward salvos');
  assert.ok(run.elapsed<5,'the clock restarts');
  assert.equal(Object.keys(run.groups).filter(group=>group==='grid').length,1,'no duplicate group');
  const w=world({resolved:afterDarkness});assert.ok(accept(w,'ch4-endgame'));
  const {run:lost}=play(w,{paymaster:'payroll'},{grid:run=>{run.elapsed=grid.timeout;}});
  assert.equal(lost.stage,'failure','Head home fails the mission');
});

test('The Long Night: nothing runs before the pilot undocks; the Frazi really circle Pale Coin; fetching him is a rescue, not a robbery',()=>{
  const c=world({resolved:after41});seedSimRandom(c.region,11);move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});
  assert.ok(accept(c,'ch4-long-night'),c.state.notice);const run=c.state.runs.at(-1);
  const choose=id=>assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:id},missionDefinitions),c.state.notice);
  choose('load');move(c,c.pilot,'narn');step(c);achieve(c,run,run.definitionSnapshot.nodes[run.node].objective);step(c);assert.equal(run.node,'clinic');
  choose('look');for(let i=0;i<120;i++)step(c,.5);
  assert.equal(run.node,'undock','a pilot still in the shops misses nothing');assert.ok(!c.state.flags['canon.narnFreed']);
  const port=c.region.get('narn').sites.find(site=>site.id==='narn-port');
  const picket=()=>findMissionEntities(c.region,run,'picket').filter(ship=>!ship.missionDeparted&&!ship.despawned);
  assert.equal(picket().length,5,'the picket is still there for the pilot who undocks');
  move(c,c.pilot,'narn',{position:[port.x+300,port.y,port.z]});step(c);step(c);assert.equal(run.node,'rising');
  for(let i=0;i<90&&run.node==='rising';i++)step(c,.5);
  assert.ok(run.receipts.some(receipt=>receipt.endsWith(':rising:event:picket-goes')),'and is sent home before his eyes');
  assert.equal(run.node,'stranded');
  const [coin]=findMissionEntities(c.region,run,'shuttle'),watch=findMissionEntities(c.region,run,'coin-watch');
  assert.equal(watch.length,3);c.pilot.invulnerable=true;
  const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot],{dt:1/30}),pool=()=>coin.hull+coin.armor+coin.shield,before=pool();
  for(let i=0;i<30*25;i++)driver.step([[c.pilot,{brake:true}]]);
  const gap=()=>Math.max(...watch.map(ship=>Math.hypot(ship.x-coin.x,ship.y-coin.y,ship.z-coin.z))),early=gap();
  for(let i=0;i<30*50;i++)driver.step([[c.pilot,{brake:true}]]);
  assert.ok(gap()<early-100,'closer each time: '+[early,gap()].map(Math.round));
  assert.equal(pool(),before,'and nobody shoots at him while the clock runs');
  // Alongside: his own hatch, so no odds, no loot and no report.
  Object.assign(c.pilot,{x:coin.x+60,y:coin.y,z:coin.z,speed:0,vx:0,vy:0,vz:0});
  const narn=c.region.get('narn'),row=trafficSnapshot(narn).find(ship=>ship.id===coin.id);assert.equal(row.rescueAboard,true);
  const credits=c.pilot.account.credits,law=JSON.stringify([c.pilot.account.legalStatus,c.pilot.account.offences,c.pilot.account.heat]);
  boardPirate(narn,c.pilot,{action:'plunder',targetId:coin.id},0);assert.equal(coin.boardingState,'boarding',c.pilot.account.lawNotice);
  advanceBoarding(narn,()=>.999,100000);
  assert.equal(coin.plundered,true,'he lets them in, whatever the dice say');assert.equal(c.pilot.account.credits,credits);
  assert.equal(JSON.stringify([c.pilot.account.legalStatus,c.pilot.account.offences,c.pilot.account.heat]),law);
  step(c);assert.equal(run.node,'registry');
  const talk=()=>missionSystemView(c.region,c.pilot,missionDefinitions).active;
  assert.equal(talk().speaker?.name,'Registrar Vasca','his face is on the scene, and he waits until the ship is docked');
  move(c,c.pilot,'narn',{portId:'narn-port'});step(c);choose('fee');
  move(c,c.pilot,'narn',{position:[port.x+300,port.y,port.z]});step(c);assert.equal(run.node,'lineRun');
  assert.ok(callsHeld(narn,c.pilot),'and nobody else calls while he is aboard');
  const [transport]=findMissionEntities(c.region,run,'line-transport'),marker=run.definitionSnapshot.nodes.lineRun.objective.position;
  assert.ok(Math.hypot(transport.x-marker[0],transport.y-marker[1],transport.z-marker[2])<800,'the transport is at the marker');
});

test('The Long Night: the Frazi take a shuttle nobody reaches; with a pilot alongside they hold their fire, and he says that he is coming across',()=>{
  for(const near of [false,true]){
    const c=world({resolved:after41});move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});assert.ok(accept(c,'ch4-long-night'));
    const {run,visited}=play(c,{registry:'council'},{stranded:run=>{
      const [coin]=findMissionEntities(c.region,run,'shuttle'),away=near?300:5000;
      for(let i=0;i<330&&run.node==='stranded';i++){move(c,c.pilot,'narn',{position:[coin.x+away,coin.y,coin.z]});step(c,.5);}
    }}),fired=id=>run.receipts.some(receipt=>receipt.endsWith(':stranded:event:'+id));
    assert.equal(visited.includes('registry'),near);assert.equal(visited.includes('clinicOnly'),!near);
    assert.equal(fired('coin-lost'),!near);assert.equal(fired('pale-coin-crosses'),near);assert.equal(fired('frazi-warn'),!near,'the pilot who is late is told what comes');
  }
});

test('The Long Night: the picket has a second scan ring close to the anchorage, on the straight way in and off the night side',()=>{
  for(const [spared,count] of [[true,4],[false,5]])for(const lane of ['','warLane']){// the cruiser, its Sentri and the one by the port
    const c=world({resolved:after41,flags:{'secret.ch2.deserterSpared':spared,'ch2.lane':lane}});move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});assert.ok(accept(c,'ch4-long-night'));
    const run=c.state.runs.at(-1);assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'load'},missionDefinitions));
    const narn=c.region.get('narn'),port=narn.sites.find(site=>site.id==='narn-port'),at=ship=>[ship.x,ship.y,ship.z];
    move(c,c.pilot,'narn',{position:gateEmergence('narn')});step(c);step(c);
    const node=run.definitionSnapshot.nodes[run.node],radius=node.objective.detectionRadius,picket=findMissionEntities(c.region,run,'picket');assert.equal(picket.length,count);
    const inner=picket.reduce((a,b)=>Math.hypot(a.x-port.x,a.z-port.z)<Math.hypot(b.x-port.x,b.z-port.z)?a:b);
    const off=(point,a,b)=>{const ab=b.map((v,i)=>v-a[i]),t=Math.max(0,Math.min(1,point.reduce((sum,v,i)=>sum+(v-a[i])*ab[i],0)/ab.reduce((sum,v)=>sum+v*v,0)));return Math.hypot(...point.map((v,i)=>v-a[i]-ab[i]*t));};
    const gate=gateEmergence('narn'),berth=[port.x,port.y,port.z];
    assert.ok(off(at(inner),gate,berth)<radius,'the straight way in is watched');
    assert.ok(Math.hypot(...at(inner).map((v,i)=>v-berth[i]))>radius+50,'and the berth is outside it');
    if(spared){const night=node.optional.objective.position;assert.ok(off(at(inner),gate,night)>radius&&off(at(inner),night,berth)>radius,'Dar’Keth’s way passes both rings');}
  }
});

test('The Long Night: a pilot who turns back on arrival gets away from every picket without a scan; one who drifts on is caught',()=>{
  for(const spared of [true,false])for(const lane of ['','warLane'])for(const away of [true,false]){
    const c=world({resolved:after41,flags:{'secret.ch2.deserterSpared':spared,'ch2.lane':lane}});move(c,c.pilot,'copper_exchange',{portId:'copper_exchange-port'});assert.ok(accept(c,'ch4-long-night'));
    const run=c.state.runs.at(-1);assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'load'},missionDefinitions));
    // As after the jump: 40 m/s, out of the gate and on.
    const at=gateEmergence('narn'),gate=landmarkPoint('narn','gate'),out=at.map((v,i)=>v-gate[i]),length=Math.hypot(...out),speed=40;
    move(c,c.pilot,'narn',{position:at});Object.assign(c.pilot,{yaw:Math.atan2(out[0],out[2]),pitch:0,speed,vx:out[0]/length*speed,vy:0,vz:out[2]/length*speed});
    const driver=createFlightDriver(c.region,missionDefinitions,[c.pilot]),node=run.node;
    while(run.node===node&&driver.seconds<25){
      const back=steerToward(c.pilot,{x:gate[0]-out[0]*200,y:gate[1],z:gate[2]-out[2]*200});
      driver.step([[c.pilot,away&&driver.seconds>1.5?{turn:back.turn,look:back.look,thrust:back.angle<1?1:0}:{thrust:0}]]);
    }
    assert.equal(run.node===node,away,node+(away?': turned back and was scanned anyway':': the picket never scans anybody'));
    if(!away)assert.ok(driver.seconds>8,node+': time to see it first, '+driver.seconds.toFixed(1)+' s');
  }
});

test('4.1 names nobody who is missing: the prize comes from Command, and so does the call',()=>{
  const definition=missionDefinitions.find(row=>row.id==='ch4-apotheosis');
  assert.equal(definition.rewards.poolFrom,'Babylon 5 Command');
  assert.equal(leadText({...definition,contact:{...definition.contact,name:'Somebody else'}}),'Someone in Command at Babylon 5 wants a word.');
});
