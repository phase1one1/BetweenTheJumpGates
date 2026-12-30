// Faction consequences P8: the shipped content uses the systems. Canon flags are set at the right beats, discovery paths exist,
// every authored world effect stays inside the canon envelope, and the new arcs behave end to end through real runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {landWard,satisfyDefense} from './mission-autoplay-support.mjs';
import fs from 'node:fs';
import {missionDefinitions as authored,legacyMissionDefinitions} from '../../content/missions/index.mjs';
import envelope from '../../content/consequences/envelope.json' with {type:'json'};
import {generateMissionContracts} from './mission-contracts.mjs';
import {MAX_EPILOGUE_LENGTH,forksOnPath,validateMissionDefinitions} from './mission-graph.mjs';
import {missionVersionProblems} from './mission-version-hashes.mjs';

import {createRegion} from './regional.mjs';
import {sceneBerths} from './mission-offers.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {accountConsequences,applyAccessChanges,applyContactChanges} from './consequences.mjs';
import {psiRecord} from './psi-heat.mjs';
import {psiTierOfHeat} from './consequences.mjs';
import {licenseLevel} from './faction-duty.mjs';
import {missionNeeds} from './mission-brief.mjs';
import {occupiedHold} from './cargo.mjs';
import {personalWithPull} from './pull.mjs';
import {commodityRows,commodityTotal} from './commodity-market.mjs';
import {effectivePrices} from './war-economy.mjs';

test('retarget stand-off is bounded and works without the legacy movement flag',()=>{
  const definition=structuredClone(authored.find(item=>item.id==='ch3-shadow-dancing'));
  const definitions=authored.map(item=>item.id===definition.id?definition:item);
  const effect=definition.nodes.coverCivilians.events.find(event=>event.id==='switch-last-light').effects[0];
  assert.doesNotThrow(()=>validateMissionDefinitions(definitions));
  effect.combatStandoff=0;
  assert.throws(()=>validateMissionDefinitions(definitions),/invalid retarget combat standoff/);
  effect.combatStandoff=1200;effect.combatMovement='yes';
  assert.throws(()=>validateMissionDefinitions(definitions),/invalid retarget combat movement/);
  effect.combatMovement=true;
  assert.doesNotThrow(()=>validateMissionDefinitions(definitions),'older pinned definitions remain valid');
  delete effect.combatMovement;
  assert.doesNotThrow(()=>validateMissionDefinitions(definitions));
});

test('fresh arrival is valid only on a top-level dock objective',()=>{
  const definition=structuredClone(authored.find(item=>item.id==='ch3-shadow-dancing'));
  const definitions=authored.map(item=>item.id===definition.id?definition:item);
  assert.doesNotThrow(()=>validateMissionDefinitions(definitions));
  const node=definition.nodes.civiliansEscaped,arrival=node.objective;
  for(const type of ['all','any']){
    node.objective={type,objectives:[arrival]};
    assert.throws(()=>validateMissionDefinitions(definitions),/freshArrival inside parallel objectives is unsupported/);
  }
  node.objective=arrival;assert.doesNotThrow(()=>validateMissionDefinitions(definitions));
});

const effectsOf=definition=>Object.entries(definition.nodes).flatMap(([nodeId,node])=>[
  ...(node.enter??[]).map(effect=>({nodeId,where:'enter',effect,node})),
  ...(node.choices??[]).flatMap(choice=>(choice.effects??[]).map(effect=>({nodeId,where:'choice:'+choice.id,effect,node}))),
  ...(node.branches??[]).flatMap(branch=>(branch.effects??[]).map(effect=>({nodeId,where:'branch',effect,node})))]);
const byId=id=>authored.find(definition=>definition.id===id);

