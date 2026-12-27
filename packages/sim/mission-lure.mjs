// Holding attention: the node field `lure:{groups,prize,range?,patience?,still?,replace?}`. The pilot is the bait. Every ship of the
// hostile `groups` hunts the pilots while one of them is in sight: within `range` metres, and moving or shooting. A ship that has had
// nobody in sight for `patience` seconds turns on the friendly `prize` group instead. Coming back into its sight wins it back.
// A pilot who sits still without landing a shot for `still` seconds stops being interesting, so waiting is never a way to hold them.
// `replace:{after,max}`: a downed ship is made up `after` seconds later, at most `max` times, off to one side of the pilot and the other
// in turn (the prize is never behind it), so good shooting buys room. The predicate `{lured:true}` is true while no ship has turned away;
// `{lureSpent:true}` is true once every hunter is down and nobody is left to come, so a step can end for a pilot who beats them all.
// `hideGate:true`: holding them is not enough, they must also be led to where a planet hides the gate from them. The predicate `{gateHidden:true}` is
// true while no ship has turned away and a planet stands between each of them and the gate. Holding them anywhere else is no failure.
// State: `run.lure` for the active node only, one row per flying hunter, dropped when the node changes. A run without it works as before.
import {findMissionEntities} from './mission-entities.mjs';
import {pilotSystemId} from './regional.mjs';
import {eligiblePilot} from './mission-engagement.mjs';
import {pilotHits} from './npc-wing.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {planetBlocks} from './planet-flight.mjs';
export const LURE_DEFAULTS=Object.freeze({range:3000,patience:5,still:10});
export const REPLACE_DISTANCE=2700;// close enough to join in, too far to appear beside the pilot
const MOVING=30;// m/s: slower than this counts as sitting still
const readable=value=>typeof value==='string'&&value.length>0&&value.length<=64&&value===value.trim();
const within=(value,low,high)=>Number.isFinite(value)&&value>=low&&value<=high;

