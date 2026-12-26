// What the flight HUD says about a node's objective, derived from the run's own definition (so runs on an older stored definition read
// the same way): the checklist line of each leaf, the verb of a target ship's tag, and the node's time limit clock.
import {leafObjectives} from './mission-detection.mjs';
import {defenseGroups} from './mission-defense.mjs';
import {portById} from './port-services.mjs';

// The verb on a target ship's in-space tag ("Objective: Disable"). Only leaves that act on a spawned group have one.
const verbs=Object.freeze({destroy:'Destroy',down:'Put down',defend:'Drive off',disable:'Disable',board:'Board',scan:'Scan'});
export const objectiveVerb=item=>item?Object.hasOwn(verbs,item.type)?verbs[item.type]:undefined:undefined;

const nodeEffects=node=>[...node.enter??[],...(node.choices??[]).flatMap(choice=>choice.effects??[]),...(node.branches??[]).flatMap(branch=>branch.effects??[]),...(node.events??[]).flatMap(event=>event.effects??[])];

// group -> verb for every spawned group a destroy, disable, board or scan objective names (the strongest, first named wins).
export function missionActions(definition){
  const actions=new Map();
  for(const node of Object.values(definition?.nodes??{}))for(const item of [...leafObjectives(node.objective),...leafObjectives(node.optional?.objective)]){
    const verb=objectiveVerb(item);
    for(const group of item.type==='defend'?defenseGroups(item):[item.group]){
      if(verb&&group&&!actions.has(group))actions.set(group,verb);
    }
  }
  return actions;
}

// "Broker’s scout", "Broker’s hired gun ×2": the authored ship names of a group, from its spawn effects.
export function groupShipNames(definition,group){
  const counts=new Map();
  // Steps that spawn the same group are alternatives (a group spawns once in a run), so only a `join` adds to the count.
  const add=(map,ship)=>map.set(ship.name??ship.hullId,(map.get(ship.name??ship.hullId)??0)+(ship.count??1)),joined=[];
  for(const node of Object.values(definition?.nodes??{})){
    const here=new Map();
    for(const effect of nodeEffects(node))if(effect.type==='spawn'&&effect.group===group)
      for(const ship of effect.ships??[])if(effect.join)joined.push(ship);else add(here,ship);
    for(const [name,count] of here)counts.set(name,Math.max(count,counts.get(name)??0));
  }
  for(const ship of joined)add(counts,ship);
  return [...counts].map(([name,count])=>count>1?name+' ×'+count:name).join(', ');
}

const plain={travel:'Reach the rendezvous',dock:'Dock at the named berth',deliver:'Deliver the shipment',smuggle:'Get the shipment past customs',supply:'Deliver the supplies',recover:'Recover the shipment from the disabled ship'};
const usesGroups=until=>(until.all??until.any)?.some(usesGroups)??!!(until.groupDown||until.groupDeparted||until.groupExited);
const friendly=(definition,group)=>Object.values(definition?.nodes??{}).some(node=>[...node.enter??[],...(node.events??[]).flatMap(event=>event.effects??[])].some(effect=>effect.type==='spawn'&&effect.group===group&&effect.hostile===false));
// What the step's own `until` waits for, or null when it is something the pilot must not be told in advance (a scripted event without a call).
function untilLine(until,definition){
  const ships=group=>groupShipNames(definition,group)||'the marked ships';
  if(until.groupExited){
    const action={jump:'jump out',gate:'clear the gate',dock:'dock',carrier:'return to the carrier'}[until.groupExited.kind]??'depart';
    return 'Wait for '+ships(until.groupExited.group)+' to '+action;
  }
  if(until.groupDeparted)return 'Wait for '+ships(until.groupDeparted)+' to leave';
  if(until.groupDown)return 'Hold on until '+ships(until.groupDown)+' is out of the fight';
  if(until.all&&until.all.length>1&&until.all.some(usesGroups))return 'Hold on until the fighting is over';
  if(until.eventFired){
    // The speaker stays unnamed: whoever calls may be the surprise.
    const event=Object.values(definition?.nodes??{}).flatMap(node=>node.events??[]).find(row=>row.id===until.eventFired);
    return event?.hail?'Wait for the next message on the channel':null;
  }
  // A friend who gets away or is lost: the line says what the pilot hopes for, not the loss.
  const children=until.any??until.all??[],hoped=until.any?children.filter(child=>!(child.groupDown&&friendly(definition,child.groupDown))):children;
  for(const child of [...hoped,...children]){const line=untilLine(child,definition);if(line)return line;}
  return null;
}
function waitLine(item,definition){
  if(item.position&&!item.noHold)return 'Hold within '+item.radius+' m of the marker';
  // Passive timers also run during mobile escorts and battles. Only a
  // positioned wait can require a pilot to stop at the marker.
  if(item.until)return untilLine(item.until,definition)??'Hold on until this is over';
  return item.seconds?'Wait '+item.seconds+' s':'Stand by';
}
const dockLine=item=>item.orLeave?'Dock, or leave through the jumpgate':plain.dock;
const labels={...plain,destroy:'Destroy the marked fleet',down:'Put the marked ships out of the fight',disable:'Disable the marked ships',board:'Disable and board the marked ships',escort:'Keep the convoy alive until arrival',smuggle:'Get the shipment past customs undetected',supply:'Deliver real commodity supplies',scan:'Observe the contact',choice:'Choose your response',all:'Complete the parallel tasks',any:'Choose an available approach'};
export function objectiveLabel(item){
  if(item.type==='wait')return waitLine(item);
  if(item.type==='dock')return dockLine(item);
  if(item.type==='defend')return item.groups?'Defend the marked area':'Defend the marked line';
  if(item.type==='smuggle'&&item.listening&&!item.portId&&!item.cover)return 'Keep your cargo aboard';
  if(item.type==='smuggle'&&item.cover)return 'Hide '+(item.cover.below?'beneath':'beside')+' the marked ship';
  if(item.type==='smuggle'&&item.detectorGroup&&item.mustAvoidDetection)return 'Avoid the marked '+(item.scannerLabel??'scanner');
  return labels[item.type];
}