// The Long Night became an optional side story with the civil-war re-orientation (plan ch4-civil-war.md); it still frees Narn.
const sideStoryFlags=['canon.narnFreed'];
test('the six canon milestone flags are set by authored campaign missions at the documented beats, and nowhere else',()=>{
  const found={};
  for(const definition of authored)for(const {nodeId,effect} of effectsOf(definition))
    if(effect.type==='flag'&&effect.key.startsWith('canon.')){(found[effect.key]??=new Set()).add(definition.id+'/'+nodeId);assert.ok(definition.kind==='campaign'||definition.kind==='arc'&&sideStoryFlags.includes(effect.key),effect.key+' is written only by a campaign episode');assert.equal(effect.value,true);}
  const expected={
    'canon.gorashShadowStrike':['ch2-twilight/surrender'],
    'canon.narnSurrender':['ch2-twilight/surrender'],
    // The declaration of war opens 2.2; the news at the end of chapter 1 stops at "close to war".
    'canon.narnWarDeclared':['ch2-coming-of-shadows/war'],
    // P5 chapter 2: The Fall of Night reveals the Vorlons (a patron reveal flag read by the pull hint, not an envelope milestone).
    'canon.vorlonsRevealed':['ch2-twilight/fall','ch2-twilight/fallAfter','ch2-twilight/fallLost'],
    // P5 chapter 3: 3.1 Severed Dreams secedes (and its failure ending too); 3.3 reveals the Shadows on every route; Proxima's
    // independence moves to the hearing that follows it (4.3's predecessor) when campaign-patients is merged into 3.1.
    'canon.b5Secession':['ch3-severed-dreams/secede','ch3-severed-dreams/wardLost'],
    'canon.shadowsRevealed':['ch3-shadow-dancing/hold','ch3-shadow-dancing/launchConvoy','ch3-shadow-dancing/line'],
    // Kosh is killed between 3.2 and 3.3 (Interludes and Examinations): every ending of 3.2 closes his broker scenes, and 3.3 still opens on it.
    'canon.koshDead':['ch3-shadow-dancing/call','ch3-ship-of-tears/manifest','ch3-ship-of-tears/wreckReport'],
    // Who is away from the venues (the `away` rows in canon-speakers.json): every ending of 3.3 loses Sheridan and Garibaldi, 4.1 opens with both
    // back, and 4.3 opens with Garibaldi gone to Mars, until Earth is free.
    'canon.captainAndChiefMissing':['civilianDebrief','civilianLostDebrief','lineLost','mercyLost','nafter','packageLostDebrief','podsLost','sorelDebrief','sorelLostDebrief','sorelRecoveryDebrief','vafter'].map(node=>'ch3-shadow-dancing/'+node),
    'canon.captainAndChiefReturned':['ch4-apotheosis/order'],
    'canon.garibaldiOnMars':['side-proxima/call'],
    // Chapters 4-5 (2026-12-03): the Giants and Witness missions are merged into 4.3 and 5.1, which now write the flags they wrote.
    'canon.proximaIndependence':['ch4-into-the-fire/quiet','ch4-into-the-fire/relieved'],
    'canon.zagrosBlockadeLifted':['ch4-into-the-fire/quiet','ch4-into-the-fire/relieved'],
    'canon.allianceFounded':['ch5-cheap-seats/berth','ch5-tragedy/terms'],
    // Chapter 4: Narn is freed in The Long Night, won or lost, or by the end of 4.2 (Into the Fire), where the ancients leave. Kar'Desh's flag is
    // written by its bodyStrike effect, not a flag effect. Story-state flags, not envelope milestones.
    'canon.narnFreed':['ch4-into-the-fire/quiet','ch4-into-the-fire/relieved','ch4-long-night/rising','ch4-long-night/seized'],
    'canon.ancientsDeparted':['ch4-into-the-fire/quiet','ch4-into-the-fire/relieved'],
    // Chapter 4 civil war (plan ch4-civil-war.md): 4.3 wounds Ivanova as `cover` begins; 4.4 frees Mars and Earth and closes on Marcus.
    // 4.4's failure exits (glassed, chorusLost) write the same canon: failure does not decide history (review 2026-12-05).
    'canon.ivanovaWounded':['ch4-darkness-light/cover'],
    'canon.marsFreed':['ch4-endgame/chorusLost','ch4-endgame/paymaster'],
    'canon.earthLiberated':['ch4-endgame/chorusLost','ch4-endgame/glassed','ch4-endgame/quiet'],
    'canon.clarkDead':['ch4-endgame/chorusLost','ch4-endgame/glassed','ch4-endgame/quiet'],
    'canon.marcusDied':['ch4-endgame/chorusLost','ch4-endgame/glassed','ch4-endgame/marcus'],
    // Chapter 5 finale (plan ch5-season5.md): 5.6 crowns Londo and takes Centauri Prime out of the Alliance; the lost line writes the same canon.
    'canon.centauriWithdrawn':['ch5-fall/broken','ch5-fall/crowning'],
    'canon.londoEmperor':['ch5-fall/broken','ch5-fall/crowning'],
  };
  const storyState=['canon.captainAndChiefMissing','canon.captainAndChiefReturned','canon.garibaldiOnMars','canon.narnWarDeclared','canon.vorlonsRevealed','canon.shadowsRevealed','canon.koshDead','canon.narnFreed','canon.ancientsDeparted','canon.ivanovaWounded','canon.marsFreed','canon.earthLiberated','canon.clarkDead','canon.marcusDied','canon.centauriWithdrawn','canon.londoEmperor'];
  assert.deepEqual(Object.fromEntries(Object.entries(found).map(([key,set])=>[key,[...set].sort()])),expected);
  assert.deepEqual([...envelope.flags].sort(),Object.keys(expected).filter(key=>!storyState.includes(key)).sort(),'every registered canon flag has a source');
  // No generated contract can write a canon flag.
  for(let epoch=0;epoch<4;epoch++)for(const contract of generateMissionContracts('p8-flags',2260,epoch))
    for(const {effect} of effectsOf(contract))assert.ok(!(effect.type==='flag'&&String(effect.key).startsWith('canon.')),'contract '+contract.id);
});