/** Problem text for a node's `lure` field, or null. `spawns` maps group names to their spawn effects. */
export function lureProblem(lure,spawns){
  if(!lure||typeof lure!=='object'||Array.isArray(lure))return 'lure must be an object';
  for(const key of Object.keys(lure))if(!['groups','prize','range','patience','still','replace','hideGate'].includes(key))return 'unknown lure field '+key;
  if(!Array.isArray(lure.groups)||!lure.groups.length||lure.groups.length>4||new Set(lure.groups).size!==lure.groups.length)return 'lure needs 1 to 4 hostile groups';
  const prize=spawns.get(lure.prize);
  if(!readable(lure.prize)||!prize||prize.hostile)return 'lure prize must be a friendly group';
  for(const group of lure.groups){
    const spawn=spawns.get(group);
    if(!spawn?.hostile||spawn.anchored||spawn.systemId!==prize.systemId)return 'lure group '+group+' must be a hostile group free to move in the system of the prize';
  }
  if(lure.range!==undefined&&!within(lure.range,500,10000))return 'lure range must be 500 to 10000 m';
  if(lure.patience!==undefined&&!within(lure.patience,1,60))return 'lure patience must be 1 to 60 seconds';
  if(lure.still!==undefined&&!within(lure.still,3,60))return 'lure still must be 3 to 60 seconds';
  if(lure.hideGate!==undefined&&lure.hideGate!==true)return 'lure hideGate is true';
  if(lure.replace!==undefined){
    const {after,max,...rest}=lure.replace??{};
    if(Object.keys(rest).length||!within(after,1,120)||!Number.isInteger(max)||!within(max,1,24))return 'lure replace needs after 1 to 120 seconds and max 1 to 24';
  }
  return null;
}
export const lureSpec=run=>run?.definitionSnapshot?.nodes?.[run.node]?.lure??null;
const flying=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.missionDeparted;
const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// A point abeam of the pilot as seen from the prize, swung round until it is clear of the planet, the gate and the port. Abeam, because
// ships that kept arriving beyond the pilot drew the fight ever further from the prize.
function replacementPoint(world,pilot,prize,side){
  const away=Math.atan2(pilot.x-prize.x,pilot.z-prize.z);
  for(const turn of [1.4,-1.4,.9,-.9,.4,-.4,0,1.9,-1.9].map(value=>value*side)){
    const point=[pilot.x+Math.sin(away+turn)*REPLACE_DISTANCE,pilot.y,pilot.z+Math.cos(away+turn)*REPLACE_DISTANCE].map(Math.round);
    if(encounterPositionClear(world,point,300))return point;
  }
  return null;
}
function replaceLost(run,state,spec,world,pilots,prize){
  for(const group of spec.groups){
    const record=run.groups[group];
    if(!record||record.skipped)continue;
    for(const id of record.ids){
      if(state.lost.includes(id))continue;
      const ship=world.traffic.find(item=>item.id===id);
      if(ship&&flying(ship))continue;
      if(state.lost.length>=spec.replace.max)return;
      const near=pilots[0],point=near&&prize&&replacementPoint(world,near,prize,state.lost.length%2?1:-1);
      if(!point)return;// nobody is out there to be hunted: the next one waits
      state.lost.push(id);
      const {count,...hunter}=record.config.ships[0];
      (run.waves??=[]).push({group,node:run.node,due:run.elapsed+spec.replace.after,timed:true,next:record.ids.length,specs:[{...hunter,count:1}],position:point});
    }
  }
}
/** One tick. Must run before the ships move: it decides whether each hunter goes for the pilots or for the prize. */
export function stepLure(region,run,members,dt){
  const spec=lureSpec(run);
  if(!spec||run.stage!=='active'){if(run.lure)delete run.lure;return;}
  if(run.lure?.node!==run.node)run.lure={node:run.node,ships:{},still:{},lost:[]};
  const state=run.lure,systemId=run.groups[spec.groups[0]]?.systemId,world=region.get(systemId);
  if(!world)return;
  const {range,patience,still}={...LURE_DEFAULTS,...spec};
  const hits=pilotHits(world),hunters=spec.groups.flatMap(group=>findMissionEntities(region,run,group)).filter(flying);
  const pilots=members.filter(pilot=>pilotSystemId(region,pilot)===systemId&&!pilot.docked&&!pilot.jump&&!pilot.trainingRecoverySeconds&&eligiblePilot(world,pilot));
  const shooting=new Set(hunters.flatMap(ship=>hits.get(ship.id)??[]));
  const idle={};
  for(const pilot of pilots)idle[pilot.id]=(pilot.speed??0)>=MOVING||shooting.has(pilot)?0:Math.min(600,(state.still[pilot.id]??0)+dt);
  state.still=idle;
  const drawing=pilots.filter(pilot=>idle[pilot.id]<still),rows={};
  for(const ship of hunters){
    const seen=drawing.some(pilot=>apart(pilot,ship)<=range),away=seen?0:Math.min(600,(state.ships[ship.id]?.away??0)+dt);
    rows[ship.id]={away,...(away>=patience&&{turned:true}),...(spec.hideGate&&world.gate&&planetBlocks(world,ship,world.gate)&&{hidden:true})};
    ship.keepsWay=true;// a wing that touches on its way to the prize must not stop itself (flight-collisions.mjs)
    if(rows[ship.id].turned)ship.missionAttackGroup=spec.prize;
    else{delete ship.missionAttackGroup;ship.missionEngaged=true;ship.missionAwake=true;}
  }
  state.ships=rows;
  if(spec.replace)replaceLost(run,state,spec,world,pilots,findMissionEntities(region,run,spec.prize).find(flying));
}
/** How the hunt stands: `{hunting, turned}` ships, or null when the step has no lure. */
export function lureStatus(run){
  if(!lureSpec(run)||run.lure?.node!==run.node)return null;
  const rows=Object.values(run.lure.ships),turned=rows.filter(row=>row.turned).length;
  return {hunting:rows.length-turned,turned};
}
/** True for a hunter that has given up on the pilots: the one to go back for. */
export const turnedAway=(run,ship)=>!!run.lure?.ships?.[ship.id]?.turned;
export const lured=run=>lureStatus(run)?.turned===0;
/** True while the hunt is on and a planet hides the gate from every ship of it. */
export const gateHidden=run=>lured(run)&&lureStatus(run).hunting>0&&Object.values(run.lure.ships).every(row=>row.hidden);
/** True once the hunt is over: every hunter is destroyed or disabled, and the step makes up no more of them. */
export function lureSpent(run){
  const spec=lureSpec(run);
  if(!spec||run.lure?.node!==run.node||spec.replace&&run.lure.lost.length<spec.replace.max)return false;
  return spec.groups.every(group=>{
    const record=run.groups[group],rows=Object.values(record?.outcomes??{});
    return record?.ids.length>0&&!record.pendingLaunch?.length&&!run.waves?.some(wave=>wave.group===group&&wave.node===run.node)&&
      rows.length===record.ids.length&&rows.every(ship=>ship.destroyed||ship.disabled||ship.hull<=0);
  });
}
/** The checklist line. It states the rule and whether it is being kept. */
export function lureLine(run){
  const status=lureStatus(run);
  if(!status)return null;
  if(status.turned)return 'Losing them: '+status.turned+' heading for the '+prizeName(run)+'. Get back in sight';
  if(lureSpent(run))return 'Nobody is hunting you now';
  if(status.hunting&&lureSpec(run).hideGate)return gateHidden(run)?'They cannot see the gate. Keep them behind the planet · '+status.hunting+' on you':'Lead them behind the planet · '+status.hunting+' on you';
  return status.hunting?'Stay where they can see you · '+status.hunting+' on you':'Stay where they can see you · more on the way';
}
const prizeName=run=>{const at=run.groups?.[lureSpec(run)?.prize]?.config?.route;return at?.gateDeparture?'gate':'others';};
