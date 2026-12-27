// Optional radio calls (a ship in trouble, a customs bulletin) are spaced and varied per pilot, across every system. The log lives in
// memory only: a restart or a new seat forgets it, which costs one early or repeated call at worst.
import {civilianIncident} from './civilian-incidents.mjs';
import {seasonIncidentMode} from './encounter-seasons.mjs';
import {callsHeld} from './story-quiet.mjs';
import {simNow} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';

// The least time between one call a pilot hears and the next one offered to them.
export const callGapSeconds=480;
const localRadio=5000,relayRadio=8000;
const logs=new WeakMap();
const clock=world=>simNow(worldRegions.get(world)??world);

export function callDue(world,pilot){
  if(callsHeld(world,pilot))return false;
  const log=logs.get(pilot?.account);
  return !log || Math.abs(clock(world)-log.at)>=callGapSeconds*1000;
}

// A call is described by the same fields before and after it is staged: {theme,smuggling,recovery}.
// A customs bulletin is a job, not a story, so it can come again, though never twice running.
function stories({theme,smuggling,recovery}){
  if(smuggling)return [];
  if(theme)return [theme.id,theme.family].filter(Boolean);
  return [recovery?'stranded-freighter':'freighter-under-attack'];
}
export const callKind=({theme,smuggling,recovery})=>smuggling?'customs':
  theme?civilianIncident(theme)?.mode??seasonIncidentMode(theme)??'attack':recovery?'recovery':'attack';

export function noteCall(world,pilot,call,id){
  const log=logs.get(pilot.account)??{heard:[]};
  if(id!==undefined&&log.id===id)return;
  const told=stories(call);
  // Oldest first. The list is bounded by the number of stories there are.
  logs.set(pilot.account,{id,at:clock(world),kind:callKind(call),heard:[...log.heard.filter(story=>!told.includes(story)),...told]});
}

// Every pilot in earshot has heard this call, whoever it was staged for.
export function noteCallHeard(world,event,ship){
  if(!ship || event.type==='raid')return;
  const reach=event.relay?relayRadio:localRadio;
  for(const pilot of world.pilots.values()){
    if(pilot.docked || pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds ||
      Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)>reach)continue;
    noteCall(world,pilot,{theme:event.theme,smuggling:event.type==='smuggling',recovery:event.mode==='recovery'},event.id);
  }
}

// Keep the drawn call if this pilot has not heard its story and the last call was another kind. Otherwise take one from the
// pool they have not heard, of another kind when there is one. Once all are heard, the one heard longest ago. `others` builds the
// pool, only when it is needed. Without a drawn call the pool decides.
export function freshCall(pilot,call,others,random){
  const {heard,kind}=logs.get(pilot.account)??{heard:[]};
  const age=row=>Math.max(...stories(row).map(story=>heard.indexOf(story)));
  const varied=row=>callKind(row)!==kind;
  if(call&&age(call)<0&&varied(call))return call;
  const pool=others(),unheard=pool.filter(row=>age(row)<0),other=unheard.filter(varied),rows=other.length?other:unheard;
  if(rows.length)return rows[Math.floor(random()*rows.length)];
  return pool.length?pool.reduce((oldest,row)=>age(row)<age(oldest)?row:oldest):call;
}