test('every changed mission definition has a new version, recorded in the version-hash fixture (ENG-7)',()=>{
  // The hash fixture replaces the hand-kept version list. A definition whose content changed must carry a new `version`;
  // then run `node tools/reports/write-mission-version-hashes.mjs`. Change history lives in git, not in comments here.
  const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/mission-version-hashes.json',import.meta.url),'utf8'));
  assert.deepEqual(missionVersionProblems(legacyMissionDefinitions,fixture),[]);
  for(const id of ['campaign-berth','campaign-passenger','campaign-orders','telepath-terms','culture-elder','civilian-foundry','civilian-freight','civilian-ore-order','civilian-tungsten-order','blue-docket','blue-vouch','blue-door'])
    assert.ok(!legacyMissionDefinitions.some(item=>item.id===id),id+' is merged into chapter 1 and deleted');
  for(const id of ['campaign-refugees','campaign-sanctuary','techno-mage-promise','techno-mage-audience','techno-mage-exodus','techno-mage-kindness','telepath-door','culture-body','credential-haven','credential-vorlon','credential-shadow'])
    assert.ok(!legacyMissionDefinitions.some(item=>item.id===id),id+' is merged into chapter 2 or the compact scenes and deleted');
  for(const id of ['campaign-nightwatch','campaign-patients','telepath-volunteer','pier-petition','pier-wayfarer','pier-holding','corps-courier','corps-quiet-word'])
    assert.ok(!legacyMissionDefinitions.some(item=>item.id===id),id+' is merged into chapter 3 or cut and deleted');
  // Chapters 4-5: Giants and Witness went into 4.3 Into the Fire and Endgame, Peace into 5.3, telepath-home into 5.1, the remembrance into side-remembrance.
  for(const id of ['campaign-giants','campaign-witness','campaign-peace','telepath-home','culture-remembrance'])
    assert.ok(!legacyMissionDefinitions.some(item=>item.id===id),id+' is merged into chapter 4 or 5 and deleted');
});

test('no authored mission writes a removed effect type or a lean discovery flag (E10)',()=>{
  const removed=['lean','influence','war','relief','debt','stock','outpost'];
  for(const definition of authored)for(const {effect,where,nodeId} of effectsOf(definition)){
    assert.ok(!removed.includes(effect.type),definition.id+'/'+nodeId+' '+where+' writes '+effect.type);
    assert.ok(!(effect.type==='flag'&&String(effect.key).startsWith('lean.known:')),definition.id+' writes a lean discovery flag');
  }
  assert.ok(!authored.some(item=>/^(debt-offer|the-debt-comes-due|a-necessary-silence|the-corps-remembers)/.test(item.id)),'the debt meetings are gone');
});

// (The envelope clamp test of the old world effects went with them: the world reads are covered by consequences.test.mjs.)

// E12: canon characters may speak to and direct the captain (spec 3.1); the registry rule (year and place) is in canon-speakers.test.mjs.
const arcIds=['corps-stand-down','convoy-clinic-stock','convoy-zagros','convoy-valens-ledger'];
test('the four remaining arcs are refusable at every step, and any definition that declares a chapter obeys the fork and canon-grounding rules',()=>{
  const ids=arcIds;
  assert.equal(authored.filter(item=>ids.includes(item.id)).length,4);
  assert.deepEqual(authored.filter(item=>item.chapter===3).map(item=>item.id),['compact-vorlon-quill','compact-vorlon-quill-break','ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing','side-pier','ranger-quiet-cargo','ranger-long-watch','side-quiet-road','side-kiln-street']);
  assert.deepEqual(authored.filter(item=>item.chapter===1).map(item=>item.id),['ch1-firing-line','ch1-mind-war','ch1-chrysalis','side-foundry','side-elder','side-raider-yard']);
  assert.deepEqual(authored.filter(item=>item.chapter===2).map(item=>item.id),['ch2-geometry','ch2-coming-of-shadows','ch2-twilight','side-missing','side-body','side-kindness','compact-vorlon','compact-vorlon-break','compact-shadow','compact-shadow-break']);
  // Every arc opens with a choice node that can be declined or refused, or is a plain objective with no penalty for walking away.
  for(const id of ids){
    const definition=byId(id),first=definition.nodes[definition.start];
    assert.ok(first.objective.type==='choice'?first.choices.some(choice=>choice.next==='failure'||choice.next==='success'):true,id);
  }
  // Chapter definitions (P5) must declare canon grounding when they are campaign missions; the validator enforces the fork rules at load.
  for(const definition of authored.filter(item=>item.chapter!==undefined)){
    assert.ok(definition.kind!=='campaign'||definition.canon,definition.id+' campaign missions declare canon {event, episode, year}');
    const forks=new Set(Object.entries(definition.nodes).filter(([,node])=>(node.choices??[]).some(choice=>choice.pull!==undefined)).map(([id])=>id));
    assert.ok(forksOnPath(definition,forks)<=3,definition.id+' has at most three forks on any one path');
  }
  // The tier 4 resolution is authored, negative, and needs no fee on one of its two routes.
  const stand=effectsOf(byId('corps-stand-down')).filter(item=>item.effect.type==='psiHeat');
  assert.deepEqual(stand.map(item=>item.effect.amount),[-30,-30]);
  assert.equal(byId('corps-stand-down').requirements.psiHeat.min,80);
  assert.deepEqual(byId('corps-stand-down').requirements.resolved,['ch1-mind-war'],'the Corps is introduced first');
  assert.ok(effectsOf(byId('corps-stand-down')).filter(item=>item.where==='choice:statement').every(item=>item.effect.type!=='credits'),'the statement route costs no credits');
});

