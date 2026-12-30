import {validateDestinations,validateFailureBranches,validateExitReference,validateCarrierOrders,validateDefense,validateConvoyHop} from './mission-conditions.mjs';
import {survivorBonusProblem} from './survivor-bonus.mjs';
import {INSTRUCTION_CHARS,readableInstruction} from './mission-instruction.mjs';
import {runBonusesProblem} from './run-bonuses.mjs';
import {MAX_LEVEL} from './combat-rank-scaling.mjs';
import {missionEdges,failureEdges,validateMissionEdges} from './mission-edges.mjs';
import {fleetFits,currentHullId} from './faction-fleet.mjs';
import {arrivalMode,hasOwnJumpPoint,validateSharedPoints} from './mission-transit.mjs';
import {pullSides,compactValues,compactBrokenValues} from './pull.mjs';
import {offerApproaches} from './mission-offers.mjs';
import {NAMED_KILLERS} from './named-killer.mjs';
import {stationLightsProblem} from './station-lights.mjs';
import {debrisFrontProblem,distantBattleProblem,fallingFireProblem,pageProblem} from './scenery-rules.mjs';
import {radioProblem} from './radio-silence.mjs';
import {hasPartsHull} from './capital-hulls.mjs';
import {hullParts} from './capital-parts.mjs';
import {BRIEF_REQUIRED,briefProblems} from './mission-brief.mjs';
import {coverProblem} from './mission-cover.mjs';
import {withdrawProblem} from './mission-withdraw.mjs';
import {joinProblem,joinTargetProblem} from './mission-waves.mjs';
import {towProblem} from './ward-tow.mjs';
import {battleDamageProblem} from './battle-damage.mjs';
import {isContactEffect} from './mission-contact-effects.mjs';
import {crippleProblem,wardProblem,wardPredicateProblem} from './mission-cripple.mjs';
import {standoffProblem,standoffTest} from './mission-standoff.mjs';
import {lureProblem} from './mission-lure.mjs';
import {guardProblem} from './mission-guard.mjs';
import {stayProblem} from './mission-area.mjs';
import {counterEffectProblem,counterPredicateProblem,counterProblem} from './mission-counter.mjs';
import {battleProblem,battlePredicateProblem,designationProblem} from './fleet-battle.mjs';
import {captainTiers} from './npc-captains.mjs';
import {createRegion} from './regional.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {securityEffectProblem} from './local-effects.mjs';
import {lanesProblem,roadEffectProblem} from './mission-lanes.mjs';
import {stepRuleProblem,portTriggerProblem} from './mission-step-rules.mjs';
import {missionSkies} from './mission-skies.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import belligerents from '../../content/systems/belligerents.json' with {type:'json'};
import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};
import {combatRanks} from './pilot-record.mjs';
import {namedGearOutfit,rewardFamilies,validateRewardOdds} from './loot-sources.mjs';
import {poolProblem} from './reward-pool.mjs';
import {factionVendors} from './faction-catalog.mjs';
import {isNavalLicence,navalDealer} from './naval-commissions.mjs';
import {globalResourceFootprint} from './mission-resources.mjs';
import {stationEffectProblem} from './station-breakup.mjs';
import {grantProblem} from './mission-grants.mjs';
import {SCAN_VIEW_RADIUS,scanLeaves} from './mission-scan.mjs';
import {commissionStates} from './white-star.mjs';
import {FRAME_SECONDS,frameProblem,quietProblem,scoredMusicProblem,shakeProblem} from './node-presentation.mjs';
import {patrolPostProblem} from './patrol-post.mjs';
import {psiHeatEffectProblem,psiHeatTargetProblem} from './psi-heat.mjs';
import {roadTargetProblem} from './hidden-road.mjs';
import {venueWord,wordThreads} from '../../content/systems/venue-word.mjs';
import {cases} from '../../content/systems/word/cases/index.mjs';
import {caseStates} from './word-state.mjs';
const wordTellable=id=>venueWord.some(piece=>piece.id===id)||wordThreads.some(thread=>thread.chapters.some(chapter=>thread.id+':'+chapter.chapter===id));
import {districtProblem,isGroundBuilding} from './ground-building.mjs';
import {DISTRICT_STATES} from './ground-districts.mjs';
import {contactById,contactAvailableDuring,contactEffectProblem,validContactFlagKey,rememberMarks,accessStationById,accessZoneById,accessEffectProblem} from './consequences.mjs';

// Encounter event trigger kinds (read by mission-flight-coverage.mjs): the outcome kinds take a group, the rest are listed beside them.
const outcomeTriggerKinds=['destroyed','disabled','damaged','departed','down','gateArrival','designated','formationReady','fleetClear','partOut','scanHeld','posted','covered','friendlyFire','stopPassed','gateDeparture'];
export const eventTriggerKinds=Object.freeze(['elapsed','range','hull','proximity','pressure',...outcomeTriggerKinds]);
export const objectiveTypes=new Set(['travel','dock','destroy','disable','down','defend','board','recover','escort','deliver','smuggle','supply','scan','wait','choice','all','any']);
// E10 (mission design plan 2026-11-27): lean, influence, war, relief, debt, stock and outpost are no longer mission effects. The world
// reads (dark contacts, hail variants, war prices) come from the canon envelope by year; missions write only these types. P5 chapter 2
// adds `permit`: a personal permit (haven token or compact) staged for the pilot who chose it and granted at a successful settlement.
export const effectTypes=new Set(['spawn','launchWing','transit','retarget','maneuver','reroute','cargo','unload','credits','reputation','price','security','flag','count','year','contact','access','psiHeat','breakCompact','withdrawCompact','permit','grant','road','district','bodyStrike','jumpOut','ceaseFire','stationFire','bombard','release','chargeBeam','hailBurst','cripple','asteroidBlast','scriptedStrike','standoff','stationBreakup','runningLights','stationLights','scriptedCollision','collect','unmask']);
export const permitValues=Object.freeze(['haven','vorlon','shadow']);
// Definition kinds. `compact` (P5 chapter 2, coordinator decision 7) is a broker's compact scene: repeatable per pilot like a contract,
// and its "Sign / Not yet" fork is exempt from the order/ambition rule (the pull that brought the broker is already the choice).
export const definitionKinds=Object.freeze(['campaign','arc','contract','compact']);
// A node's optional score mood (music plan 3.3): presentation only, sent to the client in the mission view; the client's music director lets it override the mood it infers.
export const missionMusicTags=Object.freeze(['critical','tension','battle','calm','silent']);
// Access zone target (P3), shared by the access predicate and requirements.access: a registered station and one of its zones.
function accessTarget(item){
  keys(item,['stationId','zone'],'access');
  if(!accessStationById(item?.stationId))fail('unknown access station '+item?.stationId);
  if(!accessZoneById(item.stationId,item.zone))fail('unknown zone '+item.zone+' at '+item.stationId);
}
// Contact predicates (P2): personal, evaluated against run.personal (a snapshot of the actor's consequences).
const contactRanges={contactTrust:[-100,100],contactDebt:[-50,50]};
function contactTarget(kind,item){
  if(kind==='contactFlag'){
    keys(item,['id','key','equals'],kind+' predicate');
    if(!contactById(item.id))fail('unknown contact '+item?.id);
    if(!validContactFlagKey(item.key)||!['boolean','number'].includes(typeof item.equals)||typeof item.equals==='number'&&!Number.isInteger(item.equals))fail('invalid contactFlag predicate');
    return;
  }
  keys(item,['id','min','max'],kind+' predicate');
  if(!contactById(item.id))fail('unknown contact '+item?.id);
  const [lo,hi]=contactRanges[kind];
  for(const field of ['min','max'])if(item[field]!==undefined&&(!Number.isInteger(item[field])||!bounded(item[field],lo,hi)))fail('invalid '+kind+' '+field);
  if(item.min===undefined&&item.max===undefined)fail(kind+' needs min or max');
  if(item.min!==undefined&&item.max!==undefined&&item.min>item.max)fail('inverted '+kind+' range');
}
// Generated contracts (kind 'contract') may not write the personal and patron types; those stay authored.
const generatedForbidden=new Set(['security','access','contact','psiHeat','breakCompact','withdrawCompact','permit','grant','road']);
// E1/E2 predicates, shared by `when` predicates and by requirements.pull / requirements.compact (offers).
function pullTarget(item){
  keys(item,['side','min'],'pull predicate');
  if(!pullSides.includes(item.side))fail('invalid pull side');
  if(!Number.isInteger(item.min)||!bounded(item.min,1,999))fail('pull min must be an integer 1..999');
}
function compactTarget(value){if(!compactValues.includes(value))fail('compact must be vorlon, shadow or none');}
// E3 fork rules (mission design plan 3.1 and 6). They apply only to definitions that declare `chapter`: the 46 pre-plan definitions
// declare none and stay valid until phase P5 replaces them with chapter definitions. Once P5 has landed every definition declares one.
const FORKS_PER_MISSION=3,OPTIONS_PER_FORK=3;
const plainReply=choice=>choice.pull===undefined && !choice.effects?.length && choice.epilogue===undefined && choice.epilogues===undefined &&
  choice.when===undefined && choice.requirement===undefined && choice.remembers===undefined;
// A locked choice that pays and records nothing is another way round, not an answer: the fork rules leave it out.
const wayRound=choice=>choice.when!==undefined && plainReply({...choice,when:undefined,requirement:undefined});
// Answers that all lead to the same step and differ only in a remembered flag (what the captain said) are a reply too, two or three of them.
const remembersOnly=choice=>choice.effects?.length>0 && choice.effects.every(effect=>effect.type==='flag') && plainReply({...choice,effects:undefined});
function repliesRejoin(node,nodes){
  if(node.choices.every(choice=>remembersOnly(choice)&&choice.next===node.choices[0].next))return true;
  if(node.choices.length!==2 || !node.choices.every(plainReply))return false;
  const [first,second]=node.choices;
  if(first.next===second.next)return true;
  // Allow a single extra line of conversation at the same location.
  const rejoins=(follow,target)=>follow?.objective?.type==='choice' && follow.choices?.length===1 &&
    follow.at?.systemId===node.at?.systemId && follow.at?.portId===node.at?.portId &&
    !follow.enter?.length && !follow.branches?.length && !follow.onFailure && !follow.onSuccess && follow.timeout===undefined &&
    plainReply(follow.choices[0]) && follow.choices[0].next===target;
  return rejoins(nodes[first.next],second.next) || rejoins(nodes[second.next],first.next);
}
/** The most of these forks that one run can meet. Routes that exclude each other do not add up. */
export function forksOnPath(definition,forks){
  const seen=new Map();
  const ahead=id=>{
    const node=definition.nodes[id];if(!node)return 0;
    if(!seen.has(id)){
      seen.set(id,0);// a loop, which the graph check refuses, counts once
      const next=[node.onSuccess,node.onFailure,node.onDisabled,...[...node.choices??[],...node.branches??[],...node.failureBranches??[]].map(entry=>entry.next)];
      seen.set(id,(forks.get?forks.get(id)??0:forks.has(id)?1:0)+Math.max(0,...next.map(ahead)));
    }
    return seen.get(id);
  };
  return ahead(definition.start);
}
function chapterRules(definition){
  if(definition.chapter===undefined){
    if(definition.canon!==undefined)fail('canon grounding needs a chapter in '+definition.id);
    return;
  }
  if(!Number.isInteger(definition.chapter)||!bounded(definition.chapter,1,5))fail('chapter must be an integer 1-5 in '+definition.id);
  if(definition.kind==='campaign'&&definition.canon===undefined)fail('a campaign mission needs canon {event, episode, year} in '+definition.id);
  if(definition.canon!==undefined){
    keys(definition.canon,['event','episode','year'],'canon grounding');
    for(const field of ['event','episode'])if(typeof definition.canon[field]!=='string'||!definition.canon[field].length||definition.canon[field]!==definition.canon[field].trim())fail('canon '+field+' must be trimmed text in '+definition.id);
    if(!Number.isInteger(definition.canon.year)||!bounded(definition.canon.year,2258,2262))fail('canon year must be 2258-2262 in '+definition.id);
  }
  const forks=new Set();
  for(const [id,node] of Object.entries(definition.nodes)){
    const options=(node.choices??[]).filter(choice=>!wayRound(choice));
    if(options.length>OPTIONS_PER_FORK)fail('node '+id+' of '+definition.id+' has more than '+OPTIONS_PER_FORK+' options');
    if(options.length<2)continue;
    if(definition.kind!=='compact' && repliesRejoin(node,definition.nodes))continue;
    forks.add(id);
    // Decision 7: a compact scene's fork has at most two options and carries no pull.
    if(definition.kind==='compact'){
      if(options.length>2)fail('compact fork '+id+' in '+definition.id+' has more than 2 options');
      if(options.some(choice=>choice.pull!==undefined))fail('compact fork '+id+' in '+definition.id+' gives no pull');
      continue;
    }
    const sides=options.map(choice=>choice.pull);
    if(sides.some(side=>!pullSides.includes(side)))fail('every option of fork '+id+' in '+definition.id+' needs pull order or ambition');
    if(options.length===2?sides[0]===sides[1]:new Set(sides).size<2)fail('fork '+id+' in '+definition.id+' needs one order and one ambition option');
  }
  const most=forksOnPath(definition,forks);
  if(most>FORKS_PER_MISSION)fail(definition.id+' has '+most+' forks on one path; at most '+FORKS_PER_MISSION);
}
// E4: `offer: {systemId, portId, zone?, by, approach}` says where and how the mission is offered. A definition with no offer derives
// one from its contact (mission-offers.mjs). A broker approach is gated by requirements.pull or requirements.compact.
const readable=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&value===value.trim()&&!/\p{Cc}/u.test(value);
export const MAX_EPILOGUE_LENGTH=720;
const readableEpilogue=value=>typeof value==='string'&&value.length<=MAX_EPILOGUE_LENGTH
  &&value.split('\n\n').every(paragraph=>readable(paragraph,MAX_EPILOGUE_LENGTH));
