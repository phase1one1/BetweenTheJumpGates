// Whether what the game says and marks agrees with what is there, during a flight, for the rule `agrees` of tools/review. Four things that
// readers of films kept finding by eye:
//   markers  the mission's marker carries the title of the step, though the panel names a ship that is there
//   unseen   somebody speaks as ships do something, and those ships were not in the picture around that moment
//   talkers  a ship that hides with its lights out answers on the radio like any passing ship
//   rushed   a hold at a place counts its seconds while the pilot flies past
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {everyShip} from '../../packages/sim/flight-traffic.mjs';
import {leavesOf} from './mechanics.mjs';
import {pixels,radiusOf} from './world-watch.mjs';
import limits from '../review/limits.json' with {type:'json'};

const ACTS=new Set(['maneuver','reroute','release','cripple','scriptedStrike','scriptedCollision','spawn']),MOST=40;
const round=value=>Math.round(value*10)/10,far=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const groupsOf=effect=>effect.groups??(effect.group?[effect.group]:[]);
const acted=effects=>(effects??[]).filter(effect=>ACTS.has(effect.type)).flatMap(groupsOf);
/** Every line that is spoken as ships do something: by its own effects, or because it ends the step and the next one begins with them. */
export const linesOnShips=definition=>Object.entries(definition.nodes).flatMap(([step,node])=>(node.events??[]).filter(event=>event.hail?.text).map(event=>({step,key:step+':'+event.id,by:event.hail.speaker,text:event.hail.text,ends:node.objective?.until?.eventFired===event.id&&node.onSuccess,
  groups:[...acted(event.effects),...(node.objective?.until?.eventFired===event.id?acted(definition.nodes[node.onSuccess]?.enter):[])]}))).filter(row=>row.groups.length);
/** The panel names this ship: in full, or by the end of its name (“the Kha’Mak” for the “Narn transport Kha’Mak”). */
export const names=(text,ship)=>(ship.name??'').split(' ').map((_,i,words)=>words.slice(i).join(' ')).some(part=>part.length>=5&&/^\p{Lu}/u.test(part)&&text.includes(part));
/** Ahead of the pilot and large enough to be noticed. */
export function inPicture(me,ship){
  const pitch=me.pitch??0,yaw=me.yaw??0,away=Math.max(1,far(me,ship)),nose=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  return ((ship.x-me.x)*nose[0]+(ship.y-me.y)*nose[1]+(ship.z-me.z)*nose[2])/away>.75&&pixels(radiusOf(ship),away)>=limits.seenPixels;
}
export function createSceneWatch(definition){
  const data={markers:{},unseen:[],talkers:[],rushed:{}},written=JSON.stringify(definition),open=new Map(),done=new Set(),lately=new Map();let held=null,before=0,at=null;
  const lines=linesOnShips(definition);
  /** As createWorldWatch().look. */
  function look({time,screen,truth,step,run}){
    const me=truth.state.pilots.find(row=>row.id===truth.pilotId),world=truth.region.get(truth.state.systemId),node=definition.nodes[step],gone=Math.min(1,time-before);before=time;
    if(!me||!world||!run||!node||screen.view!=='flight'||screen.line('transitNotice')||me.jump){held=null;return;}
    const mine=everyShip(world).filter(ship=>ship.missionRun===run.id&&!ship.destroyed&&ship.hull>0);
    for(const ship of mine)if(inPicture(me,ship))lately.set(ship.id,time);
    // The marker.
    const label=(screen.marks.mission?.label??'').replace(/^Mission · /,''),told=node.instruction??'';
    if(node.title&&label.startsWith(node.title)){
      const ship=mine.find(ship=>names(told,ship)&&!names(node.title,ship));
      if(ship){const row=data.markers[step]??={label:node.title,ship:ship.name,seconds:0};row.seconds=round(row.seconds+gone);}
    }
    // Words about ships.
    // The line that ends a step is spoken as the next one begins, and the world has forgotten its time by then.
    const from=at;at=step;for(const line of lines)if((run.eventTimes?.[line.key]!==undefined||line.ends===step&&line.step===from)&&!done.has(line.key)&&!open.has(line.key))
      open.set(line.key,{step:line.step,at:time,ids:new Set(line.groups.flatMap(group=>findMissionEntities(truth.region,run,group)).map(ship=>ship.id)),by:line.by,text:line.text.slice(0,120)});
    for(const [key,row] of open)if(time-row.at>=limits.lookSeconds){open.delete(key);done.add(key);
      if(row.ids.size&&data.unseen.length<MOST)data.unseen.push({event:key,step:row.step,at:round(row.at),by:row.by,text:row.text,seen:[...row.ids].some(id=>(lately.get(id)??-99)>=row.at-3)});}
    // Who hides and talks all the same.
    const heard=screen.line('flightRadio');if(heard)for(const ship of mine)if(ship.unlit&&ship.name&&heard.includes(ship.name+':')&&data.talkers.length<MOST){
      const text=heard.split(ship.name+':').at(-1).trim().replace(/ ×$/,'').slice(0,120);
      if(text.length>3&&!written.includes(JSON.stringify(text.slice(0,30)).slice(1,-1))&&!data.talkers.some(row=>row.name===ship.name&&row.step===step))data.talkers.push({step,name:ship.name,text});}
    // A hold that runs while the pilot is on the way through.
    const place=leavesOf(node.objective).find(item=>item.type==='wait'&&item.position&&!item.noHold),now=place?run.holdSeconds??0:null;
    if(place&&held?.step===step&&now>held.seconds&&(me.speed??0)>limits.holdSpeed){const row=data.rushed[step]??={seconds:0,speed:0,of:place.seconds};row.told=told;row.seconds=round(row.seconds+now-held.seconds);row.speed=Math.max(row.speed,Math.round(me.speed));}
    held=place?{step,seconds:now}:null;
  }
  return {data,look};
}
