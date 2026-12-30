import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {EXTRA_TRIGGERS,eventClock,extraTriggerMet,noteEventFired,stageReady} from './event-triggers.mjs';
import {isContactEffect,contactPair,applyContactEffect,showContactEffect} from './mission-contact-effects.mjs';
import {recordMissionBeat} from './mission-beats.mjs';
import {nextScoredCue,nodeMusicView,nodeShakeView} from './node-presentation.mjs';
import {gateHopProgress,pendingStop} from './ward-report.mjs';
import {ESCORT_RANGE,escortWardLine,wardGateHop,applyMissionEffect,cargoPickupPilot,landCargo,trackCargo,restoreCargo,findMissionEntities,proximityAnchor,migratePendingEscortGrace,missionPilotKey,missionPilots,missionTransaction,moveMissionEntities,pruneMissionLeftovers,releaseSpentMissionGroups,retireMissionEntities,rememberMissionEntities} from './mission-scenarios.mjs';
import {defenseResult,settleGridBonus,gridBonusCredits,gridTimeLeft} from './mission-defense.mjs';
import {stepDesignation} from './target-designation.mjs';
import {currentGateLayout} from './gate-frame.mjs';
import {locate,pilotSystemId} from './regional.mjs';
import {sellerFor,sourceText} from './contract-supply.mjs';
import {refreshSceneHold} from './mission-scene-hold.mjs';
import {worldsOf} from './hyperspace.mjs';
import {buildMissionResult,storeMissionResult,choiceCardFacts,shareRemembered} from './mission-result.mjs';
import {stepQuietReturns} from './story-quiet.mjs';
import {captureCampaignDispatchState,recordCampaignDispatchTransitions,reconcileRunDispatch} from './campaign-dispatches.mjs';
import {personalWithPull,testPullPredicate,testCompactPredicate,pullRequirementText,compactRequirementText,recordPullChoice,missionPull,pullHint,applyPull,isGeneratedMission,pullIsEmpty} from './pull.mjs';
import {peekAccountConsequences,testContactPredicate,testRememberPredicate,contactById,contactRequirementText,applyAccessChanges,testAccessPredicate,accessRequirementText,accountAccessContext,setWorldAccessContext} from './consequences.mjs';
import {settleContactRelationships,contactWorkBlock} from './contact-relationships.mjs';
import {settlePsiMission,testPsiHeatPredicate,psiRequirementText} from './psi-heat.mjs';
import {installPriceLayers} from './war-economy.mjs';
import {securityOf,addLocalEffect,effectText,missionLocalEffect,contractsDone,recordContractWork,MAX_ACTIVE_CONTRACTS} from './local-effects.mjs';
import {settleStanding,standingPreview,contractStandingNote} from './mission-standing-effects.mjs';
import {contractChanges} from './contract-changes.mjs';
import {standingOf} from './faction-standing.mjs';
import {navalQualificationReason} from './naval-commissions.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {combatRecord} from './pilot-record.mjs';
import {stepWaves,markStep} from './mission-effects.mjs';
import {burnOut} from './ground-building.mjs';
import {lureSpec,stepLure,turnedAway} from './mission-lure.mjs';
import {settledFlag} from './mission-resources.mjs';
import {stepStandoff,standoffView,standoffRows} from './mission-standoff.mjs';
import {counterView,stepCounter} from './mission-counter.mjs';
import {chooseVoices} from './node-voices.mjs';
import {contractEdition} from './contract-bounty.mjs';
import {offerRewards,optionalPay,settleRunBonuses} from './run-bonuses.mjs';
import {toldRewards} from './gear-offer.mjs';
import {perDefinition} from './derived-cache.mjs';
import {noteDrivenOff} from './rivals.mjs';
import {settleSurvivorBonus,survivorCredits} from './survivor-bonus.mjs';
import {noteRunCareer} from './pilot-career.mjs';
import {bountyAt,rankOfAccount,levelOfAccount,pickedLevel,pickRange,validPick,scaledCredits,memberBaseCredits,lethalityPay,tierGear,gearRoll,contractOpposition,threatSummary,settleContractLevel} from './combat-rank-scaling.mjs';
import {supplyAmount,supplyProgress,supplyTask,supplyCarrier,consumeSupply,supplyOfferBlock} from './mission-supply.mjs';
import {initializeSharedRewards,admitSharedRewards,finalizeSharedRewards,collectSharedRewards,sharedClaimView,applyPermitChanges,gearRewardDue,missionTrainingXp} from './mission-shared-rewards.mjs';
import {awardTrainingXp} from './pilot-training-account.mjs';
import {settleChapterReset} from './pilot-training-resets.mjs';
import {CHAPTER_UNIQUE_PORT,settleChapterUnique} from './chapter-uniques.mjs';
import {applyGrants,grantMark} from './mission-grants.mjs';
import {applyRoads} from './mission-lanes.mjs';
import {compactEndedRuns,COMPACT_INTERVAL_SECONDS} from './mission-compaction.mjs';
import {triggerMissionHails,announceMissionHail,livingSpeaker,closingHail,endHeardOnLanding,justSpoke} from './mission-hails.mjs';
import {oreMarker} from './ore-marker.mjs';
const PICKUP_ABSENT_GRACE_SECONDS=600;// nobody at the pickup berth for this long fails the node (MIS-8)
const REWARD_RETRY_SECONDS=10;// mission-clock seconds before a failed legacy payout is tried again (MIS-1)
import {buildMissionSteps,missionNeeds} from './mission-brief.mjs';
import {applyCampaignZones,firstCampaignYear} from './campaign-era.mjs';
import {scanSeconds,SCAN_WARNING_FACTOR,detectorObjective,optionalOpen} from './mission-detection.mjs';
import {coverOf,coverRow} from './mission-cover.mjs';
import {patienceSpent,stepInstruction,flightInTheWay} from './mission-step-rules.mjs';
import {inspectPatrolCargo,stepPatrolInspection} from './mission-inspection.mjs';
import {offerOf,sceneOf,openingOf,flightScene} from './mission-offers.mjs';
import {objectiveLabel,boardingLine,objectiveLine,clockSystem,clockElapsed,clockWaitsForLiftOff,shownClock,bareWait} from './mission-objective-lines.mjs';
import {advancePositionHold,waitResult,waitTarget,gateDepartureResult,failureTarget,holdRow,shipAtPlace} from './mission-objective-progress.mjs';
import {objectiveLeaves,scanLeaves,SCAN_RESTART_GAP,scanBlock,scanHeldForOptional,scanStarter,stopScan,scanRow} from './mission-scan.mjs';
import {failureRecord,previousFailure,lossPending} from './mission-objective-failure.mjs';
import {guardView} from './mission-guard.mjs';
import {areaRow} from './mission-area.mjs';
import {shroudTask} from './mission-shroud.mjs';
import {occupiedHold} from './cargo.mjs';
import {SCORE_RULES_VERSION,collectHits,trackPresence,scoreTick} from './contract-score.mjs';
import {venueOf,offerResident,leadText,leadReason} from './mission-venue.mjs';
import {recentSteps,storySoFar} from './mission-story.mjs';
import {venueCastFor,hearTopic} from './venue-cast.mjs';
import {wordOrder,wordVenue,wordJournal,guardedWord,unlockCourse} from './venue-word.mjs';
import {compactRole,compactPatron,compactSummary,compactOutcome,compactChoiceNote,permitFacts} from './compact-summary.mjs';
import {patronsDeparted} from './location-access.mjs';
import {occupationClashAdmission,requestOccupationClash} from './fleet-ops.mjs';
import {simNow} from './sim-random.mjs';
import {stationTargetsLeft} from './station-combat.mjs';
import {stepHailBursts} from './hail-burst.mjs';
import {clearStagingEffects,keepBorrowedShips,repairAttackedWards,restoreBorrowedShips,retryStep} from './retry-reset.mjs';
import {dropJoined} from './mission-waves.mjs';
import {stepScenery} from './falling-fire.mjs';
import {debrisFrontLine} from './debris-front.mjs';
import {pilotSheltered} from './scene-hold.mjs';
import {radioView} from './radio-silence.mjs';
import {eventActor} from './mission-compact-end.mjs';
import {applyCompactEnds} from './compact-break.mjs';