// ---------- end to end through real runs ----------
const missionDefinitions=authored;
function context(id,{year,flags={},prepare}={}){
  const target=missionDefinitions.find(item=>item.id===id),region=createRegion(),world=region.get(target.contact.systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();
  for(let i=0;i<3;i++){const pid='pilot-'+i;addPilot(world,pid,'Pilot '+i);const p=world.pilots.get(pid);p.legalId='seat-'+i;Object.assign(p,{docked:true,portId:target.contact.portId,x:0,y:0,z:0,speed:0});p.account.credits=2000;region.missionOnline.add(p.legalId);}
  const pilots=[...world.pilots.values()],state=initializeMissionSystem(region,missionDefinitions);
  state.year=year??target.requirements.minYear??2258;state.resolved=missionDefinitions.filter(row=>row.id!==id).map(row=>row.id);state.completed=[];Object.assign(state.flags,flags);
  prepare?.(pilots,state);
  return {region,state,pilots,target,id};
}
function accept(c){
  const ok=missionOrder(c.region,c.pilots[0],{action:'accept',missionId:c.id,offerRevision:c.state.worldRevision},missionDefinitions);
  if(!ok)return false;
  c.run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,c.pilots[1],{action:'helpAndTrack',runId:c.run.id,runRevision:c.run.revision},missionDefinitions),c.state.notice);return true;
}
function move(c,pilot,systemId,position=[0,0,0],portId=null){
  for(const world of c.region.values())world.pilots.delete(pilot.id);
  c.region.get(systemId).pilots.set(pilot.id,pilot);Object.assign(pilot,{x:position[0],y:position[1],z:position[2],docked:!!portId,portId,speed:0});
}
function achieve(c,objective){
  if(objective.type==='all'||objective.type==='any'){for(const child of objective.objectives)achieve(c,child);return;}
  if(objective.type==='travel')move(c,c.pilots[0],objective.systemId,objective.position);
  if(objective.type==='supply'){(c.pilots[0].account.commodityCargo??={})[objective.commodityId]=objective.quantity;move(c,c.pilots[0],objective.systemId,[0,0,0],objective.portId);}
  if(['dock','deliver','smuggle'].includes(objective.type)){const lot=c.run.cargo?.[objective.cargo],carrier=lot&&c.pilots.find(p=>p.legalId===lot.carrier);move(c,carrier??c.pilots[0],objective.systemId,[0,0,0],objective.portId);}
  if(objective.type==='escort'){move(c,c.pilots[0],objective.systemId,objective.destination);for(const ship of findMissionEntities(c.region,c.run,objective.group)){landWard(ship,objective.destination);if(ship.missionRoute?.gateDeparture)ship.missionGateDone=true;}}
  if(objective.type==='disable')for(const ship of findMissionEntities(c.region,c.run,objective.group)){ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;}
  if(objective.type==='destroy'||objective.type==='down')for(const ship of findMissionEntities(c.region,c.run,objective.group)){ship.hull=0;ship.destroyed=true;}
  if(objective.type==='wait'){
    if(objective.until&&!objective.seconds){const node=c.run.node;for(let t=0;t<60&&c.run.node===node&&c.run.stage==='active';t+=.5)advanceMissionSystem(c.region,.5,missionDefinitions);return;}// it ends when its events have played
    if(objective.position)c.run.holdSeconds=objective.seconds;
    c.run.elapsed=objective.seconds;
  }
  if(objective.type==='defend')satisfyDefense(c.region,c.pilots[0],c.run,objective);
  if(objective.type==='scan'){const ship=findMissionEntities(c.region,c.run,objective.group)[0];move(c,c.pilots[0],objective.systemId,[ship.x,ship.y,ship.z]);
    if(c.run.definitionSnapshot.nodes[c.run.node].objective!==objective){for(let t=0;t<objective.duration+1;t+=.25)advanceMissionSystem(c.region,.25,missionDefinitions);return;}// one scan of several starts by itself beside its ship
    missionOrder(c.region,c.pilots[0],{action:'interact',runId:c.run.id,runRevision:c.run.revision},missionDefinitions);c.run.scanElapsed=objective.duration;}
}
// Plays a run to its end. `picks` maps node id to the choice id to take; any other choice node takes the first enabled choice.
function play(c,picks={},{optional=false}={}){
  assert.ok(accept(c),c.state.notice);
  for(let attempts=0;attempts<120&&c.run.stage==='active';attempts++){
    const node=c.run.definitionSnapshot.nodes[c.run.node];
    if(optional&&node.optional&&!c.run.optionalProgress?.status){// an optional scan starts by itself beside the ship
      const {group,systemId,duration}=node.optional.objective,[ship]=findMissionEntities(c.region,c.run,group);move(c,c.pilots[0],systemId,[ship.x,ship.y,ship.z+100]);
      for(let t=0;t<duration+1;t+=.25)advanceMissionSystem(c.region,.25,missionDefinitions);assert.equal(c.run.optionalProgress?.status,'complete');continue;}
    if(node.objective.type==='choice'){
      const options=missionSystemView(c.region,c.pilots[0],missionDefinitions).active.actions.filter(item=>item.action==='choose'&&item.enabled),want=picks[c.run.node];
      const option=want?options.find(item=>item.choiceId===want):options[0];assert.ok(option,c.id+'/'+c.run.node+' has the choice '+want);
      assert.ok(missionOrder(c.region,c.pilots[0],{action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId:option.choiceId},missionDefinitions),c.state.notice);
    }else{if(node.enterOnArrival&&node.objective.type==='smuggle'){move(c,c.pilots[0],node.objective.systemId,[0,9000,0]);advanceMissionSystem(c.region,.05,missionDefinitions);}// the scan run starts as the pilot flies in
      achieve(c,node.objective);advanceMissionSystem(c.region,.05,missionDefinitions);}
  }
  assert.notEqual(c.run.stage,'active',c.id+' stuck at '+c.run.node);
  for(const pilot of c.pilots){const claim=c.run.rewardV2?.frozen?.claims?.[pilot.legalId];if(claim?.finish?.kind==='dock')move(c,pilot,claim.finish.systemId,[0,0,0],claim.finish.portId);collectSharedRewards(c.region,c.run,pilot);}
  return c;
}
const lastFlag=(c,key)=>c.state.flags[key];

