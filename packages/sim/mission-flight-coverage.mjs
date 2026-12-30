// What the mission flight harness does with each thing the mission engine can ask of a pilot (2026-12-12). One table, checked against the
// engine by mission-flight-coverage.test.mjs, so an engine change that adds a kind, option or key the harness does not know fails a test
// instead of being skipped silently, and a table row for something the engine dropped fails too.
// Statuses: 'flown' (the player model does it), 'shortcut' (the harness completes it without simulating it), 'unhandled' (a known gap: the
// pilot ignores it or cannot do it), 'engine' (engine-side or narration; the pilot meets only its outcome, so there is nothing to fly).
// A shortcut or an unhandled row needs a one-line reason.
// Where the engine's own lists come from (engineFeatureKeys): objective types, effect types, spawn fields, objective fields and event trigger
// kinds are exported by mission-graph.mjs. The node, ship and route key lists are inline literals in its validator, read from its source
// (keys(x,[...],'label')). Predicate kinds exist only as an if-chain (mission-graph.mjs predicate and testMissionPredicate), so they are
// enumerated from what real content uses and each table row is checked to still appear in the engine source.
import {readFileSync} from 'node:fs';
import {objectiveTypes,effectTypes,effectFields,objectiveFields,eventTriggerKinds} from './mission-graph.mjs';
import {OBJECTIVE_TASKS} from './mission-combat-flight.mjs';

const rows=(status,keys,reasons={})=>Object.fromEntries(keys.split(/\s+/).filter(Boolean).map(key=>[key,{status,...(reasons[key]&&{reason:reasons[key]})}]));
const merge=(...parts)=>Object.freeze(Object.assign({},...parts));