// One short checklist line for a leaf objective. A disable objective says so when destroying the ship fails it (the engine always fails it).
// `world` (optional): the objective's system, so an escort that ends at the jumpgate says so.
export const GATE_DESTINATION_RANGE=1500;
export function objectiveLine(definition,item,world=null){
  const names=item.group?groupShipNames(definition,item.group):'',ships=names?'the '+names:'the marked ships';
  switch(item.type){
    case 'wait':return waitLine(item,definition);
    case 'dock':return !item.orLeave&&portById.has(item.portId)?'Dock at '+portById.get(item.portId).name:dockLine(item);
    case 'deliver':return plain.deliver+(portById.has(item.portId)?' to '+portById.get(item.portId).name:'');
    // A run that ends in open space past somebody who is not the law (mission-step-rules.mjs `listening`): hide, or keep what you carry.
    case 'smuggle':if(item.listening&&!item.portId)return item.cover?'Hide '+(item.cover.below?'beneath ':'beside ')+(groupShipNames(definition,item.cover.group)||'the marked ship'):'Keep your cargo aboard';return plain.smuggle;
    case 'escort':{
      const [x,y,z]=item.destination??[],gate=world?.gate;
      const atGate=!!gate&&Number.isFinite(x)&&Math.hypot(gate.x-x,gate.y-y,gate.z-z)<=GATE_DESTINATION_RANGE;
      // A possessive already supplies the determiner for a named escort.
      const ward=/^[^\s,]+['’]s\s/u.test(names)?names:ships;
      return 'Escort '+ward+(atGate?' to the jumpgate':' to its destination');
    }
    case 'disable':return 'Disable '+ships+" — don't destroy "+(/×/.test(names)?'them':'it');
    case 'destroy':return 'Destroy '+ships;
    case 'down':return 'Disable or destroy '+ships;
    case 'defend':return item.grid?'Keep the '+item.grid.label+' online':item.groups?'Defend the marked area and damage enemy ships':'Defend the marked line and stop '+ships;
    case 'board':return 'Disable and board '+ships;
    case 'scan':return 'Observe '+(names?ships:'the contact');
    default:return plain[item.type]??'Complete the objective';
  }
}

// A board objective whose ships are all disabled: the fight is over, and the line says what is left. `last`: nothing else is needed to finish the step.
export function boardingLine(definition,item,last){
  const names=groupShipNames(definition,item.group);
  return 'Board '+(names?'the '+names:'the marked ships')+(last?' to finish this step':'');
}

// The system the node's clock waits for: the first leaf with a system, or the system its group spawned in.
export function clockSystem(definition,node){
  for(const item of leafObjectives(node.objective)){
    if(item.systemId)return item.systemId;
    if(item.group)for(const other of Object.values(definition?.nodes??{}))for(const effect of nodeEffects(other))if(effect.type==='spawn'&&effect.group===item.group)return effect.systemId;
  }
  return undefined;
}

// Seconds of the node's time limit already used. `clockFrom:'arrival'` counts only from the moment a pilot first reached the clock system
// (run.clockStart, the node time then); nodes without the field count from node entry exactly as before.
// A clock that starts with a cue counted from lifting off stands still until then: reading on the pad costs no time, and the cue always comes.
export const clockWaitsForLiftOff=(node,run)=>!!node.clockFrom&&run.clockStart===undefined&&node.events?.find(event=>event.id===node.clockFrom)?.trigger?.since==='flight';
export function clockElapsed(node,run){
  if(clockWaitsForLiftOff(node,run))return 0;
  // Before a scripted start, retain the node timeout as a failsafe if the cue never arrives.
  if(!node.clockFrom||node.clockFrom!=='arrival'&&run.clockStart===undefined)return run.elapsed;
  return run.clockStart===undefined?0:Math.max(0,run.elapsed-run.clockStart);
}

// The clock the pilot sees. `clock:{seconds,label}` counts down to a moment that matters (the last jump, the end of a hold), even one that
// falls in a later node; only after it does the node's own limit show. Without the field the limit is the clock.
export function shownClock(node,run){
  const elapsed=clockElapsed(node,run),named=node.clock&&elapsed<node.clock.seconds;
  const label=named?node.clock.label:node.clockLabel;
  return {...(label&&{clockLabel:label}),timeLeft:Math.max(0,Math.ceil((named?node.clock.seconds:node.timeout)-elapsed))};
}