function offerRules(definition){
  const offer=definition.offer;
  if(offer===undefined)return;
  keys(offer,['systemId','portId','zone','by','approach'],'offer');
  if(!sites.get(offer.systemId)?.has(offer.portId))fail('unknown offer berth in '+definition.id);
  if(!offerApproaches.includes(offer.approach))fail('offer approach must be bar, person or broker in '+definition.id);
  if(!readable(offer.by,64))fail('offer needs a named giver in '+definition.id);
  if(offer.zone!==undefined&&!readable(offer.zone,64))fail('invalid offer zone in '+definition.id);
  if(offer.approach==='broker'&&definition.requirements?.pull===undefined&&definition.requirements?.compact===undefined)fail('a broker offer needs requirements.pull or requirements.compact in '+definition.id);
}
// E6: a choice node may declare the berth where its scene opens when a committed pilot docks.
function sceneRules(definition,id,node){
  if(node.at===undefined)return;
  if(node.objective.type!=='choice')fail('only a choice node can declare at: node '+id+' of '+definition.id);
  keys(node.at,['systemId','portId'],'node at');
  if(!sites.get(node.at.systemId)?.has(node.at.portId))fail('unknown scene berth at node '+id+' of '+definition.id);
}
const terminals=new Set(['success','failure']);
const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const bounded=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
const fail=text=>{throw Error('Mission configuration: '+text);};
const prototype=createRegion();
const sites=new Map([...prototype].map(([id,world])=>[id,new Map(world.sites.map(site=>[site.id,site]))]));
const systems=new Set(sites.keys());
const requireSystem=id=>{if(!systems.has(id))fail('unknown system '+id);};
// A ward route's stop on the way (ward-report.mjs). One of 0 seconds is a waypoint: the ship flies through it, so it has nothing to say there.
// A route without a speed is flown at the hull's own (route-pace.mjs).
const routeSpeed=speed=>speed===undefined||bounded(speed,5,200);
function routeTow(route,effect){
  const problem=route?.tow===undefined?null:effect?.hostile?'a tow needs a friendly group':towProblem(route.tow);if(problem)fail(problem);
}
function routeStop(route){
  if(route?.stop===undefined)return;
  keys(route.stop,['position','seconds','name','hail','threat','passed'],'route stop');
  if(route.stop.passed!==undefined&&!readable(route.stop.passed,300))fail('route stop passed must be a line of 1 to 300 characters');
  if(!point(route.stop.position)||!bounded(route.stop.seconds,0,route.stop.threat===undefined?120:900)||!readable(route.stop.name,64)||(route.stop.seconds>0||route.stop.hail!==undefined)&&!readable(route.stop.hail,300)||route.stop.threat!==undefined&&![route.stop.threat].flat().every(group=>readable(group,64))||Array.isArray(route.stop.threat)&&(!route.stop.threat.length||route.stop.threat.length>8))fail('invalid route stop');
}
function keys(value,allowed,label){
  if(!value||typeof value!=='object'||Array.isArray(value))fail('invalid '+label);
  const unknown=Object.keys(value).filter(key=>!allowed.includes(key));
  if(unknown.length)fail('unsupported '+label+' fields '+unknown.join(','));
}
export const objectiveFields={
  travel:['type','systemId','position','radius','departureActor','sameShip','patience','place'],dock:['type','systemId','portId','freshArrival','orLeave'],destroy:['type','group'],disable:['type','group'],down:['type','group','label'],board:['type','group','rescue'],recover:['type','group','cargo'],
  escort:['type','group','systemId','destination','radius','minSurvivors'],deliver:['type','cargo','systemId','portId'],
  smuggle:['type','cargo','systemId','portId','mustAvoidDetection','detectorGroup','detectionRadius','scannerLabel','pursuitStartFactor','pursueOnActivation','inspectionResponse','scanSeconds','cover','position','radius','until','listening','carries'],scan:['type','group','systemId','position','radius','duration','maxSpeed','keeps','task','view'],
  supply:['type','commodityId','quantity','systemId','portId','mined','soldOut'],
  defend:['type','group','groups','systemId','position','radius','minDamage','seconds','until','grid','creditGroups','protectGroup','drawFireCredit','drawFireCap'],
  wait:['type','seconds','until','position','systemId','radius','noHold','maxSpeed','label','place'],choice:['type','systemId','group'],all:['type','objectives'],any:['type','objectives']
};
export const effectFields={
  launchWing:['type','group'],unload:['type','id'],
  spawn:['type','near','faces','roll','unopposed','group','carrierGroup','sharedPoint','systemId','position','ships','route','formation','hostile','hostileOnRelease','attackGroup','defendGroup','defendFightersOnly','defendRadius','slot','attackPattern','awake','escortGraceSeconds','escortWaitSeconds','chance','when','arrival','hold','anchored','follow','post','postYaw','returnPortId','onward','background','join','afterTargets','closesIn'],
  asteroidBlast:['type','group','rocks','radius','damage'],stationLights:['type','systemId','portId','row','state','color','times','seconds','uneven'],
  stationBreakup:['type','systemId','portId','levels','darkSeconds','breakSeconds','charges'],runningLights:['type','systemId','groups','spacing'],
  scriptedStrike:['type','group','by','from','kind','aimGroup','seconds','ancient','windupSeconds'],
  district:['type','portId','districtId','state'],bodyStrike:['type','systemId','kind','by','chargeSeconds','flag','city'],standoff:['type','change'],chargeBeam:['type','group','seconds'],cripple:['type','group','by','hullShown','fatal','underway','wreck','dark'],hailBurst:['type','systemId','lines','spacing'],jumpOut:['type','group','withGroups'],ceaseFire:['type','groups'],unmask:['type','group'],stationFire:['type','systemId','portId','group','delay'],bombard:['type','systemId','portId','group','delay','aim','priority','aims','at','nose','burn'],release:['type','groups','count','depart','recoverGroup','resume','unlit'],
  transit:['type','group','systemId','position','route','returnPortId'],retarget:['type','group','attackGroup','attackPattern','escortGraceSeconds','escortWaitSeconds','otherTargets','combatMovement','combatStandoff'],maneuver:['type','group','destination','speed','within','facing','turnIn','cuts','presses','blind'],reroute:['type','group','destination','speed','abreast','independent','stop','tow','gateDeparture','pace'],cargo:['type','id','name','quantity','contraband','register','inspection','lift'],credits:['type','amount','scope','timing'],reputation:['type','faction','amount','why'],
  price:['type','systemId','commodityId','multiplier','layer'],security:['type','systemId','level','until'],flag:['type','key','value'],count:['type','id','amount'],year:['type','value'],
  contact:['type','contactId','trust','debt','flag','value','scope','remember','confidence'],access:['type','stationId','zone','grant'],psiHeat:['type','amount','scope','reason','flat','to'],
  breakCompact:['type'],withdrawCompact:['type','patron'],permit:['type','permit','orCredits'],grant:['type','order','outfits'],road:['type','from','to']
};
function predicate(test,depth=0){
  if(!test||typeof test!=='object'||depth>4)fail('invalid or too deep predicate');
  const names=Object.keys(test);
  if(names.length===1&&['all','any'].includes(names[0])){
    const list=test[names[0]];if(!Array.isArray(list)||!list.length||list.length>16)fail('invalid predicate list');
    list.forEach(child=>predicate(child,depth+1));return;
  }
  if(names.length===1&&names[0]==='not'){predicate(test.not,depth+1);return;}
  if(names.length===2&&names.includes('flag')&&names.includes('equals')&&typeof test.flag==='string'&&['boolean','string','number'].includes(typeof test.equals)&&(typeof test.equals!=='number'||Number.isFinite(test.equals)))return;
  if(names.length===1&&(readable(test.eventFired,64)||readable(test.visited,64)||readable(test.hailed,64)))return;
  if(names.length===1&&(test.optionalComplete===true||readable(test.optionalComplete,64)||test.gridDown===true||test.heardOut===true))return;
  if(names.length===1&&['completed','resolved','cargoDetected','cargoLost','groupDamaged','groupDisabled','groupDestroyed','groupDown','groupDeparted','groupArrived'].includes(names[0])&&typeof test[names[0]]==='string')return;
  if(names.length===1&&names[0]==='shipDisabled'){
    const x=test.shipDisabled;
    keys(x,['group','ship'],'shipDisabled');
    if(!readable(x.group,64)||!Number.isInteger(x.ship)||!bounded(x.ship,1,64))fail('shipDisabled needs a group and the number of a ship in it, from 1');
    return;
  }
  if(names.length===1&&names[0]==='groupExited'){
    const x=test.groupExited;
    keys(x,['group','kind','target','min'],'groupExited');
    if(!readable(x.group,64)||!['dock','carrier','gate','jump'].includes(x.kind)
      ||(['dock','carrier'].includes(x.kind)?!readable(x.target,64):x.target!==undefined)
      ||x.min!==undefined&&(!Number.isInteger(x.min)||!bounded(x.min,1,64)))fail('invalid groupExited predicate');
    return;
  }
  if(names.length===1&&names[0]==='groupTargets'){
    keys(test.groupTargets,['group','attackGroup'],'groupTargets predicate');
    if(typeof test.groupTargets.group!=='string'||!test.groupTargets.group||typeof test.groupTargets.attackGroup!=='string'||!test.groupTargets.attackGroup||test.groupTargets.group===test.groupTargets.attackGroup)fail('invalid groupTargets predicate');
    return;
  }
  if(names.length===1&&standoffTest(test.standoff))return;
  if(names.length===1&&names[0]==='wardStrained'){const problem=wardPredicateProblem(test.wardStrained);if(problem)fail(problem);return;}
  if(names.length===1&&names[0]==='counter'){const problem=counterPredicateProblem(test.counter);if(problem)fail(problem);return;}
  if(names.length===1&&(test.lured===true||test.lureSpent===true||test.gateHidden===true))return;
  if(names.length===1&&names[0]==='battleBelow'){const problem=battlePredicateProblem(test.battleBelow);if(problem)fail(problem);return;}
  if(names.length===1&&names[0]==='standing'){keys(test.standing,['faction','min'],'standing predicate');if(!['earth','narn','centauri','minbari','civilian','drazi','ranger'].includes(test.standing.faction)||!bounded(test.standing.min,-100,100))fail('invalid standing predicate');return;}
  if(names.length===1&&names[0]==='pull'){pullTarget(test.pull);return;}
  if(names.length===1&&names[0]==='compact'){compactTarget(test.compact);return;}
  if(names.length===1&&names[0]==='commission'){if(!commissionStates.includes(test.commission))fail('commission must be '+commissionStates.join(', '));return;}
  if(names.length===1&&names[0]==='flies'){if(typeof test.flies!=='string'||!fleetFits[currentHullId(test.flies)])fail('flies needs a hull id');return;}
  if(names.length===1&&names[0]==='pullLeads'){if(!pullSides.includes(test.pullLeads))fail('pullLeads must be order or ambition');return;}
  if(names.length===1&&names[0]==='word'){if(!venueWord.some(piece=>piece.id===test.word)&&!cases.some(entry=>entry.clues.some(clue=>clue.id===test.word)))fail('unknown word '+test.word);return;}
  if(names.length===1&&names[0]==='case'){keys(test.case,['id','is','to'],'case predicate');if(!caseStates.includes(test.case.is))fail('case is must be '+caseStates.join(', '));if(test.case.to!==undefined&&test.case.is!=='missed')fail('case `to` belongs to missed');if(!cases.some(entry=>entry.id===test.case.id))fail('unknown case '+test.case.id);if(test.case.to!==undefined&&!cases.some(entry=>entry.id===test.case.id&&[entry.answer.to,...entry.answer.listeners??[]].includes(test.case.to)))fail('nobody of that name hears '+test.case.id+': '+test.case.to);return;}
  if(names.length===1&&names[0]==='wordTold'){keys(test.wordTold,['id','to'],'wordTold predicate');if(!wordTellable(test.wordTold.id))fail('unknown word '+test.wordTold.id);return;}
  if(names.length===1&&names[0]==='compactBroken'){if(!compactBrokenValues.includes(test.compactBroken))fail('compactBroken must be vorlon, shadow or any');return;}
  if(names.length===1&&['contactTrust','contactDebt','contactFlag'].includes(names[0])){contactTarget(names[0],test[names[0]]);return;}
  if(names.length===1&&names[0]==='remembers'){
    keys(test.remembers,['id','remember'],'remembers predicate');
    if(!contactById(test.remembers.id))fail('unknown contact '+test.remembers?.id);
    if(!rememberMarks.includes(test.remembers.remember))fail("remembers needs remember '+' or '-'");
    return;
  }
  if(names.length===1&&names[0]==='access'){accessTarget(test.access);return;}
  if(names.length===1&&names[0]==='psiHeat'){const problem=psiHeatTargetProblem(test.psiHeat);if(problem)fail(problem);return;}
  if(names.length===1&&names[0]==='road'){const problem=roadTargetProblem(test.road);if(problem)fail(problem);return;}
  if(names.length===1&&names[0]==='yearAtLeast'&&Number.isInteger(test.yearAtLeast)&&bounded(test.yearAtLeast,2258,2262))return;
  fail('unknown predicate '+names.join(','));
}
function objective(item,groups,depth=0){
  if(!item||!objectiveTypes.has(item.type)||depth>4)fail('unknown objective or nesting');
  keys(item,objectiveFields[item.type],'objective');
  const stepProblem=stepRuleProblem(item,depth);if(stepProblem)fail(stepProblem);
  if(item.freshArrival!==undefined&&(item.type!=='dock'||item.freshArrival!==true))fail('freshArrival requires a dock objective');
  if(item.orLeave!==undefined&&(item.type!=='dock'||item.orLeave!==true||item.freshArrival!==undefined))fail('orLeave requires a plain dock objective');
  if(item.freshArrival===true&&depth>0)fail('freshArrival inside parallel objectives is unsupported');
  if(item.departureActor!==undefined&&(item.type!=='travel'||item.departureActor!==true))fail('departureActor requires a travel objective');
  if(item.rescue!==undefined&&(item.rescue!==true||item.type!=='board'||depth>0))fail('rescue is a flag of a single board objective');
  if(item.type==='supply'&&depth>0)fail('supply inside parallel objectives is unsupported');
  if(item.type==='recover'){
    if(depth>0)fail('recover inside parallel objectives is unsupported');
    keys(item.cargo,['id','name','quantity'],'recovery cargo');
    if(!readable(item.cargo?.id,64)||!readable(item.cargo?.name,120)||!Number.isSafeInteger(item.cargo?.quantity)||!bounded(item.cargo.quantity,0,20))fail('invalid recovery cargo');
  }
  if(item.type==='all'||item.type==='any'){
    if(!Array.isArray(item.objectives)||!item.objectives.length||item.objectives.length>16)fail('invalid parallel objectives');
    item.objectives.forEach(child=>objective(child,groups,depth+1));return;
  }
  if(item.systemId)requireSystem(item.systemId);
  if(item.label!==undefined&&(!readable(item.label,40)||item.type!=='down'&&!item.noHold&&(item.position||item.until||!(item.seconds>0))))fail('a wait label names what a plain wait is for');
  if(['travel','scan'].includes(item.type)&&!item.group&&!point(item.position))fail('objective needs a position or group');
  if(item.pursuitStartFactor!==undefined&&!bounded(item.pursuitStartFactor,1.5,6.5))fail('invalid pursuit start factor');
  if(item.view!==undefined&&item.view!==true)fail('scan view must be true');
  if(['travel','scan','escort'].includes(item.type)&&!bounded(item.radius,10,item.view?SCAN_VIEW_RADIUS:2500))fail('invalid objective radius');
  if(['destroy','disable','down','board','recover','escort'].includes(item.type)&&!groups.has(item.group))fail('unknown group '+item.group);
  if(item.group&&!groups.has(item.group))fail('unknown group '+item.group);
  const openEnd=item.type==='smuggle'&&item.portId===undefined;// a smuggle run may end at a point in space instead of a berth
  if(['dock','deliver','smuggle','supply'].includes(item.type)&&!openEnd&&!sites.get(item.systemId)?.has(item.portId))fail('unknown destination berth');
  if(item.type==='supply'&&(!(item.commodityId==='ore'||Object.hasOwn(commodities.goods,item.commodityId))||!Number.isSafeInteger(item.quantity)||!bounded(item.quantity,1,100)))fail('invalid supply commodity or quantity');
  if(item.type==='supply'&&sites.get(item.systemId)?.get(item.portId)?.kind!=='port')fail('supply destination must be a port');
  if(['deliver','smuggle'].includes(item.type)&&typeof item.cargo!=='string')fail('delivery needs cargo id');
  if(item.type==='smuggle'){
    if(typeof item.mustAvoidDetection!=='boolean')fail('smuggle must disclose detection requirement');
    if(item.systemId!=='epsilon'&&!item.detectorGroup)fail('smuggle needs a real customs detector');
    if(item.detectorGroup&&(!groups.has(item.detectorGroup)||!bounded(item.detectionRadius,100,1500)))fail('invalid customs patrol detector');
    if(item.pursueOnActivation!==undefined&&(item.pursueOnActivation!==true&&!bounded(item.pursueOnActivation,1,60)||!item.detectorGroup||item.pursuitStartFactor!==undefined))
      fail('pursuit on activation requires a customs detector and no pursuit start factor');
    const anywhere=openEnd&&!!item.cover&&item.until!==undefined&&item.position===undefined&&item.radius===undefined;// a run under cover may end where the pilot is, as its `until` holds
    if(openEnd?!item.systemId||!anywhere&&(!point(item.position)||!bounded(item.radius,10,2500)):[item.position,item.radius,item.until].some(v=>v!==undefined))fail('smuggle ends at a berth, at a position with a radius, or under cover at its until');
    if(item.until!==undefined)predicate(item.until);
    if(item.scanSeconds!==undefined&&(!item.detectorGroup||!bounded(item.scanSeconds,1.5,30)))fail('invalid scan seconds');
    if(item.cover!==undefined){const problem=item.detectorGroup?coverProblem(item.cover,groups):'cover needs a detector';if(problem)fail(problem);}
    // carries: what the cargo is in plain words when it is no shipment ("the nine people aboard"), for the line that says it is lost.
    if(item.carries!==undefined&&(typeof item.carries!=='string'||!item.carries.length||item.carries.length>60||item.carries!==item.carries.trim()))fail('invalid carries wording');
    if(item.scannerLabel!==undefined&&(typeof item.scannerLabel!=='string'||!item.scannerLabel.length||item.scannerLabel.length>40||item.scannerLabel!==item.scannerLabel.trim()))fail('invalid scanner label');
    if(item.inspectionResponse!==undefined){
      keys(item.inspectionResponse,['speaker','text'],'inspection response');
      if(!item.detectorGroup||!item.mustAvoidDetection||!readable(item.inspectionResponse.speaker,80)||!readable(item.inspectionResponse.text,300))fail('invalid inspection response');
    }
  }
  if(item.type==='escort'&&(!point(item.destination)||!Number.isInteger(item.minSurvivors)||item.minSurvivors<1))fail('invalid escort destination');
  if(item.type==='scan'&&!bounded(item.duration,2,90))fail('scan duration must be 2–90 seconds');
  if(item.type==='scan'&&item.maxSpeed!==undefined&&!bounded(item.maxSpeed,0,1000))fail('invalid scan maximum speed');
  if(item.type==='scan'&&item.keeps!==undefined&&item.keeps!==true)fail('scan keeps must be true');
  if(item.type==='scan'&&item.task!==undefined){keys(item.task,['line','doing'],'scan task');if(!readable(item.task.line,64)||!readable(item.task.doing,40))fail('a scan task is a line of 1 to 64 characters and what is being done in 1 to 40');}
  if(item.type==='wait'&&!bounded(item.seconds,0,600))fail('invalid wait duration');
  if(item.type==='wait'&&item.maxSpeed!==undefined&&(!bounded(item.maxSpeed,5,1000)||!item.position||item.noHold))fail('maxSpeed is 5 to 1000, on a hold at a place');
  if(item.type==='wait'&&[item.systemId,item.position,item.radius].some(v=>v!==undefined)){
    if(depth||!systems.has(item.systemId)||!point(item.position)||!bounded(item.radius,1,10000)||item.seconds<=0&&!item.noHold)fail('invalid position hold');
  }
  if(item.sameShip!==undefined&&(item.sameShip!==true||depth>1))fail('sameShip is true, on a travel objective of its own or one of several');
  if(['wait','defend'].includes(item.type)&&item.until!==undefined)predicate(item.until);
  if(item.type==='defend'){
    const timed=item.groups!==undefined;
    if(item.drawFireCap!==undefined&&(item.grid!==undefined||!item.drawFireCredit||!bounded(item.drawFireCap,0,item.minDamage)))fail('invalid defense drawFireCap');
    if(item.grid!==undefined){
      const grid=item.grid;
      keys(grid,['portId','label','capacity','until','bonusCredits','drawFireCap','unopposed'],'defense grid');
      if(grid.drawFireCap!==undefined&&(!item.drawFireCredit||!bounded(grid.drawFireCap,0,item.minDamage)))fail('invalid defense grid drawFireCap');
      if(grid.unopposed!==undefined&&!bounded(grid.unopposed,1,3))fail('invalid defense grid unopposed');
      if(!timed||sites.get(item.systemId)?.get(grid.portId)?.kind!=='port'||!readable(grid.label,40)
        ||!bounded(grid.capacity,1,1000000)||!readable(grid.until,64)
        ||!Number.isSafeInteger(grid.bonusCredits)||!bounded(grid.bonusCredits,0,10000))fail('invalid station defense grid');
    }
    const validGroups=timed
      ? item.group===undefined&&Array.isArray(item.groups)&&item.groups.length>=1&&item.groups.length<=12
        &&new Set(item.groups).size===item.groups.length&&item.groups.every(group=>groups.has(group))
      : groups.has(item.group);
    if(depth>0||!validGroups||!systems.has(item.systemId)||!point(item.position)
      ||!bounded(item.radius,10,timed?6000:2500)||!bounded(item.minDamage,1,100000)||!bounded(item.seconds,0,600)
      ||timed&&item.seconds<=0)fail('invalid defense objective');
  }
}
function effect(item,context={}){
  if(context.generated&&generatedForbidden.has(item?.type))fail('generated contracts may not write '+item.type);
  if(!item||!effectTypes.has(item.type))fail('unknown effect '+item?.type);
  keys(item,isContactEffect(item)?['type']:item.type==='collect'?['type','group']:effectFields[item.type],'effect');
  if(item.type==='price'&&item.layer!==undefined&&item.layer!=='mission')fail('price layer must be mission (the war layer is derived from the canon envelope)');
  if(item.type==='contact'){
    const problem=contactEffectProblem(item);if(problem)fail(problem);
    if(context.era&&!contactAvailableDuring(item.contactId,context.era[0],context.era[1]))fail('contact '+item.contactId+' is not available in this mission era');
  }
  if(item.type==='access'){const problem=accessEffectProblem(item);if(problem)fail(problem);}
  if(item.type==='count'){const problem=counterEffectProblem(item);if(problem)fail(problem);}
  if(item.type==='withdrawCompact'&&!['vorlon','shadow'].includes(item.patron))fail('withdrawCompact names the vorlon or the shadow patron');
  if(item.type==='permit'&&!permitValues.includes(item.permit))fail('permit must be haven, vorlon or shadow');
  if(item.type==='permit'&&item.orCredits!==undefined&&(!Number.isSafeInteger(item.orCredits)||!bounded(item.orCredits,1,10000)))fail('permit orCredits must be 1 to 10000 credits');
  if(item.type==='road'){const problem=roadEffectProblem(item);if(problem)fail('road: '+problem);}
  if(item.type==='grant'){const problem=grantProblem(item);if(problem)fail(problem);}
  if(item.type==='psiHeat'){const problem=psiHeatEffectProblem(item);if(problem)fail(problem);}
  if(item.type==='security'){const problem=securityEffectProblem(item);if(problem)fail(problem);}
  if(['spawn','transit','price','security'].includes(item.type))requireSystem(item.systemId);
  if(item.type==='spawn'){
    if(item.background!==undefined&&item.background!==true)fail('background must be true when set');
    if(item.unopposed!==undefined&&(item.unopposed!==true||item.hostile!==true))fail('unopposed must be true, on a hostile group');
    if(item.join!==undefined){const problem=joinProblem(item);if(problem)fail(problem);}
    if(item.onward!==undefined){
      keys(item.onward,['name','position'],'onward');
      if(!readable(item.onward.name,40)||!point(item.onward.position)||item.hostile||item.hostileOnRelease||item.returnPortId)fail('onward needs a name, a position and a friendly group with no berth to return to');
    }
    if(item.returnPortId!==undefined&&(sites.get(item.systemId)?.get(item.returnPortId)?.kind!=='port'||item.hostile||item.hostileOnRelease))fail('returnPortId needs a friendly group and a local port');
    if(item.attackPattern==='intercept'){
      if(item.hostile!==true||item.route?.independent||item.follow||item.defendGroup)fail('intercept needs a hostile group free to engage pilots');
    }else if(item.attackPattern!==undefined&&(item.attackPattern!=='split'||item.hostile!==true||!item.attackGroup))fail('split attack pattern needs a hostile ward-bound spawn');
    if(item.escortGraceSeconds!==undefined&&(!Number.isFinite(item.escortGraceSeconds)||item.escortGraceSeconds<0||item.escortGraceSeconds>60||item.hostile!==true||!item.attackGroup))fail('invalid escort grace');
    if(!item.group||!systems.has(item.systemId)||!point(item.position)||!Array.isArray(item.ships)||!item.ships.length)fail('invalid spawn');
    let count=0;
    for(const ship of item.ships){
      keys(ship,['hullId','name','role','count','disabled','invulnerable','faction','stock','credits','tier','tierShift','boardingRetry','killableBy','friendGuard','sectorGuard','markGuard','scriptedHullFloor','canDisable','toughness','shrouded','withdrawAt','jumpOutAt','fleeAt','flightStyle','battleDamage','partsRecover','solo','noQuarter','unlit','silent','takeAlive','noBoarding','watches','district'],'spawn ship');
      if(ship.district!==undefined&&(!isGroundBuilding(ship)||districtProblem(ship.district?.portId,ship.district?.districtId)))fail('district needs a ground building and a known {portId, districtId}');
      if(isGroundBuilding(ship)&&((ship.count??1)!==1||ship.disabled||item.route||item.arrival||item.attackGroup||item.hold!==true))fail('a ground building stands alone and held, with no orders');
      if(ship.watches!==undefined&&(ship.watches!==true||ship.disabled))fail('watches must be true, on a working ship');
      if(ship.noBoarding!==undefined&&(ship.noBoarding!==true||ship.takeAlive||ship.boardingRetry))fail('noBoarding must be true, on a ship nobody is asked to board');
      if(ship.takeAlive!==undefined&&(ship.takeAlive!==true||item.hostile!==true||ship.invulnerable||ship.disabled||ship.killableBy||ship.shrouded||ship.withdrawAt!==undefined||ship.canDisable===false))fail('takeAlive must be true, on a hostile mortal ship that can be disabled');
      if(ship.silent!==undefined&&ship.silent!==true)fail('silent must be true');
      if(ship.unlit!==undefined&&(ship.unlit!==true||item.hold!==true))fail('unlit must be true, on a held ship');
      if(ship.noQuarter!==undefined&&(ship.noQuarter!==true||item.hostile||!item.attackGroup))fail('noQuarter must be true, on a friendly ship with an attackGroup');
      if(ship.partsRecover!==undefined&&(!hasPartsHull(ship.hullId)||!Number.isFinite(ship.partsRecover)||ship.partsRecover<5||ship.partsRecover>300||ship.disabled||ship.friendGuard))fail('partsRecover must be 5 to 300 seconds, on a working capital or cruiser hull without friendGuard');
      if(ship.flightStyle!==undefined&&!Object.hasOwn(npcTactics.styles,ship.flightStyle))fail('unknown flightStyle '+ship.flightStyle);
      if(ship.fleeAt!==undefined&&(withdrawProblem(ship.fleeAt)||item.hostile!==true||item.anchored||ship.invulnerable||ship.disabled||ship.killableBy||ship.withdrawAt!==undefined||ship.jumpOutAt!==undefined||ship.scriptedHullFloor!==undefined))fail('fleeAt must be above 0 and below 1, on a hostile mortal ship that can move and has no other exit');
      if(ship.solo!==undefined&&(ship.solo!==true||item.hostile!==true||ship.role!=='attacker'||(ship.count??1)!==1))fail('solo must be true, on one hostile attacker');
      if(battleDamageProblem(ship.battleDamage))fail(battleDamageProblem(ship.battleDamage));
      if(ship.scriptedHullFloor!==undefined&&(!Number.isFinite(ship.scriptedHullFloor)||ship.scriptedHullFloor<=0||ship.scriptedHullFloor>=1||
        ship.invulnerable||ship.disabled||ship.killableBy||ship.friendGuard&&item.hostile===true||ship.shrouded||ship.withdrawAt!==undefined||
        ship.jumpOutAt!==undefined||ship.canDisable!==false||ship.boardingRetry))fail('scriptedHullFloor requires a fraction between zero and one on a mortal ship with canDisable false and no other exit');
      if(ship.sectorGuard!==undefined&&(ship.sectorGuard!==true||item.hostile!==true||ship.invulnerable||ship.killableBy))fail('sectorGuard requires a hostile mortal target');
      if(ship.markGuard!==undefined&&(ship.markGuard!==true||item.hostile!==true||ship.invulnerable||ship.killableBy||ship.sectorGuard))fail('markGuard requires a hostile mortal target without sectorGuard');
      if(ship.withdrawAt!==undefined&&(withdrawProblem(ship.withdrawAt)||item.hostile!==true||ship.invulnerable||ship.disabled||ship.killableBy))fail('withdrawAt must be above 0 and below 1, on a hostile mortal ship');
      if(ship.jumpOutAt!==undefined&&(withdrawProblem(ship.jumpOutAt)||item.hostile!==true||ship.invulnerable||ship.disabled||ship.killableBy||ship.withdrawAt!==undefined))fail('jumpOutAt must be above 0 and below 1, on a hostile mortal ship without withdrawAt');
      if(ship.shrouded!==undefined&&(ship.shrouded!==true||item.hostile!==true||ship.invulnerable||ship.disabled||ship.killableBy))fail('shrouded must be true, on a hostile mortal ship');
      if(ship.canDisable!==undefined&&typeof ship.canDisable!=='boolean')fail('invalid disable policy');
      if(ship.toughness!==undefined&&!(Number.isFinite(ship.toughness)&&ship.toughness>=1&&ship.toughness<=40))fail('invalid toughness');
      if(ship.killableBy!==undefined&&(!NAMED_KILLERS.includes(ship.killableBy)||ship.invulnerable||ship.disabled))fail('invalid killableBy');
      if(ship.boardingRetry!==undefined&&ship.boardingRetry!==true)fail('boardingRetry must be true');
      if(ship.tier!==undefined&&!Object.hasOwn(captainTiers,ship.tier))fail('invalid crew tier');
      if(ship.invulnerable!==undefined&&(typeof ship.invulnerable!=='boolean'||ship.invulnerable&&ship.disabled))fail('invalid invulnerable ship');
      if(ship.role==='set-piece'&&ship.invulnerable!==true)fail('set-piece ships must be invulnerable');
      if(!fleetFits[currentHullId(ship.hullId)]||!Number.isInteger(ship.count??1)||(ship.count??1)<1)fail('invalid ship');
      if(ship.hullId==='grid-satellite'&&item.attackPattern==='intercept')fail('grid satellites use their own targeting rules');
      if(ship.hullId==='grid-satellite'&&(item.hostile!==true||ship.invulnerable||ship.killableBy||ship.disabled))fail('a grid-satellite must be hostile, mortal and never killableBy');
      if(ship.disabled!==undefined&&typeof ship.disabled!=='boolean'||ship.stock!==undefined&&(!Number.isSafeInteger(ship.stock)||!bounded(ship.stock,0,100))||ship.credits!==undefined&&(!Number.isSafeInteger(ship.credits)||!bounded(ship.credits,0,10000)))fail('invalid ship condition or loot');
      count+=ship.count??1;
    }
    if(count>8||item.chance!==undefined&&!bounded(item.chance,0,1))fail('unbounded encounter');
    // Earned support (plan 9a): a friendly spawn may carry `when`, a predicate read as it spawns (a remembered person's help).
    if(item.when!==undefined){if(item.hostile)fail('only a friendly spawn may be conditional (when) in group '+item.group);predicate(item.when);}
    if(item.defendGroup!==undefined&&(item.hostile||typeof item.defendGroup!=='string'||!item.defendGroup))fail('defence requires a friendly group and a ward');
    if(item.defendFightersOnly!==undefined&&(item.defendFightersOnly!==true||!item.defendGroup))fail('fighter defence requires a ward');
    if(item.defendRadius!==undefined&&(!item.defendGroup||!bounded(item.defendRadius,100,10000)))fail('defence radius requires a ward');
    if(item.slot!==undefined&&(!item.defendGroup||!point(item.slot)||item.slot.some(value=>Math.abs(value)>2500)))fail('slot is a place beside the ward, up to 2500 m from it on each axis');
    if(item.route?.silent!==undefined&&(item.route.silent!==true||item.route.independent||item.hostile))fail('silent belongs to a ward whose scene speaks for it');
    if(item.route)keys(item.route,['destination','speed','silent','independent','gateDeparture','departs','jumpOut','pace','gateWaitForDestroyed','gateHoldPosition','batteriesOnly','holdWeapons','stop','tow'],'route');
    if(item.route?.stop!==undefined&&(item.hostile||item.route.independent))fail('a stop needs an escort ward route');
    routeStop(item.route);routeTow(item.route,item);
    if(item.route?.gateWaitForDestroyed!==undefined&&(!item.route.gateDeparture||!readable(item.route.gateWaitForDestroyed,64)))fail('gateWaitForDestroyed needs a gate departure and group');
    if(item.route?.gateHoldPosition!==undefined&&(!item.route.gateWaitForDestroyed||!point(item.route.gateHoldPosition)))fail('gateHoldPosition needs a gate prerequisite and position');
    if(item.route?.batteriesOnly!==undefined&&(item.route.batteriesOnly!==true||!item.route.gateWaitForDestroyed||item.hostile))fail('batteriesOnly needs a friendly gate departure and target');
    if(item.route?.holdWeapons!==undefined&&(item.route.holdWeapons!=='guns'||item.route.batteriesOnly||!item.route.gateHoldPosition||!item.route.gateWaitForDestroyed||item.hostile))fail('holdWeapons needs a friendly armed holding position and a blockade target');
    if(item.route?.pace!==undefined&&(item.route.pace!==true||!item.route.gateDeparture))fail('pace needs a gateDeparture route');
    if(item.arrival!==undefined&&!['vortex','gate','auto','shared'].includes(item.arrival))fail('unknown spawn arrival');
    if(item.arrival&&item.ships.some(ship=>ship.disabled))fail('disabled ships cannot fly an arrival');
    if(item.arrival==='auto'&&item.ships.some(ship=>!hasOwnJumpPoint(ship.hullId)&&(ship.jumpOutAt||ship.withdrawAt||item.route?.jumpOut)))fail('gate-dependent ships cannot open a departure point');
    if(item.route?.jumpOut!==undefined&&(item.route.jumpOut!==true||!item.route.independent||item.route.gateDeparture||item.route.departs))fail('jumpOut needs an independent route without gateDeparture or departs');
    if(item.hostile!==undefined&&typeof item.hostile!=='boolean')fail('invalid hostility');
    if(item.route&&(!point(item.route.destination)||!routeSpeed(item.route.speed)||item.route.independent!==undefined&&typeof item.route.independent!=='boolean'||item.route.gateDeparture!==undefined&&(typeof item.route.gateDeparture!=='boolean'||!item.route.independent)||item.route.departs!==undefined&&(typeof item.route.departs!=='boolean'||!item.route.independent||item.route.gateDeparture)))fail('invalid convoy route');
    if(item.formation&&!['loose','screen','convoy','line'].includes(item.formation))fail('unknown formation');
  }
  if(item.type==='stationBreakup'||item.type==='runningLights'){const problem=stationEffectProblem(item,sites);if(problem)fail(problem);}
  if(item.type==='district'&&(districtProblem(item.portId,item.districtId)||!DISTRICT_STATES.includes(item.state)))fail('a district effect needs a known portId, districtId and state');
  if(item.type==='bodyStrike'&&(!systems.has(item.systemId)||!['shatter','bombard','glass','burning'].includes(item.kind)||(item.kind==='burning'?!item.city||item.by!==undefined:!readable(item.by,64))||!bounded(item.chargeSeconds,0,60)||item.flag!==undefined&&(item.kind!=='shatter'||!readable(item.flag,64))||item.city!==undefined&&(!['bombard','burning'].includes(item.kind)||!point(item.city)||item.city.every(value=>value===0))))fail('invalid bodyStrike');
  if(item.type==='scriptedStrike'&&(!readable(item.group,64)||!['beam','missile','internal'].includes(item.kind)||(item.kind==='internal'?item.by!==undefined||item.from!==undefined:(item.by===undefined)===(item.from===undefined))||item.by!==undefined&&!readable(item.by,64)||item.from!==undefined&&(!point(item.from)||item.from.some(value=>Math.abs(value)>50000))||item.seconds!==undefined&&!bounded(item.seconds,2,12)||item.aimGroup!==undefined&&(item.kind!=='missile'||!readable(item.aimGroup,64))))fail('invalid scriptedStrike');
  if(item.type==='scriptedStrike'){
    if(item.ancient!==undefined&&(item.ancient!==true||item.kind!=='beam'||!item.from))fail('ancient strike needs a beam from a fixed position');
    if(item.windupSeconds!==undefined&&(!item.ancient||!bounded(item.windupSeconds,.5,4)))fail('invalid scripted strike windup');
  }
  if(item.type==='jumpOut'&&!readable(item.group,64))fail('invalid jumpOut');
  if(item.type==='stationLights'){const problem=stationLightsProblem(item);if(problem)fail(problem);}
  if(item.type==='chargeBeam'&&(!readable(item.group,64)||!bounded(item.seconds,5,900)))fail('invalid chargeBeam');
  if(item.type==='standoff'&&(!bounded(item.change,-100,100)||!item.change))fail('a standoff effect needs a change of -100 to 100');
  if(item.type==='hailBurst'){
    const lines=item.lines;
    if(!systems.has(item.systemId)||!bounded(item.spacing,.5,5)||!Array.isArray(lines)||!lines.length||lines.length>8)fail('invalid hailBurst');
    for(const line of lines){keys(line,['speaker','text'],'hailBurst line');if(!readable(line.speaker,80)||!readable(line.text,300))fail('invalid hailBurst line');}
  }
  if(item.type==='bombard'&&(item.aims||item.at||item.nose!==undefined||item.burn!==undefined)&&(item.aim!==undefined||item.priority!==undefined||!item.aims===!item.at||
    (item.aims?!Array.isArray(item.aims)||!item.aims.length||item.aims.length>12||!item.aims.every(point):!readable(item.at,64)||item.at===item.group||item.portId!==undefined)||
    item.nose!==undefined&&item.nose!==true||item.burn!==undefined&&!bounded(item.burn,.2,4)))fail('aimed bombard needs 1 to 12 aims round a port or one other group, and no aim or priority');
  if(['stationFire','bombard'].includes(item.type)&&(!systems.has(item.systemId)||!(item.type==='bombard'&&item.at)&&!readable(item.portId,64)||!readable(item.group,64)||item.delay!==undefined&&!bounded(item.delay,0,120)||item.aim!==undefined&&!point(item.aim)))fail('invalid '+item.type);
  if(item.post!==undefined&&(item.type!=='spawn'||!item.hostile||!point(item.post)))fail('invalid post');
  if(item.near!==undefined&&(item.type!=='spawn'||!item.near||Object.keys(item.near).sort().join()!=='group,offset'||!readable(item.near.group,64)||item.near.group===item.group||!point(item.near.offset)||item.arrival||item.carrierGroup||item.route))fail('near needs {group, offset}, on a spawn that is simply there');
  if(item.faces!==undefined&&(item.type!=='spawn'||!point(item.faces)))fail('invalid faces');
  if(item.roll!==undefined&&(item.type!=='spawn'||!bounded(item.roll,-Math.PI,Math.PI)))fail('roll must be a spawn field between minus pi and pi');
  if(item.postYaw!==undefined&&(!item.post||!bounded(item.postYaw,-Math.PI,Math.PI)))fail('invalid firing post yaw');
  if(item.depart!==undefined&&(item.type!=='release'||item.depart!==true))fail('invalid release depart');
  if(item.resume!==undefined&&(item.type!=='release'||item.resume!==true||item.depart))fail('resume lifts a cease-fire, on a release that stays');
  if(item.type==='release'&&(!Array.isArray(item.groups)||!item.groups.length||item.groups.length>12||item.groups.some(group=>!readable(group,64))))fail('invalid release');
  if(item.type==='release'&&item.unlit!==undefined&&(item.unlit!==true||item.depart||item.resume))fail('release unlit must be true, on a plain release');
  if(item.type==='release'&&item.count!==undefined&&(!Number.isInteger(item.count)||!bounded(item.count,1,64)||item.depart||item.resume||item.recoverGroup!==undefined))fail('release count is 1 to 64 held ships of each group, on a plain release');
  if(item.follow!==undefined&&(item.type!=='spawn'||item.follow!==true||item.hostile))fail('invalid follow');
  if(item.afterTargets!==undefined&&(item.type!=='spawn'||!['circle','stay'].includes(item.afterTargets)||item.hostile||item.anchored||item.route||item.follow))fail('afterTargets needs a friendly fighting spawn with no route');
  if(item.closesIn!==undefined){
    keys(item.closesIn,['from','to','seconds'],'closesIn');
    if(item.afterTargets!=='circle'||!bounded(item.closesIn.from,100,3000)||!bounded(item.closesIn.to,60,item.closesIn.from)||!bounded(item.closesIn.seconds,1,600))fail('closesIn tightens the circles of afterTargets, from 100 to 3000 m');
  }
  if(item.hold!==undefined&&(item.type!=='spawn'||item.hold!==true)||item.anchored!==undefined&&(item.type!=='spawn'||item.anchored!==true||!item.hostile&&(!item.attackGroup||item.route||item.follow)))fail('invalid hold or anchored');
  if(item.hostileOnRelease!==undefined&&(![true,'protected'].includes(item.hostileOnRelease)||item.hostile!==true||item.hold!==true))fail('hostile on release requires a held hostile spawn');
  if(item.hostileOnRelease==='protected'&&item.ships.some(ship=>ship.invulnerable||ship.disabled||ship.shrouded||ship.withdrawAt||ship.jumpOutAt||ship.killableBy))fail('protected staging needs ordinary combat ships');
  if(item.type==='ceaseFire'&&(!Array.isArray(item.groups)||!item.groups.length||item.groups.length>12||item.groups.some(group=>!readable(group,64))))fail('invalid ceaseFire');
  if(item.type==='transit'&&item.route){keys(item.route,['destination','speed','stop','tow'],'transit route');routeStop(item.route);routeTow(item.route);}
  if(item.type==='transit'&&(!item.group||!point(item.position)||item.route&&(!point(item.route.destination)||!routeSpeed(item.route.speed))))fail('invalid transit');
  if(item.type==='retarget'&&(!readable(item.group,64)||!readable(item.attackGroup,64)||item.group===item.attackGroup))fail('invalid mission retarget');
  // Optional: every second ship of the group takes on the pilots instead, as a spawn with the same pattern does.
  if(item.type==='retarget'&&item.attackPattern!==undefined&&item.attackPattern!=='split')fail('invalid retarget attack pattern');
  // Optional: the group holds its fire on the new target until a pilot has been near it this long, as a spawn with the same field does.
  if(item.escortWaitSeconds!==undefined&&(item.escortGraceSeconds===undefined||!bounded(item.escortWaitSeconds,1,300)))fail('escortWaitSeconds needs escortGraceSeconds and 1-300 seconds');
  if(item.type==='retarget'&&item.escortGraceSeconds!==undefined&&!bounded(item.escortGraceSeconds,0,60))fail('invalid retarget escort grace');
  if(item.type==='retarget'&&item.otherTargets!==undefined){
    const list=item.otherTargets;
    if(!Array.isArray(list)||list.length>12||new Set(list).size!==list.length||
      list.some(id=>!readable(id,64)||id===item.group||id===item.attackGroup))fail('invalid other retarget groups');
  }
  if(item.type==='asteroidBlast'&&(!readable(item.group,64)||!Array.isArray(item.rocks)||item.rocks.length<1||item.rocks.length>5||
    item.rocks.some(p=>!point(p)||p.some(v=>Math.abs(v)>50000))||!bounded(item.radius,100,4000)||!bounded(item.damage,1,1e6)))fail('invalid asteroid blast');
  if(item.type==='maneuver'&&item.turnIn!==undefined&&(!bounded(item.turnIn,250,3000)||!item.facing))fail('maneuver turnIn must be 250 to 3000 metres, with facing');
  if(item.type==='maneuver'&&(!readable(item.group,64)||!point(item.destination)||!bounded(item.speed,5,250)||item.within!==undefined&&!bounded(item.within,1,60)||item.facing!==undefined&&(!point(item.facing)||!item.facing.some(Boolean))||item.cuts!==undefined&&(!bounded(item.cuts,5,300)||!item.facing)||[item.presses,item.blind].some(value=>value!==undefined&&value!==true)))fail('invalid mission maneuver');
  if(item.type==='reroute'){routeStop(item);routeTow(item);}
  if(item.type==='reroute'&&item.abreast!==undefined&&!bounded(item.abreast,20,500))fail('reroute abreast must be 20 to 500 metres');
  if(item.type==='reroute'&&(item.gateDeparture!==undefined&&(item.gateDeparture!==true||item.independent!==true)||item.pace!==undefined&&(item.pace!==true||!item.gateDeparture)))fail('a reroute gateDeparture must be true, on an independent route, and pace needs it');
  if(item.type==='reroute'&&item.independent!==undefined&&typeof item.independent!=='boolean')fail('reroute independent must be true or false');
  if(item.type==='reroute'&&(!readable(item.group,64)||!point(item.destination)||!routeSpeed(item.speed)))fail('invalid mission reroute');
  if(item.type==='retarget'&&item.combatMovement!==undefined&&typeof item.combatMovement!=='boolean')fail('invalid retarget combat movement');
  if(item.type==='retarget'&&item.combatStandoff!==undefined&&(!Number.isFinite(item.combatStandoff)||item.combatStandoff<200||item.combatStandoff>10000))fail('invalid retarget combat standoff');
  if(item.type==='cargo'&&(!item.id||!item.register&&(!item.name||!Number.isSafeInteger(item.quantity)||!bounded(item.quantity,0,20))))fail('invalid cargo lot');
  if(item.type==='cargo'&&item.lift!==undefined){keys(item.lift,['systemId','position','radius'],'cargo lift');if(!neighbors[item.lift.systemId]||!point(item.lift.position)||!bounded(item.lift.radius,20,2000))fail('a cargo lift needs a system, a position and a radius of 20 to 2000 m');}
  if(item.type==='unload'&&!readable(item.id,64))fail('unload needs a cargo id');
  if(item.type==='cargo'&&['contraband','register'].some(field=>item[field]!==undefined&&typeof item[field]!=='boolean'))fail('invalid cargo policy');
  if(item.type==='cargo'&&item.inspection!==undefined&&item.inspection!=='patrol')fail('unknown cargo inspection policy');
  if(item.type==='credits'&&(!Number.isSafeInteger(item.amount)||!bounded(item.amount,-10000,10000)||(item.scope!==undefined&&!['actor','crew'].includes(item.scope))||(item.timing!==undefined&&!['immediate','settlement'].includes(item.timing))||(item.timing==='immediate'&&!item.scope)))fail('invalid credits');
  if(item.type==='reputation'&&(!['earth','narn','centauri','minbari','civilian','drazi','ranger'].includes(item.faction)||!bounded(item.amount,-20,20)||item.why!==undefined&&(item.amount>=0||!readable(item.why,90))))fail('invalid reputation');
  if(item.type==='price'&&(!commodities.goods[item.commodityId]||!bounded(item.multiplier,.5,2)))fail('invalid market modifier');
  if(item.type==='flag'&&(!item.key||typeof item.key!=='string'||!['boolean','string','number'].includes(typeof item.value)||typeof item.value==='number'&&!Number.isFinite(item.value)))fail('invalid flag');
  if(item.type==='year'&&(!Number.isInteger(item.value)||!bounded(item.value,2258,2262)))fail('invalid campaign year');
}
function voiceLines(voices){
  const lines=Array.isArray(voices)?voices.filter((voice,index,all)=>voice?.slot===undefined||all.findIndex(other=>other?.slot===voice.slot)===index):[];
  if(lines.length<1||lines.length>6||voices.length>20)fail('node voices must contain 1–6 lines, with up to 20 variants');
  for(const voice of voices){
    keys(voice,['speaker','text','when','slot'],'voice');
    if(voice.slot!==undefined&&!readable(voice.slot,64))fail('invalid voice slot');
    if(voice.when!==undefined)predicate(voice.when);
    for(const [field,limit] of [['speaker',80],['text',300]])if(!readable(voice[field],limit))fail('invalid voice '+field);
  }
}
// Pages the campaign record shows of a flight that stands apart (campaign-record.mjs).
function apartPages(pages){
  if(!Array.isArray(pages)||pages.length<1||pages.length>4)fail('a flight that stands apart has 1–4 pages');
  for(const page of pages){
    keys(page,['title','text','voices'],'page');
    if(!readable(page.title,80)||!readableEpilogue(page.text))fail('invalid page');
    if(page.voices!==undefined)voiceLines(page.voices);
  }
}
/** `passed` (optional): a WeakSet of definitions that have passed before and have not been changed since. Only what they mean together (ids and
 * prerequisites) is checked again; the rest join the set when the whole catalog passes. */