// Objective types: the fight / compound / none / marker classes live in OBJECTIVE_TASKS (mission-combat-flight.mjs); only the status is added here.
const OBJECTIVES=merge(
  rows('flown','escort destroy disable down scan',{scan:'flown to the marker and pressed; a wreck-less scan is placed after TASK_PATIENCE'}),
  rows('flown','defend all any',{defend:'only the goal (guard the ward); the harness does not fly to hold a position or read until/seconds',all:'compound: each leaf is classified on its own',any:'compound: the first leaf only'}),
  rows('shortcut','board travel dock deliver supply choice wait smuggle',{
    board:'boardPrize: the approach is harness-driven (boarding.mjs), not flown',
    travel:'satisfyPlain places the pilot at the destination',dock:'satisfyPlain places the pilot in the berth',deliver:'satisfyPlain places the pilot at the port',
    supply:'satisfyPlain stocks the cargo and places the pilot at the port',choice:'the harness picks a branch (fork coverage is a test decision)',wait:'fast-forwarded on the mission clock',
    smuggle:'placed at the port like a delivery; the detection leg is not played'}),
  rows('unhandled','recover',{recover:'satisfyPlain has no case for recover; nothing collects the cargo'})
);
// Objective fields beyond the type: where they change what a pilot must do.
const OBJECTIVE_FIELDS=merge(
  rows('flown','type group groups systemId position radius destination minSurvivors cargo portId commodityId quantity duration maxSpeed creditGroups protectGroup'),
  rows('flown','cover scanSeconds',{cover:'the storyboard flies it with flyUnderCover (cover-pilot.mjs); the other sweeps place the pilot beneath the ship',scanSeconds:'how long the storyboard pilot may stay in a scan'}),
  rows('engine','label minDamage grid seconds until freshArrival orLeave departureActor sameShip patience place noHold mined soldOut drawFireCredit drawFireCap keeps rescue task view carries',{view:'a scan is placed, so the pilot faces it',carries:'wording of the failure line'}),
  rows('unhandled','mustAvoidDetection detectorGroup detectionRadius scannerLabel pursuitStartFactor pursueOnActivation inspectionResponse listening',{
    listening:'smuggle stealth is not played',
    mustAvoidDetection:'smuggle stealth: the pilot is placed, never detected or inspected',detectorGroup:'smuggle stealth is not played',detectionRadius:'smuggle stealth is not played',
    scannerLabel:'smuggle stealth is not played',pursuitStartFactor:'smuggle stealth is not played',pursueOnActivation:'smuggle stealth is not played',inspectionResponse:'smuggle stealth is not played'})
);
// failWhen (and other predicate) kinds, as real content uses them.
const PREDICATES=merge(
  rows('flown','groupDestroyed all any not',{groupDestroyed:'the model spares the named group (failGroups)',all:'compound of the others',any:'compound of the others',not:'compound of the others'}),
  rows('flown','battleBelow wardStrained standoff',{standoff:'flies to the marker of the ship that is calling',battleBelow:'glances at allied strength and its failure threshold',wardStrained:'strain increases priority of threats to the ward'}),
  rows('unhandled','groupDown groupDeparted',{
    groupDown:'no rule keeps the pilot from downing the group early',groupDeparted:'the pilot does not stop a group leaving'}),
  rows('engine','flag groupExited eventFired visited hailed optionalComplete standing pull compact commission flies pullLeads compactBroken word wordTold case contactTrust contactDebt contactFlag remembers psiHeat road access groupTargets counter lured lureSpent gateHidden completed resolved yearAtLeast groupDamaged groupDisabled shipDisabled groupArrived gridDown heardOut cargoDetected cargoLost')
);
const TRIGGERS=merge(rows('engine','elapsed range hull proximity pressure destroyed disabled damaged departed down gateArrival designated formationReady fleetClear partOut scanHeld posted covered friendlyFire stopPassed gateDeparture'));
// Spawn options. The model meets hostiles and wards as ships; these options change how they behave.
const SPAWN=merge(
  rows('engine','type group systemId position near faces ships carrierGroup route formation hostile hostileOnRelease attackGroup defendGroup defendFightersOnly defendRadius slot chance roll when arrival follow post postYaw returnPortId onward sharedPoint background join unopposed'),
  rows('flown','hold',{hold:'a held group is passed over until released'}),
  rows('unhandled','attackPattern escortGraceSeconds escortWaitSeconds awake anchored afterTargets closesIn',{
    afterTargets:'the pilot has no use for where an ally flies once its targets are down',closesIn:'the pilot has no use for how close an ally circles',
    attackPattern:'the pilot uses the same target rule against split and intercept groups',escortGraceSeconds:'the pilot does not know the grace before hostiles turn on the ward',escortWaitSeconds:'the pilot does not know how long hostiles wait for it',
    awake:'the pilot does not wait for a dormant group to wake',anchored:'the pilot does not read an anchored ship'})
);
const SHIPS=merge(
  rows('engine','hullId name role count disabled invulnerable faction stock credits tier tierShift boardingRetry killableBy friendGuard sectorGuard markGuard scriptedHullFloor canDisable toughness withdrawAt jumpOutAt fleeAt flightStyle battleDamage partsRecover solo noQuarter unlit silent district takeAlive noBoarding watches'),
  rows('flown','shrouded',{shrouded:'holds a designation and withholds fire until the contact resolves'})
);
const ROUTES=merge(
  rows('engine','destination speed silent independent gateDeparture departs jumpOut pace gateWaitForDestroyed gateHoldPosition batteriesOnly holdWeapons stop'),
  rows('unhandled','tow',{tow:'the pilot escorts at its usual distance; it does not know that it must come close to pull the ship'})
);
const NODES=merge(
  rows('flown','objective onSuccess onFailure timeout enter enterOnArrival choices branches failureBranches failWhen events'),
  rows('engine','title text instruction instructions italicParagraphs alert alertWhen speaker hails voices at departLine music clockFrom timeoutImpact clockLabel clock noRetry alone requirePresence departureChoice distantBattle page radio counter disguise lanes sky quiet stays shake guard nameTags stay clockLast keepsCargo'),
  rows('flown','battle designation ward lure standoff',{standoff:'flies to the marker of the ship that is calling and stays',lure:'keeps the hunters in sight and turns to fight them',designation:'selects a known contact with pdTarget and tries to hold it in the cone'}),
  rows('unhandled','onDisabled optional fallingFire debrisFront',{
    debrisFront:'the pilot does not fly ahead of the front; it takes the damage, which cannot kill it',
    fallingFire:'the pilot does not steer out from under a warning line; it takes the shield loss',
    onDisabled:'the pilot does not deliberately trigger the alternate branch by disabling a target',
    optional:'an optional objective is never pursued'})
);
// Effect types run inside the real engine during a flight; the harness lists the ones a pilot should react to.
const EFFECTS=merge(
  rows('engine','spawn launchWing transit retarget maneuver reroute cargo unload credits reputation price security flag count year contact access psiHeat breakCompact withdrawCompact permit grant road bodyStrike district jumpOut stationFire bombard chargeBeam standoff hailBurst cripple scriptedStrike asteroidBlast stationBreakup runningLights stationLights scriptedCollision collect unmask'),
  rows('flown','ceaseFire release',{ceaseFire:'drops targets that have stood down',release:'reconsiders released ships unless they are leaving'})
);