const distance=(pilot,position)=>Math.hypot(pilot.x-position[0],pilot.y-position[1],pilot.z-position[2]);
const alive=ship=>!ship.destroyed&&ship.hull>0;
// The names of the ships of a destroy, disable or down task that need no more shooting. A wreck that has been cleared away has no name left.
const outOfFight=(run,item,ships)=>['destroy','disable','down'].includes(item.type)?[...ships.filter(ship=>!alive(ship)||ship.disabled&&item.type!=='destroy').map(ship=>ship.name),...Array(Math.max(0,(run.groups[item.group]?.ids?.length??0)-ships.length)).fill('')]:[];
// Asked for each offer row of each snapshot: one table per list, made again when the list has changed its length or its last entry.
const dictionaries=new WeakMap();
function dictionary(definitions){
  let table=dictionaries.get(definitions);
  if(table?.length!==definitions.length||table.last!==definitions.at(-1))dictionaries.set(definitions,table={length:definitions.length,last:definitions.at(-1),byId:new Map(definitions.map(definition=>[definition.id,definition]))});
  return table.byId;
}
const berthName=(region,systemId,portId)=>region.get(systemId)?.sites.find(site=>site.id===portId)?.name || portId;
// E10: missions no longer move the world's influence, lean, war or relief; the world reads come from the canon envelope by year.
function installWorldContexts(region){
  for(const [id,world] of region){
    // P3: services read the world's year and canon flags through a getter, so a rolled-back graph is never stale.
    setWorldAccessContext(world,()=>region.missionGraph);
    // P5: world.priceLayers is derived on read from the same graph getter; never saved.
    installPriceLayers(world,()=>region.missionGraph);
    // World security (-3 to +3) is derived from the graph's local effects.
    Object.defineProperty(world,'security',{configurable:true,enumerable:false,get:()=>securityOf(region.missionGraph,world.systemId)});
  }
}
// The mission graph is the one owner of the campaign year and of campaign progress (completed, resolved, flags).
export function initializeMissionSystem(region,definitions){
  if(region.missionGraph){const cap=region.missionGraph.activeCap??4;if(!Number.isInteger(cap)||cap<1||cap>4)throw Error('Mission active cap must be 1–4.');installWorldContexts(region);return region.missionGraph;}
  validateMissionDefinitions(definitions);
  region.missionGraph={version:1,revision:0,worldRevision:0,tracked:{},serial:0,year:firstCampaignYear,runs:[],completed:[],resolved:[],flags:{},notice:''};
  installWorldContexts(region);applyCampaignZones(region);
  return region.missionGraph;
}
function current(state){return state.runs.find(run=>run.stage==='active');}
const v2=run=>run?.policyVersion===2;
const connectedPilots=region=>worldsOf(region).flatMap(world=>[...world.pilots.values()]).filter(p=>!region.missionOnline||region.missionOnline.has(missionPilotKey(p)));
// Everyone joins missions automatically (owner 2026-12-05). Story and shared missions take every connected pilot; contracts and compact scenes stay personal.
// A pilot who leaves is listed in run.optOut (bounded by the run's life and OPT_OUT_CAP) and is not added again until they join by choice.
const OPT_OUT_CAP=32;
const autoJoinable=run=>v2(run)&&run.stage==='active'&&!run.conversation&&!['contract','compact'].includes(run.definitionSnapshot?.kind);
const trackSlotFree=(state,key)=>{const id=state.tracked[key];return !id||state.runs.find(run=>run.id===id)?.stage!=='active';};
function addMember(state,run,pilot,key){
  if(run.members.some(member=>member.id===key))return false;
  run.members.push({id:key,name:pilot.name,paid:false,rank:rankOfAccount(pilot.account),level:levelOfAccount(pilot.account),consents:[]});run.revision++;
  if(trackSlotFree(state,key))state.tracked[key]=run.id;
  return true;
}
const needsAutoJoin=(state,pilots)=>state.runs.some(run=>autoJoinable(run)&&pilots.some(pilot=>{const key=missionPilotKey(pilot);return !run.members.some(m=>m.id===key)&&!run.optOut?.includes(key);}));
function autoJoin(state,pilots){
  let changed=false;
  for(const run of state.runs)if(autoJoinable(run))for(const pilot of pilots){const key=missionPilotKey(pilot);if(!run.optOut?.includes(key)&&addMember(state,run,pilot,key))changed=true;}
  if(changed)state.worldRevision++;
  return changed;
}
// Called when a pilot connects or reconnects (the server's admit hook): they become a member of every active shared mission they did not leave.
export function autoJoinMissions(region,pilots,commit){
  const state=region.missionGraph;if(!state||!needsAutoJoin(state,pilots))return false;
  missionTransaction(region,()=>{autoJoin(state,pilots);},commit);return true;
}
function conflictReason(state,definition){
 const active=state.runs.filter(run=>run.stage==='active');
 const legacy=active.find(run=>!v2(run));if(legacy)return 'Finish '+legacy.title+' before starting another operation.';
 if(active.length>=(state.activeCap??4))return 'The world already has '+(state.activeCap??4)+' active operations.';
 for(const run of active){const other=run.definitionSnapshot;if(run.definitionId===definition.id&&repeatable(definition))return 'You have already accepted this job.';
  if(other.concurrencyKey===definition.concurrencyKey)return 'Finish '+run.title+' before starting another operation in this arc.';
  const a=definition.resources,b=other.resources;
  if(a.writes.some(k=>b.writes.includes(k)||b.reads.includes(k))||b.writes.some(k=>a.reads.includes(k)&&!(k.startsWith('flag:')&&settledFlag(other,k.slice(5),state.flags))))return 'A shared world effect conflicts with '+run.title+'.';
 }
 return '';
}
const activeContracts=(state,key)=>state.runs.filter(run=>run.stage==='active'&&run.definitionSnapshot?.kind==='contract'&&run.members.some(member=>member.id===key)).length;
function finishFor(run,next){
 if(next==='failure')return run.definitionSnapshot.completion.failure;
 let finish=run.definitionSnapshot.completion.success[run.node];
 if(finish?.kind==='byPreviousNode'){const entry=[...run.history].reverse().find(row=>finish.options[row.node]);finish=finish.options[entry?.node];}
 if(!finish)throw Error('The mission has no authored completion policy.');return finish;
}
function permitConflict(definition,pilot){
  const compact=(definition.rewards?.permits??[]).find(p=>p==='vorlon'||p==='shadow');
  const existing=pilot.account.patrons?.compact;
  return compact&&existing&&existing!==compact?'Your existing '+existing+' compact conflicts with the '+compact+' compact offered here.':'';
}
// Contracts repeat as work; a compact scene repeats per pilot ("Not yet" keeps the broker's offer open; its own gate closes it).
const repeatable=definition=>definition.kind==='contract'||definition.kind==='compact';
// Is the offer over for good? `reopens`: only a success closes it; a pilot who refused, left or failed can be asked again.
const offerClosed=(definition,state)=>state.resolved.includes(definition.id)&&!repeatable(definition)&&!(definition.reopens&&!state.completed.includes(definition.id));
// Where `name` would meet this pilot now with a story they can take, or undefined.
export function openOfferBy(region,pilot,definitions,name){
  const state=region.missionGraph,definition=state&&definitions.find(row=>!row.retired&&!row.contract&&offerOf(row).by===name&&!requirement(row,state,pilot)&&!state.runs.some(run=>run.stage==='active'&&run.definitionId===row.id));
  return definition&&offerOf(definition);
}
function requiredIssuerWork(definition,account){
  const work=definition.requirements?.contractWork,info=definition.contract;
  if(!work)return 0;
  if(!info?.favour||work.issuer!==info.issuer?.id)return work.min;
  const points=standingOf(account,info.issuer.standing);
  return Math.min(work.min,points>=75?0:points>=40?1:work.min);
}
function requirement(definition,state,pilot){
  const reliefBlock=supplyOfferBlock(state,definition);if(reliefBlock)return reliefBlock;
  const navalBlock=navalQualificationReason(definition,pilot.account);if(navalBlock)return navalBlock;
  if(definition.contract?.relationship){
    const reason=contactWorkBlock(pilot.account,definition.contract.relationship,state.year);
    if(reason)return reason;
  }
  const conflict=permitConflict(definition,pilot);if(conflict)return conflict;
  if(definition.apart&&state.apart!==definition.id)return 'This flight starts from the Journal.';// apart-flight.mjs
  if(definition.retired)return 'This lead is closed.';// a retired story is never offered again; its stored runs finish
  const needs=definition.requirements??{};
  if((needs.completed??[]).some(id=>!state.completed.includes(id)))return 'Complete the earlier episode in this story first.';
  if((needs.resolved??[]).some(id=>!state.resolved.includes(id)))return 'Resolve the earlier episode in this story first.';
  if(state.year<(needs.minYear??2258))return 'This lead becomes available in '+needs.minYear+'.';
  if(state.year>(needs.maxYear??2262))return 'This lead belongs to an earlier historical phase.';
  if(needs.standing&&(pilot.account.missionStanding?.[needs.standing.faction]??0)<needs.standing.min)return 'Requires '+needs.standing.faction+' relationship '+needs.standing.min+' or higher (current '+(pilot.account.missionStanding?.[needs.standing.faction]??0)+').';
  // Personal gates read the pilot's live account, like standing; run.personal is only for in-run predicates.
  for(const kind of ['contactTrust','contactDebt','contactFlag'])if(needs[kind]&&!testContactPredicate(kind,needs[kind],peekAccountConsequences(pilot.account)))return contactRequirementText(kind,needs[kind]);
  if(needs.remembers&&!testRememberPredicate(needs.remembers,peekAccountConsequences(pilot.account)))return 'Needs '+(contactById(needs.remembers.id)?.name??needs.remembers.id)+' to '+(needs.remembers.remember==='+'?'remember you well':'remember you badly')+'.';
  // Zones read the live account, the world's canon flags and this pilot's local warrant (a held clearance zone reads as closed).
  if(needs.access){
    const personal=peekAccountConsequences(pilot.account),ctx=accountAccessContext(pilot.account,state,needs.access.stationId);
    if(!testAccessPredicate(needs.access,personal,ctx))return accessRequirementText(needs.access,personal,ctx);
  }
  // E1/E2: pull and compact read the pilot's live account, like the personal gates above.
  if(needs.pull&&!testPullPredicate(needs.pull,personalWithPull(pilot.account)))return pullRequirementText(needs.pull);
  if(needs.compact!==undefined&&!testCompactPredicate(needs.compact,personalWithPull(pilot.account)))return compactRequirementText(needs.compact);
  // requirements.when: any predicate, read against the live account and the world (year, flags, completed).
  if(needs.when!==undefined&&!testMissionPredicate(needs.when,state,{standing:pilot.account.missionStanding??{},personal:personalWithPull(pilot.account),groups:{},cargo:{}}))return 'This lead is not open to you yet.';
  const requiredWork=requiredIssuerWork(definition,pilot.account);
  if(needs.contractWork&&contractsDone(pilot.account,needs.contractWork.issuer)<requiredWork)return 'Finish '+requiredWork+' contracts for this issuer first (done '+contractsDone(pilot.account,needs.contractWork.issuer)+').';
  if(needs.psiHeat&&!testPsiHeatPredicate(needs.psiHeat,peekAccountConsequences(pilot.account)))return psiRequirementText(needs.psiHeat);
  if(needs.contractLevel!==undefined&&levelOfAccount(pilot.account)<needs.contractLevel)return 'Requires contract level '+needs.contractLevel+' (current '+levelOfAccount(pilot.account)+'). Finish other combat contracts to raise it.';
  if(needs.rank!==undefined&&combatRecord(pilot.account).rankLevel<needs.rank)return 'Requires combat rank level '+needs.rank+' (current '+combatRecord(pilot.account).rankLevel+').';
  if(offerClosed(definition,state))return 'This story has already been resolved.';
  return '';
}
// A pilot sees the contract as it stands at their picked level: at some levels a named captain leads the raiders (contract-bounty.mjs).
const viewedContract=(definition,pilot)=>definition.contract?.rankScaled?contractEdition(definition,pickedLevel(pilot.account),pilot.account):definition;
// Combat contracts show the viewing pilot's pay for their combat rank (combat-rank-scaling.mjs); everything else is unchanged.
function viewerRewards(definition,pilot){
  const rewards=offerRewards(toldRewards(definition,personalWithPull(pilot.account))),level=pickedLevel(pilot.account),credits=scaledCredits(definition,rewards.credits,level),gear=tierGear(definition,level),saved=rewards.perSurvivor;
  return credits===rewards.credits&&!gear?rewards:{...rewards,credits,...(gear&&{possibleGear:gear.text}),...(saved&&{perSurvivor:{...saved,credits:survivorCredits(definition,level)}})};
}
function viewerBrief(definition,shown){
  const {credits,perSurvivor}=definition.rewards;
  if(shown.credits===credits||!definition.brief.success)return definition.brief;
  let success=definition.brief.success.replace(credits+' cr',shown.credits+' cr');
  if(perSurvivor)success=success.replace('plus '+perSurvivor.credits+' cr','plus '+shown.perSurvivor.credits+' cr');
  return {...definition.brief,success};
}
// The level facts of a rank-scaled contract card: the pilot's contract level, what will be flown against and the pay and gear that follow it.
const scaledView=perDefinition((definition,level)=>{
  const gear=tierGear(definition,level);
  return {level,threat:threatSummary(contractOpposition(definition,level)),payMultiplier:lethalityPay(definition,level),...(gear&&{possibleGear:gear.text,...(gear.chance>=1&&{gearCertain:true})}),...(bountyAt(definition,level)&&{bounty:{captain:definition.contract.captain.name,hook:definition.contract.captain.hook}})};
});
// Where this pilot can buy what a supply step asks for (contract-supply.mjs sourceText); nothing for any other step.
function supplySources(definition,pilot,state,node){
  const items=(node?[node]:Object.values(definition.nodes)).map(entry=>entry.objective).filter(item=>item?.type==='supply');
  return items.map(item=>sourceText(pilot.account,item,state,systemNames,{elsewhere:!!definition.contract?.reliefIncidentId,fee:definition.rewards.credits,...(!node&&{purse:pilot.account.credits})})).filter(Boolean);
}
// A step that asks for goods nobody in the run has yet points at the seller this pilot knows, not at the port that wants them.
function supplySeller(region,run,definition,pilot,state,item){
  if(item.type!=='supply'||item.mined||item.commodityId==='ore')return;
  const loaded=worldsOf(region).some(world=>[...world.pilots.values()].some(other=>run.members.some(member=>member.id===missionPilotKey(other))&&supplyAmount(run,other.account,item)>=item.quantity));
  return loaded?undefined:sellerFor(pilot.account,item,state,{elsewhere:!!definition.contract?.reliefIncidentId,fee:definition.rewards.credits});
}
// Contracts terminal card facts: who posts it, the standing at stake and the local effect it leaves.
function contractView(definition,pilot,state){
  const info=definition.contract,issuer=info.issuer;
  const effect=info.effect&&effectText(info.effect,systemNames[info.effect.systemId]??info.effect.systemId);
  const work=definition.requirements?.contractWork,required=requiredIssuerWork(definition,pilot.account);
  const advantage=info.favour&&work&&required<work.min?'Standing benefit: '+(required===0?'prior issuer work waived':'requires '+required+' prior issuer contract')+'.':'';
  const note=[contractStandingNote(info,pilot.account),advantage].filter(Boolean).join(' ');
  return {issuer:issuer.name,issuerId:issuer.id,...(info.topic&&{topic:info.topic}),changes:contractChanges(definition,pilot.account),standingFaction:issuer.standing,standingNow:pilot.account.missionStanding?.[issuer.standing]??0,done:contractsDone(pilot.account,issuer.id),...(note&&{standingNote:note}),
    work:systemNames[info.workSystemId]??info.workSystemId,war:info.war,...(info.rankScaled&&{...scaledView(definition,pickedLevel(pilot.account)),...pickRange(pilot.account),current:levelOfAccount(pilot.account)}),jumps:info.jumps??0,risk:info.risk??'',...(state.runs.some(run=>run.stage==='active'&&run.definitionId===definition.id)&&{accepted:true}),...(effect&&{effect}),...(info.favour&&{favour:true}),
    active:state.runs.filter(run=>run.stage==='active'&&run.definitionSnapshot?.kind==='contract'&&run.members.some(member=>member.id===missionPilotKey(pilot))).length,cap:MAX_ACTIVE_CONTRACTS};
}
function memberPresence(region,member,run){
  if(v2(run)&&region.missionOnline&&!region.missionOnline.has(member.id))return;
  for(const world of worldsOf(region)){
    const pilot=[...world.pilots.values()].find(pilot=>missionPilotKey(pilot)===member.id);
    if(pilot)return {systemId:world.systemId,inTransit:Boolean(pilot.jump || pilot.hyper?.fight)};
  }
}
function onlineMember(region,member){return Boolean(memberPresence(region,member));}
function clearMissionCargo(region,run){
  for(const pilot of missionPilots(region,run))if(pilot.account.missionCargo?.runId===run.id)delete pilot.account.missionCargo;
}
function rewardOnline(region,run){
  for(const pilot of missionPilots(region,run)){
    const member=run.members.find(entry=>entry.id===missionPilotKey(pilot));
    if(pilot.account.missionCargo?.runId===run.id)delete pilot.account.missionCargo;
    if(member.paid)continue;
    const paid=memberBaseCredits(run,member)+(run.stage==='success'?(member.bonusCredits??0):Math.max(0,member.bonusCredits??0));
    if(!Number.isSafeInteger(paid)||paid<0)throw Error('Declared mission deductions exceed the payable fee.');
    const reward=run.definitionSnapshot?.rewards??{};
    let permitWarning='',granted=[];const permitsGranted=[],resultItems=[],resultLicenses=[];
    if(run.stage==='success'){
      const staged=applyPermitChanges(pilot.account,member.consequences,pilot);permitsGranted.push(...staged.granted);if(staged.warning)permitWarning=' '+staged.warning;
      applyRoads(pilot.account,member.consequences);
      granted=applyGrants(pilot,member.consequences,{runId:run.id,title:run.title,region});resultItems.push(...granted);
      if(reward.rewardFamily&&gearRewardDue(region,run)){
        const world=locate(region,pilot.id);if(!world.sealLoot)throw Error('The equipment reward adapter is unavailable.');
        const gear=world.sealLoot(pilot,{key:'mission:'+run.id,destination:run.definitionSnapshot.contact.portId,title:run.title,rewardFamily:reward.rewardFamily,odds:reward.odds,namedGear:reward.namedGear,immediate:true,defer:true});
        if(gear)resultItems.push({id:gear.id,name:gear.name,rarity:gear.rarity,category:gear.category,berth:run.definitionSnapshot.contact.portId,status:pilot.account.items?.some(item=>item.id===gear.id)?'received':'waiting'});
      }
      for(const permit of reward.permits??[]){
        const patrons=pilot.account.patrons??={};
        if(permit==='haven'){patrons.haven=true;permitsGranted.push(permit);}
        else if(!patrons.compact||patrons.compact===permit){patrons.compact=permit;permitsGranted.push(permit);}
        else permitWarning=' '+permit+' compact not granted: your existing '+patrons.compact+' compact remains. Repeat the credential when eligible.';
      }
      for(const license of reward.licenses??[]){const licenses=pilot.account.missionLicenses??={};licenses[license.vendor]=Math.max(licenses[license.vendor]??0,license.level);resultLicenses.push(license);}
    }
    const compactEnded=applyCompactEnds(pilot,member.consequences);// whatever the outcome: it was the pilot's act
    if(compactEnded)permitWarning+=' '+compactEnded;
    pilot.account.credits+=paid;
    const levelChange=settleContractLevel(pilot.account,run.definitionSnapshot,run.stage,run);
    const reputation=settleStanding(pilot.account,run,member.reputation);
    const relationships=settleContactRelationships(pilot.account,member.consequences,{
      runId:run.id,definition:run.definitionSnapshot,outcome:run.stage,trainingReplay:region.trainingReplay,chapter:region.missionGraph.year-2257,graph:region.missionGraph
    });
    recordContractWork(pilot.account,run.definitionSnapshot,run.stage);
    applyAccessChanges(pilot.account,member.consequences);
    // P6: one settled mission for this pilot: staged psiHeat rows, the Earth-space standing source, and the -1 quiet decay.
    settlePsiMission(pilot.account,member.consequences,{systemId:pilotSystemId(region,pilot),year:region.missionGraph.year,flags:region.missionGraph.flags,runId:run.id});
    // E1: every committed pilot receives the run's pull, whoever chose the fork. The applied amount is the settlement result the reward screen reads.
    const pullApplied=applyPull(pilot.account,run.pullEarned,{year:region.missionGraph.year,generated:isGeneratedMission(run.definitionSnapshot)});
    (pilot.account.missionReceipts??=[]).push({runId:run.id,missionId:run.definitionId,title:run.title,outcome:run.stage,credits:paid,...(!pullIsEmpty(pullApplied)&&{pull:pullApplied}),choices:run.history.filter(event=>event.choice).map(event=>event.choice),...(run.epilogue&&{epilogue:run.epilogue}),...(permitWarning&&{permitWarning}),...(permitsGranted.length&&{permitsGranted}),...grantMark(granted)});
    // E7: the structured result replaces the one-sentence receipt; the client shows it full-screen and keeps it in the Journal history.
    const xp=awardTrainingXp(pilot.account,missionTrainingXp(region,run));
    const skillResetChapter=settleChapterReset(region,run,pilot.account);
    const unique=settleChapterUnique(region,run,pilot);
    if(unique?.item)resultItems.push({...unique.item,status:unique.status,berth:CHAPTER_UNIQUE_PORT,prize:unique.item,chapter:unique.chapter});
    storeMissionResult(pilot.account,{...buildMissionResult({run,definition:run.definitionSnapshot,credits:paid,items:resultItems,licenses:resultLicenses,permits:permitsGranted,permitWarning,reputation,pull:pullApplied,consequences:member.consequences,contractLevel:levelChange,effects:run.effectText?[run.effectText]:[],xp,skillResetChapter,chapterCredits:unique?.credits,recordPrize:unique?.held,account:pilot.account,graph:region.missionGraph}),...(relationships.length&&{relationships})});
    member.paid=true;
  }
}
function applyEffectAndDispatch(region,state,run,effect,id,by){
  const before=['flag','year','bodyStrike'].includes(effect.type)?captureCampaignDispatchState(state):null;
  applyMissionEffect(region,state,run,effect,id,by);
  if(before)recordCampaignDispatchTransitions(state,run,before);
  if(v2(run)&&['flag','price','security','year'].includes(effect.type)||effect.type==='bodyStrike'&&effect.flag&&v2(run))state.worldRevision++;
}
function effects(region,state,run,list,prefix,by){
  for(const [i,effect] of (list??[]).entries())applyEffectAndDispatch(region,state,run,effect,prefix+':'+i,by);
}
function readyForArrival(region,pilot,node){
  const atDestination=!pilot.docked||node.objective.type==='dock'&&pilot.portId===node.objective.portId;
  return atDestination&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilotSystemId(region,pilot)===node.enterOnArrival;
}
function applyNodeEntry(region,state,run,node){
  effects(region,state,run,node.enter,run.id+':'+run.node+':enter');
  if(node.enterOnArrival)run.clockStart=run.elapsed;
}
// Section 5: personal predicates read run.personal, a snapshot of the actor's consequences. It is refreshed together with
// run.standing at accept, at every choice and at every non-terminal node entry (an offline actor keeps the last snapshot).
// The snapshot lives only on the saved run; no projection copies it to a client.
// Staged personal consequences belong to one pilot and are never projected to the crew.
const publicMember=({consequences,...rest})=>rest;
function snapshotActor(run,pilot){run.standing=structuredClone(pilot.account.missionStanding??{});run.personal=structuredClone({...personalWithPull(pilot.account),hullId:pilot.hullId});}
function refreshActor(region,run){const key=run.actor??run.carrier,pilot=missionPilots(region,run).find(p=>missionPilotKey(p)===key);if(pilot)snapshotActor(run,pilot);}
function enterNode(region,state,run,definition,next){
  delete run.holdSeconds;
  const prior=definition.nodes[run.node],entry=run.history?.findLast(event=>event.node===run.node);
  // A goal that waited for an event which never came was never shown, so it is not missed either.
  if(entry&&prior?.optional&&!prior.optional.quiet&&!entry.optional&&(prior.optional.after===undefined||optionalOpen(prior,run))){
    const optional=prior.optional,observed=objectiveResult(region,state,run,optional.objective,false);
    const finished=run.optionalProgress?.status??(observed.done?'complete':'failed');
    entry.optional={id:optional.id,label:optional.label,status:finished};
  }
  if(next==='success'||next==='failure'){
    reconcileRunDispatch(state,run);
    const finish=v2(run)?finishFor(run,next):null;
    if(v2(run))admitSharedRewards(region,run,connectedPilots(region));
    if(definition.kind==='contract'){
      // Plan 4b: the issuer's standing moves +1 / -1, and a finished job leaves one local effect for a few contract cycles.
      const info=definition.contract;
      if(info?.issuer)for(const member of run.members)(member.reputation??=[]).push({faction:info.issuer.standing,amount:next==='success'?1:-1});
      state.contractEpoch=(state.contractEpoch??0)+1;state.contractRefresh=true;
    }
    const local=!region.trainingReplay&&missionLocalEffect(definition,run,next);
    if(local){
      const row=addLocalEffect(state,local,0);
      run.effectText=effectText(row,systemNames[row.systemId]??row.systemId);
    }
    if(definition.resolutionYear!==undefined)applyEffectAndDispatch(region,state,run,{type:'year',value:definition.resolutionYear},run.id+':resolution-year');
    // E1: the pull this run earns, fixed at the terminal outcome (+2 chosen side on success; +1 chosen and +1 other on failure). Settlement applies it per pilot.
    if(run.pullChoices?.length)run.pullEarned=missionPull(run,definition,next);
    delete run.retryShips;run.stage=next;run.finishedAt=state.clock??0;run.rewardCredits=next==='success'?definition.rewards.credits:(definition.rewards.failureCredits??0);
    // Award only after the whole mission succeeds, before the crew claims freeze.
    const gridPay=next==='success'?gridBonusCredits(run):0;
    if(gridPay){
      if(v2(run))run.sharedBonus=(run.sharedBonus??0)+gridPay;
      else for(const member of run.members)member.bonusCredits=(member.bonusCredits??0)+gridPay;
    }
    noteRunCareer(region,run,missionPilots(region,run),findMissionEntities);
    if(next==='success'){settleSurvivorBonus(region,run);noteDrivenOff(run);}
    settleRunBonuses(state,run);
    if(!state.resolved.includes(definition.id))state.resolved.push(definition.id);
    if(next==='success'&&!state.completed.includes(definition.id))state.completed.push(definition.id);
    clearMissionCargo(region,run);
    if(v2(run)){finalizeSharedRewards(region,run,finish);for(const pilot of connectedPilots(region))collectSharedRewards(region,run,pilot);run.revision++;state.worldRevision++;}
    else rewardOnline(region,run);
    closingHail(region,run,definition.closingHails?.[next]);
    retireMissionEntities(region,run);
    // The one first-time hail after signing (owner 2026-11-29): the broker names the road, from the same data the "Your compact" panel reads.
    if(definition.kind==='compact'&&next==='success'){
      const signed=compactOutcome(definition,run.history),facts=signed?.action==='signed'&&permitFacts(signed.permit);
      if(facts)announceMissionHail(run,'compact-road',definition.contact.name,'The road to '+facts.road.destination.name+' is open to you, Captain. It starts at '+facts.road.from.name+'. Your compact lists the rest.',offerOf(definition).systemId,missionPilots(region,run),simNow(region),10*60*1000);// waits ten minutes for the pilot to undock; the client shows it once
    }
    // A compact scene is a conversation: no "completed" notice (its closing line is the run's epilogue, shown by the venue).
    state.notice=definition.kind==='compact'?'':definition.title+(next==='success'?' completed.':' ended. The outcome is recorded.')+(run.epilogue?' '+run.epilogue:'');
    state.revision++;return;
  }
  // A station's fire order outlives its node while its group still has living ships: the grid finishes what it started (station-combat.mjs).
  keepBorrowedShips(run,definition,next,run.node,group=>findMissionEntities(region,run,group));
  const node=definition.nodes[next];run.node=next;run.elapsed=0;run.flightElapsed=0;run.eventTimes={};run.stationFire=run.stationFire&&stationTargetsLeft(findMissionEntities(region,run,run.stationFire.group))?run.stationFire:null;run.bombard=null;delete run.clockStart;run.scanElapsed=0;run.interacting=false;run.scans={};run.optionalProgress=null;
  delete run.departureRequests;
  if(node.objective.type==='dock'&&node.objective.freshArrival){
    const {systemId,portId}=node.objective;
    run.observedAway=missionPilots(region,run).filter(p=>!p.docked||p.portId!==portId||pilotSystemId(region,p)!==systemId).map(missionPilotKey);
  }else delete run.observedAway;
  // `sameShip`: the ship each pilot set out in. One that is shot down has not made the trip.
  if([node.objective,...node.objective.objectives??[]].some(item=>item.sameShip))run.nodeShips=Object.fromEntries(missionPilots(region,run).map(p=>[missionPilotKey(p),p.account?.shipGeneration??0]));
  else delete run.nodeShips;
  refreshActor(region,run);
  run.history.push({node:next,at:state.clock??0});
  if(!node.enterOnArrival||missionPilots(region,run).some(pilot=>readyForArrival(region,pilot,node))&&!flightInTheWay(state,run,node))applyNodeEntry(region,state,run,node);
  markStep(region,run);
  if(v2(run))run.revision++;
  // Groups no node from here names are released at the node change, not one tick later (storyboard C2: 2.2 `posted` began with the
  // `escort` raiders still marked hostile beside the pilot). The per-tick pass stays, for runs loaded from older saves.
  releaseSpentMissionGroups(region,run,definition);
  pickupBlocks.delete(run);state.notice=node.text;state.revision++;
}
function scanRecord(run,item){
  const node=run.definitionSnapshot?.nodes?.[run.node];
  const path=node&&scanLeaves(node).find(row=>row.item===item)?.path;
  if(!path)return null;
  return {path,state:run.scans?.[path]};
}
const scanReady=(region,run,item,pilot)=>!scanBlock(region,run,item,pilot);
function objectiveResult(region,state,run,item,synchronize=true){
  const members=missionPilots(region,run).filter(pilot=>!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds);
  if(item.type==='all'||item.type==='any'){
    const children=item.objectives.map(child=>objectiveResult(region,state,run,child,synchronize));
    const completed=item.type==='all'?children.every(child=>child.done):children.some(child=>child.done);
    return {done:completed,failed:item.type==='all'?children.some(child=>child.failed):children.every(child=>child.failed),progress:children.filter(child=>child.done).length+' / '+children.length};
  }
  const local=members.filter(pilot=>pilotSystemId(region,pilot)===item.systemId);
  const group=item.group?run.groups[item.group]?.ids.map(id=>findMissionEntities(region,run,item.group).find(ship=>ship.id===id)??run.groups[item.group].outcomes?.[id]).filter(Boolean)??[]:[];
  if(item.group&&run.groups[item.group]?.pendingLaunch?.length&&['board','recover','disable','destroy','down'].includes(item.type))
    return {done:false,progress:'Fighters preparing to launch'};
  if(item.type==='defend'){
    const result=defenseResult(run,item,local,group);
    if(item.until&&!testMissionPredicate(item.until,state,run)){
      result.done=false;
      if(item.grid)result.failed=false;// finish the rescue sequence even if the defense grid is lost
    }
    return result;
  }
  // `sameShip` fails once every pilot online has lost the ship they set out in (run.nodeShips). A pilot who joined later still has theirs.
  const lostShip=pilot=>!!item.sameShip&&(run.nodeShips?.[missionPilotKey(pilot)]??pilot.account?.shipGeneration??0)!==(pilot.account?.shipGeneration??0);
  if(item.type==='travel')return {...(item.sameShip&&{failed:missionPilots(region,run).length>0&&missionPilots(region,run).every(lostShip)}),done:local.some(pilot=>!pilot.docked&&!lostShip(pilot)&&(!item.departureActor||missionPilotKey(pilot)===run.departureClearedFor)&&distance(pilot,item.position)<=item.radius)||patienceSpent(run,item)};
  if(item.type==='supply')return {done:!!supplyCarrier(region,run,item),progress:supplyTask(item)+'. One pilot must carry all of it.'};
  // `orLeave`: over once no pilot of the run is in flight in that system any more. Any berth there counts, and so does having left through the gate.
  // A pilot still charging a jump, disabled or waiting for a new ship is in the system until they dock.
  if(item.orLeave)return {done:!missionPilots(region,run).some(pilot=>!pilot.docked&&pilotSystemId(region,pilot)===item.systemId)};
  if(item.type==='dock')return {done:local.some(pilot=>pilot.docked&&pilot.portId===item.portId&&(!item.freshArrival||(run.observedAway??[]).includes(missionPilotKey(pilot))))};
  if(item.type==='board'){
    if(run.groups[item.group]?.skipped)return {done:false,failed:true,progress:'Encounter absent'};
    const boarded=group.filter(ship=>ship.plundered===true).length;
    // A target that left the world on its `departs` route (a runner that got away) can never be boarded: the objective fails.
    return {done:group.length>0&&boarded===group.length,failed:group.some(ship=>!ship.plundered&&(ship.despawned||!ship.escaped&&!alive(ship))),progress:boarded+' / '+group.length};
  }
  if(item.type==='recover'){
    const lot=run.cargo[item.cargo.id];
    if(lot)return {done:true,progress:'Shipment recovered'};
    const ship=group[0];
    return {done:false,failed:!ship||!alive(ship)||!ship.disabled||ship.boardingState==='scuttled',progress:'Press Recover shipment alongside the disabled ship to get '+item.cargo.name+'.'};
  }
  // `down` (mirrors the `down` event trigger): every ship of the group is destroyed or disabled, a mix of the two counts (a crippled ship is disabled).
  if(item.type==='destroy'||item.type==='disable'||item.type==='down'){
    if(run.groups[item.group]?.skipped)return {done:false,failed:true,progress:'Encounter absent'};
    const escaped=group.filter(ship=>ship.escaped).length,flees=group.some(ship=>ship.missionFlees);
    // A ship that left along its own route (markMissionDeparted sets destroyed) is not a kill: it is gone, like an escaped ship, so the
    // objective still finishes when the rest are down (withdrawals rely on that) but the departure is not counted as destroyed.
    const departed=ship=>!ship.escaped&&(ship.missionDeparted||ship.departed),left=group.filter(departed).length;
    const complete=group.filter(ship=>departed(ship)?false:item.type==='destroy'?!alive(ship)&&!ship.escaped:item.type==='down'?!alive(ship)&&!ship.escaped||alive(ship)&&ship.disabled:alive(ship)&&ship.disabled).length;
    // Contract ships that break off and reach the gate are gone: the contract fails when the marked leader or more than half the ships escape.
    const tooMany=flees&&(group[0]?.escaped||escaped*2>group.length);
    const pendingWave=run.waves?.some(wave=>wave.group===item.group&&wave.node===run.node);// a second wing still to come (mission-waves.mjs): not done yet
    return {done:group.length>0&&complete+escaped+(item.type==='disable'?0:left)===group.length&&!tooMany&&!pendingWave,failed:item.type==='disable'&&group.some(ship=>!alive(ship))||tooMany,progress:complete+' / '+group.length+(flees?' · '+escaped+' escaped':'')};
  }
  if(item.type==='escort'){
    const record=run.groups[item.group],route=record?.config?.route;
    if(route?.gateDeparture)return gateDepartureResult(item,group,record);
    const survivors=group.filter(ship=>alive(ship)&&!ship.disabled);
    if(wardGateHop(run.definitionSnapshot,run.node,item)){
      // A gate hop (owner 2026-11-29, derived for every escort that a transit follows): the leg is done when the ward has gone through its vortex with the pilot (mission-scenarios.mjs wardGateStep).
      item={...item,awaitJump:true};
      const through=survivors.filter(ship=>ship.missionGateDone);
      return {done:through.length===survivors.length&&through.length>=item.minSurvivors,failed:survivors.length<item.minSurvivors,progress:gateHopProgress(survivors,item,local)};
    }
    const arrived=survivors.filter(ship=>!pendingStop(ship)&&Math.hypot(ship.x-item.destination[0],ship.y-item.destination[1],ship.z-item.destination[2])<=item.radius);
    const witnessed=local.some(pilot=>!pilot.docked&&arrived.some(ship=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<=ESCORT_RANGE));
    const pending=survivors.filter(ship=>!arrived.includes(ship)),watched=pending.length?pending:arrived,flyers=local.filter(pilot=>!pilot.docked);
    const lead=flyers.length?[...watched].sort((a,b)=>Math.min(...flyers.map(p=>Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z)))-Math.min(...flyers.map(p=>Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z))))[0]:watched[0];
    return {done:arrived.length>=item.minSurvivors&&witnessed,failed:survivors.length<item.minSurvivors,progress:arrived.length+' / '+item.minSurvivors+' arrived'+(lead&&(pending.length||!witnessed)?' · '+escortWardLine(lead,item,flyers):'')};
  }
  if(item.type==='deliver'||item.type==='smuggle'){
    const lot=run.cargo[item.cargo];
    if(!lot)return {done:false,failed:true,progress:'Shipment unavailable'};
    const carrier=missionPilots(region,run).find(pilot=>missionPilotKey(pilot)===lot.carrier);
    if(!carrier)return {done:false,progress:'Waiting for carrier to reconnect'};
    const held=carrier.account.missionCargo;
    if(!held||held.id!==item.cargo||held.runId!==run.id||(carrier.account.shipGeneration??0)!==lot.generation)return {done:false,failed:true,progress:'Shipment lost'};
    if(synchronize){lot.detected=!!held.detected;lot.registered=!!held.registered;}
    if(item.type==='smuggle'&&item.mustAvoidDetection&&held.detected)return {done:false,failed:true,progress:held.detectionNote??'The scan identified the shipment',detection:held.detectionNote};
    // A smuggle run may end at a point in space (`position`, `radius`) instead of a berth: the cargo stays aboard. `until` keeps it open.
    if(!item.portId)return {done:local.includes(carrier)&&!carrier.docked&&(!item.position||distance(carrier,item.position)<=item.radius)&&(!item.until||testMissionPredicate(item.until,state,run)),progress:'Carried by '+carrier.name};
    return {done:carrier.docked&&carrier.portId===item.portId&&locate(region,carrier.id)?.systemId===item.systemId,progress:'Carried by '+carrier.name};
  }
  if(item.type==='wait')return waitResult(region,state,run,item,local);
  if(item.type==='scan'){
    const scan=scanRecord(run,item)?.state,elapsed=scan?.elapsed??(item===run.definitionSnapshot?.nodes?.[run.node]?.objective?run.scanElapsed??0:0);
    const ready=members.some(pilot=>scanReady(region,run,item,pilot));
    // A scan of a group (no fixed position) can never finish once every ship of the group is gone: destroyed, left the world or escaped. The
    // node then takes its onFailure (or the mission's failure) instead of stranding the run. A group that has not spawned yet is not gone.
    const gone=elapsed<item.duration&&!!item.group&&!item.position&&(run.groups[item.group]?.skipped||group.length>0&&group.every(ship=>!alive(ship)||ship.despawned||ship.escaped||ship.departed||ship.missionDeparted));
    return {done:elapsed>=item.duration,failed:gone,ready,progress:gone?'The target is gone':Math.min(item.duration,Math.floor(elapsed))+' / '+item.duration+' s'+(scan?.interrupted?' · Interrupted; begin again':'')};
  }
  return {done:false};
}
function consumeDelivery(region,run,item){
  if(item.type==='all'||item.type==='any'){for(const child of item.objectives)if(objectiveResult(region,region.missionGraph,run,child).done)consumeDelivery(region,run,child);return;}
  if(!['deliver','smuggle'].includes(item.type)||!item.portId)return;
  landCargo(region,run,item.cargo);
}
function completedPickup(region,state,run,item){
  if(item.objectives){for(const child of item.objectives){if(!objectiveResult(region,state,run,child).done)continue;const pickup=completedPickup(region,state,run,child);if(pickup)return pickup;}return null;}
  if(!['dock','deliver','smuggle'].includes(item.type)||!item.portId)return null;
  const candidates=missionPilots(region,run).filter(pilot=>pilot.docked&&pilot.portId===item.portId&&locate(region,pilot.id)?.systemId===item.systemId&&!pilot.disabled&&!pilot.jump&&!pilot.trainingRecoverySeconds);
  const pilot=['deliver','smuggle'].includes(item.type)?candidates.find(pilot=>missionPilotKey(pilot)===run.cargo[item.cargo]?.carrier):candidates[0];
  return pilot?{systemId:item.systemId,portId:item.portId,actor:missionPilotKey(pilot),nodeId:run.node}:null;
}
function completedCargo(region,state,run,item){
  if(item.objectives)return item.objectives.filter(child=>objectiveResult(region,state,run,child).done).flatMap(child=>completedCargo(region,state,run,child));
  return ['deliver','smuggle'].includes(item.type)&&item.portId?[item.cargo]:[];
}
function primaryObjective(item){return item.objectives?primaryObjective(item.objectives[0]):item;}
// The part of the job the marker leads to: the first one, and once that is done the next open part that has a place to go (a wait has none).
function markedObjective(region,state,run,item){
  const first=primaryObjective(item);
  if(item.type!=='all')return first;
  const open=leaf=>{const status=objectiveResult(region,state,run,leaf,false);return !status.done&&!status.failed;};
  return open(first)?first:objectiveLeaves(item).map(row=>row.item).find(leaf=>leaf!==first&&leaf.type!=='wait'&&open(leaf))??first;
}
// Every part with a place to go is done and only waiting is left: the marker stays off the place the wing has finished with.
function onlyWaitsLeft(region,state,run,item){
  if(item.type!=='all')return false;
  const left=objectiveLeaves(item).map(row=>row.item).filter(leaf=>{const status=objectiveResult(region,state,run,leaf,false);return !status.done&&!status.failed;});
  return left.length>0&&left.every(leaf=>leaf.type==='wait'&&!leaf.position);
}
function failedOnResponse(region,state,run,definition,node){
  if(!node.failWhen)return false;
  rememberMissionEntities(region,run);
  if(!testMissionPredicate(node.failWhen,state,run))return false;
  const entry=run.history.findLast(event=>event.node===run.node);
  if(entry)entry.completed=failureRecord(node,state,run,'condition');
  enterNode(region,state,run,definition,failureTarget(node,state,run,'condition'));
  return true;
}
// Answers a choice node for one pilot: the body of the `choose` order, also used by an accept that answers the opening scene.
function answerChoice(region,state,pilot,key,active,definition,node,choiceId){
  if(node.objective.type!=='choice')throw Error('There is no decision at this stage.');
  if(node.requirePresence&&(!pilot.docked||pilot.portId!==node.at.portId||pilotSystemId(region,pilot)!==node.at.systemId))throw Error('Land at the named berth to report.');
  if(node.departureChoice){
    const scene=sceneOf(definition,active.node);
    if(!(active.departureRequests??[]).includes(key)||!pilot.docked||pilot.portId!==scene?.portId||pilotSystemId(region,pilot)!==scene?.systemId)throw Error('Request departure at the berth before choosing.');
  }
  // Refresh first, so the choice gate reads the chooser's current standing and contacts (a throw rolls it back).
  active.actor=key;snapshotActor(active,pilot);
  const choice=node.choices.find(entry=>entry.id===choiceId);
  if(!choice||choice.when&&!testMissionPredicate(choice.when,state,active))throw Error('This choice is unavailable.');
  // How many answers this pilot had here: the result screen lists only real choices, not a scene with one button.
  const offered=node.choices.filter(entry=>!entry.when||testMissionPredicate(entry.when,state,active)).length;
  if(node.departureChoice)active.departureClearedFor=key;
  effects(region,state,active,choice.effects,active.id+':'+active.node+':choice:'+choice.id);
  active.history.push({choice:choice.id,consequence:choice.consequence,offered,at:state.clock??0});
  recordPullChoice(active,active.node,choice,key);
  if(choice.pull!==undefined&&!pilot.docked)active.choiceAt=state.clock??0;// strangers keep quiet for a while (story-quiet.mjs)
  const branch=node.branches?.find(entry=>testMissionPredicate(entry.when,state,active));
  const next=branch?.next??choice.next;
  if(branch)effects(region,state,active,branch.effects,active.id+':'+active.node+':branch');
  if(choice.epilogue&&['success','failure'].includes(next))
    active.epilogue=choice.epilogues?.find(entry=>testMissionPredicate(entry.when,state,active))?.text??choice.epilogue;
  enterNode(region,state,active,definition,next);return true;
}
// A mid-mission "beat" (owner 2026-12-03): a comms scene with one unconditional answer that goes on to another flight node. It is not a
// decision, so it plays as a comms hail and the run moves on by itself instead of pausing the pilot behind a card. Returns true when it advanced.
// A scan of the step's optional work that is under way. Neither its own time limit nor the end of a waiting step cuts it off: the pilot finishes it or lets it go.
const optionalRunning=(node,run)=>{const scan=run.scans?.optional;return !!scan&&!scan.interrupted&&!run.optionalProgress?.status&&node.optional?.objective.type==='scan'&&scan.elapsed>0&&scan.elapsed<node.optional.objective.duration;};
// How long optional work with a time limit is still open, and why it closed.
function optionalTime(node,run,outcome){
  if(outcome==='failed')return run.optionalProgress?.late?' · too late now':'';
  if(outcome!=='active'||!node.optional.timeout||optionalRunning(node,run))return '';
  return ' · '+Math.max(1,Math.ceil(node.optional.timeout-clockElapsed(node,run)))+' s left';
}
function autoAdvanceBeat(region,state,run,definition,node,online,commit){
  if(run.stage!=='active'||flightScene(run,definition)!=='beat')return false;
  const choices=node.choices;
  const airborne=online.filter(pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds);
  const actor=online.find(pilot=>missionPilotKey(pilot)===run.actor)??online[0];
  if(!actor)return false;
  try{
    missionTransaction(region,()=>{
      const system=pilotSystemId(region,airborne[0]??actor);
      announceMissionHail(run,run.node+':beat',node.speaker?.name??run.title,node.text,system,airborne,simNow(region));
      // What people say in the scene follows the narration, each as a call of their own.
      snapshotActor(run,actor);
      for(const [index,voice] of chooseVoices(node.voices,when=>testMissionPredicate(when,state,run)).entries())announceMissionHail(run,run.node+':beat:'+index,voice.speaker,voice.text,system,airborne,simNow(region));
      answerChoice(region,state,actor,missionPilotKey(actor),run,definition,node,choices[0].id);
    },commit);
  }catch(error){
    if(error?.storageFatal||region.storageFatal)throw error;
    // A rollback replaces the graph, so mark the live run. The card stays as the fallback and is not retried every tick.
    const live=region.missionGraph.runs.find(entry=>entry.id===run.id);if(live)live.beatFailedAt=run.node;
    try{region.onError?.(error,{missionBeat:run.id+':'+run.node});}catch{}
    return true;// the graph was rolled back, so this run object is stale for the rest of the tick
  }
  if(run.stage==='active')triggerMissionHails(region,run,definition.nodes[run.node],commit);
  return true;
}
export function missionOrder(region,pilot,order,definitions,commit){
  const state=initializeMissionSystem(region,definitions),catalog=dictionary(definitions);
  if(!pilot||!order)return false;
  if(order.action==='contractLevel'){// the level picker on the Contracts board: a preference, validated against the pilot's range
    const level=validPick(pilot.account,order.level);
    if(level===null){region.missionGraph.notice='That contract level is not available to you.';return false;}
    try{return missionTransaction(region,()=>{if(level===levelOfAccount(pilot.account))delete pilot.account.contractPick;else pilot.account.contractPick=level;return true;},commit);}
    catch(error){if(error?.storageFatal||region.storageFatal)throw error;region.missionGraph.notice=error.message;return false;}
  }
  if(order.action==='venueTopic'){// a heard venue topic: a small account note, never mission state
    const venue=pilot.docked&&venueOf(pilot.portId);
    if(!venue)return false;
    try{return missionTransaction(region,()=>hearTopic(pilot.account,venue,order,{year:state.year,flags:state.flags}),commit);}
    catch(error){if(error?.storageFatal||region.storageFatal)throw error;return false;}
  }
  if(typeof order.action==='string'&&order.action.startsWith('word')){// word of mouth: hear, tell, tip, reaction seen (venue-word.mjs)
    // A refused word order changes nothing: it is checked first (dry), so nothing is cloned or saved. A replay room has no word of mouth.
    if(region.trainingReplay)return false;
    try{
      if(!wordOrder(region,pilot,order,state,true))return false;
      return missionTransaction(region,()=>wordOrder(region,pilot,order,state),commit);
    }catch(error){if(error?.storageFatal||region.storageFatal)throw error;return false;}
  }
  try{return missionTransaction(region,()=>{
    const active=order.runId?state.runs.find(run=>run.id===order.runId):current(state),key=missionPilotKey(pilot);
    if(region.missionOnline&&!region.missionOnline.has(key))throw Error('Reconnect before taking mission actions.');
    if(order.action==='accept'){
      const offered=catalog.get(order.missionId);
      let definition=offered;
      if(!definition)throw Error('This lead is unavailable.');
      if(definition.policyVersion===2){
        if(!Number.isSafeInteger(order.offerRevision)||order.offerRevision!==state.worldRevision)throw Error('The offer changed. Review the latest terms.');
        const blocked=conflictReason(state,definition);if(blocked)throw Error(blocked);
        if(definition.kind==='contract'&&activeContracts(state,key)>=MAX_ACTIVE_CONTRACTS)throw Error('You already have '+MAX_ACTIVE_CONTRACTS+' active contracts. Finish or abandon one first.');
      }else{
        if(order.revision!==undefined&&order.revision!==state.revision)throw Error('The operation changed. Review the latest action.');
        if(current(state))throw Error('Finish or abandon the current shared operation first.');
      }
      const reason=requirement(definition,state,pilot);if(reason)throw Error(reason);
      const world=locate(region,pilot.id);
      const offer=offerOf(definition);
      if(!pilot.docked||pilot.portId!==offer.portId||world?.systemId!==offer.systemId)throw Error('Dock at '+berthName(region,offer.systemId,offer.portId)+' to accept this request.');
      // A rank-scaled contract is flown at the pilot's picked level (the level on its card); `level` is the run's, `pickedBelow` records a pick under the current level.
      let flown;
      if(definition.contract?.rankScaled){
        if(order.level!==undefined&&validPick(pilot.account,order.level)===null)throw Error('That contract level is not available to you.');
        flown=order.level!==undefined?order.level:pickedLevel(pilot.account);
        definition=contractEdition(offered,flown,pilot.account);// the run keeps the text its card showed
      }
      const run={...(flown!==undefined&&{level:flown,...(flown<levelOfAccount(pilot.account)&&{pickedBelow:true})}),id:'mission-'+ ++state.serial+'-'+definition.id,definitionId:definition.id,definitionVersion:definition.version,definitionSnapshot:structuredClone(definition),gateLayout:currentGateLayout,title:definition.title,stage:'active',node:null,pickup:{systemId:offer.systemId,portId:offer.portId,actor:key,nodeId:null},
        carrier:key,actor:key,standing:structuredClone(pilot.account.missionStanding??{}),members:[{id:key,name:pilot.name,paid:false,rank:rankOfAccount(pilot.account),level:levelOfAccount(pilot.account),...(definition.policyVersion===2&&{consents:[...(definition.rewards.permits??[])]})}],groups:{},cargo:{},receipts:[],history:[],rewardCredits:0,elapsed:0,scanElapsed:0,...(definition.policyVersion===2&&{policyVersion:2,revision:0,sharedBonus:0,scoreRules:SCORE_RULES_VERSION,acceptedBy:key}),...(definition.kind==='compact'&&{conversation:true})};
      snapshotActor(run,pilot);
      {// Rank-scaled opposition of a medium or capital class can pay gear; the chance is rolled once, here, from the run id (combat-rank-scaling.mjs tierGear).
        const gear=tierGear(definition,flown??levelOfAccount(pilot.account));
        if(gear&&gearRoll(run.id)<gear.chance)run.definitionSnapshot.rewards={...run.definitionSnapshot.rewards,rewardFamily:'mixed',odds:gear.odds};
      }
      state.runs.push(run);if(v2(run)){state.tracked[key]=run.id;state.worldRevision++;initializeSharedRewards(region,run);admitSharedRewards(region,run,connectedPilots(region));autoJoin(state,connectedPilots(region));}
      enterNode(region,state,run,definition,definition.start);
      // An offer that carries its opening scene accepts and answers it in one step; a wrong answer rolls the accept back.
      if(order.opening!==undefined){
        const opening=openingOf(definition);if(!opening||opening.choice.id!==order.opening)throw Error('This choice is unavailable.');
        if(opening.node.failureBranches&&failedOnResponse(region,state,run,run.definitionSnapshot,opening.node))return true;
        return answerChoice(region,state,pilot,key,run,run.definitionSnapshot,opening.node,order.opening);
      }
      return true;
    }
    if(!active||active.id!==order.runId)throw Error('This operation is no longer available.');
    if(v2(active)){if(!Number.isSafeInteger(order.runRevision)||order.runRevision!==active.revision)throw Error('The operation changed. Review the latest action.');}
    else if(order.revision!==undefined&&order.revision!==state.revision)throw Error('The operation changed. Review the latest action.');
    if(v2(active))active.notice='';
    const definition=active.definitionSnapshot??catalog.get(active.definitionId),node=definition.nodes[active.node],member=active.members.find(entry=>entry.id===key);
    if(v2(active)&&order.action==='track'){
      if(active.stage==='active'&&!member||active.stage!=='active'&&!sharedClaimView(region,active,pilot))throw Error('Join this mission to participate.');
      state.tracked[key]=active.id;return true;
    }
    if(v2(active)&&order.action==='helpAndTrack'){
      if(active.stage!=='active')throw Error('This operation is already resolved.');
      if(active.optOut?.includes(key)){active.optOut=active.optOut.filter(id=>id!==key);active.revision++;}
      if(!member){active.members.push({id:key,name:pilot.name,paid:false,rank:rankOfAccount(pilot.account),level:levelOfAccount(pilot.account),consents:[]});active.revision++;}
      state.tracked[key]=active.id;return true;
    }
    if(v2(active)&&order.action==='consent'){
      if(!member||!(definition.rewards.permits??[]).includes(order.permit))throw Error('This personal authorization is unavailable.');
      member.consents??=[];if(!member.consents.includes(order.permit)){member.consents.push(order.permit);active.revision++;}
      if(active.stage!=='active')collectSharedRewards(region,active,pilot);return true;
    }
    if(active.stage!=='active')throw Error('This operation is already resolved.');
    if(order.action==='join'){
      if(v2(active))throw Error('Use Help & track to participate.');
      const conflict=permitConflict(definition,pilot);if(conflict)throw Error(conflict);
      if(member)throw Error('You already joined this operation.');
      active.members.push({id:key,name:pilot.name,paid:false,rank:rankOfAccount(pilot.account),level:levelOfAccount(pilot.account)});state.revision++;state.notice=pilot.name+' joined '+active.title+'.';return true;
    }
    if(!member)throw Error('Join this operation before taking an action.');
    if(order.action==='requestDeparture'){
      const scene=sceneOf(definition,active.node);
      if(!node.departureChoice||scene?.kind!=='landing'||!pilot.docked||pilot.portId!==scene.portId||pilotSystemId(region,pilot)!==scene.systemId)throw Error('This departure decision is unavailable here.');
      active.departureRequests??=[];
      if(!active.departureRequests.includes(key)){active.departureRequests.push(key);state.revision++;}
      return true;
    }
    if(order.action==='leave'){
      if(pilot.account.missionCargo?.runId===active.id)throw Error('Deliver or abandon the shipment before leaving.');
      active.members=active.members.filter(entry=>entry.id!==key);if(v2(active))active.revision++;state.revision++;
      if(v2(active)){// remember the choice, and hand the pilot's tracking to another run they are in (or clear it)
        const out=(active.optOut??=[]);if(!out.includes(key))out.push(key);if(out.length>OPT_OUT_CAP)out.splice(0,out.length-OPT_OUT_CAP);
        if(state.tracked[key]===active.id){const other=state.runs.find(run=>run.id!==active.id&&run.stage==='active'&&run.members.some(m=>m.id===key));if(other)state.tracked[key]=other.id;else delete state.tracked[key];}
        state.worldRevision++;
      }
      // The last member leaving ends the run through the normal failure path, so it frees its slot and concurrency keys (nobody is left to pay).
      if(!active.members.length){active.abandonRequest=null;enterNode(region,state,active,definition,'failure');}
      return true;
    }
    if(order.action==='abandon'){
      const online=active.members.filter(entry=>onlineMember(region,entry)&&(!v2(active)||!region.missionOnline||region.missionOnline.has(entry.id)));
      if(!active.abandonRequest||active.abandonRequest.expires<(state.clock??0))active.abandonRequest={agree:[],expires:(state.clock??0)+30};
      if(!active.abandonRequest.agree.includes(key))active.abandonRequest.agree.push(key);
      if(online.every(entry=>active.abandonRequest.agree.includes(entry.id)))enterNode(region,state,active,definition,'failure');
      else{state.revision++;if(v2(active))active.revision++;state.notice=pilot.name+' asks to end the shared operation. The other pilots on this mission can agree or keep going.';}
      return true;
    }
    if(order.action==='retryStep'){
      const retry=retryStep(active,definition);if(!retry)throw Error('There is no failed step to retry.');
      // Remove what the failed step spawned (wards, attackers) and forget its spawn receipts, so entering the node spawns them afresh.
      for(const [index,effect] of (definition.nodes[retry.node].enter??[]).entries()){
        if(effect.type!=='spawn')continue;
        if(effect.join){active.receipts=active.receipts.filter(receipt=>receipt!==active.id+':'+retry.node+':enter:'+index);continue;}
        const record=active.groups[effect.group];
        if(record){const world=region.get(record.systemId);if(world)world.traffic=world.traffic.filter(ship=>!record.ids.includes(ship.id));delete active.groups[effect.group];}
        active.receipts=active.receipts.filter(receipt=>receipt!==active.id+':'+retry.node+':enter:'+index);
      }
      for(const event of definition.nodes[retry.node].events??[]){
        for(const effect of event.effects)if(effect.type==='spawn'&&!effect.join){
          const record=active.groups[effect.group];
          if(record){const world=region.get(record.systemId);if(world)world.traffic=world.traffic.filter(ship=>!record.ids.includes(ship.id));delete active.groups[effect.group];}
        }
        const prefix=active.id+':'+retry.node+':event:'+event.id;
        active.receipts=active.receipts.filter(receipt=>receipt!==prefix&&!receipt.startsWith(prefix+':'));
        active.hailEvents=(active.hailEvents??[]).filter(hail=>hail.id!==prefix);
      }
      dropJoined(region,active,[retry.node,active.node]);
      clearStagingEffects(active,definition,[retry.node,active.node]);
      restoreBorrowedShips(region,active,definition,retry.node);
      repairAttackedWards(definition.nodes[retry.node],group=>findMissionEntities(region,active,group));
      const ward=definition.nodes[retry.node].ward;
      if(ward)for(const ship of findMissionEntities(region,active,ward.group))delete ship.wardStrain;
      active.abandonRequest=null;
      restoreCargo(region,active,[retry.node,active.node]);
      enterNode(region,state,active,definition,retry.node);return true;
    }
    if(['choose','interact'].includes(order.action)&&failedOnResponse(region,state,active,definition,node))return true;
    if(order.action==='choose')return answerChoice(region,state,pilot,key,active,definition,node,order.choiceId);
    if(order.action==='interact'){
      const scans=scanLeaves(node);
      const selected=order.objectiveId?scans.find(row=>row.path===order.objectiveId):node.objective.type==='scan'?scans[0]:null;
      if(selected?.path==='optional'&&active.optionalProgress?.status)throw Error('The optional observation is closed.');
      if(!selected||!scanReady(region,active,selected.item,pilot))throw Error('Approach the contact inside the displayed range and speed limit.');
      const previous=active.scans?.[selected.path];
      if(previous?.actor&&previous.actor!==key&&!previous.interrupted&&previous.elapsed<selected.item.duration)throw Error('Another pilot is observing this contact.');
      if(previous?.actor===key&&!previous.interrupted&&previous.elapsed<selected.item.duration)return true;// already scanning (it begins by itself): keep the progress
      if(previous?.elapsed>=selected.item.duration)throw Error('Observation is already complete.');
      (active.scans??={})[selected.path]={actor:key,elapsed:selected.item.keeps?previous?.elapsed??0:0,interrupted:false};
      if(node.objective.type==='scan'&&selected.path==='0'){active.interacting=true;active.scanElapsed=0;}
      state.revision++;if(v2(active))active.revision++;return true;
    }
    throw Error('Unknown mission action.');
  },commit);}catch(error){
    region.missionGraph.notice=error.message;
    const failed=order.runId&&region.missionGraph.runs.find(run=>run.id===order.runId);
    if(v2(failed))failed.notice=error.message;
    return false;
  }
}
// Raw flight input must not bypass an authored berth decision.
// An event's effects can apply only while the groups they name are in play: a retarget needs a living ship in both its group and its target
// group (a hand-off with nobody left to hand off waits, and never fires). The unfired-beat check reads the same test (mission-experience.mjs).
export const eventEffectsApplicable=(region,run,event)=>!event.effects.some(effect=>(effect.type==='retarget'&&!findMissionEntities(region,run,effect.group).some(ship=>alive(ship)&&!ship.disabled))||(effect.attackGroup&&!(effect.type==='spawn'&&(effect.hostile!==true||effect.hold))&&!findMissionEntities(region,run,effect.attackGroup).some(ship=>alive(ship)&&!ship.disabled)));
export function missionDepartureBlocked(region,pilot){
  if(!pilot?.docked)return false;
  const key=missionPilotKey(pilot),systemId=pilotSystemId(region,pilot);
  return (region.missionGraph?.runs??[]).some(run=>{
    if(run.stage!=='active'||!run.members.some(member=>member.id===key))return false;
    const node=run.definitionSnapshot?.nodes?.[run.node],at=node?.at;
    return node?.departureChoice===true&&at?.systemId===systemId&&at.portId===pilot.portId;
  });
}