export function validateMissionDefinitions(definitions,{passed}={}){
  if(!Array.isArray(definitions))fail('catalog must be an array');
  const ids=new Set();
  for(const definition of definitions){
    if(passed?.has(definition)){if(ids.has(definition.id))fail('duplicate or invalid mission id');ids.add(definition.id);continue;}
    keys(definition,['id','version','kind','title','contact','premise','stakes','brief','requirements','start','nodes','rewards','resolutionYear','policyVersion','concurrencyKey','resources','completion','chapter','canon','offer','contract','side','sideHelp','retired','reopens','closingHails','apart','quietReturn','patrolPost'],'definition');
    if(definition.patrolPost!==undefined){const problem=patrolPostProblem(definition.patrolPost);if(problem)fail(problem);requireSystem(definition.patrolPost.systemId);}
    // `apart` (optional): flown in a private copy of the world, outside the campaign's years (apart-flight.mjs).
    if(definition.apart!==undefined){keys(definition.apart,['year','after','closing','empty','pages'],'apart');if(definition.apart.pages!==undefined)apartPages(definition.apart.pages);if(definition.apart.empty!==undefined&&definition.apart.empty!==true||!Number.isInteger(definition.apart.year)||!bounded(definition.apart.year,2200,2400)||!readable(definition.apart.after,64)||!readableEpilogue(definition.apart.closing)||definition.kind!=='arc')fail('invalid apart flight '+definition.id);}
    // `side` (optional): the navy whose ships help against this mission's hostiles (npc-engagement missionSide), or 'none'; without it the side follows the reputation rewards.
    if(definition.side!==undefined&&!['earth','narn','centauri','minbari','drazi','none'].includes(definition.side))fail('side must be a navy faction or none');
    // `sideHelp` (optional): 'holds' keeps the side's navy out of this mission's fights (it stays friendly and forgiving); without it the navy helps.
    if(definition.sideHelp!==undefined&&definition.sideHelp!=='holds')fail('sideHelp must be holds');
    keys(definition.contact,['name','role','systemId','portId'],'contact');
    offerRules(definition);
    keys(definition.requirements??{},['completed','resolved','minYear','maxYear','rank','standing','contactTrust','contactDebt','contactFlag','remembers','access','psiHeat','pull','compact','when','contractWork','contractLevel'],'requirements');
    keys(definition.rewards,['credits','failureCredits','summary','rewardFamily','odds','licenses','permits','gearWhen','namedGear','perSurvivor','bonuses','pool','poolFrom'],'rewards');
    // rewards.pool: the mission's own short prize list (reward-pool.mjs). `poolFrom` says who gives it. With gearWhen alone the list needs that
    // predicate; beside a rewardFamily it is what a run gets when the predicate does not hold, so a pilot never gets both.
    if(definition.rewards.pool!==undefined){
      const problem=poolProblem(definition.rewards.pool);if(problem)fail(problem+' in '+definition.id);
      if(definition.policyVersion!==2||definition.kind==='contract')fail('a reward pool belongs to a story mission with the co-op policy in '+definition.id);
      if(definition.rewards.rewardFamily&&!definition.rewards.gearWhen)fail('a reward pool beside a rewardFamily needs gearWhen in '+definition.id);
    }
    if(definition.rewards.poolFrom!==undefined&&(!definition.rewards.pool||typeof definition.rewards.poolFrom!=='string'||!definition.rewards.poolFrom.trim()||definition.rewards.poolFrom.length>60))fail('poolFrom needs a pool and at most 60 characters in '+definition.id);
    if(definition.rewards.bonuses!==undefined){const problem=runBonusesProblem(definition.rewards.bonuses,predicate);if(problem)fail(problem+' in '+definition.id);}
    // rewards.namedGear: {compact: catalogue outfit id}; a pilot holding that compact gets the named outfit instead of the family draw (same gearWhen).
    if(definition.rewards.namedGear!==undefined){
      const named=definition.rewards.namedGear;
      if(!definition.rewards.rewardFamily||!named||typeof named!=='object'||Array.isArray(named)||!Object.keys(named).length)fail('namedGear needs a rewardFamily and a compact map in '+definition.id);
      for(const compact of Object.keys(named))if(!namedGearOutfit(named,compact))fail('namedGear '+compact+' names no catalogue outfit of that compact in '+definition.id);
    }
    if(definition.rewards.rewardFamily!==undefined&&!Object.hasOwn(rewardFamilies,definition.rewards.rewardFamily))fail('unknown equipment reward family');
    // rewards.gearWhen: the equipment reward is granted on success only when this predicate holds at the end (for example the fork that chose the tool).
    if(definition.rewards.gearWhen!==undefined){if(!definition.rewards.rewardFamily&&!definition.rewards.pool)fail('gearWhen needs a rewardFamily or a pool in '+definition.id);predicate(definition.rewards.gearWhen);}
    if(definition.rewards.odds!==undefined){keys(definition.rewards.odds,['Regular','Rare','Unique'],'reward odds');if(!definition.rewards.rewardFamily||!validateRewardOdds(definition.rewards.odds))fail('invalid equipment reward odds');}
    if(definition.rewards.permits!==undefined){
      const permits=definition.rewards.permits;
      if(!Array.isArray(permits)||!permits.length||permits.length>3||new Set(permits).size!==permits.length||permits.some(p=>!['haven','vorlon','shadow'].includes(p))||permits.includes('vorlon')&&permits.includes('shadow'))fail('invalid personal permits');
    }
    if(definition.rewards.licenses!==undefined){
      if(!Array.isArray(definition.rewards.licenses)||definition.rewards.licenses.length>4)fail('invalid licenses');
      for(const license of definition.rewards.licenses){
        keys(license,['vendor','level'],'license');
        const naval=isNavalLicence(license)&&definition.contract?.navalQualification===license.level&&navalDealer(definition.contact.portId)?.vendor===license.vendor;
        if((!Object.hasOwn(factionVendors,license.vendor)&&!naval)||![2,4].includes(license.level))fail('unknown license');
      }
    }
    if(!definition.id||ids.has(definition.id)||!Number.isInteger(definition.version)||definition.version<1)fail('duplicate or invalid mission id');
    ids.add(definition.id);
    if(!definitionKinds.includes(definition.kind)||!definition.title||!definition.premise||!definition.stakes)fail('incomplete story '+definition.id);
    if(definition.brief!==undefined||BRIEF_REQUIRED){const problems=definition.brief===undefined?['missing brief']:briefProblems(definition.brief);if(problems.length)fail('invalid brief for '+definition.id+': '+problems.join('; '));}
    if(!sites.get(definition.contact?.systemId)?.has(definition.contact?.portId))fail('unknown issuer '+definition.id);
    if(!definition.nodes?.[definition.start])fail('missing start '+definition.id);
    chapterRules(definition);
    if(definition.policyVersion!==undefined){
      if(definition.policyVersion!==2||typeof definition.concurrencyKey!=='string'||!definition.concurrencyKey)fail('invalid coop policy');
      keys(definition.resources,['reads','writes'],'coop resources');
      for(const value of [definition.resources.reads,definition.resources.writes])if(!Array.isArray(value)||value.some(key=>typeof key!=='string'||!key)||new Set(value).size!==value.length)fail('invalid coop resources');
      const required=globalResourceFootprint(definition);
      for(const key of required.reads)if(!definition.resources.reads.includes(key))fail('missing coop read resource '+key);
      for(const key of required.writes)if(!definition.resources.writes.includes(key))fail('missing coop write resource '+key);
      keys(definition.completion,['success','failure'],'completion policy');
      const validateFinish=finish=>{
        if(finish?.kind==='atCompletion'){keys(finish,['kind'],'space finish');return;}
        if(finish?.kind==='byPreviousNode'){keys(finish,['kind','options'],'branch finish');if(!finish.options||!Object.keys(finish.options).length)fail('empty branch finish');for(const [node,option] of Object.entries(finish.options)){if(!definition.nodes[node])fail('unknown completion branch');validateFinish(option);}return;}
        if(finish?.kind!=='dock')fail('invalid finish policy');keys(finish,['kind','systemId','portId','fallback'],'dock finish');keys(finish.fallback,['systemId','portId'],'finish fallback');
        if(!sites.get(finish.systemId)?.has(finish.portId)||!sites.get(finish.fallback.systemId)?.has(finish.fallback.portId))fail('unknown completion berth');
      };
      validateFinish(definition.completion.failure);if(definition.completion.failure.kind!=='atCompletion')fail('failure must settle at completion');
      if(!definition.completion.success||typeof definition.completion.success!=='object')fail('missing success policies');
      for(const [nodeId,node] of Object.entries(definition.nodes)){
        const success=[node.onSuccess,...(node.choices??[]).map(c=>c.next),...(node.branches??[]).map(b=>b.next)].includes('success');
        if(success&&!Object.hasOwn(definition.completion.success,nodeId))fail('missing terminal success policy '+nodeId);
      }
      for(const [nodeId,finish] of Object.entries(definition.completion.success)){if(!definition.nodes[nodeId])fail('unknown terminal success node');validateFinish(finish);}
      const checkFinishResources=finish=>{
        if(finish.kind==='byPreviousNode')return Object.values(finish.options).forEach(checkFinishResources);
        if(finish.kind==='dock')for(const site of [finish,finish.fallback]){
          const key='site:'+site.systemId+':'+site.portId;
          if(!definition.resources.reads.includes(key))fail('missing coop read resource '+key);
        }
      };
      Object.values(definition.completion.success).forEach(checkFinishResources);
    }
    const needs=definition.requirements??{};
    for(const field of ['minYear','maxYear'])if(needs[field]!==undefined&&(!Number.isInteger(needs[field])||!bounded(needs[field],2258,2262)))fail('invalid era');
    if((needs.minYear??2258)>(needs.maxYear??2262))fail('inverted era');
    if(definition.quietReturn!==undefined&&definition.quietReturn!==true)fail('quietReturn must be true when present');// no chance attack on the way home (story-quiet.mjs)
    if(definition.reopens!==undefined&&definition.reopens!==true)fail('reopens must be true when present');// offered again until a run of it succeeds
    if(definition.retired!==undefined&&definition.retired!==true)fail('retired must be true when present');// retired: never offered again; stored runs finish (ch4 plan item 7)
    if(definition.resolutionYear!==undefined&&(definition.kind!=='campaign'||!Number.isInteger(definition.resolutionYear)||!bounded(definition.resolutionYear,2258,2262)||definition.resolutionYear<(needs.minYear??2258)))fail('invalid campaign resolution year');
    if(needs.contractLevel!==undefined&&(!Number.isInteger(needs.contractLevel)||!bounded(needs.contractLevel,1,MAX_LEVEL)))fail('invalid contract level');
    if(needs.rank!==undefined&&(!Number.isInteger(needs.rank)||!bounded(needs.rank,0,combatRanks.length-1)))fail('invalid rank');
    if(needs.standing)predicate({standing:needs.standing});
    if(needs.pull)predicate({pull:needs.pull});
    if(needs.compact!==undefined)predicate({compact:needs.compact});
    // requirements.when: any mission predicate, read against the pilot's live account (an offer gate the other fields cannot say, such as
    // "pull 12, or the leading side from 2260").
    if(needs.when!==undefined)predicate(needs.when);
    if(needs.remembers)predicate({remembers:needs.remembers});
    for(const kind of ['contactTrust','contactDebt','contactFlag'])if(needs[kind])predicate({[kind]:needs[kind]});
    if(needs.access)predicate({access:needs.access});
    if(needs.psiHeat)predicate({psiHeat:needs.psiHeat});
    for(const field of ['completed','resolved'])if(needs[field]!==undefined&&(!Array.isArray(needs[field])||needs[field].some(id=>typeof id!=='string')))fail('invalid prerequisites');
    if(definition.rewards.failureCredits!==undefined&&(!Number.isSafeInteger(definition.rewards.failureCredits)||!bounded(definition.rewards.failureCredits,0,10000)))fail('invalid failure reward');
    if(!Number.isSafeInteger(definition.rewards?.credits)||!bounded(definition.rewards.credits,0,10000))fail('invalid declared reward');
    const groups=new Set(),groupSpawns=new Map();
    for(const node of Object.values(definition.nodes)){
      const immediate=[...node.enter??[],...node.choices?.flatMap(choice=>choice.effects??[])??[],...node.branches?.flatMap(branch=>branch.effects??[])??[]];
      if(immediate.some(isContactEffect))fail('contact effect requires a range event');
      if(immediate.some(item=>item?.type==='asteroidBlast'))fail('asteroid blast requires an encounter event');
      if(immediate.some(item=>item?.type==='scriptedStrike'&&item.ancient))fail('ancient strike requires an impact camera event');
    }
    const effectContext=node=>({generated:definition.kind==='contract',era:[needs.minYear??2258,needs.maxYear??2262]});
    for(const node of Object.values(definition.nodes))for(const item of [...node.enter??[],...node.choices?.flatMap(choice=>choice.effects??[])??[],...node.branches?.flatMap(branch=>branch.effects??[])??[],...node.events?.flatMap(event=>event.effects??[])??[]]){
      effect(item,effectContext(node));
      // A group may be spawned by several nodes (exclusive branches that differ only in a route, say), provided the copies agree on system and hostility; the flow check below rejects a path that spawns it twice.
      if(item.type==='spawn'&&!item.join){const first=groupSpawns.get(item.group);if(first&&(first.systemId!==item.systemId||!!first.hostile!==!!item.hostile))fail('duplicate group '+item.group);groupSpawns.set(item.group,item);groups.add(item.group);}
    }
    const allEffects=Object.values(definition.nodes).flatMap(node=>[...node.enter??[],...node.choices?.flatMap(choice=>choice.effects??[])??[],...node.branches?.flatMap(branch=>branch.effects??[])??[],...node.events?.flatMap(event=>event.effects??[])??[]]);
    const spawnByGroup=new Map(allEffects.filter(item=>item.type==='spawn'&&!item.join).map(item=>[item.group,item]));
    for(const item of allEffects.filter(item=>item.type==='spawn'&&item.join)){const problem=joinTargetProblem(item,spawnByGroup.get(item.group),allEffects);if(problem)fail(problem);}
    validateDestinations(allEffects,spawnByGroup,sites,fail);
    validateCarrierOrders(allEffects,definition,fleetFits,fail);
    validateSharedPoints(definition,fail);
    for(const item of allEffects.filter(effect=>effect.type==='spawn'&&effect.route?.gateWaitForDestroyed)){
      const target=spawnByGroup.get(item.route.gateWaitForDestroyed);
      if(!target||target.group===item.group||target.systemId!==item.systemId)fail('gateWaitForDestroyed needs a distinct group in the same system');
    }
    for(const item of allEffects.filter(effect=>effect.type==='bodyStrike'))if(item.kind!=='burning'&&!spawnByGroup.has(item.by))fail('bodyStrike by an unknown group '+item.by);
    for(const item of allEffects.filter(effect=>effect.type==='scriptedStrike')){
      const victim=spawnByGroup.get(item.group);
      if(!victim)fail('scriptedStrike unknown victim '+item.group);
      for(const group of [item.by,item.aimGroup].filter(Boolean))if(group===item.group||!spawnByGroup.has(group)||spawnByGroup.get(group).systemId!==victim?.systemId)fail('scriptedStrike groups must be distinct and in one system');
    }
    for(const item of allEffects.filter(effect=>['stationFire','bombard'].includes(effect.type)))if(!spawnByGroup.has(item.group))fail(item.type+' of an unknown group '+item.group);
    for(const item of allEffects.filter(effect=>effect.type==='bombard'&&effect.at))if([item.at,item.group].some(group=>spawnByGroup.get(group)?.systemId!==item.systemId))fail('bombard at a group of another system '+item.at);
    for(const item of allEffects.filter(effect=>effect.type==='bombard'&&effect.priority!==undefined)){
      const source=spawnByGroup.get(item.group);
      if(item.priority!==true||source.systemId!==item.systemId||source.attackPattern!=='intercept'||!source.post)fail('priority bombard needs a posted interceptor in the same system');
    }
    for(const item of allEffects.filter(effect=>effect.type==='release'))for(const group of item.groups??[])if(!spawnByGroup.has(group))fail('release of an unknown group '+group);
    for(const item of allEffects.filter(effect=>effect.type==='unload'))if(!allEffects.some(effect=>effect.type==='cargo'&&effect.id===item.id))fail('unload of an unknown cargo '+item.id);
    for(const item of allEffects.filter(effect=>effect.type==='unmask'))if(!spawnByGroup.get(item.group)?.ships.some(ship=>ship.shrouded))fail('unmask needs a shrouded group '+item.group);
    for(const item of allEffects.filter(effect=>effect.type==='ceaseFire'))for(const group of item.groups??[])if(!spawnByGroup.has(group))fail('ceaseFire of an unknown group '+group);
    for(const item of allEffects.filter(effect=>effect.type==='jumpOut')){
      const spawn=spawnByGroup.get(item.group);
      if(!spawn)fail('jumpOut of an unknown group '+item.group);
      if(allEffects.some(s=>s.type==='spawn'&&s.group===item.group&&s.arrival==='auto'&&s.ships.some(ship=>!hasOwnJumpPoint(ship.hullId))))fail('use release with depart for a gate-dependent group');
    }
    for(const item of allEffects.filter(effect=>effect.type==='maneuver'))if(!spawnByGroup.has(item.group))fail('maneuver of an unknown group '+item.group);
    for(const item of allEffects.filter(effect=>effect.type==='reroute'))if(!spawnByGroup.get(item.group)?.route)fail('reroute needs a group spawned with a route '+item.group);
    // Optional: one last transmission when the mission ends that way, from a living ship of `speakerGroup` when there is one.
    if(definition.closingHails!==undefined){
      keys(definition.closingHails,['success','failure'],'closing hails');
      for(const hail of Object.values(definition.closingHails)){
        keys(hail,['speaker','text','systemId','speakerGroup'],'closing hail');requireSystem(hail.systemId);
        if(!readable(hail.speaker,80)||!readable(hail.text,300))fail('invalid closing hail');
        if(hail.speakerGroup!==undefined&&!allEffects.some(effect=>effect.type==='spawn'&&effect.group===hail.speakerGroup))fail('closing hail needs a spawned speaker group');
      }
    }
    if(definition.rewards.perSurvivor!==undefined){
      const problem=survivorBonusProblem(definition.rewards.perSurvivor,allEffects.find(effect=>effect.type==='spawn'&&effect.group===definition.rewards.perSurvivor?.group));
      if(problem)fail(problem+' in '+definition.id);
    }
    for(const item of allEffects.filter(effect=>effect.type==='retarget')){
      const source=spawnByGroup.get(item.group),target=spawnByGroup.get(item.attackGroup);
      // A hostile group turns on any group; a friendly group (a fleet in a battle) may be turned only onto a hostile one.
      if(!source||source.hostile!==true&&target?.hostile!==true)fail('retarget source must be a hostile group, or a friendly group turned on a hostile one '+item.group);
      if(!target||source.systemId!==target.systemId)fail('retarget groups must be spawned in the same system '+item.group+' → '+item.attackGroup);
      for(const id of item.otherTargets??[]){
        const other=spawnByGroup.get(id);
        if(!other||other.systemId!==source.systemId||(!source.hostile&&!other.hostile))fail('invalid other retarget group '+id);
      }
    }
    // An invulnerable group can never satisfy a destroy or disable objective.
    const invulnerableGroups=new Set(allEffects.filter(item=>item.type==='spawn'&&item.ships.some(ship=>ship.invulnerable)).map(item=>item.group));
    const flatObjectives=item=>item.objectives?item.objectives.flatMap(flatObjectives):[item];
    for(const node of Object.values(definition.nodes))for(const item of flatObjectives(node.objective))if(['destroy','disable','down','defend','board'].includes(item.type)&&invulnerableGroups.has(item.group))fail('invulnerable group cannot be a destroy, disable, defend or board target '+item.group);
    const patrolLots=allEffects.filter(item=>item.type==='cargo'&&item.inspection==='patrol');
    const leafObjectives=item=>item.objectives?item.objectives.flatMap(leafObjectives):[item];
    for(const lot of patrolLots)if(!Object.values(definition.nodes).some(node=>leafObjectives(node.objective).some(item=>item.type==='smuggle'&&item.cargo===lot.id&&groups.has(item.detectorGroup))))fail('patrol cargo needs a real owned detector');
    const defendedGroups=new Set();
    for(const [id,node] of Object.entries(definition.nodes)){
      keys(node,['title','instruction','instructions','text','italicParagraphs','objective','onSuccess','onFailure','failureBranches','onDisabled','timeout','timeoutImpact','clockLabel','clock','enter','enterOnArrival','alone','choices','branches','failWhen','alert','alertWhen','speaker','hails','voices','at','departLine','events','optional','departureChoice','requirePresence','noRetry','clockFrom','battle','designation','ward','music','radio','quiet','fallingFire','debrisFront','distantBattle','page','lure','counter','disguise','lanes','sky','standoff','stays','shake','guard','nameTags','stay','clockLast','keepsCargo'],'node');
      if(node.shake!==undefined){const problem=shakeProblem(node.shake,node.objective?.type==='choice');if(problem)fail(problem);if(node.shake.systemId!==undefined)requireSystem(node.shake.systemId);}
      {const problem=guardProblem(node,groups)??(node.stay===undefined?null:stayProblem(node.stay,systems)??(leafObjectives(node.objective).some(item=>item.position||item.destination||item.portId||item.group)?'stay needs a step without a place of its own':null));if(problem)fail(problem);}
      if(node.clockLast!==undefined&&(node.timeout===undefined||node.objective?.grid||!bounded(node.clockLast,1,1800)))fail('clockLast needs a timeout and 1 to 1800 seconds');
      if(node.stays!==undefined&&(!Array.isArray(node.stays)||!node.stays.length||node.stays.some(group=>!spawnByGroup.has(group))))fail('stays needs a list of groups this mission spawns');
      if(node.quiet!==undefined){const problem=quietProblem(node.quiet);if(problem)fail(problem);requireSystem(node.quiet.systemId);}
      if(node.lanes!==undefined){const problem=lanesProblem(node.lanes,systems,(a,b)=>neighbors[a]?.includes(b));if(problem)fail(problem);}
      if(node.sky!==undefined&&!Object.hasOwn(missionSkies,node.sky))fail('unknown mission sky '+String(node.sky).slice(0,24));
      for(const [field,problemOf] of [['fallingFire',fallingFireProblem],['distantBattle',distantBattleProblem]])if(node[field]!==undefined){const problem=problemOf(node[field])??(systems.has(node[field].systemId)?null:field+' in an unknown system');if(problem)fail(problem);}
      if(node.page!==undefined){const problem=pageProblem(node.page,predicate);if(problem)fail(problem);}
      // A mood tag, or one scored cue with the time of its peak (node-presentation.mjs).
      if(node.music!==undefined&&typeof node.music==='object'){const problem=scoredMusicProblem(node.music);if(problem)fail(problem);}
      else if(node.music!==undefined&&!missionMusicTags.includes(node.music))fail('unknown node music '+String(node.music).slice(0,24)+' (allowed: '+missionMusicTags.join(', ')+')');
      if(node.debrisFront!==undefined){const front=node.debrisFront,problem=debrisFrontProblem(front,group=>spawnByGroup.get(group)?.ships,node.events)??(systems.has(front.systemId)?null:'debrisFront in an unknown system');if(problem)fail(problem);}
      if(node.radio!==undefined){
        const problem=radioProblem(node.radio,systems);if(problem)fail(problem);
        // A line that nobody could hear is a mistake in the script: with the radio dead it is a ship's own voice or a lamp's.
        const silent=node.radio!=='clear'?[...node.hails??[],...(node.events??[]).map(event=>event.hail)].find(hail=>hail?.systemId===node.radio.systemId&&(hail.inTurn||!hail.lamp&&!hail.speakerGroup&&!hail.logOnly)):null;
        if(silent)fail('with a dead radio a hail needs lamp or speakerGroup, and no inTurn: '+String(silent.text).slice(0,40));
      }
      if(node.noRetry!==undefined&&node.noRetry!==true)fail('noRetry must be true');
      if(node.keepsCargo!==undefined&&node.keepsCargo!==true)fail('keepsCargo must be true');
      if(node.clockFrom!==undefined&&(!(node.timeout>0)||!['arrival','launch'].includes(node.clockFrom)&&
         (!readable(node.clockFrom,64)||!node.events?.some(event=>event.id===node.clockFrom))))fail("clockFrom needs arrival, launch or a named encounter event and a timeout");
      if(node.alone!==undefined&&(node.alone!==true||!node.enterOnArrival))fail('alone is true, on a step with enterOnArrival');
      if(node.enterOnArrival!==undefined){
        requireSystem(node.enterOnArrival);
        if(node.objective?.type==='choice'||node.enter?.some(item=>item.type==='cargo'))fail('enterOnArrival requires a flight objective without cargo pickup');
      }
      if(node.italicParagraphs!==undefined){
        const indices=node.italicParagraphs,paragraphs=typeof node.text==='string'?node.text.split('\n\n').length:0;
        if(!Array.isArray(indices)||!indices.length||new Set(indices).size!==indices.length
          ||indices.some(index=>!Number.isInteger(index)||index<0||index>=paragraphs))fail('italicParagraphs must contain valid paragraph indices');
      }
      if(node.onDisabled!==undefined){
        const recovery=definition.nodes[node.onDisabled]?.objective,spawn=allEffects.find(item=>item.type==='spawn'&&item.group===node.objective?.group);
        if(node.objective?.type!=='escort'||node.objective.minSurvivors!==1||recovery?.type!=='recover'||recovery.group!==node.objective.group||!spawn||spawn.systemId!==node.objective.systemId||spawn.ships.reduce((n,ship)=>n+(ship.count??1),0)!==1||spawn.when||spawn.chance!==undefined&&spawn.chance<1||spawn.ships[0].invulnerable)fail('onDisabled requires one guaranteed viable carrier and matching recovery objective');
      }
      if(node.departureChoice!==undefined&&(node.departureChoice!==true||node.objective?.type!=='choice'||!node.at))fail('departureChoice requires a landing choice');
      if(node.requirePresence!==undefined&&(node.requirePresence!==true||node.objective?.type!=='choice'||!node.at))fail('requirePresence requires a landing choice');
      if(node.instructions!==undefined){
        if(!node.instruction||!Array.isArray(node.instructions)||!node.instructions.length||node.instructions.length>6)fail('node '+id+': instructions are one to six lines beside an instruction');
        for(const entry of node.instructions){keys(entry,['when','text'],'instruction');if(!readableInstruction(entry.text))fail('node '+id+': instructions must be trimmed lines of up to '+INSTRUCTION_CHARS+' characters');predicate(entry.when);}
      }
      if(node.instruction!==undefined&&!readableInstruction(node.instruction))fail('node '+id+': instruction must be one trimmed line of up to '+INSTRUCTION_CHARS+' characters');
      if(node.departLine!==undefined&&(typeof node.departLine!=='string'||!node.departLine.length||node.departLine.length>320||node.departLine!==node.departLine.trim()||/\p{Cc}/u.test(node.departLine)||node.objective?.type!=='choice'))fail('departLine must be a short string on a choice node');
      sceneRules(definition,id,node);
      if(['success','failure'].includes(id))fail('reserved node id '+id);
      if(new Set((node.choices??[]).map(choice=>choice.id)).size!==(node.choices?.length??0))fail('duplicate choice ids');
      if(!node.title||!node.text)fail('node needs player-facing purpose '+id);
      if(node.events!==undefined){
        if(!Array.isArray(node.events)||node.events.length>56||new Set(node.events.map(event=>event?.id)).size!==node.events.length)fail('invalid encounter events');
        for(const event of node.events){
          keys(event,['id','after','when','trigger','effects','hail','fleetEncounter','following','afterBeat','expect','unless','stage','beat'],'encounter event');
          const reveal=event.effects?.find(item=>item.type==='scriptedStrike'&&item.ancient);
          if(reveal&&(event.trigger?.kind!=='elapsed'||event.beat?.camera!=='impact'||event.beat.focus!==reveal.group))fail('ancient strike requires a matching timed impact camera');
          // stage: once the event is otherwise ready it waits until a pilot is within `distance` of `group`, or `patience` seconds pass (an idle pilot still progresses).
          // Without a `distance` it waits until a pilot is in flight anywhere in the group's system.
          if(event.stage!==undefined){keys(event.stage,['group','distance','patience','since'],'event stage');if(event.stage.since!==undefined&&event.stage.since!=='flight')fail("stage since must be 'flight'");const {group,distance,patience}=event.stage;if(!groups.has(group)||distance!==undefined&&!bounded(distance,200,10000)||!bounded(patience,1,distance===undefined?600:120))fail('invalid event stage');}
          // beat: presentation cue for the client (mission-beats.mjs). The focus is a known group; the line is optional and bounded like a hail.
          if(event.beat!==undefined){
            keys(event.beat,['focus','seconds','cue','line','camera','sequence','position','with','radius','from','withPilot','systemId','label','shelter'],'event beat');
            const framed=event.beat.camera==='frame',frameFault=frameProblem(event.beat,groups);
            if(frameFault)fail(frameFault);
            if(event.beat.systemId!==undefined)requireSystem(event.beat.systemId);
            if(event.beat.label!==undefined&&(event.beat.label!==true||event.beat.focus===undefined))fail('invalid beat label');
            // `shelter` has no meaning any more (every shot with a camera shelters its pilots); stored missions still carry it.
            if(event.beat.shelter!==undefined&&(event.beat.shelter!==true||!event.beat.camera))fail('beat shelter must be true, on a beat with a camera');
            if(event.beat.sequence!==undefined&&!readable(event.beat.sequence,64))fail('invalid beat sequence');
            if(event.beat.position!==undefined&&(!point(event.beat.position)||event.beat.camera&&!framed))fail('invalid beat position');
            const maxBeat=event.beat.camera==='impact'?18:framed?FRAME_SECONDS:8;
            if(!groups.has(event.beat.focus)&&!(framed&&event.beat.focus===undefined)||!bounded(event.beat.seconds,3,maxBeat)||event.beat.cue!==null&&event.beat.cue!==undefined&&!['critical','triumph'].includes(event.beat.cue))fail('invalid event beat');
            if(event.beat.camera==='impact'){
              const strike=event.effects?.find(effect=>effect.type==='scriptedStrike'&&effect.group===event.beat.focus);
              if(!strike||event.beat.seconds<=(strike.seconds??4)+(strike.windupSeconds??0))fail('impact camera needs a matching strike and time to show the aftermath');
            }else if(event.beat.camera!==undefined&&!framed)fail('invalid event beat camera');
            if(event.beat.line!==undefined&&event.beat.line!==null){keys(event.beat.line,['speaker','text'],'event beat line');for(const [field,limit] of [['speaker',80],['text',300]])if(!readable(event.beat.line[field],limit))fail('invalid event beat line '+field);}
          }
          if(event.unless!==undefined&&(!node.events.some(other=>other.id===event.unless&&other!==event)))fail('invalid unless event');
          if(event.expect!==undefined&&event.expect!=='success')fail('invalid beat expectation');
          if(event.following!==undefined){
            const seen=new Set([event.id]);
            for(let parent=event;parent?.following!==undefined;){
              const next=node.events.find(other=>other?.id===parent.following);
              if(!next||seen.has(next.id))fail('invalid following event');
              seen.add(next.id);parent=next;
            }
            if(!['elapsed','range','formationReady','fleetClear','gateArrival','pressure','posted'].includes(event.trigger?.kind)||event.trigger.since)fail('invalid following event');
          }
          if(event.afterBeat!==undefined&&(event.afterBeat!==true||!event.following||!node.events.find(other=>other.id===event.following)?.beat))fail('afterBeat needs a preceding cinematic beat');
          if(!readable(event.id,64)||!bounded(event.after,0,1800))fail('invalid encounter event id or time');
          if(event.when!==undefined)predicate(event.when);
          if(event.trigger?.kind==='pressure'){
            keys(event.trigger,['kind','group','distance','attackers','atMost','atLeast'],'pressure trigger');
            const {group,attackers,distance,atMost,atLeast}=event.trigger;
            if(!Array.isArray(attackers)||!attackers.length||attackers.length>16||new Set(attackers).size!==attackers.length||
                attackers.some(id=>id===group||!groups.has(id)||spawnByGroup.get(id)?.systemId!==spawnByGroup.get(group)?.systemId))
              fail('pressure needs distinct local attacker groups');
            if((atMost===undefined)===(atLeast===undefined)||!Number.isInteger(atMost??atLeast)||
                !bounded(atMost??atLeast,atMost===undefined?1:0,256)||!bounded(distance,50,20000))fail('invalid pressure threshold or distance');
          }else keys(event.trigger,['kind','group','distance','of','fraction','since','phase','part','seconds','losses'],'encounter trigger');
          if(event.trigger.losses!==undefined&&(event.trigger.kind!=='down'||!Number.isInteger(event.trigger.losses)||!bounded(event.trigger.losses,1,8)))fail('losses must be 1 to 8 on a down trigger');
          if(event.trigger.since!==undefined&&(event.trigger.since!=='flight'&&!(event.trigger.kind==='elapsed'&&event.trigger.since==='hold'&&node.objective.type==='wait'&&node.objective.position)))fail('invalid trigger clock');
          if(event.trigger.kind==='elapsed'){if(event.trigger.group!==undefined||event.trigger.distance!==undefined)fail('elapsed trigger takes no group or distance');}
          else if(!groups.has(event.trigger.group))fail('unknown encounter trigger group');
          if(event.trigger.kind==='range'&&(!bounded(event.trigger.distance,50,20000)||event.trigger.of!=='gate'&&!groups.has(event.trigger.of)))fail('invalid range trigger');
          if(event.trigger.kind==='hull'&&(!bounded(event.trigger.fraction,0,1)||event.trigger.distance!==undefined))fail('invalid hull trigger');
          if((event.trigger.kind==='partOut')!==(event.trigger.part!==undefined))fail('trigger field does not fit its kind');
          if(event.trigger.kind==='partOut'&&!spawnByGroup.get(event.trigger.group)?.ships.some(ship=>hullParts(ship.hullId)?.spots[event.trigger.part]))fail('partOut trigger needs a ship with that part');
          if(['scanHeld','posted'].includes(event.trigger.kind)!==(event.trigger.seconds!==undefined))fail('trigger field does not fit its kind');
          if(event.trigger.kind==='posted'&&(!bounded(event.trigger.seconds,1,300)||!allEffects.some(item=>item.group===event.trigger.group&&(item.type==='maneuver'||item.type==='spawn'&&item.post))))fail('posted needs 1 to 300 seconds and a group sent to a post');
          if(event.trigger.kind==='scanHeld'){
            const scans=scanLeaves(node).map(row=>row.item),own=scans.filter(item=>item.group===event.trigger.group),held=own.length?own:scans,longest=Math.max(0,...held.map(item=>item.duration));
            if(!bounded(event.trigger.seconds,1,longest))fail('scanHeld needs a scan on this node that lasts that long');
          }
          if(event.trigger.kind==='friendlyFire'&&!bounded(event.trigger.fraction,.01,1))fail('friendlyFire needs a fraction from 0.01 to 1');
          if(event.trigger.kind==='gateArrival'){
            const variants=allEffects.filter(s=>s.type==='spawn'&&s.group===event.trigger.group);
            if(!variants.every(s=>s.ships.every(ship=>arrivalMode(s.arrival,ship.hullId)==='gate')))fail('gateArrival trigger needs a gate arrival spawn');
          }
          if(event.trigger.phase!==undefined&&(event.trigger.kind!=='gateArrival'||event.trigger.phase!=='emerged'))fail('invalid gate arrival trigger phase');
          if(event.trigger.kind==='covered'&&!leafObjectives(node.objective).some(item=>item.cover?.group===event.trigger.group))fail('covered trigger needs an objective with cover from that group');
          if(event.trigger.kind==='stopPassed'&&!allEffects.some(item=>item.type==='spawn'&&item.group===event.trigger.group&&item.route?.stop))fail('stopPassed trigger needs a group with a stop on its route');
          if(event.trigger.kind==='gateDeparture'&&!allEffects.some(item=>item.type==='spawn'&&item.group===event.trigger.group&&item.route?.gateDeparture))fail('gateDeparture trigger needs a group whose route goes through the gate');
          if(event.trigger.kind==='designated'&&!node.designation?.groups?.includes(event.trigger.group))fail('designated trigger needs a designation group on this node');
          if(event.trigger.kind!=='range'&&event.trigger.of!==undefined||!['hull','friendlyFire'].includes(event.trigger.kind)&&event.trigger.fraction!==undefined)fail('trigger field does not fit its kind');
          if(event.trigger.kind==='proximity'){if(!bounded(event.trigger.distance,50,10000))fail('invalid encounter proximity');}
          else if(!['elapsed','range','hull','pressure'].includes(event.trigger.kind)&&(!outcomeTriggerKinds.includes(event.trigger.kind)||event.trigger.distance!==undefined))fail('invalid encounter outcome');
          if(!Array.isArray(event.effects)||event.effects.length>24)fail('invalid encounter effects');
          const contactEffects=event.effects.filter(isContactEffect);
          if(contactEffects.length){
            const {kind,group,of,distance}=event.trigger,source=spawnByGroup.get(group),target=spawnByGroup.get(of);
            if(contactEffects.length!==1||kind!=='range'||group===of||!source||!target||source.systemId!==target.systemId||distance>500)fail('contact effect requires distinct local groups within 500 m');
            if(contactEffects[0].type==='collect'&&(source.hostile||target.hostile||source.ships.some(ship=>ship.invulnerable)))fail('collect requires a friendly collector and mortal friendly cargo');
          }
          if(event.fleetEncounter!==undefined){
            keys(event.fleetEncounter,['row','position','axis'],'fleet encounter');
            if(event.fleetEncounter.position!==undefined&&!point(event.fleetEncounter.position))fail('invalid fleet encounter position');
            if(event.fleetEncounter.axis!==undefined&&!Number.isFinite(event.fleetEncounter.axis))fail('invalid fleet encounter axis');
            if(!belligerents.rows.some(row=>row.id===event.fleetEncounter.row && row.kind==='occupation' && row.clashes!==false))fail('unknown occupation encounter row');
            if(event.trigger.kind!=='proximity'||event.effects.length)fail('fleet encounter needs a proximity trigger and no other effects');
          }
          for(const item of event.effects){
            if(!['spawn','retarget','maneuver','reroute','flag','count','district','bodyStrike','jumpOut','ceaseFire','stationFire','bombard','release','launchWing','chargeBeam','hailBurst','cripple','asteroidBlast','scriptedStrike','standoff','stationBreakup','runningLights','stationLights','collect','unmask','withdrawCompact'].includes(item.type)&&!isContactEffect(item))fail('unsupported encounter effect');
            if(item.type==='spawn'&&(item.when||item.chance!==undefined&&item.chance<1))fail('encounter spawns must be unconditional');
            if(item.type==='spawn'&&event.trigger.kind!=='elapsed'&&item.systemId!==spawnByGroup.get(event.trigger.group)?.systemId)fail('encounter spawn must be local');
          }
          if(event.hail!==undefined){
            keys(event.hail,['speaker','text','systemId','urgent','logOnly','speakerGroup','anywhere','lamp'],'encounter hail');
            if(event.hail.lamp!==undefined&&event.hail.lamp!==true)fail('hail lamp must be true');
            if(event.hail.anywhere!==undefined&&(event.hail.anywhere!==true||event.trigger.kind!=='elapsed'))fail('an encounter hail heard anywhere needs a timed event');
            if(event.hail.speakerGroup!==undefined&&spawnByGroup.get(event.hail.speakerGroup)?.systemId!==event.hail.systemId)fail('encounter hail speaker must be local');
            if(event.hail.urgent!==undefined&&typeof event.hail.urgent!=='boolean')fail('invalid encounter hail urgency');
            if(event.hail.logOnly!==undefined&&event.hail.logOnly!==true)fail('invalid encounter hail logOnly');
            for(const [field,limit] of [['speaker',80],['text',300]])if(!readable(event.hail[field],limit))fail('invalid encounter hail '+field);
            requireSystem(event.hail.systemId);
          }
          if(event.hail&&event.trigger.kind!=='elapsed'&&event.hail.systemId!==spawnByGroup.get(event.trigger.group)?.systemId)fail('encounter hail must be local');
        }
      }
      if(node.hails!==undefined){
        if(!Array.isArray(node.hails)||node.hails.length>16)fail('node hails must contain at most 16 transmissions');
        if(new Set(node.hails.map(h=>h?.id)).size!==node.hails.length)fail('duplicate node hail ids');
        for(const hail of node.hails){
          keys(hail,['id','speaker','text','systemId','trigger','when','slot','urgent','interrupt','expect','speakerGroup','inTurn','lamp'],'hail');
          if(hail.lamp!==undefined&&hail.lamp!==true)fail('hail lamp must be true');
          if(hail.inTurn!==undefined&&(hail.inTurn!==true||hail.urgent||hail.interrupt))fail('a hail inTurn waits for the one before it, so it cannot be urgent');
          if(hail.speakerGroup!==undefined&&!groups.has(hail.speakerGroup))fail('invalid hail speaker group');
          if(hail.expect!==undefined&&hail.expect!=='success')fail('invalid beat expectation');
          if(hail.urgent!==undefined&&typeof hail.urgent!=='boolean')fail('invalid hail urgency');
          if(hail.interrupt!==undefined&&(typeof hail.interrupt!=='boolean'||hail.interrupt&&!hail.urgent))fail('interrupting hail must be urgent');
          if(hail.when!==undefined)predicate(hail.when);
          if(hail.slot!==undefined&&(typeof hail.slot!=='string'||!hail.slot.length||hail.slot.length>64||hail.slot!==hail.slot.trim()||/\p{Cc}/u.test(hail.slot)))fail('invalid hail slot');
          for(const [field,limit] of [['id',64],['speaker',80],['text',300]]){const value=hail[field];if(typeof value!=='string'||!value.length||value.length>limit||value!==value.trim()||/\p{Cc}/u.test(value))fail('invalid hail '+field);}
          requireSystem(hail.systemId);keys(hail.trigger,['kind','group','distance',...(hail.trigger?.kind==='scanning'?['share']:hail.trigger?.kind==='port'?['portId','clearOf']:hail.trigger?.kind==='proximity'?['position']:[])],'hail trigger');
          if(hail.trigger.kind==='presence'){if(hail.trigger.group!==undefined||hail.trigger.distance!==undefined)fail('presence hail cannot specify proximity fields');}
          else if(hail.trigger.kind==='proximity'){const {group,position,distance}=hail.trigger;if((position===undefined?!groups.has(group):group!==undefined||!point(position))||!bounded(distance,50,10000))fail('invalid hail proximity group, position or distance');}
          else if(hail.trigger.kind==='scanWarning'){if(!groups.has(hail.trigger.group)||hail.trigger.distance!==undefined)fail('invalid scan warning hail group');}
          else if(hail.trigger.kind==='scanning'){if(!groups.has(hail.trigger.group)||hail.trigger.distance!==undefined||!bounded(hail.trigger.share,0,.95))fail('invalid scanning hail');}
          else if(hail.trigger.kind==='covered'){if(!groups.has(hail.trigger.group)||hail.trigger.distance!==undefined)fail('invalid covered hail group');}
          else if(hail.trigger.kind==='port'){const problem=portTriggerProblem(hail.trigger,sites.get(hail.systemId),groups);if(problem)fail(problem);}
          else fail('unknown hail trigger');
        }
        // Variants of one slot share a place and trigger, so trust-banded text never changes where or when the hail fires.
        const slots=new Map();
        for(const hail of node.hails.filter(h=>h.slot!==undefined)){
          const shape=JSON.stringify([hail.systemId,hail.trigger]),first=slots.get(hail.slot);
          if(first!==undefined&&first!==shape)fail('hail slot variants must share system and trigger');
          slots.set(hail.slot,shape);
        }
      }
      // Node voices: presentation-only attributed lines shown with the node while docked or in the mission panel. They never
      // change effects. Canon-registry rules (registered speaker, years, label, phrases) live in canon-speakers.mjs.
      if(node.voices!==undefined)voiceLines(node.voices);
      objective(node.objective,groups);
      if(node.optional!==undefined){
        if(node.objective.type==='choice')fail('optional objectives require a flight node');
        keys(node.optional,['id','label','objective','timeout','navigateFirst','after','quiet'],'optional objective');
        if(node.optional.quiet!==undefined&&(node.optional.quiet!==true||!node.optional.navigateFirst))fail('a quiet optional objective only leads: it needs navigateFirst');
        if(node.optional.after!==undefined&&(!node.optional.objective?.group||!node.events?.some(event=>event.id===node.optional.after)))fail('optional after needs an event of this node and a group');
        if(node.optional.navigateFirst!==undefined&&typeof node.optional.navigateFirst!=='boolean')fail('invalid optional navigation');
        if(node.optional.navigateFirst&&(!['travel','scan'].includes(node.optional.objective?.type)||!point(node.optional.objective.position)))fail('optional navigation needs a travel or scan position');
        if(!readable(node.optional.id,64)||!readable(node.optional.label,120))fail('invalid optional objective label');
        if(!['travel','destroy','disable','escort','wait','scan'].includes(node.optional.objective?.type))fail('unsupported optional objective');
        objective(node.optional.objective,groups);
        if(node.optional.objective.type==='wait'&&node.optional.objective.position)fail('position hold must be the main objective');
        if(node.optional.timeout!==undefined&&!bounded(node.optional.timeout,1,1800))fail('invalid optional timeout');
      }
      if(node.failWhen!==undefined){if(!node.onFailure)fail('failWhen needs failure branch');predicate(node.failWhen);}
      validateFailureBranches(node,predicate,keys,fail);
      if(node.battle!==undefined){const problem=battleProblem(node.battle,groups);if(problem)fail(problem);}
      if(node.designation!==undefined){const problem=designationProblem(node.designation,groups);if(problem)fail(problem);}
      if(node.ward!==undefined){const problem=wardProblem(node.ward,groups);if(problem)fail(problem);}
      if(node.standoff!==undefined){const problem=standoffProblem(node.standoff,spawnByGroup,predicate);if(problem)fail(problem);}
      else if(JSON.stringify([node.failWhen,node.failureBranches,node.branches,node.events,node.objective]).match(/"standoff":|"type":"standoff"/))fail('a standoff predicate or effect needs the standoff field on its node');
      if(node.lure!==undefined){const problem=lureProblem(node.lure,spawnByGroup);if(problem)fail(problem);}
      if(node.counter!==undefined){const problem=counterProblem(node.counter,groups,predicate);if(problem)fail(problem);}
      if(node.disguise!==undefined&&!readable(node.disguise,32))fail('disguise must be 1 to 32 characters of trimmed text');
      if(node.lure===undefined&&/"(lured|lureSpent|gateHidden)"/.test(JSON.stringify([node.failWhen,node.failureBranches,node.events,node.objective,node.counter?.while])))fail('lured needs a lure field on its node');
      if(!node.lure?.hideGate&&/"gateHidden"/.test(JSON.stringify([node.failWhen,node.failureBranches,node.events,node.objective,node.counter?.while])))fail('gateHidden needs a lure with hideGate on its node');
      for(const item of [...node.enter??[],...node.choices?.flatMap(choice=>choice.effects??[])??[],...node.branches?.flatMap(branch=>branch.effects??[])??[],...node.events?.flatMap(event=>event.effects??[])??[]])if(item?.type==='cripple'){
        const problem=crippleProblem(item,groups);
        if(problem)fail(problem);
        if(item.fatal&&invulnerableGroups.has(item.group))fail('fatal cripple cannot target an invulnerable group');
      }
      if(JSON.stringify([node.failWhen,node.failureBranches,node.events,node.branches])?.includes('wardStrained')&&node.ward===undefined)fail('wardStrained needs a ward field on its node');
      if(JSON.stringify([node.failWhen,node.failureBranches,node.events])?.includes('battleBelow')&&node.battle===undefined)fail('battleBelow needs a battle field on its node');
      if(node.speaker!==undefined){
        keys(node.speaker,['name','role','channel'],'speaker');
        for(const [field,limit] of [['name',64],['role',80]]){const value=node.speaker?.[field];if(typeof value!=='string'||!value.length||value.length>limit||value!==value.trim()||/\p{Cc}/u.test(value))fail('speaker '+field+' must be trimmed readable text without controls');}
        if(!['message','local','aboard'].includes(node.speaker.channel))fail('unknown speaker channel');
      }
      if(node.alert!==undefined&&(typeof node.alert!=='string'||!node.alert.length||node.alert.length>240||node.alert!==node.alert.trim()||/\p{Cc}/u.test(node.alert)))fail('alert must be trimmed readable text of 1–240 characters without controls');
      if(node.alertWhen!==undefined){if(node.alert===undefined)fail('alertWhen needs an alert');predicate(node.alertWhen);}
      if(node.timeout!==undefined&&(!bounded(node.timeout,1,1800)||!node.onFailure))fail('timeout needs failure branch');
      if(node.clockLabel!==undefined&&(node.timeout===undefined||!readable(node.clockLabel,24)))fail('clockLabel needs a timeout and 1 to 24 characters of trimmed text');
      if(node.clock!==undefined){
        keys(node.clock,['seconds','label'],'node clock');
        if(node.timeout===undefined||node.objective?.grid||!bounded(node.clock.seconds,1,1800)||!readable(node.clock.label,24))fail('clock needs a timeout, 1 to 1800 seconds and a label of 1 to 24 characters');
      }
      if(node.timeoutImpact!==undefined&&(node.timeout===undefined||!readable(node.timeoutImpact,160)))fail('timeoutImpact needs a timeout and 1 to 160 characters of trimmed text');
      if(node.objective.type==='choice'&&(!node.choices?.length||node.choices.length>6))fail('choice needs 1–6 options');
      if(node.objective.type==='choice'&&!node.choices?.some(choice=>!choice.when))fail('choice needs an unconditional fallback');
      if(node.objective.type!=='choice'&&!node.onSuccess)fail('objective needs a fallback success edge');
      if(node.objective.type==='defend')validateDefense(node,spawnByGroup,invulnerableGroups,defendedGroups,fail);
      for(const choice of node.choices??[]){
        keys(choice,['id','label','consequence','next','effects','when','requirement','epilogue','epilogues','pull','remembers','record'],'choice');
        if(choice.record!==undefined&&(choice.record!==false||choice.pull!==undefined))fail('choice record is false or absent, and never on a fork');
        if(choice.remembers!==undefined&&!contactById(choice.remembers))fail('choice remembers must be a contact id');
        if(choice.pull!==undefined&&!pullSides.includes(choice.pull))fail('choice pull must be order or ambition');
        if(!choice.id||!choice.label||!choice.consequence)fail('choice stakes missing');
        // Optional closing scene: shown in the journal and completion notice when this choice ends the mission.
        if(choice.epilogue!==undefined){
          if(!terminals.has(choice.next))fail('epilogue is only allowed on a choice that ends the mission');
          if(!readableEpilogue(choice.epilogue))fail('epilogue must be trimmed readable text of 1–'+MAX_EPILOGUE_LENGTH+' characters, with optional paragraph breaks');
        }
        if(choice.epilogues!==undefined){
          if(!choice.epilogue||!Array.isArray(choice.epilogues)||!choice.epilogues.length||choice.epilogues.length>4)fail('epilogue variants need a terminal choice and fallback text');
          for(const entry of choice.epilogues){
            keys(entry,['when','text'],'epilogue variant');predicate(entry.when);
            if(!readableEpilogue(entry.text))fail('invalid epilogue variant text');
          }
        }
        if(choice.requirement!==undefined&&(typeof choice.requirement!=='string'||!choice.requirement.length||choice.requirement.length>300||choice.requirement!==choice.requirement.trim()||/\p{Cc}/u.test(choice.requirement)))fail('choice requirement must be trimmed readable text of 1–300 characters without controls');
        if(choice.when)predicate(choice.when);
      }
      for(const branch of node.branches??[]){keys(branch,['when','next','effects'],'branch');predicate(branch.when);for(const item of branch.effects??[])effect(item,effectContext(node));}
      if(node.objective.type==='recover'){
        const sources=Object.values(definition.nodes).filter(other=>other.onDisabled===id);
        const ordinary=Object.values(definition.nodes).some(other=>[other.onSuccess,other.onFailure,...failureEdges(other),...(other.choices??[]).map(row=>row.next),...(other.branches??[]).map(row=>row.next)].includes(id));
        if(sources.length!==1||ordinary||definition.start===id)fail('recover must be reached only by one disabled escort edge');
        if(allEffects.some(effect=>effect.type==='cargo'&&effect.id===node.objective.cargo.id)||Object.entries(definition.nodes).some(([otherId,other])=>otherId!==id&&other.objective?.type==='recover'&&other.objective.cargo?.id===node.objective.cargo.id))fail('recovery cargo id must be unique');
      }
      const exits=missionEdges(node);
      if(!exits.length)fail('dead end '+id);
      for(const [,step] of (JSON.stringify([node,definition.rewards.bonuses])).matchAll(/"visited":"([^"]+)"/g))if(!definition.nodes[step])fail('visited names no step '+step);
      for(const [,heard] of (JSON.stringify([node,definition.rewards.bonuses])).matchAll(/"hailed":"([^"]+)"/g))if(!Object.values(definition.nodes).some(other=>other.hails?.some(hail=>hail.id===heard&&hail.slot===undefined)||other.events?.some(event=>event.id===heard&&event.hail)))fail('hailed names no transmission '+heard);
      for(const [,wanted] of (JSON.stringify([node,definition.rewards.bonuses])).matchAll(/"optionalComplete":"([^"]+)"/g))if(!Object.values(definition.nodes).some(other=>other.optional?.id===wanted))fail('optionalComplete names no optional objective '+wanted);
      for(const exit of exits)if(!terminals.has(exit)&&!definition.nodes[exit])fail('dangling edge '+exit);
    }
    validateMissionEdges(definition,terminals,fail);
    // A group declared on an unrelated branch is not a solvable objective.
    // Check every distinct incoming set, including effects on guarded exits.
    const flowVisits=new Set();
    function applyGroups(list,available){
      const next=new Set(available),later=new Set((list??[]).filter(item=>item.type==='spawn').map(item=>item.group));// a friendly spawn may name a group spawned later in the same list (a fleet battle: each side attacks the other); one on hold may wait for an enemy that a later step brings
      for(const item of list??[]){
        if(item.withGroups&&[item.group,...item.withGroups].some(id=>!next.has(id)))fail('shared departure missing group');
        if(item.carrierGroup!==undefined&&!next.has(item.carrierGroup))fail('carrier must spawn before its wing');
        if(item.type==='launchWing'&&!next.has(item.group))fail('wing must spawn before relaunch');
        if(item.recoverGroup&&(!next.has(item.recoverGroup)||item.groups.some(id=>!next.has(id))))fail('carrier recovery unavailable on this branch');
        if(item.type==='transit'&&!next.has(item.group))fail('transit before spawn '+item.group);
        if(item.type==='retarget'&&(!next.has(item.group)||!next.has(item.attackGroup)||item.otherTargets?.some(id=>!next.has(id))))fail('retarget groups unavailable '+item.group+' → '+item.attackGroup);
        if(item.type==='spawn'){
          if(item.join?!next.has(item.group):next.has(item.group))fail(item.join?'join before the group is spawned '+item.group:'group spawned twice on one path '+item.group);
          if(item.attackGroup&&!next.has(item.attackGroup)&&!(item.hostile!==true&&(later.has(item.attackGroup)||item.hold&&spawnByGroup.has(item.attackGroup))&&item.attackGroup!==item.group))fail('attack group unavailable '+item.attackGroup);
          next.add(item.group);
        }
      }
      return next;
    }
    // `earlier`: groups that events of the steps before this one may have brought. They are not certain, so only what waits for them itself may name them:
    // an event (skipped while its groups are not there) and an optional objective.
    function flow(id,available,earlier=new Set()){
      if(terminals.has(id))return;
      const signature=id+':'+[...available].sort().join(',')+'|'+[...earlier].sort().join(',');if(flowVisits.has(signature))return;flowVisits.add(signature);
      const node=definition.nodes[id],present=applyGroups(node.enter,available);
      const staged=new Set(present);
      function checkFailureGroups(test,guaranteed=false){
        if(!test)return;
        if(test.eventFired&&!node.events?.some(event=>event.id===test.eventFired))fail('unknown node event '+test.eventFired);
        if(test.optionalComplete===true&&!node.optional)fail('optionalComplete needs an optional objective');
        if(test.gridDown&&!node.objective.grid)fail('gridDown needs a station defense grid on its node');
        if(test.groupExited)validateExitReference(test.groupExited,staged,spawnByGroup,sites,allEffects,fail);
        const available=group=>{const spawn=spawnByGroup.get(group);return (present.has(group)||guaranteed&&eventSpawned.has(group))&&(!guaranteed||!spawn?.when&&(spawn?.chance===undefined||spawn.chance>=1));};
        for(const key of ['groupDamaged','groupDisabled','groupDestroyed','groupDown','groupDeparted','groupArrived'])if(Object.hasOwn(test,key)&&!available(test[key]))fail('failure predicate group unavailable on this branch '+test[key]);
        if(test.groupTargets&&(!available(test.groupTargets.group)||!available(test.groupTargets.attackGroup)))fail('target predicate group unavailable on this branch '+test.groupTargets.group+' → '+test.groupTargets.attackGroup);
        if(test.not)checkFailureGroups(test.not,guaranteed);
        for(const child of test.all??test.any??[])checkFailureGroups(child,guaranteed);
      }
      checkFailureGroups(node.failWhen);
      for(const branch of node.failureBranches??[])checkFailureGroups(branch.when);
      // A group spawned by an event of this node may be named by later events (set pieces stage waves); the event itself is guarded by its own trigger.
      const eventSpawned=new Set((node.events??[]).flatMap(event=>(event.effects??[]).filter(item=>item.type==='spawn'&&!item.join).map(item=>item.group)));
      for(const event of node.events??[]){
        const references=[...(event.trigger.group===undefined?[]:[event.trigger.group]),...(event.trigger.kind==='range'&&event.trigger.of!=='gate'?[event.trigger.of]:[]),...(event.effects??[]).flatMap(item=>item.type==='retarget'?[item.group,item.attackGroup,...item.otherTargets??[]]:item.type==='asteroidBlast'?[item.group]:item.attackGroup?[item.attackGroup]:[])];
        if(event.trigger.kind==='pressure')references.push(...event.trigger.attackers);
        for(const item of event.effects??[]){
          if(item.withGroups)references.push(item.group,...item.withGroups);
          if(item.join)references.push(item.group);
          if(item.near)references.push(item.near.group);
          if(item.recoverGroup)references.push(item.recoverGroup,...item.groups);
          if(item.carrierGroup&&!staged.has(item.carrierGroup))fail('carrier must spawn before its wing in this encounter');
          if(item.type==='spawn')staged.add(item.group);
          if(item.type==='launchWing')references.push(item.group);
        }
        for(const group of references){const spawn=spawnByGroup.get(group);if(!present.has(group)&&!eventSpawned.has(group)&&!earlier.has(group)||spawn?.when&&!event.when||spawn?.chance!==undefined&&spawn.chance<1)fail('encounter group is not guaranteed '+group);}
        checkFailureGroups(event.when,true);
      }
      for(const hail of node.hails??[])checkFailureGroups(hail.when);
      for(const choice of node.choices??[]){
        checkFailureGroups(choice.when);
        for(const entry of choice.epilogues??[])checkFailureGroups(entry.when);
      }
      for(const branch of node.branches??[])checkFailureGroups(branch.when);
      for(const item of leafObjectives(node.objective))if(item.until)checkFailureGroups(item.until);
      validateConvoyHop(definition,node,leafObjectives(node.objective).filter(item=>item.type==='escort'),fail);
      for(const item of leafObjectives(node.objective)){
        const launchesOnClock=item.type==='defend'&&node.events?.some(event=>
          event.trigger.kind==='elapsed'&&!event.trigger.since&&!event.following&&!event.when&&!event.unless&&!event.stage&&event.after<item.seconds&&
          event.effects.some(effect=>effect.type==='spawn'&&effect.group===item.group&&!effect.attackGroup));
        if(item.group&&!present.has(item.group)&&!launchesOnClock)fail('objective group unavailable on this branch '+item.group);
        if(item.groups?.some(group=>!present.has(group)&&!eventSpawned.has(group)))fail('defense group unavailable on this branch');
        if(item.type==='defend'&&[...item.creditGroups??[],...item.protectGroup?[item.protectGroup]:[]].some(id=>!present.has(id)&&!eventSpawned.has(id)))
          fail('defense credit group unavailable on this branch');
        if(item.detectorGroup&&!present.has(item.detectorGroup))fail('customs detector unavailable on this branch '+item.detectorGroup);
        if(item.cover&&!present.has(item.cover.group))fail('cover group unavailable on this branch '+item.cover.group);
      }
      if(node.optional?.objective.group&&!present.has(node.optional.objective.group)&&!eventSpawned.has(node.optional.objective.group)&&!earlier.has(node.optional.objective.group))fail('optional group unavailable on this branch '+node.optional.objective.group);
      if(node.optional?.objective.until)checkFailureGroups(node.optional.objective.until);
      const brought=eventSpawned.size?new Set([...earlier,...eventSpawned]):earlier;
      for(const exit of [node.onSuccess,node.onFailure,node.onDisabled,...failureEdges(node)].filter(Boolean))flow(exit,present,brought);
      // On a choice, branches are evaluated after the answer effects and use its continuation as the fallback.
      const afterChoices=node.choices?.map(choice=>applyGroups(choice.effects,present))??[present];
      for(const [index,choice] of (node.choices??[]).entries())flow(choice.next,afterChoices[index],brought);
      for(const branch of node.branches??[])for(const after of afterChoices)flow(branch.next,applyGroups(branch.effects,after),brought);
    }
    flow(definition.start,new Set());
  }
  for(const definition of definitions)for(const id of [...definition.requirements?.completed??[],...definition.requirements?.resolved??[]])if(!ids.has(id))fail('unknown prerequisite '+id);
  // A `resolved` predicate inside requirements.when must name a real mission (the same check the resolved prerequisite list gets).
  const resolvedIn=test=>!test||typeof test!=='object'?[]:[...(typeof test.resolved==='string'?[test.resolved]:[]),...[test.not,...(test.all??[]),...(test.any??[])].flatMap(resolvedIn)];
  for(const definition of definitions)for(const id of resolvedIn(definition.requirements?.when))if(!ids.has(id))fail('unknown resolved mission '+id);
  const catalog=new Map(definitions.map(definition=>[definition.id,definition])),visiting=new Set(),checked=new Set();
  function prerequisiteChain(id){
    if(checked.has(id))return;if(visiting.has(id))fail('cyclic mission prerequisites '+id);visiting.add(id);
    const needs=catalog.get(id).requirements;
    for(const previous of [...needs?.completed??[],...needs?.resolved??[]])prerequisiteChain(previous);
    visiting.delete(id);checked.add(id);
  }
  for(const id of ids)prerequisiteChain(id);
  for(const definition of definitions)passed?.add(definition);
  return definitions;
}
export {testMissionPredicate} from './mission-predicates.mjs';
export {predicate as validateMissionPredicate};
