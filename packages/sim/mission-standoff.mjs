// Standing between ships: the node field `standoff:{label,calls,build,stand?,radius?,settle?,ease?,rest?,guard?,hold?,fireJump?,glow?,until?}`.
// One ship at a time (`calls`, in order, over and over) is about to act on another: open fire on it, or read its engines. A meter climbs
// from 0 to 100 in `build` seconds while nobody is in the way. A pilot is in the way within `radius` metres of a marker `stand` metres from
// the calling ship on the straight line to its target, or from the target with `guard:'target'`. While somebody is, the meter stands still.
//   `settle`  a caller gives up after this many seconds with a pilot in the way: the meter drops by `ease`, and after `rest` seconds the next
//             ship calls. Without `settle` the one caller never gives up, and the pilot stays in the way for the whole step.
//   `hold`    `{position,radius,falls}`: the place to be between calls. The first call then comes only after `rest`, and until each call the
//             meter falls by `falls` a second with a pilot at that place and climbs as usual with nobody there. Without it, `rest` is a pause.
//   `fireJump` points the meter jumps when a mission pilot in the system fires, at most once a second. Shots fired before the step, and in its
//             first FIRE_GRACE seconds, cost nothing: the pilot has not read the order yet.
//   `glow`    the calling ship's guns glow, brighter for this many seconds, and sink as it is calmed (standoff-ships.mjs, charge-beam.mjs).
//   `until`   a predicate that ends it early (an event that sends the caller away): the meter stops and the marker goes.
// The effect `{type:'standoff',change}` moves the meter by -100 to 100 points: a friend who lowers their guns, somebody who doesn't.
// The predicate `{standoff:{calmed:n}}` is true once n callers have been calmed, so an event can answer the pilot who did it.
// At 100 the predicate `{standoff:'broken'}` is true, and stays true for the rest of the step. The step decides what that means: nothing
// here fires a shot, so the ships stay under their own orders (held, cease-fire) until the next step.
// Any mission pilot can stand in the way, and wingmen share the one meter. State: `run.standoff`, for the active visit of the step only;
// finite numbers, dropped when the step ends. A run without it works as before.
import {missionPilotKey} from './mission-entities.mjs';
import {announceMissionHail} from './mission-hail-post.mjs';
import {pilotSystemId} from './regional.mjs';
import {apart,liveStandoff,standoffPair,standoffSpec,standoffVisit} from './standoff-ships.mjs';
export const STANDOFF_DEFAULTS=Object.freeze({stand:220,radius:250,ease:14,rest:4});
export const MAX_CALLS=16;
export const FIRE_GRACE=3;
const FULL=100;
const readable=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&value===value.trim();
const within=(value,low,high)=>Number.isFinite(value)&&value>=low&&value<=high;

/** Problem text for a node's `standoff` field, or null. `spawns` maps group names to their spawn effects; `predicate` throws on a bad test. */
export function standoffProblem(spec,spawns,predicate){
  if(!spec||typeof spec!=='object'||Array.isArray(spec))return 'standoff must be an object';
  for(const key of Object.keys(spec))if(!['label','calls','stand','radius','settle','ease','rest','build','guard','until','hold','fireJump','glow'].includes(key))return 'unknown standoff field '+key;
  if(!readable(spec.label,40))return 'standoff needs a label of up to 40 characters';
  if(!within(spec.build,5,600))return 'standoff build must be 5 to 600 seconds';
  for(const [key,low,high] of [['stand',50,1000],['radius',50,1000],['settle',1,60],['ease',0,100],['rest',0,60],['fireJump',1,100],['glow',1,60]])if(spec[key]!==undefined&&!within(spec[key],low,high))return 'standoff '+key+' must be '+low+' to '+high;
  if(spec.hold!==undefined){
    const {position,radius,falls,...other}=spec.hold??{};
    if(Object.keys(other).length||!Array.isArray(position)||position.length!==3||!position.every(value=>within(value,-100000,100000))||!within(radius,50,2500)||!within(falls,0,20)||!spec.rest)return 'standoff hold needs a position, a radius of 50 to 2500, falls of 0 to 20 and a rest';
  }
  if(spec.guard!==undefined&&spec.guard!=='target')return 'standoff guard must be target';
  if(!Array.isArray(spec.calls)||!spec.calls.length||spec.calls.length>MAX_CALLS)return 'standoff needs 1 to '+MAX_CALLS+' calls';
  for(const call of spec.calls){
    if(!call||Object.keys(call).some(key=>!['group','target','hail'].includes(key)))return 'a standoff call has an unsupported field';
    const from=spawns.get(call.group),to=spawns.get(call.target);
    if(!from||!to||call.group===call.target||from.systemId!==to.systemId)return 'a standoff call needs two different groups in one system';
    if(call.hail!==undefined&&(Object.keys(call.hail).some(key=>!['speaker','text'].includes(key))||!readable(call.hail.speaker,80)||!readable(call.hail.text,300)))return 'invalid standoff call hail';
  }
  if(spec.until!==undefined)predicate(spec.until);
  return null;
}
function markerOf(spec,{from,to}){
  const [near,far]=spec.guard==='target'?[to,from]:[from,to],gap=apart(near,far)||1,out=Math.min(spec.stand??STANDOFF_DEFAULTS.stand,gap/2)/gap;
  return [near.x+(far.x-near.x)*out,near.y+(far.y-near.y)*out,near.z+(far.z-near.z)*out];
}
const able=(region,pilot,systemId)=>pilot.hull>0&&!pilot.destroyed&&!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilotSystemId(region,pilot)===systemId&&
  (!region.missionOnline||region.missionOnline.has(missionPilotKey(pilot)));