// The procedural relief ward is the only assigned ship with a capture path.
// The pinned definition and group identify it even if disabling it already failed the escort.
export function convoyHijackContext(region,world,target,pilot){
  const run=region?.missionGraph?.runs.find(entry=>entry.id===target.missionRun);
  if(!run||!['active','failure'].includes(run.stage)||run.definitionSnapshot?.contract?.variant!=='convoy'||
    target.missionShipRole!=='convoy'||!run.members.some(member=>member.id===missionPilotKey(pilot)))return null;
  const definition=run.definitionSnapshot,objective=definition.nodes?.[run.node]?.objective;
  const group=run.groups?.[target.missionGroup];
  if(objective?.type!=='escort'||objective.group!==target.missionGroup||group?.systemId!==world.systemId||!group.ids.includes(target.id))return null;
  return {region,run,definition};
}

export function settleConvoyHijack({region,run,definition},target,pilot,secure,commit){
  return missionTransaction(region,()=>{
    if(run.stage==='active'){
      const event=run.history.findLast(entry=>entry.node===run.node);
      const reason=pilot.name+' betrayed the escort assignment by seizing '+target.name+'.';
      if(event)event.completed={outcome:'failure',cause:'objective',reason};
      enterNode(region,region.missionGraph,run,definition,'failure');
    }
    secure();
    pilot.account.lawNotice=pilot.account.receipt=pilot.account.lawNotice+' The escort contract failed.';
  },commit);
}