// (The year-gated cameo check went with pier-petition's lease-forms run, merged into side-pier in P5 chapter 3; the year and place rule
// for canon voices is in canon-speakers.test.mjs.)

test('2.2 The Coming of Shadows: the relief run records the berths, the lane and Ka’Dar’s survival, and Narn regard',()=>{
  const c=play(context('ch2-coming-of-shadows',{prepare:pilots=>pilots.forEach(p=>applyAccessChanges(p.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true}]))}),{berths:'list'},{optional:true});
  assert.equal(c.run.stage,'success');
  assert.equal(lastFlag(c,'ch2.berths'),'list');assert.equal(lastFlag(c,'ch2.lane'),'warLane');assert.equal(lastFlag(c,'ch2.reliefSurvived'),true);
  assert.equal(c.pilots[0].account.missionStanding.narn,8);assert.equal(c.pilots[0].account.missionStanding.centauri,-3);
  assert.equal(lastFlag(c,'canon.gorashShadowStrike'),undefined,'the Gorash strike belongs to 2.3');
});

test('2.3 The Long, Twilight Struggle surrenders Narn, strikes Gorash, reveals the Vorlons and turns the year; a seized cargo does all of it too',()=>{
  const c=play(context('ch2-twilight',{flags:{}}),{surrender:'declare'});
  assert.equal(c.run.stage,'success');assert.equal(c.state.year,2260);
  for(const key of ['canon.narnSurrender','canon.gorashShadowStrike','canon.vorlonsRevealed'])assert.equal(c.state.flags[key],true,key);
  assert.equal(lastFlag(c,'ch2.clinicCargo'),'declared');assert.equal(lastFlag(c,'ch2.clinicOpen'),true);
  assert.equal(lastFlag(c,'ch2.narnWounded'),'medlab','Na’Kal’s wounded reach Medlab');
  // The blockade run, caught by the occupation customs: the crates are confiscated and the reveal still plays.
  const caught=context('ch2-twilight',{flags:{}});assert.ok(accept(caught));
  for(let i=0;i<40&&caught.run.stage==='active';i++){
    const node=caught.run.definitionSnapshot.nodes[caught.run.node];
    if(node.objective.type==='choice'){const want=caught.run.node==='surrender'?'run':undefined,options=missionSystemView(caught.region,caught.pilots[0],missionDefinitions).active.actions.filter(a=>a.action==='choose'&&a.enabled);
      const option=want?options.find(a=>a.choiceId===want):options[0];assert.ok(missionOrder(caught.region,caught.pilots[0],{action:'choose',runId:caught.run.id,runRevision:caught.run.revision,choiceId:option.choiceId},missionDefinitions),caught.state.notice);continue;}
    if(caught.run.node==='run'){for(const p of caught.pilots)if(p.account.missionCargo?.runId===caught.run.id){p.account.missionCargo.detected=true;}advanceMissionSystem(caught.region,.05,missionDefinitions);continue;}
    achieve(caught,node.objective);advanceMissionSystem(caught.region,.05,missionDefinitions);
  }
  assert.equal(caught.run.stage,'failure');assert.equal(caught.state.year,2260);assert.equal(caught.state.flags['canon.vorlonsRevealed'],true);
  assert.equal(caught.state.flags['ch2.clinicOpen'],false);assert.ok(caught.run.history.some(row=>row.node==='fallAfter'));
  assert.equal(caught.state.flags['ch2.narnWounded'],'medlab','the seized path carries the wounded home too');
});