const inTheWay=(region,spec,pair,pilots)=>{
  const [x,y,z]=markerOf(spec,pair),radius=spec.radius??STANDOFF_DEFAULTS.radius;
  return pilots.some(pilot=>able(region,pilot,pair.systemId)&&apart(pilot,{x,y,z})<=radius);
};
const atPlace=(region,hold,systemId,pilots)=>{const [x,y,z]=hold.position;return pilots.some(pilot=>able(region,pilot,systemId)&&apart(pilot,{x,y,z})<=hold.radius);};
const climb=(state,spec,dt)=>{state.meter=Math.min(FULL,state.meter+dt*FULL/spec.build);};
// A shot of a mission pilot since the last look. A beam that is held down counts once.
function noteFire(region,spec,state,systemId,pilots,dt){
  const mine=new Set(pilots.filter(pilot=>able(region,pilot,systemId)).map(pilot=>pilot.id)),shots=(region.get(systemId)?.shots??[]).filter(shot=>mine.has(shot.ownerId)),newest=shots.reduce((max,shot)=>Math.max(max,shot.id),state.shot??0);
  state.quiet=Math.max(0,(state.quiet??0)-dt);
  if(newest>(state.shot??newest)&&!state.quiet){state.quiet=1;changeStandoffMeter(state,spec.fireJump);}
  state.shot=newest;
}
const changeStandoffMeter=(state,change)=>{if(state.meter<FULL)state.meter=Math.max(0,Math.min(FULL,state.meter+change));};
/** The effect: moves the meter of the step's own standoff. */
export function changeStandoff(run,change){
  if(standoffSpec(run)&&!liveStandoff(run))run.standoff=fresh(run);
  const state=liveStandoff(run);
  if(state&&!state.over)changeStandoffMeter(state,change);
}
function fresh(run){
  const spec=standoffSpec(run);
  return {node:run.node,visit:standoffVisit(run),meter:0,call:-1,held:0,rest:spec.hold?spec.rest:0,said:0,calmed:0,quiet:FIRE_GRACE};
}
// The next call whose two ships are still there, from `index` on, or -1.
function nextCall(region,run,spec,index){
  for(let step=0;step<spec.calls.length;step++){const at=(index+step)%spec.calls.length;if(standoffPair(region,run,spec.calls[at]))return at;}
  return -1;
}
/** One tick. `holds` tests a predicate for this run. */
export function stepStandoff(region,run,pilots,dt,holds){
  const spec=standoffSpec(run);
  if(!spec||run.stage!=='active'){if(run.standoff)delete run.standoff;return;}
  if(!liveStandoff(run))run.standoff=fresh(run);
  const state=run.standoff;
  if(!Number.isFinite(dt)||dt<=0||state.meter>=FULL||state.over)return;
  if(spec.until&&holds(spec.until)){state.over=true;state.call=-1;return;}
  const homeId=run.groups?.[spec.calls[0].group]?.systemId;
  if(spec.fireJump){noteFire(region,spec,state,homeId,pilots,dt);if(state.meter>=FULL)return;}
  if(state.rest>0){
    state.rest=Math.max(0,state.rest-dt);
    if(spec.hold&&state.rest>0){if(atPlace(region,spec.hold,homeId,pilots))changeStandoffMeter(state,-spec.hold.falls*dt);else climb(state,spec,dt);}
    if(state.rest>0)return;
  }
  const wanted=state.call<0?0:state.call,at=nextCall(region,run,spec,wanted);
  if(at<0)return;
  if(at!==state.call||!state.open){
    Object.assign(state,{call:at,held:0,open:true,lit:0});
    // Each line is said once, the first time its ship calls.
    const call=spec.calls[at];
    if(call.hail&&!(state.said&1<<at)){
      state.said|=1<<at;
      const systemId=run.groups[call.group].systemId;
      announceMissionHail(run,run.node+':standoff:'+at,call.hail.speaker,call.hail.text,systemId,pilots.filter(pilot=>able(region,pilot,systemId)));
    }
  }
  if(spec.glow)state.lit=Math.min(spec.glow,(state.lit??0)+dt);
  if(!inTheWay(region,spec,standoffPair(region,run,spec.calls[at]),pilots)){climb(state,spec,dt);return;}
  if(spec.settle===undefined)return;
  state.held=Math.min(spec.settle,state.held+dt);
  if(state.held<spec.settle-1e-9)return;
  Object.assign(state,{meter:Math.max(0,state.meter-(spec.ease??STANDOFF_DEFAULTS.ease)),call:(at+1)%spec.calls.length,held:0,open:false,calmed:(state.calmed??0)+1,rest:spec.rest??STANDOFF_DEFAULTS.rest});
}
export const standoffIs=(run,value)=>value==='broken'?(liveStandoff(run)?.meter??0)>=FULL:(liveStandoff(run)?.calmed??0)>=value.calmed;
export const standoffTest=value=>value==='broken'||!!value&&typeof value==='object'&&Object.keys(value).length===1&&Number.isInteger(value.calmed)&&value.calmed>=1&&value.calmed<=99;
/** What one pilot sees: how much is left before it breaks, the ship that is calling, and the marker to fly to. Null when the step has none or it is over. */
export function standoffView(region,run,pilot){
  const spec=standoffSpec(run),state=liveStandoff(run);
  if(!spec||state?.over)return null;
  const shown={label:spec.label,percent:Math.ceil(FULL-(state?.meter??0)-1e-6),systemId:run.groups?.[spec.calls[0].group]?.systemId};
  const call=state?.open?spec.calls[state.call]:null,pair=call&&standoffPair(region,run,call);
  if(!pair){
    // Between calls without a `hold` the marker stays on the ship that has just been calmed: with none, it would jump to the nearest dock.
    const last=!spec.hold&&state?.calmed?standoffPair(region,run,spec.calls[(Math.max(0,state.call)+spec.calls.length-1)%spec.calls.length]):null,position=spec.hold?.position??(last&&markerOf(spec,last));
    return {...shown,...(position&&{position}),line:spec.hold?'Hold between them. Don’t fire':'Wait for the next call'};
  }
  const position=markerOf(spec,pair),radius=spec.radius??STANDOFF_DEFAULTS.radius,here=pilot&&able(region,pilot,pair.systemId);
  const away=here?apart(pilot,{x:position[0],y:position[1],z:position[2]}):null;
  return {...shown,position,radius,place:spec.guard==='target'?'Between '+pair.from.name+' and '+pair.to.name:'In front of '+pair.from.name,line:spec.guard==='target'?'Stay between '+pair.from.name+' and '+pair.to.name:'Get in front of '+pair.from.name,
    ...(away!==null&&{distance:Math.round(away),placed:away<=radius}),...(spec.settle!==undefined&&{settle:spec.settle,held:state.held})};
}
/**
 * Puts the view on the flight checklist: the meter as the defense grid's bar (mission-objective-view.mjs defenseGridView), the order with its
 * marker, and, for a caller that can be calmed, the readout box of a timed hold at a place (mission-objective-progress.mjs holdRow).
 */
export function standoffRows(run,view,objectiveRows,scanRows){
  const passive=objectiveRows.findIndex(row=>row.objectiveType==='wait'&&!row.position);
  if(passive>=0)objectiveRows.splice(passive,1);// "Stand by" says less than these rows
  const id=run.id+':'+run.node+':standoff';
  objectiveRows.unshift(
    {id,objectiveType:'standoff',line:view.line,text:view.line,status:'active',...(view.position&&{systemId:view.systemId,position:view.position})},
    {id:id+':meter',objectiveType:'standoff',line:view.label,text:view.label,status:'active',progress:view.label+': '+view.percent+'%',showProgressOnHud:true,grid:{label:view.label,percent:view.percent}});
  if(view.settle===undefined||view.distance===undefined)return;
  const base={id:'standoff',kind:'hold',subject:'position',duration:view.settle,radius:view.radius,elapsed:view.held};
  scanRows.push(view.placed?{...base,state:'scanning',mine:true}:{...base,state:'near',distance:view.distance,blocked:'range'});
}