export function advanceMissionSystem(region,dt,definitions,commit){
  let state=initializeMissionSystem(region,definitions);
  const catalog=dictionary(definitions);
  for(const run of state.runs){
    const item=run.definitionSnapshot?.nodes?.[run.node]?.objective;
    if(item?.type==='dock'&&item.freshArrival)for(const pilot of missionPilots(region,run)){
      const key=missionPilotKey(pilot);
      if((!pilot.docked||pilot.portId!==item.portId||pilotSystemId(region,pilot)!==item.systemId)&&!(run.observedAway??=[]).includes(key))run.observedAway.push(key);
    }
  }
  state.clock=(state.clock??0)+dt;
  // MIS-2: ended, settled runs shrink to summaries (also the first tick after loading an older save). Throttled; never inside a transaction.
  if(state.compactAt===undefined||state.clock-state.compactAt>=COMPACT_INTERVAL_SECONDS||state.clock<state.compactAt){state.compactAt=state.clock;compactEndedRuns(region,state);}
  pruneMissionLeftovers(region,state.runs,dt);
  burnOut(state);
  for(let index=0;index<state.runs.length;index++){
    const run=state.runs[index];
    if(run.stage==='active'||run.compacted)continue;
    moveMissionEntities(region,run,dt);
    if(!v2(run)&&run.members.some(member=>!member.paid&&onlineMember(region,member))){
      // A failed payout must not stop the other runs: skip this one until a tick-based backoff passes, then try again.
      if(run.rewardRetryAt!==undefined&&state.clock<run.rewardRetryAt)continue;
      try{missionTransaction(region,()=>rewardOnline(region,run),commit);delete run.rewardRetryAt;}
      catch(error){
        // The rollback replaced the graph with its snapshot: carry on with the restored graph and mark the retry time on its copy of this run.
        state=region.missionGraph;
        const restored=state.runs[index];
        if(restored)restored.rewardRetryAt=state.clock+REWARD_RETRY_SECONDS;
        state.notice='Reward could not be saved. It will retry after reconnect.';
      }
    }
  }
  for(const run of state.runs.filter(entry=>entry.stage==='active')){if(region.missionGraph!==state)break;advanceRun(run);}
  try{stepQuietReturns(region,dt);}catch(error){try{region.onError?.(error,{quietReturn:true});}catch{}}
  refreshSceneHold(region,region.missionGraph.runs,catalog);// use the resulting node and any new spawns before ambient ships fire
  function advanceRun(run){
  // Repair only the obsolete airborne package-loss scene in pinned Shadow Dancing runs.
  const saved=run.definitionSnapshot, current=catalog.get(run.definitionId);
  if(saved?.id==='ch3-shadow-dancing'&&saved.nodes?.packageLost?.objective?.type==='choice'&&current?.nodes?.packageLostDebrief){
    saved.nodes.packageLost=structuredClone(current.nodes.packageLost);
    saved.nodes.packageLostDebrief=structuredClone(current.nodes.packageLostDebrief);
    if(run.node==='packageLost'){
      const {systemId,portId}=saved.nodes.packageLost.objective;
      run.observedAway=missionPilots(region,run).filter(p=>!p.docked||p.portId!==portId||pilotSystemId(region,p)!==systemId).map(missionPilotKey);
      run.elapsed=0;
    }
  }
  migratePendingEscortGrace(region,run,catalog.get(run.definitionId));
  const definition=run.definitionSnapshot??catalog.get(run.definitionId);
  if(!definition||definition.version!==run.definitionVersion){state.notice='This operation needs its archived definition before it can resume.';return;}
  // A run nobody belongs to (its last member left, including runs already stuck that way in older saves) is abandoned, not paused forever.
  if(!run.members.length&&run.stage==='active'){
    try{missionTransaction(region,()=>enterNode(region,state,run,definition,'failure'),commit);}catch(error){region.missionGraph.notice='Operation could not be saved: '+error.message;}
    return;
  }
  const online=missionPilots(region,run);
  if(!online.length){run.paused=true;moveMissionEntities(region,run,dt);return;}
  run.paused=false;
  // A compact scene lives only while its pilot stands in the venue's berth. Anyone who left, and any scene saved before compact scenes became
  // conversations (no `conversation` mark), closes quietly: no penalty, no result, the offer stays as it was.
  if(definition.kind==='compact'){
    const offer=offerOf(definition);
    if(!run.conversation||!online.some(pilot=>pilot.docked&&pilot.portId===offer.portId&&pilotSystemId(region,pilot)===offer.systemId)){
      try{missionTransaction(region,()=>enterNode(region,state,run,definition,'failure'),commit);}catch(error){region.missionGraph.notice='Operation could not be saved: '+error.message;}
      return;
    }
  }
  const node=definition.nodes[run.node];
  // Start the encounter once an enrolled pilot emerges in real space. While en route,
  // hails can still play, but neither the encounter nor its timer advances.
  if(node.enterOnArrival&&run.clockStart===undefined){
    if(flightInTheWay(state,run,node))return;
    if(!online.some(pilot=>readyForArrival(region,pilot,node))){
      if(triggerMissionHails(region,run,node,commit))moveMissionEntities(region,run,dt);
      return;
    }
    try{missionTransaction(region,()=>{
      applyNodeEntry(region,state,run,node);
      if(v2(run))run.revision++;
      state.revision++;
    },commit);}catch(error){
      if(error?.storageFatal||region.storageFatal)throw error;
      region.missionGraph.notice='Encounter could not be saved; retrying.';return;
    }
  }
  try{stepWaves(region,run);}catch(error){try{region.onError?.(error,{missionWaves:run.id});}catch{}}// a failed second wing never stops the run
  try{stepScenery(region,run,node,online,dt);}catch(error){try{region.onError?.(error,{missionScenery:run.id});}catch{}}// a page to keep, fire that falls
  collectHits(region,run,definition);trackPresence(region,run,state.clock??0);
  releaseSpentMissionGroups(region,run,definition);// scene-scoped ships (also frees groups of runs loaded from older saves)
  try{stepStandoff(region,run,online,dt,when=>testMissionPredicate(when,state,run));}catch(error){try{region.onError?.(error,{missionStandoff:run.id});}catch{}}
  try{stepLure(region,run,online,dt);}catch(error){try{region.onError?.(error,{missionLure:run.id});}catch{}}// before the hunters move
  stepDesignation(region,run,dt);moveMissionEntities(region,run,dt);
  try{trackCargo(region,run,node);}catch(error){try{region.onError?.(error,{missionCargo:run.id});}catch{}}// after the scanners, before the step is judged
  const observedShips=rememberMissionEntities(region,run);
  try{stepCounter(run,dt,when=>testMissionPredicate(when,state,run));}catch(error){try{region.onError?.(error,{missionCounter:run.id});}catch{}}
  run.elapsed+=dt;stepHailBursts(run,dt,online,pilot=>pilotSystemId(region,pilot),simNow(region));endHeardOnLanding(run,online,simNow(region));
  // A scanner that has just turned to pursue the carrier says so once, unless the step has just given it words of its own.
  for(const ship of observedShips)if(ship.missionPursuit?.turned){
    ship.missionPursuit.turned=false;
    const carrier=online.find(pilot=>pilot.account.missionCargo?.runId===run.id)??online[0];
    if(carrier&&!detectorObjective(node.objective,ship.missionGroup)?.listening&&!justSpoke(run,ship,simNow(region),findMissionEntities(region,run,ship.missionGroup)))announceMissionHail(run,'pursue',ship.name,'Vessel on that heading, heave to and stand by for inspection.',pilotSystemId(region,carrier),[carrier],undefined,undefined,{automatic:true,ships:[ship]});
  }
  const failureCondition=node.failWhen&&testMissionPredicate(node.failWhen,state,run);
  // `clockFrom:'arrival'`: the time limit starts when a mission pilot first stands in the objective's system (docked or flying).
  if(node.clockFrom==='launch'&&run.clockStart===undefined&&run.flightElapsed>0)run.clockStart=run.elapsed;
  if(node.clockFrom==='arrival'&&run.clockStart===undefined){const system=clockSystem(definition,node);if(!system||online.some(pilot=>pilotSystemId(region,pilot)===system))run.clockStart=run.elapsed;}
  const timedOut=!!node.timeout&&clockElapsed(node,run)>=node.timeout;
  // A v7 in-progress observation predating actor ownership cannot safely be
  // attributed to a particular wingmate. Reset it and offer a fresh start.
  if(node.objective.type==='scan'&&run.interacting&&!run.scans?.['0']){run.interacting=false;run.scanElapsed=0;run.scans={'0':{elapsed:0,interrupted:true}};}
  if(!failureCondition&&!timedOut)for(const event of node.events??[]){
    const receipt=run.id+':'+run.node+':event:'+event.id;
    const clock=eventClock(run,event);
    if(run.receipts.includes(receipt)||event.unless&&run.receipts.includes(run.id+':'+run.node+':event:'+event.unless)||clock===undefined||clock<event.after||event.when&&!testMissionPredicate(event.when,state,run))continue;
    const trigger=event.trigger,record=run.groups[trigger.group];
    const timed=trigger.kind==='elapsed';// a timed event has no group: it fires `after` seconds into the node, wherever its hail or spawn is placed
    const contactEffect=event.effects.find(isContactEffect);
    const contact=contactEffect&&contactPair(trigger,group=>findMissionEntities(region,run,group),contactEffect.type==='scriptedCollision');
    const eligible=timed?true:contactEffect?!!contact:EXTRA_TRIGGERS.includes(trigger.kind)?extraTriggerMet(region,run,trigger):trigger.kind==='proximity'?findMissionEntities(region,run,trigger.group).filter(proximityAnchor).some(ship=>online.some(pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilotSystemId(region,pilot)===record?.systemId&&distance(pilot,[ship.x,ship.y,ship.z])<=trigger.distance)):
      testMissionPredicate({[{damaged:'groupDamaged',disabled:'groupDisabled',destroyed:'groupDestroyed',departed:'groupDeparted'}[trigger.kind]]:trigger.group},state,run);
    if(!eligible)continue;
    if(!timed&&(event.hail&&event.hail.systemId!==record?.systemId||event.effects.some(effect=>effect.type==='spawn'&&effect.systemId!==record?.systemId)))continue;
    if(!eventEffectsApplicable(region,run,event))continue;
    // `anywhere`: the line follows the pilots to whichever system they are in, and waits while none of them can hear it (docked, or in a jump).
    const listeners=event.hail?online.filter(pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&(event.hail.anywhere||pilotSystemId(region,pilot)===event.hail.systemId)):[];
    if(event.hail?.anywhere&&!listeners.length)continue;
    if(event.stage&&!stageReady(region,run,event,online,pilot=>pilotSystemId(region,pilot)))continue;// waits for a pilot to be near (mission-beats / event-triggers)
    const fleetWorld=event.fleetEncounter&&region.get(record?.systemId);
    if(fleetWorld && run.elapsed<event.after+20 && occupationClashAdmission(fleetWorld,event.fleetEncounter.row)==='capacity')continue;
    const fleetLength=fleetWorld?.fleetWaves?.length,priorClash=fleetWorld?.clash&&structuredClone(fleetWorld.clash);
    try{missionTransaction(region,()=>{
      const result=event.fleetEncounter?fleetWorld && requestOccupationClash(fleetWorld,event.fleetEncounter.row,event.fleetEncounter):true;
      const launched=result===true;
      effects(region,state,run,contact?event.effects.filter(effect=>effect!==contactEffect):event.effects,receipt,eventActor(region,run,trigger,online));
      if(contact)applyContactEffect(contactEffect,contact);
      run.receipts.push(receipt);noteEventFired(run,event);markStep(region,run,event.id);
      if(node.clockFrom===event.id&&node.clockFrom!=='arrival')run.clockStart=run.elapsed;
      if(node.objective.grid)settleGridBonus(run,node.objective,event.id);
      if(event.hail&&launched){const {speaker,text,voice}=livingSpeaker(region,run,event.hail);for(const systemId of event.hail.anywhere?new Set(listeners.map(pilot=>pilotSystemId(region,pilot))):[event.hail.systemId]){announceMissionHail(run,run.node+':event:'+event.id,speaker,text,systemId,listeners.filter(pilot=>pilotSystemId(region,pilot)===systemId),undefined,undefined,{urgent:event.hail.urgent===true,logOnly:event.hail.logOnly===true,lamp:event.hail.lamp===true,ships:voice&&findMissionEntities(region,run,voice).filter(proximityAnchor)});if(voice&&run.hailEvents?.at(-1)?.id===run.id+':'+run.node+':event:'+event.id)run.hailEvents.at(-1).voice=voice;}}
      if(event.beat&&launched){const beatSystem=event.beat.systemId??run.groups[event.beat.focus]?.systemId??record?.systemId??node.objective.systemId;recordMissionBeat(run,event.id,event.beat,beatSystem,online.filter(pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilotSystemId(region,pilot)===beatSystem),region);}
    },commit);}catch(error){
      if(fleetWorld){if(fleetLength!==undefined)fleetWorld.fleetWaves.length=fleetLength;fleetWorld.clash=priorClash;}
      if(error?.storageFatal||region.storageFatal)throw error;region.missionGraph.notice='Encounter could not be saved; retrying.';return;
    }
    if(contact)showContactEffect(region.get(record.systemId),contactEffect,contact);
  }
  if(!triggerMissionHails(region,run,node,commit))return;
  if((!node.failureBranches||!failureCondition&&!timedOut)&&autoAdvanceBeat(region,state,run,definition,node,online,commit))return;
  if(!stepPatrolInspection(region,run,node.objective,dt,online,commit,!!failureCondition))return;
  if(!failureCondition&&!timedOut)advancePositionHold(region,run,node.objective,online,dt);
  const result=failureCondition?{done:false}:objectiveResult(region,state,run,node.objective);
  for(const {item,path} of scanLeaves(node)){
    let scan=run.scans?.[path];if(scan&&scan.elapsed>=item.duration)continue;
    if(path==='optional'&&run.optionalProgress?.status){if(scan&&!scan.interrupted){scan.elapsed=0;scan.interrupted=true;}continue;}
    if(!scan||scan.interrupted){
      // A scan begins by itself when a pilot is in range and slow enough (mission-scan.mjs); one waiting for the pilot's own choice does not.
      const starter=failureCondition||timedOut||scan&&run.elapsed-(scan.stoppedAt??-Infinity)<SCAN_RESTART_GAP||scanHeldForOptional(region,run,node,item,path)?null:scanStarter(region,run,item,online);
      if(!starter)continue;
      scan=(run.scans??={})[path]={actor:missionPilotKey(starter),elapsed:item.keeps?scan?.elapsed??0:0,interrupted:false};
      if(path==='0'&&node.objective.type==='scan'){run.interacting=true;run.scanElapsed=0;}
      state.revision++;if(v2(run))run.revision++;
    }
    const actor=online.find(pilot=>missionPilotKey(pilot)===scan.actor);
    if(path==='0'&&node.objective.type==='scan')scan.elapsed=Math.max(scan.elapsed,run.scanElapsed??0);
    if(scanReady(region,run,item,actor))scan.elapsed=Math.min(item.duration,scan.elapsed+dt);
    else{
      // While a story shot has the camera he cannot see where his ship points: the scan waits for him instead of breaking off.
      const reason=scanBlock(region,run,item,actor);
      if(reason==='left'||!pilotSheltered(region.get(pilotSystemId(region,actor)),actor))stopScan(run,scan,reason,item);
    }
    if(path==='0'&&node.objective.type==='scan'){run.scanElapsed=scan.elapsed;run.interacting=!scan.interrupted&&scan.elapsed<item.duration;}
  }
  const observed=failureCondition?result:objectiveResult(region,state,run,node.objective);
  if(optionalOpen(node,run)&&!run.optionalProgress?.status){
    const optional=objectiveResult(region,state,run,node.optional.objective,false);
    if(optional.done)run.optionalProgress={status:'complete'};
    // A scan that is running when the time is up is finished first (optionalRunning).
    else if(optional.failed||node.optional.timeout&&clockElapsed(node,run)>=node.optional.timeout&&!optionalRunning(node,run))run.optionalProgress={status:'failed',...(!optional.failed&&{late:true})};
    if(run.optionalProgress?.status==='failed'&&run.scans?.optional){run.scans.optional.elapsed=0;run.scans.optional.interrupted=true;}
  }
  if(!failureCondition)scoreTick(region,run,node,dt,{done:item=>objectiveResult(region,state,run,item,false).done,supplyCarrier:item=>supplyCarrier(region,run,item)});
  const cause=failureCondition?'condition':timedOut?'timeout':observed.failed?'objective':null,failed=cause!==null;
  if(!observed.done&&!failed||!failed&&node.objective.type==='wait'&&optionalRunning(node,run))return;
  const pickup=!failed?completedPickup(region,state,run,node.objective):null;
  const branch=!failed?node.branches?.find(entry=>testMissionPredicate(entry.when,state,run)):null;
  const disabledShip=node.onDisabled&&findMissionEntities(region,run,node.objective.group)[0];
  const recover=cause==='objective'&&disabledShip&&alive(disabledShip)&&disabledShip.disabled&&disabledShip.boardable&&['disabled','repelled'].includes(disabledShip.boardingState);
  const next=failed?(recover?node.onDisabled:failureTarget(node,state,run,cause)):(branch?.next??node.onSuccess);
  const released=failed?[]:completedCargo(region,state,run,node.objective);
  try{
    for(const effect of [...branch?.effects??[],...definition.nodes[next]?.enter??[]])if(effect.type==='cargo'&&!effect.register)cargoPickupPilot(region,{...run,pickup:pickup??run.pickup},effect,released);
    delete run.pickupAbsentSince;pickupBlocks.delete(run);
  }catch(error){
    state.notice=error.message;pickupBlocks.set(run,error.blocker??error.message);
    if(!error.pickupAbsent){delete run.pickupAbsentSince;return;}
    // MIS-8: nobody joined is at the pickup berth. Wait out a grace, then fail the node so the run cannot stall for good.
    run.pickupAbsentSince??=state.clock;
    if(state.clock-run.pickupAbsentSince<PICKUP_ABSENT_GRACE_SECONDS)return;
    delete run.pickupAbsentSince;
    try{missionTransaction(region,()=>{
      const entry=run.history.findLast(event=>event.node===run.node);
      if(entry)entry.completed={outcome:'failure',cause:'objective',reason:'No pilot on this mission was at the pickup berth.'};
      enterNode(region,state,run,definition,failureTarget(node,state,run,'objective'));
    },commit);}catch(saveError){region.missionGraph.notice='Operation could not be saved: '+saveError.message;}
    return;
  }
  try{missionTransaction(region,()=>{
    const entry=run.history.findLast(event=>event.node===run.node);
    if(entry)entry.completed=!failed?{outcome:'success',...(pickup&&{pickup})}:recover?{outcome:'failure',cause}:
      failureRecord(node,state,run,cause,item=>objectiveResult(region,state,run,item,false));
    if(failed){
      if(recover)disabledShip.missionCooperativePayload=true;
      enterNode(region,state,run,definition,next);
      if(observed.detection)state.notice=observed.detection+'\n\n'+state.notice;
      return;
    }
    if(pickup)run.pickup=pickup;
    if(node.objective.type==='supply')consumeSupply(region,run,node.objective);
    consumeDelivery(region,run,node.objective);
    if(branch)effects(region,state,run,branch.effects,run.id+':'+run.node+':branch');
    enterNode(region,state,run,definition,next);
  },commit);}catch(error){region.missionGraph.notice='Operation could not be saved: '+error.message;return;}
  // Publish the new flight scene and its eligible hails in the same update.
  // A failed hail transaction keeps its receipt unset and is retried on the next tick.
  if(run.stage==='active')triggerMissionHails(region,run,definition.nodes[run.node],commit);
  }
}
// A pickup the next scene cannot load yet (no free hold unit): the reason the Journal and HUD objective rows show. Transient, never saved.
const pickupBlocks=new WeakMap();
// The brief's job sentence describes the start of a mission. Once a piece of work is behind the pilot, the Journal follows the current step instead.
const pastFirstStep=(definition,run)=>run.history.some(event=>event.completed&&!['choice','wait'].includes(definition.nodes[event.node]?.objective?.type));
const titleCache=new WeakMap();
const titleLookup=definitions=>{let table=titleCache.get(definitions);if(!table){table=new Map(definitions.map(definition=>[definition.id,definition.title]));titleCache.set(definitions,table);}return table;};
const campaignChapter=definition=>definition.kind==='campaign'&&Number.isInteger(definition.chapter)?{chapter:definition.chapter}:{};
export function missionSystemView(region,pilot,definitions,options={}){
  const state=initializeMissionSystem(region,definitions),run=options.run??current(state),key=missionPilotKey(pilot),world=locate(region,pilot.id);
  const active=run&&(run.definitionSnapshot??dictionary(definitions).get(run.definitionId));
  let projection=null;
  if(active){
    const node=active.nodes[run.node],objective=markedObjective(region,state,run,node.objective),group=objective.group&&findMissionEntities(region,run,objective.group),result=objectiveResult(region,state,run,node.objective,false);
    const joined=run.members.some(member=>member.id===key);
    const actions=[],scanRows=[];
    if(!joined){if(v2(run))actions.push({id:'help',action:'helpAndTrack',label:'Join mission',enabled:true});else{const reason=permitConflict(active,pilot);actions.push({id:'join',action:'join',label:'Join operation',enabled:!reason,...(reason&&{reason})});}}
    else if(node.objective.type==='choice')for(const choice of node.choices){
      // The viewer is who would choose, so personal predicates read the viewer's own standing and contacts.
      let enabled=!choice.when||testMissionPredicate(choice.when,state,{...run,standing:pilot.account.missionStanding??{},personal:personalWithPull(pilot.account)}),reason=enabled?undefined:(choice.requirement??'The required earlier outcome has not occurred.'),carrier;
      const unlockAt=enabled?undefined:unlockCourse(region,pilot,state,choice.when);
      if(enabled){
        const actor={...run,standing:pilot.account.missionStanding??{},personal:personalWithPull(pilot.account)};
        const branch=node.branches?.find(entry=>testMissionPredicate(entry.when,state,actor));
        const pickups=[...(choice.effects??[]),...(branch?.effects??[]),...(active.nodes[branch?.next??choice.next]?.enter??[])].filter(effect=>effect.type==='cargo'&&!effect.register);
        try{for(const effect of pickups)carrier=cargoPickupPilot(region,run,effect);}
        catch(error){enabled=false;reason=error.message;}
      }
      // E8: a card shows the label and its card facts (credits, pull marker, standing, remembered person). The consequence text is carried for
      // the after-action notice and the reward screen; the card does not show it.
      // A Ranger signing the Shadow compact is told up front what it costs (compact-summary.mjs, one source).
      const note=compactChoiceNote(choice,pilot.account);
      actions.push({id:'choice:'+choice.id,action:'choose',choiceId:choice.id,label:choice.label,...choiceCardFacts(choice,standingPreview(pilot.account,active,run.members.find(member=>member.id===key)?.reputation,choice.effects),active.id,pilot.account),...(choice.pull&&{pullHint:pullHint(choice.pull,state.flags)}),consequence:[choice.consequence,note].filter(Boolean).join(' ')||choice.consequence,
        ...(carrier&&run.members.length>1&&{consequence:[choice.consequence,note,'Pickup carrier: '+carrier.name+'.'].filter(Boolean).join(' ')}),enabled,...(!enabled&&{reason}),...(unlockAt&&{unlockAt})});
    }
    else if(joined)for(const {item,path} of scanLeaves(node)){
      const scan=run.scans?.[path],busy=scan&&!scan.interrupted&&scan.elapsed<item.duration,done=(scan?.elapsed??0)>=item.duration;
      const legacy=node.objective.type==='scan'&&path==='0';
      const subject=legacy?'contact':path==='optional'?node.optional.label:(item.group&&findMissionEntities(region,run,item.group)[0]?.name)??'site '+(objectiveLeaves(node.objective).findIndex(row=>row.path===path)+1);
      const closed=path==='optional'&&!!run.optionalProgress?.status;
      const ready=scanReady(region,run,item,pilot),label=path==='optional'?subject+(done?' · complete':closed?' · closed':busy?' · recording':scan?.interrupted?' · resume':''):item.task?(busy?item.task.doing+'…':item.task.line):done?'Observation complete: '+subject:busy?'Observing '+subject+'…':scan?.interrupted?'Resume observation: '+subject:'Scan now: '+subject;
      const row=scanRow(region,run,node,{item,path},pilot,key,(item.group&&findMissionEntities(region,run,item.group)[0]?.name)||'the contact');if(row)scanRows.push(row);
      const contextual=path==='optional'||node.objective.type!=='scan'||item.maxSpeed!==undefined;
      actions.push({id:legacy?'observe':'observe:'+path,action:'interact',...(!legacy&&{objectiveId:path}),label,enabled:!closed&&!done&&!busy&&ready,...(contextual&&{flightObserve:true,observing:!!busy&&scan.actor===key}),...(!closed&&!done&&!busy&&!ready&&{reason:'Approach inside '+item.radius+' m at '+(item.maxSpeed??25)+' m/s or slower; '+(item.task?'it':'the scan')+' starts by itself.'})});
    }
    if(joined)for(const {item,path} of objectiveLeaves(node.objective)){const row=holdRow(region,run,item,pilot,path);if(row)scanRows.push(row);}
    if(joined&&node.objective.type==='choice')shareRemembered(actions,node.choices);
    const retry=joined?retryStep(run,active):null;
    if(retry)actions.push({id:'retry',action:'retryStep',label:'Try again from '+retry.title,enabled:true});
    if(joined){if(v2(run)&&state.tracked[key]!==run.id)actions.push({id:'track',action:'track',label:'Track operation',enabled:true});
      if(v2(run))for(const permit of active.rewards.permits??[])if(!run.members.find(m=>m.id===key).consents?.includes(permit))actions.push({id:'consent:'+permit,action:'consent',permit,label:'Consent to '+permit+' authorization',enabled:true});
      actions.push({id:'leave',action:'leave',label:'Leave mission',enabled:true});actions.push({id:'abandon',action:'abandon',label:run.abandonRequest&&run.abandonRequest.expires>(state.clock??0)?'Agree to end operation':'Abandon shared operation',enabled:true});}
    const leaves=item=>item.objectives?item.objectives.flatMap(leaves):[item];
    // While a run under cover still waits for its `until`, the marker leads to the ship to hide against, not to the finish.
    const shelterOf=item=>joined&&item.cover&&item.until&&!testMissionPredicate(item.until,state,run)?coverOf(region,run,item.cover,pilot,world)?.ship.id:undefined;
    const hopOf=item=>wardGateHop(active,run.node,objective)||item.type==='any'&&leaves(item).find(leaf=>leaf.systemId&&(leaf.position||leaf.portId)&&leaf.systemId!==world?.systemId)?.systemId;
    const objectiveRows=leaves(node.objective).map((item,index)=>{
      const status=objectiveResult(region,state,run,item,false),ships=item.group?findMissionEntities(region,run,item.group):[],target=ships.find(ship=>alive(ship)&&!ship.disabled)??ships.find(alive);
      const physical=['travel','dock','destroy','disable','down','defend','board','recover','escort','deliver','smuggle','supply','scan','wait'].includes(item.type)||item.type==='choice'&&item.group;// a question about a ship marks her
      const systemId=item.systemId??run.groups[item.group]?.systemId;
      const canNavigate=!result.done&&!status.done&&!status.failed&&physical&&systemId&&(item.portId||item.position||item.destination||target);
      const flees=item.type==='destroy'&&ships.some(ship=>ship.missionFlees);
      const adrift=item.type==='board'&&!status.done&&ships.length>0&&ships.every(ship=>ship.plundered||alive(ship)&&ship.disabled)?boardingLine(active,item,node.objective===item):null;
      return {id:run.id+':'+run.node+':'+index,objectiveType:item.type,line:adrift?adrift:flees?"Destroy the marked ships. Don't let them escape":objectiveLine(active,item,item.systemId?region.get(item.systemId):null,world?.systemId,status.done?{}:{waited:run.elapsed,gone:outOfFight(run,item,ships),came:run.groups[item.group]?.ids?.length,changed:stepInstruction(node,state,run)!==node.instruction,settled:group=>testMissionPredicate({any:[{groupDeparted:group},{groupDown:group}]},state,run)}),text:adrift?adrift:flees?"Destroy the marked ships. Don't let them escape":objectiveLabel(item),status:status.done?'complete':'active',progress:item.type==='supply'?supplyProgress(run,pilot.account,item):status.progress,
        ...(item.type==='supply'&&{line:supplyTask(item),text:supplyTask(item),...(!item.mined&&{commodityId:item.commodityId})}),
        ...(bareWait(item)&&node.objective!==item&&{unlisted:true}),
        ...((status.showProgressOnHud||item.type==='supply')&&{showProgressOnHud:true}),
        ...(status.showLineOnHud&&{showLineOnHud:true,...(status.note&&{note:status.note})}),
        ...(status.grid&&{grid:status.grid}),
        ...(canNavigate&&{systemId,...(item.place&&item.systemId!==world?.systemId&&{place:item.place}),...(item.portId&&{siteId:item.portId}),...(target&&item.type!=='defend'&&{targetId:target.id}),...(shelterOf(item)?{targetId:shelterOf(item)}:(item.position??item.destination)&&{position:item.position??item.destination})})};
    });
    // A wait for the next message is no task while there is something to do.
    if(objectiveRows.some(row=>row.status==='active'&&row.objectiveType!=='wait'))for(let i=objectiveRows.length-1;i>=0;i--){
      const row=objectiveRows[i],until=leaves(node.objective)[i]?.until;if(row.objectiveType==='wait'&&!row.position&&!row.grid&&!row.showProgressOnHud&&(until?.heardOut||row.status==='active'&&(until?.eventFired||until?.any?.every(child=>child.eventFired))))objectiveRows.splice(i,1);
    }
    if(optionalOpen(node,run)&&!node.optional.quiet){
      const item=node.optional.objective,status=objectiveResult(region,state,run,item,false),ships=item.group?findMissionEntities(region,run,item.group):[],target=ships.find(ship=>alive(ship)&&!ship.disabled)??ships.find(alive),systemId=item.systemId??run.groups[item.group]?.systemId;
      const {label}=node.optional,credits=optionalPay(run,node.optional.id),outcome=run.optionalProgress?.status??(status.done?'complete':'active');
      objectiveRows.push({id:run.id+':'+run.node+':optional:'+node.optional.id,objectiveType:item.type,text:'Optional: '+label[0].toLowerCase()+label.slice(1)+optionalTime(node,run,outcome),...(credits&&{credits}),status:outcome,progress:status.progress,...(outcome==='active'&&systemId&&{systemId,...(target&&{targetId:target.id}),...((item.position??item.destination)&&{position:item.position??item.destination})})});
    }
    // A contact the scanner offers to uncover is on the list too (mission-shroud.mjs).
    const veiled=joined?shroudTask(run,world,new Set(leaves(node.objective).map(item=>item.group))):null;
    if(veiled)objectiveRows.push({id:run.id+':'+run.node+':optional:uncover',objectiveType:'uncover',text:'Optional: uncover the unresolved contact',status:veiled.done?'complete':'active'});
    // The step's count (mission-counter.mjs), unless its own row already says it.
    const count=counterView(run);
    // A ship to stand in front of (mission-standoff.mjs): its marker replaces the step's own, and its meter leads the checklist.
    const stand=joined?standoffView(region,run,pilot):null;
    if(stand)standoffRows(run,stand,objectiveRows,scanRows);
    if(count&&!objectiveRows.some(row=>row.progress===count.text))objectiveRows.push({id:run.id+':'+run.node+':counter',objectiveType:'counter',line:count.text,text:count.text,status:'active',progress:count.text,showProgressOnHud:true});
    const front=joined?debrisFrontLine(region,run,node,pilot):null;// how far behind the debris is (debris-front.mjs), first in the list when it is about to reach this pilot
    if(front)objectiveRows[front.danger?'unshift':'push']({id:run.id+':'+run.node+':debris',objectiveType:'counter',line:front.text,text:front.text,status:'active',progress:front.text,showProgressOnHud:true,...(front.danger&&{danger:true})});
    // A pilot who is the bait is pointed at the nearest hunter, and first at one that has turned on the prize. A step with a place to lead them to
    // marks that place while none has turned.
    const nearest=lureSpec(run)?.groups.flatMap(name=>findMissionEntities(region,run,name)).filter(ship=>alive(ship)&&!ship.disabled).sort((a,b)=>turnedAway(run,b)-turnedAway(run,a)||distance(pilot,[a.x,a.y,a.z])-distance(pilot,[b.x,b.y,b.z]))[0],hunted=objective.position&&nearest&&!turnedAway(run,nearest)?undefined:nearest;
    const scene=sceneOf(active,run.node);
    const watch=joined?inspectPatrolCargo(region,run,node.objective):null,watched=watch&&missionPilotKey(pilot)===missionPilotKey(watch.carrier)&&detectorObjective(node.objective);
    const detection=watched?{entityId:watch.scanner.id,systemId:watch.systemId,range:Math.round(watch.range),warnRange:Math.round(watch.range*SCAN_WARNING_FACTOR),distance:Math.round(watch.distance),
      edge:Math.round(watch.distance-watch.range),inside:watch.inside,pursuing:!!watch.scanner.missionPursuit?.active,progress:Math.min(1,(run.scanProgress??0)/scanSeconds(watch.item)),scanning:(run.scanProgress??0)>0,seconds:scanSeconds(watch.item),name:watch.scanner.name,...(watch.item.listening&&{meter:watch.item.listening.meter}),
      // Once its `until` holds the run is for the finish: the readout stops sending the pilot under cover.
      ...(watch.cover&&!(watch.item.until&&testMissionPredicate(watch.item.until,state,run))&&{cover:coverRow(watch,run)})}:null;
    const guidance=node.optional?.navigateFirst&&!run.optionalProgress?.status?node.optional.objective:null;
    const toward=joined?waitTarget(region,run,node):undefined;// a waiting step may still have a ship to fly to
    const inTheWay=flightInTheWay(state,run,node);
    const standBy=!!inTheWay||!guidance&&!stand&&!hunted&&onlyWaitsLeft(region,state,run,node.objective);
    const placed=shipAtPlace(region,run,objective);// a marker that carries a ship's name stands on the ship
    const rock=joined&&objective.type==='supply'&&(objective.mined||objective.commodityId==='ore')&&world?.systemId===objective.systemId&&supplyAmount(run,pilot.account,objective)<objective.quantity?oreMarker(world,pilot,objective.commodityId):undefined;
    const seller=joined&&!guidance?supplySeller(region,run,active,pilot,state,objective):undefined;
    const failureReason=previousFailure(run),kept=joined?{...guardView(region,run,node,world),area:areaRow(region,node,pilot)}:{},stay=joined?node.stay:undefined;
    const departureHidden=node.departureChoice&&!(run.departureRequests??[]).includes(key);
    projection={missionId:active.id,definitionId:active.id,runId:run.id,title:run.title,...(active.contact?.name&&{employer:active.contact.name}),...campaignChapter(active),...(campaignChapter(active).chapter&&{recent:recentSteps(active,run)}),...(active.kind==='compact'&&{kind:'compact',compactRole:compactRole(active),patron:compactPatron(active)}),contact:active.contact,premise:active.premise,...(active.contract?.topic&&{topic:active.contract.topic}),stakes:active.stakes,...(active.brief&&{brief:active.brief}),...(pastFirstStep(active,run)&&{pastFirstStep:true}),nodeTitle:departureHidden?'Ready to depart':node.title,text:departureHidden?'Request departure when you are ready.':node.text,
      ...(!departureHidden&&node.italicParagraphs&&{italicParagraphs:node.italicParagraphs}),...(!departureHidden&&node.instruction&&{instruction:inTheWay?'This begins at your next launch after “'+inTheWay.title+'”. Finish that flight first.':stepInstruction(node,state,run)}),...(node.alert!==undefined&&(!node.alertWhen||testMissionPredicate(node.alertWhen,state,run))&&{alert:[node.alert,...supplySources(active,pilot,state,node)].join(' ')}),...(node.music!==undefined&&{music:nodeMusicView(run,node)}),...(nextScoredCue(active,node)&&{musicNext:nextScoredCue(active,node)}),...(node.radio!==undefined&&{radio:radioView(node.radio,joined&&world?.systemId)}),...(node.shake&&!departureHidden&&nodeShakeView(run,node)&&{shake:nodeShakeView(run,node)}),...(node.sky!==undefined&&{sky:node.sky}),...(node.page&&!departureHidden&&{page:node.page.id}),...(node.disguise!==undefined&&{disguise:node.disguise}),
      // The node's time limit as seconds left (whole), held at the full limit until a `clockFrom:'arrival'` clock has started.
      ...(node.timeout>0&&run.stage==='active'&&{...shownClock(node,run),...(node.objective.grid&&{timeLeft:gridTimeLeft(node,run)}),...((node.enterOnArrival||node.clockFrom==='arrival')&&run.clockStart===undefined&&{timerHeld:true}),...(clockWaitsForLiftOff(node,run)&&{timerHeld:true,timerStarts:'flight'})}),...(guidance?{navigationLabel:node.optional.label}:stand?.place?{placeName:stand.place}:rock?{placeName:rock.name}:objective.place?{placeName:objective.place}:stay?{placeName:stay.label??'Your place'}:placed&&{placeName:placed.name}),
      ...(failureReason&&{failureReason}),...(kept.guard&&{guard:kept.guard}),...(kept.wardHull&&{wardHull:kept.wardHull}),...(kept.area&&{area:kept.area}),...(lossPending(run)&&{lossPending:true}),
      ...(node.speaker&&{speaker:{name:node.speaker.name,role:node.speaker.role,channel:node.speaker.channel}}),
      ...(node.departLine&&{departLine:node.departLine}),...(node.departureChoice&&{departureChoice:true,departureRequested:(run.departureRequests??[]).includes(key)}),...(run.departureClearedFor===key&&{departureCleared:true}),
      ...(node.voices?.length&&(()=>{
        // Presentation only: the viewer's own predicates (year, flags, standing, contacts) choose which voices they see.
        const seen=chooseVoices(node.voices,when=>testMissionPredicate(when,state,{...run,standing:pilot.account.missionStanding??{},personal:personalWithPull(pilot.account)}));
        return seen.length?{voices:seen}:null;
      })()),
      ...(detection&&{detection}),...(scanRows.length&&{scans:scanRows}),...(pickupBlocks.has(run)&&{blockedReason:pickupBlocks.get(run)}),...(scene&&{scene:{...scene,node:run.node,...(run.node===active.start&&{opening:true}),...(scene.kind==='landing'&&{here:!!(pilot.docked&&pilot.portId===scene.portId&&world?.systemId===scene.systemId)})}}),
      next:guidance?node.optional.label:departureHidden?'Ready to depart':node.title,objectiveType:node.objective.type,systemId:guidance?.systemId??seller?.systemId??stay?.systemId??(scene?.kind==='landing'?scene.systemId:objective.systemId??stand?.systemId??run.groups[objective.group??lureSpec(run)?.groups[0]??toward?.missionGroup]?.systemId??node.enterOnArrival??(node.music&&node.objective.type==='wait'?node.enter?.find(e=>e.type==='bodyStrike')?.systemId:undefined)??active.contact.systemId),siteId:guidance||rock?undefined:seller?seller.id:scene?.kind==='landing'?scene.portId:objective.portId,
      ...(standBy&&{standBy:true}),targetId:guidance||standBy||stand?.position||objective.type==='defend'?undefined:hunted?hunted.id:shelterOf(objective)??toward?.id??group?.find(ship=>alive(ship)&&!ship.disabled)?.id??group?.[0]?.id,position:guidance?.position??stand?.position??stay?.position??rock?.position??(objective.type==='travel'&&placed&&!objective.place?[placed.x,placed.y,placed.z]:undefined)??(standBy||shelterOf(objective)||objective.noHold&&toward?undefined:objective.position??objective.destination),
      // A gate-hop escort leg (wardGateHop): the ward waits at this system's gate for the pilot to jump on to `jumpTo`, so the HUD sets its jump there.
      // So does a step that can also be finished in another system: the gate there is marked beside the first alternative.
      ...(!guidance&&!result.done&&hopOf(node.objective)&&{jumpTo:hopOf(node.objective)}),
      members:run.members.map(member=>{const presence=memberPresence(region,member,run);return v2(run)?{name:member.name,online:Boolean(presence),...presence}:{...publicMember(member),online:Boolean(presence),...presence};}),objectives:objectiveRows,actions,rewards:toldRewards(active,personalWithPull(pilot.account)),joined,status:run.paused?'paused':run.stage,
      ...(v2(run)&&{policyVersion:2,revision:run.revision,tracked:state.tracked[key]===run.id})};
  }
  const terminalHere=definition=>!!definition.contract&&!definition.contract.favour&&pilot.docked&&pilot.portId===definition.contact.portId&&world?.systemId===definition.contact.systemId;
  const listed=options.raw?[]:definitions.filter(definition=>!definition.retired&&!definition.apart&&!offerClosed(definition,state) &&
    state.year>=(definition.requirements?.minYear??2258)&&state.year<=(definition.requirements?.maxYear??2262)&&
    (definition.requirements?.completed??[]).every(id=>state.completed.includes(id))&&
    (definition.requirements?.resolved??[]).every(id=>state.resolved.includes(id)));
  // Plan 4b: generated contracts live on the Contracts terminal of the berth the pilot is docked at; the venue and the Journal carry the rest.
  // The opening scene an offer carries (openingOf): the person's words and the one answer Accept gives. Viewer-specific voices only.
  // The answer may load mission cargo on the one who accepts; the card says so when this pilot cannot carry it (the scene card used to disable its button).
  const openingBlock=(definition,{choice})=>{
    const pickup=[...(choice.effects??[]),...(definition.nodes[choice.next]?.enter??[])].find(effect=>effect.type==='cargo'&&!effect.register);
    if(!pickup)return '';
    if(pilot.account.missionCargo)return 'You already carry a mission shipment. Deliver it or abandon its operation first.';
    return Math.max(0,pilot.cargoCapacity-occupiedHold(pilot.account))>=pickup.quantity?'':'Cargo hold full. Collecting '+pickup.name+' needs '+pickup.quantity+' free hold '+(pickup.quantity===1?'unit':'units')+'.';
  };
  const openingView=(definition,{node,choice})=>{
    const hold=openingBlock(definition,{choice});
    const seen=chooseVoices(node.voices,when=>testMissionPredicate(when,state,{standing:pilot.account.missionStanding??{},personal:personalWithPull(pilot.account),groups:{},cargo:{}}));
    return {title:node.title,text:node.text,...(node.speaker&&{speaker:{name:node.speaker.name,role:node.speaker.role,channel:node.speaker.channel}}),...(seen.length&&{voices:seen}),
      choice:{id:choice.id,label:choice.label,...choiceCardFacts(choice,standingPreview(pilot.account,definition,[],choice.effects),definition.id,pilot.account),...(choice.pull&&{pullHint:pullHint(choice.pull,state.flags)}),consequence:[choice.consequence,compactChoiceNote(choice,pilot.account)].filter(Boolean).join(' ')||choice.consequence},...(hold&&{blocked:hold})};
  };
  const rowOf=offered=>{
    const definition=viewedContract(offered,pilot),rewards=viewerRewards(definition,pilot);
    const blocked=requirement(definition,state,pilot),offer=offerOf(definition);
    const atIssuer=pilot.docked&&pilot.portId===offer.portId&&world?.systemId===offer.systemId;
    // E4: `here` says the pilot is in the offer's venue; `approach`, `by` and `resident` say how the person reaches them there.
    const resident=atIssuer&&venueOf(offer.portId)&&offerResident(venueOf(offer.portId),definition,{year:state.year,flags:state.flags});
    const found=atIssuer&&!blocked&&openingOf(definition),opening=found&&openingView(definition,found);
    return {id:definition.id,title:definition.title,kind:definition.kind,...campaignChapter(definition),contact:definition.contact,premise:definition.premise,stakes:definition.stakes,...(opening&&{opening}),
      ...(definition.brief&&{brief:viewerBrief(definition,rewards)}),steps:found?[]:buildMissionSteps(definition),needs:[...missionNeeds(definition,{titleOf:id=>titleLookup(definitions).get(id)??id}),...supplySources(definition,pilot,state)],
      ...(definition.kind==='compact'&&{conversation:true,compactRole:compactRole(definition),patron:compactPatron(definition)}),
      systemId:offer.systemId,siteId:offer.portId,approach:offer.approach,by:offer.by,...(offer.zone&&{zone:offer.zone}),here:!!atIssuer,...(resident&&{resident:resident.name}),
      eligible:!blocked,rewards,blockedReason:blocked||(run?'Another operation is active.':!atIssuer?'Dock at '+berthName(region,offer.systemId,offer.portId)+' to accept.':opening?.blocked||''),
      actions:[{id:'accept:'+definition.id,action:'accept',label:'Accept and track',enabled:!blocked&&atIssuer&&!run&&!opening?.blocked,reason:blocked||(run?'Another operation is active.':!atIssuer?'Dock at '+berthName(region,offer.systemId,offer.portId)+' to accept.':opening?.blocked||'')}],
      ...(definition.contract&&{contract:contractView(definition,pilot,state)})};
  };
  const offers=listed.filter(definition=>(!definition.contract||definition.contract.favour)&&
    (!definition.contract?.navalQualification||(pilot.docked&&pilot.portId===definition.contact.portId&&!requirement(definition,state,pilot)))&&
    (!definition.contract?.relationship||!contactWorkBlock(pilot.account,definition.contract.relationship,state.year))).map(rowOf);
  const contracts=listed.filter(terminalHere).map(rowOf);
  // E5: one lead per place for an eligible, unstarted story mission (kind campaign, or the lowest chapter among chapter missions).
  // A lead names the place and the contact, never the mission. Leads are the Journal's only pointer to unaccepted work.
  const leads=[];
  if(!options.raw){
    const taken=new Set(state.runs.filter(entry=>entry.stage==='active').map(entry=>entry.definitionId));
    const open=definitions.filter(definition=>(definition.kind==='campaign'||definition.chapter!==undefined)&&(!state.resolved.includes(definition.id)||definition.reopens&&!offerClosed(definition,state))&&!taken.has(definition.id)&&!requirement(definition,state,pilot));
    // A compact scene never holds back the chapter: a broker asking after you is a lead of its own, and a holder's broker (approach
    // person, the break-once scene) gives none.
    const lowest=Math.min(...open.filter(definition=>definition.chapter!==undefined&&definition.kind!=='compact').map(definition=>definition.chapter));
    const seen=new Set();
    for(const definition of open){
      if(definition.kind==='compact'?offerOf(definition).approach!=='broker':definition.kind!=='campaign'&&definition.chapter!==lowest)continue;
      const offer=offerOf(definition),moment={year:state.year,flags:state.flags},text=leadText(definition,moment),reason=leadReason(definition,moment);
      if(seen.has(text))continue;seen.add(text);
      leads.push({id:definition.id,systemId:offer.systemId,siteId:offer.portId,approach:offer.approach,text,...(reason&&{reason}),...campaignChapter(definition)});
    }
  }
  // The residents of the venue the pilot is docked at (canon speakers appear by year); the client lists only these.
  const venue=pilot.docked&&world&&venueOf(pilot.portId);
  // Compact scenes are conversations: they never list as completed work. `compactLast` is the closing line of the pilot's latest one (the venue
  // shows it inline once); `compact` is the "Your compact" panel, built from the live data and only sent to a holder.
  const isCompactRun=entry=>entry.definitionSnapshot?.kind==='compact';
  const lastCompact=options.raw?null:state.runs.findLast(entry=>entry.stage!=='active'&&isCompactRun(entry)&&entry.members.some(member=>member.id===key));
  const mine=options.raw?null:compactSummary(pilot.account,{definitions,resolved:state.resolved,departed:patronsDeparted(state),year:state.year,flags:state.flags});
  // Social areas phase 1: the regular plus at most 3 people with a reason (venue-cast.mjs); `residents` stays the list of names shown.
  // A job under way, or one that waits for another to end, is no work to give: its giver stays in the room without the tag.
  const givesNow=id=>{const definition=dictionary(definitions).get(id);return !state.runs.some(entry=>entry.stage==='active'&&entry.definitionId===id)&&(definition?.policyVersion!==2||!conflictReason(state,definition));};
  const wordOn=!options.raw&&!region.trainingReplay,wordHere=venue&&wordOn?guardedWord(region,'wordVenue',()=>wordVenue(region,pilot,state)):undefined;
  const venueView=venue&&venueCastFor(venue,{year:state.year,flags:state.flags,account:pilot.account,offerRows:offers.map(row=>givesNow(row.id)?row:{...row,busy:true}),compactBroker:mine?.compact?.broker,wordReasons:wordHere?.reasons});
  if(venueView&&wordHere?.view)venueView.word=wordHere.view;
  const wordBook=wordOn?guardedWord(region,'wordJournal',()=>wordJournal(region,pilot,state)):undefined;
  const story=options.raw?null:storySoFar(state,key,leads,id=>titleLookup(definitions).get(id));
  const base={revision:state.revision,year:state.year,...(story&&{story}),...(state.shownYear&&{shownYear:state.shownYear}),pullHints:{order:pullHint('order',state.flags),ambition:pullHint('ambition',state.flags)},active:projection,offers,contracts,leads,...(venueView&&{residents:venueView.cast.map(member=>member.name),venue:venueView}),...(wordBook&&{word:wordBook}),
    ...(lastCompact&&{compactLast:{runId:lastCompact.id,definitionId:lastCompact.definitionId,status:lastCompact.stage,by:lastCompact.definitionSnapshot.contact.name,...(lastCompact.epilogue&&{epilogue:lastCompact.epilogue})}}),
    ...(mine&&(mine.compact||mine.haven||mine.broken)&&{compact:mine}),
    history:options.raw?[]:state.runs.filter(entry=>entry.stage!=='active'&&!isCompactRun(entry)).slice(-20).map(entry=>({id:entry.id,title:entry.title,status:entry.stage,...(entry.epilogue&&{epilogue:entry.epilogue}),...(entry.pullEarned&&{pull:entry.pullEarned}),choices:entry.history.filter(event=>event.choice)})),notice:state.notice};
  if(options.raw||state.runs.some(entry=>entry.stage==='active'&&!v2(entry))||!definitions.some(d=>d.policyVersion===2))return base;
  const activeRuns=state.runs.filter(entry=>entry.stage==='active'&&v2(entry)).map(entry=>missionSystemView(region,pilot,definitions,{run:entry,raw:true}).active);
  const claimCandidates=state.runs.filter(entry=>entry.stage!=='active'&&v2(entry)&&!isCompactRun(entry));
  const recent=new Set(claimCandidates.slice(-20).map(entry=>entry.id));
  const claims=claimCandidates.map(entry=>{
    const view=sharedClaimView(region,entry,pilot);if(!view)return null;
    const pending=!view.credits.paid||view.item.status==='pending'||view.personal.status==='pending';
    if(!pending&&!recent.has(entry.id)&&state.tracked[key]!==entry.id)return null;
    const worker=entry.members.find(m=>m.id===key),actions=[{id:'track',action:'track',label:'Track outcome',enabled:true}];
    if(worker)for(const permit of view.personal.pendingPermits??[])if(!worker.consents?.includes(permit))actions.push({id:'consent:'+permit,action:'consent',permit,label:'Consent to '+permit+' authorization',enabled:true});
    return {...view,policyVersion:2,revision:entry.revision,actions};
  }).filter(Boolean);
  const trackedRunId=state.tracked[key]??null,selected=activeRuns.find(row=>row.runId===trackedRunId),claim=claims.find(row=>row.runId===trackedRunId);
  const completed=claim&&{...claim,joined:claim.personal.status!=='none',tracked:true,objectiveType:'complete',next:claim.collectionBlocked&&(!claim.credits.paid||claim.item.status==='pending'||claim.personal.status==='pending')?claim.requirement:!claim.credits.paid?(claim.finish.kind==='dock'?'Land at '+berthName(region,claim.finish.systemId,claim.finish.portId)+' in '+(systemNames[claim.finish.systemId]??claim.finish.systemId):'Reward ready'):claim.item.status==='pending'?'Credits collected · equipment waiting':claim.personal.warning??(claim.personal.status==='pending'?'Personal authorization awaiting review':claim.status==='failure'&&!claim.credits.amount?'Mission failed':'Reward collected'),
    claimSummary:claim,systemId:claim.finish.systemId,siteId:claim.finish.portId,objectives:[]};
  const revise=row=>{const definition=dictionary(definitions).get(row.id);if(definition?.policyVersion!==2)return row;const blocked=requirement(definition,state,pilot)||conflictReason(state,definition)||(definition.kind==='contract'&&activeContracts(state,key)>=MAX_ACTIVE_CONTRACTS?'You already have '+MAX_ACTIVE_CONTRACTS+' active contracts.':''),atIssuer=pilot.docked&&pilot.portId===row.siteId&&world?.systemId===row.systemId,reason=blocked||(!atIssuer?'Dock at '+berthName(region,row.systemId,row.siteId)+' to accept.':row.opening?.blocked||'');
    return {...row,eligible:!blocked,offerRevision:state.worldRevision,completionTerms:definition.completion,blockedReason:reason,actions:[{id:'accept:'+row.id,action:'accept',label:'Accept and track',enabled:!reason,reason}]};};
  const revisedOffers=offers.map(revise),revisedContracts=contracts.map(revise);
  const selectedRun=state.runs.find(entry=>entry.id===trackedRunId);
  return {...base,notice:selectedRun?.notice??(!selectedRun?base.notice:''),policyVersion:2,worldRevision:state.worldRevision,activeRuns,trackedRunId,claims,active:selected??completed??null,offers:revisedOffers,contracts:revisedContracts};
}