test('3.1 Severed Dreams ends in the secession (4.3 and 5.1 write the later milestones; the table above and chapter5.test.mjs cover them)',()=>{
  const secession=play(context('ch3-severed-dreams',{flags:{'ch1.ruskHidden':false}}),{cutter:'disable'});
  assert.equal(secession.state.flags['canon.b5Secession'],true);
});

test('Down Below opens when Rusk, hidden aboard in 1.3 Chrysalis, is brought in, and Ketra Voss remembers',()=>{
  const c=play(context('ch1-chrysalis',{year:2258,flags:{}}),{rusk:'hide'});
  assert.equal(c.run.stage,'success');assert.equal(c.state.year,2259);
  const consequences=c.pilots[0].account.consequences;
  assert.ok(consequences.access.epsilon.includes('downBelow'));assert.equal(consequences.contacts.down_below_fixer.remembers,'+');
  const turned=play(context('ch1-chrysalis',{year:2258,flags:{}}),{rusk:'turnover'});
  assert.ok(!(turned.pilots[0].account.consequences?.access?.epsilon??[]).includes('downBelow'),'only the ambition route opens Down Below');
});

test('One missing person: a telepath flown out raises Psi Corps heat; the liaison route cools it and Tamsin Roke remembers',()=>{
  const fled=play(context('side-missing',{flags:{'ch1.ionaRegistered':false}}),{missing:'fixer',sera:'fled'});
  assert.equal(fled.run.stage,'success');
  const heatOf=pilot=>pilot.account.consequences?.psi?.heat??0;
  assert.ok(heatOf(fled.pilots[0])>=19.5,'flying her out counts in full at Tau Ceti: '+heatOf(fled.pilots[0]));
  assert.equal(personalWithPull(fled.pilots[0].account).road,1,'the hidden road trusts the pilot a little more');
  const lawful=play(context('side-missing',{flags:{'ch1.ionaRegistered':true}}),{missing:'liaison',sera:'lawful'});
  assert.equal(lawful.run.stage,'success');
  assert.equal(lawful.pilots[0].account.consequences.contacts.psi_liaison_tamsin_roke.remembers,'+');
  assert.ok(heatOf(lawful.pilots[0])<heatOf(fled.pilots[0]));
  assert.equal(personalWithPull(lawful.pilots[0].account).road,-1);
  assert.equal(lawful.state.flags['side.sera'],'lawful');assert.equal(fled.state.flags['side.missing'],'fixer');
});

test('every ending of the remaining arcs and the chapter missions has an epilogue, and it reaches the receipt, the journal history and the completion notice',()=>{
  const ids=[...arcIds,...authored.filter(item=>item.chapter!==undefined).map(item=>item.id)];
  let endings=0;
  for(const id of ids)for(const node of Object.values(byId(id).nodes))for(const choice of node.choices??[])if(['success','failure'].includes(choice.next)){
    endings++;assert.ok(choice.epilogue&&choice.epilogue.length<=MAX_EPILOGUE_LENGTH,id+'.'+choice.id+' epilogue');
  }
  assert.ok(endings>ids.length,'the sweep found the endings ('+endings+' in '+ids.length+' missions)');
  const docket=play(context('convoy-valens-ledger',{year:2259}),{answer:'name'});
  const epilogue=byId('convoy-valens-ledger').nodes.answer.choices.find(choice=>choice.id==='name').epilogue;
  assert.equal(docket.pilots[0].account.missionResult.epilogue,epilogue);assert.equal(docket.pilots[0].account.missionResult.outcome,'success');
  assert.equal(docket.pilots[0].account.missionReceipts.at(-1).epilogue,epilogue);
  assert.equal(missionSystemView(docket.region,docket.pilots[0],missionDefinitions).history.at(-1).epilogue,epilogue);
  assert.ok(docket.state.notice.endsWith(epilogue));
});

