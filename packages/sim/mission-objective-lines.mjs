// What the flight HUD says about a node's objective, derived from the run's own definition (so runs on an older stored definition read
// the same way): the checklist line of each leaf, the verb of a target ship's tag, and the node's time limit clock.
import {leafObjectives} from './mission-detection.mjs';
import {defenseGroups} from './mission-defense.mjs';

// The verb on a target ship's in-space tag ("Objective: Disable"). Only leaves that act on a spawned group have one.
const verbs=Object.freeze({destroy:'Destroy',down:'Put down',defend:'Drive off',disable:'Disable',board:'Board',scan:'Scan'});
export const objectiveVerb=item=>item?Object.hasOwn(verbs,item.type)?verbs[item.type]:undefined:undefined;

const nodeEffects=node=>[...node.enter??[],...(node.choices??[]).flatMap(choice=>choice.effects??[]),...(node.branches??[]).flatMap(branch=>branch.effects??[]),...(node.events??[]).flatMap(event=>event.effects??[])];

// group -> verb for every spawned group a destroy, disable, board or scan objective names (the strongest, first named wins).
export function missionActions(definition){
  const actions=new Map();
  for(const node of Object.values(definition?.nodes??{}))for(const item of leafObjectives(node.objective)){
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
  for(const node of Object.values(definition?.nodes??{}))for(const effect of nodeEffects(node))
    if(effect.type==='spawn'&&effect.group===group)for(const ship of effect.ships??[])counts.set(ship.name??ship.hullId,(counts.get(ship.name??ship.hullId)??0)+(ship.count??1));
  return [...counts].map(([name,count])=>count>1?name+' ×'+count:name).join(', ');
}

const plain={travel:'Reach the rendezvous',dock:'Dock at the named berth',deliver:'Deliver the shipment',smuggle:'Get the shipment past customs',supply:'Deliver the supplies',recover:'Recover the shipment from the disabled ship'};
function waitLine(item,definition){
  if(item.position)return 'Hold within '+item.radius+' m of the marker';
  const exit=item.until?.groupExited;
  // Passive timers also run during mobile escorts and battles. Only a
  // positioned wait can require a pilot to stop at the marker.
  if(!exit)return item.until||!item.seconds?'Await confirmation':'Wait '+item.seconds+' s';
  const action={jump:'jump out',gate:'clear the gate',dock:'dock',carrier:'return to the carrier'}[exit.kind]??'depart';
  return 'Wait for '+(groupShipNames(definition,exit.group)||'the marked ships')+' to '+action;
}
const labels={...plain,destroy:'Destroy the marked fleet',down:'Put the marked ships out of the fight',disable:'Disable the marked ships',board:'Disable and board the marked ships',escort:'Keep the convoy alive until arrival',smuggle:'Get the shipment past customs undetected',supply:'Deliver real commodity supplies',scan:'Observe the contact',choice:'Choose your response',all:'Complete the parallel tasks',any:'Choose an available approach'};
export function objectiveLabel(item){
  if(item.type==='wait')return waitLine(item);
  if(item.type==='defend')return item.groups?'Defend the marked area':'Defend the marked line';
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
export function clockElapsed(node,run){
  // Before a scripted start, retain the node timeout as a failsafe if the cue never arrives.
  if(!node.clockFrom||node.clockFrom!=='arrival'&&run.clockStart===undefined)return run.elapsed;
  return run.clockStart===undefined?0:Math.max(0,run.elapsed-run.clockStart);
}
