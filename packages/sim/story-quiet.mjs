// Strangers and chance fights do not bury a story moment (spec 17.12 "Room for the story"). Everything here reads the state of a
// pilot's own mission runs, never a mission's name, and one pilot's quiet never applies to another.
//   callsHeld: optional radio calls wait while the pilot's mission is in a fight or on a step with a clear radio (`radio:'clear'`), and for a
//     while after a fork answered in flight.
//   bulletinsHeld: battle reports also wait while the pilot's mission is at work in that system.
//   chanceQuiet: after a `quietReturn` mission's work is done, nothing random comes after the pilot on the flight home.
import {worldRegions} from './world-region.mjs';
import {hasLocalMissionObjective} from './encounter-locations.mjs';
import {pilotHits} from './npc-wing.mjs';
import {missionEdges} from './mission-edges.mjs';
import {clearRadio} from './hail-turns.mjs';
import {simNow} from './sim-random.mjs';

export const choiceQuietSeconds=60;
export const quietReturnSeconds=900;// flying time: the longest a way home can stay quiet
const heardAfterMs=8000,CALL_LOG_CAP=32;

const keyOf=pilot=>pilot.legalId??pilot.id;
const graphOf=world=>worldRegions.get(world)?.missionGraph;
const runsOf=(world,pilot)=>{
  const key=keyOf(pilot);
  return (graphOf(world)?.runs??[]).filter(run=>run.members?.some(member=>member.id===key));
};

// A hostile of this run that has found somebody to fight: a pilot here, or a ship.
const inRunFight=(world,run)=>!!world.traffic?.some(ship=>ship.missionRun===run.id&&ship.missionHostile&&!ship.destroyed&&!ship.disabled&&
  ship.hull>0&&!ship.missionDeparted&&!ship.missionRetiring&&!ship.inTransit&&!ship.withdrawal&&
  (ship.aggressor&&world.pilots.has(ship.aggressor)||ship.npcTarget));

export const missionFight=(world,pilot)=>runsOf(world,pilot).some(run=>run.stage==='active'&&inRunFight(world,run));

export function callsHeld(world,pilot){
  const clock=graphOf(world)?.clock??0;
  return missionFight(world,pilot)||runsOf(world,pilot).some(run=>clearRadio(run)||run.choiceAt!==undefined&&clock-run.choiceAt<choiceQuietSeconds);
}

// A battle the pilot has already fought in is their own news, and an authored one belongs to the story.
export function bulletinsHeld(world,pilot,clash=world.clash){
  if(clash?.authored||clash?.crew?.some(row=>row.pilotKey===keyOf(pilot)))return false;
  return callsHeld(world,pilot)||hasLocalMissionObjective(world,pilot);
}

// Whether a call already on the air is kept off this pilot's radio. It comes later if it is still on, unless the pilot had heard it
// before the interruption: then it is not said again (it can still be hailed). `needed` marks a call the pilot has taken up.
const callLogs=new WeakMap();
export function holdCall(world,pilot,id,needed){
  if(needed||!pilot.account)return false;
  const log=callLogs.get(pilot.account)??new Map();
  callLogs.set(pilot.account,log);
  const now=simNow(worldRegions.get(world)??world),row=log.get(id);
  if(callsHeld(world,pilot)){
    if(row&&now-row.first>=heardAfterMs)row.dropped=true;
    return true;
  }
  if(row)return !!row.dropped;
  if(log.size>=CALL_LOG_CAP)log.delete(log.keys().next().value);
  log.set(id,{first:now});
  return false;
}

// ---------- The quiet way home ----------
const workTypes=new Set(['destroy','disable','down','defend','board','recover','escort','scan','smuggle']);
const leaves=objective=>objective.objectives?objective.objectives.flatMap(leaves):[objective];
const brings=effects=>!!effects?.some(effect=>effect.type==='release'||effect.type==='spawn'&&(effect.hostile||effect.hostileOnRelease));
const later=node=>[...node.events??[],...node.choices??[],...node.branches??[]].some(row=>brings(row.effects));

// Whether a fight or a piece of work is still to come from this step of a mission: a step that is lost with its ships (`failWhen`) counts as work. The step's own `enter` effects have already run.
export function workLeft(definition,nodeId){
  const seen=new Set(),queue=[nodeId];
  while(queue.length){
    const id=queue.pop(),node=definition.nodes[id];
    if(!node||seen.has(id))continue;
    seen.add(id);
    if(node.failWhen||leaves(node.objective).some(item=>workTypes.has(item.type))||later(node)||id!==nodeId&&brings(node.enter))return true;
    queue.push(...missionEdges(node));
  }
  return false;
}

export const chanceQuiet=(world,pilot)=>runsOf(world,pilot).some(run=>run.homeward?.[keyOf(pilot)]>0);

// Ships that were already after each quiet pilot at the last step. Shooting back at those is not "something else".
const foes=new WeakMap();
const shipsOf=world=>[...world.traffic??[],...world.ambientTraffic??[],...world.raiders??[],...world.darkContacts??[],
  ...(world.fleetWaves??[]).flatMap(wave=>wave.members)];
function turnedAway(world,pilot,run){
  const before=foes.get(pilot),after=new Set();
  const hits=pilotHits(world),members=new Set(run.members.map(member=>member.id));
  let attacked=false;
  for(const ship of shipsOf(world)){
    if(ship.aggressor===pilot.id)after.add(ship.id);
    if(!before||before.has(ship.id)||ship.missionRun===run.id||!hits.get(ship.id)?.includes(pilot))continue;
    const victim=ship.aggressor!==pilot.id&&world.pilots.get(ship.aggressor);
    if(!victim||!members.has(keyOf(victim)))attacked=true;// helping a wingmate of the run is not
  }
  foes.set(pilot,after);
  return attacked;
}

// Once per region tick, after the missions have advanced.
export function stepQuietReturns(region,dt){
  const state=region.missionGraph;
  if(!state||region.trainingReplay)return;
  let seats;
  const online=()=>seats??=new Map([...region.values()].flatMap(world=>[...world.pilots.values()].map(pilot=>[keyOf(pilot),{world,pilot}])));
  for(const run of state.runs){
    const definition=run.definitionSnapshot;
    if(!run.homeward){
      if(!definition?.quietReturn)continue;
      const ended=run.stage!=='active'&&(state.clock??0)-run.finishedAt<=5;
      if(!ended&&(run.stage!=='active'||workLeft(definition,run.node)||
        run.members.some(member=>{const seat=online().get(member.id);return seat&&inRunFight(seat.world,run);})))continue;
      run.homeward=Object.fromEntries(run.members.filter(member=>!online().get(member.id)?.pilot.docked)
        .map(member=>[member.id,quietReturnSeconds]));
      for(const key of Object.keys(run.homeward)){const seat=online().get(key);if(seat)foes.delete(seat.pilot);}
    }
    for(const key of Object.keys(run.homeward)){
      if(run.stage==='active'&&!run.members.some(member=>member.id===key)){delete run.homeward[key];continue;}
      const seat=online().get(key);
      if(!seat)continue;// disconnected, or in a fight world: the time left waits
      const {world,pilot}=seat;
      run.homeward[key]-=dt;
      if(!(run.homeward[key]>0)||pilot.docked||pilot.disabled||pilot.trainingRecoverySeconds>0||turnedAway(world,pilot,run))delete run.homeward[key];
    }
  }
}