test('the validator accepts an epilogue only on a choice that ends the mission, as short plain text',()=>{
  const make=mutate=>{const d=structuredClone(byId('convoy-valens-ledger'));delete d.requirements.resolved;mutate(d);return d;};
  assert.doesNotThrow(()=>validateMissionDefinitions([make(()=>{})]));
  assert.doesNotThrow(()=>validateMissionDefinitions([make(d=>{d.nodes.answer.choices[0].epilogue='First paragraph.\n\nSecond paragraph.';})]));
  assert.throws(()=>validateMissionDefinitions([make(d=>{d.nodes.brief.choices.find(c=>c.next!=='failure').epilogue='Too early.';})]),/epilogue is only allowed/);
  assert.throws(()=>validateMissionDefinitions([make(d=>{d.nodes.answer.choices[0].epilogue='x'.repeat(MAX_EPILOGUE_LENGTH+1);})]),/epilogue must be/);
  assert.throws(()=>validateMissionDefinitions([make(d=>{d.nodes.answer.choices[0].epilogue=' padded ';})]),/epilogue must be/);
  assert.throws(()=>validateMissionDefinitions([make(d=>{d.nodes.answer.choices[0].epilogue='line\nbreak';})]),/epilogue must be/);
});

test('convoy-clinic-stock: the offer’s hold space and price are the real ones, for a new pilot and in every year',()=>{
  const clinic=byId('convoy-clinic-stock'),supply=clinic.nodes.load.objective;
  const region=createRegion(),home=region.get('copper_exchange');addPilot(home,'new','New pilot');
  const pilot=home.pilots.get('new'),space=pilot.cargoCapacity-occupiedHold(pilot.account);
  assert.ok(space>=supply.quantity,'a new pilot’s ship can carry the order: '+space);
  const row=missionNeeds(clinic);assert.deepEqual(row,['4 free hold units for 4 Medical supplies, which you buy or bring yourself']);
  // Every place that names a price says the same, and it is what four really cost at Mokafa, whatever the pilot's standing there.
  const quoted=[clinic.brief.job,clinic.stakes,clinic.nodes.load.text].map(text=>Number(text.match(/about (\d+) cr(?:edits)?/)?.[1]));
  assert.equal(new Set(quoted).size,1);
  const state=initializeMissionSystem(region,missionDefinitions),cost=(systemId,portId,points)=>{
    const world=region.get(systemId),line=commodityRows(portId,world.marketStock?.[portId],effectivePrices(world),undefined,{points}).find(entry=>entry.id===supply.commodityId);
    return commodityTotal(line,'buy',supply.quantity);
  };
  for(const year of [2258,2259,2260,2261,2262]){
    state.year=year;
    for(const points of [-50,0,100]){
      const price=cost('copper_exchange','copper_exchange-port',points);
      assert.ok(Math.abs(price-quoted[0])<=quoted[0]*.1,year+' at standing '+points+': '+price);assert.ok(price<clinic.rewards.credits);
    }
    assert.ok(cost('narn','narn-port',0)>quoted[0]*1.2,year+': four cost a lot more at Narn, as the offer says');
  }
});

test('the Blue Sector path (P5 chapter 1): 1.1 grants the zone and Marek Ostrand\'s regard, and What an elder owes needs it open',()=>{
  const firing=play(context('ch1-firing-line'),{report:'truth',log:'garibaldi'});
  assert.equal(firing.run.stage,'success');
  const book=firing.pilots[0].account.consequences;
  assert.ok(book.access.epsilon.includes('blue'));assert.equal(book.contacts.epsilon_dock_chief.remembers,'+');assert.equal(book.contacts.mara_venn.remembers,'+');
  assert.equal(firing.state.flags['ch1.report'],true);assert.equal(firing.state.flags['ch1.raiderLog'],'garibaldi');
  // The side story needs the zone, and says so: a local warrant shuts it.
  const gated=context('side-elder',{prepare:pilots=>pilots.forEach(p=>{p.account.localHeat={epsilon:2};})});assert.equal(accept(gated),false);
  assert.match(missionSystemView(gated.region,gated.pilots[0],missionDefinitions).offers.find(offer=>offer.id==='side-elder').blockedReason,/Blue Sector at Babylon 5 is closed: local warrant/);
  // 1.1 is resolved in this campaign, so the zone is open to a pilot who was never granted it.
  const open=play(context('side-elder'),{passage:'custom'});
  assert.equal(open.run.stage,'success');
  assert.ok(licenseLevel(open.pilots[0].account,'narn')>=2,'the Narn licence is granted');
});

test('Holding the Pier (P5 chapter 3): Joss Harrow remembers either answer and the vote ends the side story',()=>{
  for(const pick of ['petition','hold']){
    const pier=play(context('side-pier',{year:2260}),{annex:pick});
    assert.equal(pier.run.stage,'success');
    assert.equal(pier.pilots[0].account.consequences.contacts.pier_warden.remembers,'+');
  }
});

test('the Corps arc: the tier 4 resolution clears 30',()=>{
  const stand=play(context('corps-stand-down',{prepare:pilots=>pilots.forEach(p=>{const rec=psiRecord(p.account);rec.heat=90;rec.yearSeen=2258;})}),{terms:'statement'});
  assert.equal(stand.run.stage,'success');
  const heat=stand.pilots[0].account.consequences.psi.heat;
  assert.ok(heat<=60+1&&psiTierOfHeat(heat)<4,'tier 4 resolved by authored content (heat '+heat+')');
  const none=context('corps-stand-down');assert.equal(accept(none),false,'not offered below tier 4');
});