// What a mission pays: nothing here is flown. gearWhen follows the branch the harness picks; a prize list is drawn when the run ends.
const REWARDS=merge(rows('engine','credits failureCredits summary rewardFamily odds licenses permits gearWhen namedGear perSurvivor bonuses pool poolFrom'));
const JUMP_OUT=merge(rows('engine','type group withGroups'));
export const FLIGHT_COVERAGE=Object.freeze({objective:OBJECTIVES,objectiveField:OBJECTIVE_FIELDS,predicate:PREDICATES,trigger:TRIGGERS,spawn:SPAWN,jumpOut:JUMP_OUT,ship:SHIPS,route:ROUTES,node:NODES,effect:EFFECTS,reward:REWARDS});
export const STATUSES=Object.freeze(['flown','shortcut','unhandled','engine']);

const graphSource=()=>readFileSync(new URL('./mission-graph.mjs',import.meta.url),'utf8');
// The labelled inline key lists of the validator: keys(x,['a','b'],'label').
function labelledKeys(label){
  const found=[...graphSource().matchAll(/keys\(\s*[\w.]+\s*,\s*\[([^\]]*)\]\s*,\s*'([^']+)'\s*\)/g)].find(match=>match[2]===label);
  return found?[...found[1].matchAll(/'([^']+)'/g)].map(item=>item[1]):[];
}
// Every kind of predicate in a tree: a combinator is listed with its children, a flag/equals pair is 'flag'.
function predicateKinds(test,into){
  if(!test||typeof test!=='object')return;
  const names=Object.keys(test);
  if(names.length===1&&(names[0]==='all'||names[0]==='any')&&Array.isArray(test[names[0]])){into.add(names[0]);test[names[0]].forEach(child=>predicateKinds(child,into));return;}
  if(names.length===1&&names[0]==='not'){into.add('not');predicateKinds(test.not,into);return;}
  into.add(names.includes('flag')?'flag':names[0]);
}
/** What the engine can ask, per category: Sets of keys. `definitions` are the real mission definitions (predicates are read from them). */
export function engineFeatureKeys(definitions){
  const predicates=new Set(),walk=(value,key)=>{
    if(Array.isArray(value)){for(const item of value)walk(item,key);return;}
    if(!value||typeof value!=='object')return;
    if(key==='failWhen'||key==='when'||key==='until')predicateKinds(value,predicates);
    for(const [name,child] of Object.entries(value))walk(child,name);
  };
  for(const definition of definitions)walk(definition.nodes,'nodes');
  const fields=new Set(Object.values(objectiveFields).flat().filter(name=>name!=='objectives'));
  return {
    objective:new Set(objectiveTypes),objectiveField:fields,predicate:predicates,trigger:new Set(eventTriggerKinds),
    spawn:new Set(effectFields.spawn),jumpOut:new Set(effectFields.jumpOut),ship:new Set(labelledKeys('spawn ship')),route:new Set(labelledKeys('route')),node:new Set(labelledKeys('node')),effect:new Set(effectTypes),reward:new Set(labelledKeys('rewards'))
  };
}
/** Table problems against the engine, as text lines (empty when the table and the engine agree). */
export function coverageProblems(definitions){
  const problems=[],engine=engineFeatureKeys(definitions),source=graphSource();
  for(const [category,table] of Object.entries(FLIGHT_COVERAGE)){
    const known=engine[category];
    for(const key of known)if(!Object.hasOwn(table,key))problems.push(category+' "'+key+'" is in the engine or real content but not in FLIGHT_COVERAGE: classify it in mission-flight-coverage.mjs');
    for(const [key,row] of Object.entries(table)){
      if(!STATUSES.includes(row.status))problems.push(category+' "'+key+'" has unknown status '+row.status);
      if((row.status==='shortcut'||row.status==='unhandled')&&!row.reason)problems.push(category+' "'+key+'" is '+row.status+' and needs a one-line reason');
      // Predicate kinds have no registry: a row not used by content must still be named in the engine source.
      if(!known.has(key)&&!(category==='predicate'&&source.includes(key)))problems.push(category+' "'+key+'" is in FLIGHT_COVERAGE but the engine no longer has it');
    }
  }
  for(const type of Object.keys(OBJECTIVE_TASKS))if(!objectiveTypes.has(type))problems.push('objective "'+type+'" is in OBJECTIVE_TASKS but the engine no longer has it');
  return problems;
}
/** Counts per status and the unhandled rows. */
export function coverageSummary(){
  const counts=Object.fromEntries(STATUSES.map(status=>[status,0])),unhandled=[],byCategory={};
  for(const [category,table] of Object.entries(FLIGHT_COVERAGE)){
    byCategory[category]=Object.fromEntries(STATUSES.map(status=>[status,0]));
    for(const [key,row] of Object.entries(table)){counts[row.status]++;byCategory[category][row.status]++;if(row.status==='unhandled')unhandled.push({category,key,reason:row.reason});}
  }
  return {counts,byCategory,unhandled};
}