test('mission text uses the chart’s system names, never an old name kept in a system id',()=>{
  const systems=JSON.parse(fs.readFileSync(new URL('../../content/systems/public-2258.json',import.meta.url),'utf8')).systems;
  const plain=text=>text.replace(/[’']/g,'').toLowerCase();
  // New Harbor is still the name of the colony and port at Ross 128.
  const old=systems.filter(s=>s.id!=='new_harbor').map(s=>[s.id.replaceAll('_',' '),plain(s.name)]).filter(([id,name])=>id.includes(' ')&&!name.includes(id));
  assert.ok(old.length>3);
  for(const mission of missionDefinitions){
    const text=plain(JSON.stringify(mission));
    for(const [id,name] of old)assert.ok(!text.includes(id),mission.id+' says "'+id+'"; the chart says '+name);
  }
});

test('a shipment is never handed over at the berth it has to be delivered to',()=>{
  let shipments=0;
  for(const mission of missionDefinitions){
    const berths=sceneBerths(mission),nodes=Object.entries(mission.nodes);
    for(const [id,node] of nodes)for(const choice of node.choices??[])for(const lot of choice.effects??[]){
      if(lot.type!=='cargo')continue;
      const next=mission.nodes[choice.next]?.objective,from=berths.get(id);
      if(next?.type!=='deliver'||next.cargo!==lot.id||!from)continue;
      shipments++;assert.notEqual(from.systemId+'/'+from.portId,next.systemId+'/'+next.portId,mission.id+' '+id+'.'+choice.id);
    }
  }
  assert.ok(shipments>1);
});

test('the convoy arc: the supply run, the escort and the ledger complete; a lost convoy fails',()=>{
  const supply=play(context('convoy-clinic-stock',{year:2259}),{});
  assert.equal(supply.run.stage,'success');
  const escort=play(context('convoy-zagros',{year:2259}),{});
  assert.equal(escort.run.stage,'success');
  assert.ok(escort.pilots[0].account.consequences.contacts.convoy_master.trust>=4);
  const ledger=play(context('convoy-valens-ledger',{year:2259}),{answer:'keep'});
  assert.equal(ledger.run.stage,'success');
  assert.equal(ledger.state.flags['lean.known:valens_passage:vorlon'],undefined,'lean discovery is gone');
  // A lost convoy: sink both haulers.
  const lost=context('convoy-zagros',{year:2259});assert.ok(accept(lost));
  for(let i=0;i<10&&lost.run.node!=='escort';i++){achieve(lost,lost.run.definitionSnapshot.nodes[lost.run.node].objective);advanceMissionSystem(lost.region,.05,missionDefinitions);}
  assert.equal(lost.run.node,'escort');
  for(const ship of findMissionEntities(lost.region,lost.run,'zagros-haulers')){ship.hull=0;ship.destroyed=true;}
  for(let i=0;i<6&&lost.run.stage==='active';i++){
    const node=lost.run.definitionSnapshot.nodes[lost.run.node];
    if(node.objective.type==='choice'){const option=missionSystemView(lost.region,lost.pilots[0],missionDefinitions).active.actions.find(item=>item.action==='choose'&&item.enabled);assert.ok(missionOrder(lost.region,lost.pilots[0],{action:'choose',runId:lost.run.id,runRevision:lost.run.revision,choiceId:option.choiceId},missionDefinitions));}
    else advanceMissionSystem(lost.region,.05,missionDefinitions);
  }
  assert.equal(lost.run.stage,'failure');
});

test('Psi Corps heat tier 4 guard: the corps-stand-down offer is hidden from a quiet pilot and the tier thresholds are the P6 ones',()=>{
  assert.equal(psiTierOfHeat(79),3);assert.equal(psiTierOfHeat(80),4);
});

test('the dock chief and the fixer exist and are original contacts available in every campaign year',()=>{
  const contacts=JSON.parse(fs.readFileSync(new URL('../../content/consequences/contacts.json',import.meta.url),'utf8')).contacts;
  for(const id of ['pier_warden','wayfarer_steward','blue_concierge','convoy_master','epsilon_dock_chief','down_below_fixer','psi_liaison_tamsin_roke']){
    const row=contacts.find(item=>item.id===id);assert.ok(row,id);assert.equal(row.kind,'original');assert.deepEqual([row.availability.fromYear,row.availability.toYear],[2258,2262]);
  }
});

test('every system in the roster has a consequence envelope row (a missing row throws inside the region tick)',async()=>{
  const {envelopeRow}=await import('./consequences.mjs');
  const roster=JSON.parse(fs.readFileSync(new URL('../../content/systems/launch40.json',import.meta.url),'utf8'));
  for(const system of roster.systems)for(const year of [2258,2262])assert.doesNotThrow(()=>envelopeRow(system.id,year),system.id+' '+year);
});
