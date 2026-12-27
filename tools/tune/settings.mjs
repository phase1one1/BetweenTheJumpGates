// The numbers of a mission that a search may move, found in the definition itself. No mission and no step is known here by name.
//   settingsOf(definition) → {movable:[setting], fixed:[{step, what, why}]}
//   setting: {id, step, kind, tag, value, low, high, whole, unit, group?, path | from+paths, said?}
//     kind   limit (a step's time limit), wait and hold (a clock, or staying put), defence (seconds to hold out), count, toughness, spacing
//            (when a wave comes), spawn (how far off it appears), distance (how far to fly), wardSpeed
//     tag    pace, or difficulty: how hard it is to win. A step in which something can shoot, or a clock can lose it, has only difficulty.
//     low, high   how far a search may go. They follow from the definition alone, so they are fixed before the first flight.
//     also   other steps that use the very same number: a change is a change in all of them
//     said   the words in which the player is told this number. A change would make them wrong, and words are not for a search to change.
//   changesFor(setting, value) → [{path, value}]     patched(definition, changes) → a changed copy
import {exitsOf,isFlown,leavesOf,paceOf} from '../playtest/mechanics.mjs';

/** How far each kind may go, as shares of the present value. A wait may get much shorter because its lines hold it up (`wordsEnd`), and a time
 * limit much longer because the flight itself says what is needed: both have an end of their own. Everything else keeps to half and half again. */
export const RANGES={limit:[.5,2.5],wait:[.25,1.5],hold:[.25,1.5],default:[.5,1.5]};
const MOST={limit:1800,wardSpeed:200,toughness:40}; // the game takes no more (mission-graph.mjs)
const UNITS={limit:'s',wait:'s',hold:'s',defence:'s',spacing:'s',count:'ships',toughness:'times',spawn:'m',distance:'m',wardSpeed:'m/s'};
const FIGHTS=new Set(['destroy','down','disable','board','escort','defend','recover']),NEAR=3000,AFTER_LAST=3;

const at=(row,path)=>path.reduce((value,key)=>value?.[key],row);
const spot=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite)?value:null;
const apart=(a,b)=>Math.hypot(...a.map((value,i)=>value-b[i]));
/** Every effect of a step, with its path and, for those of an event, the event. */
function* effectsOf(node){
  for(const list of ['enter','effects'])for(const [i,effect] of (node[list]??[]).entries())yield {effect,path:[list,i]};
  for(const [i,event] of (node.events??[]).entries())for(const [j,effect] of (event.effects??[]).entries())yield {effect,event,path:['events',i,'effects',j]};
}
const hostile=effect=>effect.type==='spawn'&&(effect.hostile===true||effect.hostileOnRelease===true);
/** The steps from which this one can be reached, itself included. */
function before(definition,id){
  const found=new Set([id]);for(let grew=true;grew;){grew=false;for(const [name,node] of Object.entries(definition.nodes)){if(found.has(name))continue;const {done,failed}=exitsOf(node);if([...done,...failed].some(to=>found.has(to))){found.add(name);grew=true;}}}
  return found;
}
/** Can this step be lost to somebody else, or to a clock? Then every number of it is about how hard it is. */
export function isDangerous(definition,id){
  const node=definition.nodes[id];if(node.timeout||node.standoff||node.lure||node.fallingFire||leavesOf(node.objective).some(item=>FIGHTS.has(item.type)))return true;
  return [...before(definition,id)].some(name=>[...effectsOf(definition.nodes[name])].some(({effect})=>hostile(effect)));
}
/** A step in which somebody has to be kept alive: a pilot who does nothing must not win it. */
export function isWard(node){
  const losing=test=>!test?[]:test.all||test.any?[...test.all??[],...test.any??[]].flatMap(losing):[test];
  return leavesOf(node.objective).some(item=>['escort','defend'].includes(item.type)||item.grid)||losing(node.failWhen).some(test=>test.groupDestroyed||test.groupDown);
}

const elapsed=event=>event?.trigger?.kind==='elapsed';
/** When an event comes, in seconds of its own clock, through the events it follows. Null when something else decides it. */
function comesAt(node,event,seen=new Set()){
  if(!elapsed(event)||seen.has(event.id))return null;seen.add(event.id);if(!event.following)return event.after;
  const first=comesAt(node,node.events.find(row=>row.id===event.following),seen);return first===null?null:first+event.after;
}
/** When the last line that is heard in this step begins, and a moment more. A wait must not end before it. */
export function wordsEnd(node,until=Infinity){
  const held=event=>event.trigger?.kind==='scanHeld'?event.trigger.seconds??0:null,starts=(node.events??[]).filter(event=>event.hail||(event.effects??[]).length).map(event=>comesAt(node,event)??held(event)).filter(time=>time!==null&&time<until);
  return starts.length?Math.max(...starts)+AFTER_LAST:0;
}
const eventsIn=test=>!test||typeof test!=='object'?[]:[...test.eventFired?[test.eventFired]:[],...[...test.all??[],...test.any??[]].flatMap(eventsIn)];

const ONES=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'],TENS=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const inWords=n=>n<20?ONES[n]:n<100?TENS[Math.floor(n/10)]+(n%10?'-'+ONES[n%10]:''):null;
/** The sentence that tells the player this number, or undefined. */
export function toldIn(node,value,unit){
  const amounts=unit==='s'?[[value,'seconds?|s'],...(value%60?[]:[[value/60,'minutes?|min']])]:unit==='m'?[[value,'m|metres'],[value/1000,'km|kilometres']]:unit==='ships'?[[value,'(?:\\w+ )?(?:ships?|warships?|fighters?|raiders?|hunters?|scouts?|contacts?)']]:[];
  const texts=[node.title,node.instruction,node.text,node.alert,node.clockLabel,node.timeoutImpact,...[...node.hails??[],...node.events??[]].map(row=>row.text??row.hail?.text)].filter(Boolean);
  for(const [amount,name] of amounts){
    if(!Number.isInteger(amount))continue;const forms=[amount.toLocaleString('en-US'),String(amount),inWords(amount)].filter(Boolean);
    const found=new RegExp(`(?<![\\w.,])(?:${forms.join('|')})[  -]?(?:${name})\\b`,'i');for(const text of texts)if(found.test(text))return text.split(/(?<=[.!?”])\s/).find(row=>found.test(row))??text;
  }
}

/** How often each place (a list of three numbers) is used: by one ship, or by several things that would all move with it. */
function placesOf(value,uses=new Map()){
  if(spot(value))uses.set(value,(uses.get(value)??0)+1);else if(value&&typeof value==='object')for(const child of Object.values(value))placesOf(child,uses);return uses;
}

export function settingsOf(definition){
  const movable=[],fixed=[],spawns=new Map(),known=new Map(),places=placesOf(definition); // known: the object a number stands in → its settings by key
  for(const [step,node] of Object.entries(definition.nodes))for(const {effect} of effectsOf(node))if(effect.type==='spawn'&&spot(effect.position)&&!spawns.has(effect.group))spawns.set(effect.group,{...effect,step});
  const add=(step,kind,where,value,{floor=0,group,what,...more}={})=>{
    const node=definition.nodes[step],unit=UNITS[kind],whole=Number.isInteger(value),[least,most]=RANGES[kind]??RANGES.default,name=what??kind;
    if(!(value>0)){fixed.push({step,what:name,why:'it is 0, and there is nothing to take a share of'});return;}
    const tidy=(x,up)=>whole?(up?Math.ceil(x-1e-9):Math.floor(x+1e-9)):Math.round(x*100)/100,low=Math.min(value,Math.max(tidy(value*least,true),Math.ceil(floor),whole?1:.01)),high=Math.max(value,Math.min(tidy(value*most,false),MOST[kind]??Infinity));
    if(low===value&&high===value){fixed.push({step,what:name,why:`at ${value} there is no room within the limits`});return;}
    const tag=['wait','hold','distance'].includes(kind)&&!isDangerous(definition,step)?'pace':'difficulty',said=toldIn(node,value,unit);
    // Two waves made from one list of ships share its numbers.
    const place=where.path??where.paths[0],holder=at(definition,place.slice(0,-1)),mine=known.get(holder)??known.set(holder,new Map()).get(holder),twin=mine.get(place.at(-1));
    if(twin){(twin.also??=[]).push(step);return;}
    const id=[step,kind,...(group?[group]:[]),...(more.path?.some(Number.isInteger)?[more.path.filter(Number.isInteger).join('.')]:[])].join('/'),same=movable.filter(row=>row.id.split('#')[0]===id).length;
    movable.push({id:id+(same?'#'+(same+1):''),step,kind,tag,value,low,high,whole,unit,...(group&&{group}),...where,...(said&&{said})});mine.set(place.at(-1),movable.at(-1));
  };
  for(const [step,node] of Object.entries(definition.nodes)){
    if(!isFlown(node))continue;const base=['nodes',step],leaves=[];
    (function visit(item,path){if(!item)return;if(item.objectives)item.objectives.forEach((child,i)=>visit(child,[...path,'objectives',i]));else leaves.push([item,path]);})(node.objective,[...base,'objective']);
    if(node.timeout)add(step,'limit',{path:[...base,'timeout']},node.timeout);
    for(const [item,path] of leaves){
      const more=leaves.length>1?{path}:{};
      if(item.type==='wait'&&item.seconds>1)add(step,paceOf({...node,objective:item})==='hold'?'hold':'wait',{path:[...path,'seconds']},item.seconds,{floor:wordsEnd(node,item.seconds),...more});
      if(item.type==='scan'){if(item.duration>0)add(step,'hold',{path:[...path,'duration']},item.duration,{floor:wordsEnd(node,item.duration),...more});else fixed.push({step,what:'hold',why:'how long the scan takes is not in the definition: the game’s own value'});}
      if(item.type==='defend'&&item.seconds>0)add(step,'defence',{path:[...path,'seconds']},item.seconds,{floor:wordsEnd(node,item.seconds),...more});
      // A wait that ends with an event is as long as that event takes to come. It can't come before what is said ahead of it.
      if(item.type==='wait'&&item.until)for(const id of eventsIn(item.until)){
        const i=(node.events??[]).findIndex(event=>event.id===id),event=node.events?.[i],when=event&&comesAt(node,event);
        if(!event||when===null){fixed.push({step,what:`the end of the wait (${id})`,why:'something that happens decides it, not a clock'});continue;}
        const lead=when-event.after;add(step,'wait',{path:[...base,'events',i,'after']},event.after,{floor:Math.max(0,wordsEnd(node,when)-lead),path:[i]});
      }
      if(item.type==='travel'&&spot(item.position)){
        // Measured from the place of the step before, if there is just one. A place where other things stand can't be moved alone.
        const from=[...new Set(Object.values(definition.nodes).filter(other=>exitsOf(other).done.includes(step)).flatMap(other=>leavesOf(other.objective)).map(row=>row.systemId===item.systemId?JSON.stringify(row.position??null):'null'))],anchor=from.length===1?JSON.parse(from[0]):null;
        const stands=[...Object.values(definition.nodes)].some(other=>[...effectsOf(other)].some(({effect})=>spot(effect.position)&&effect.systemId===item.systemId&&apart(effect.position,item.position)<NEAR)||leavesOf(other.objective).some(row=>row!==item&&spot(row.position)&&row.systemId===item.systemId&&apart(row.position,item.position)<NEAR));
        if(stands||places.get(item.position)>1)fixed.push({step,what:'distance',why:'other things stand at that place, and they would stay behind'});
        else if(!spot(anchor)||apart(anchor,item.position)<1)fixed.push({step,what:'distance',why:'the definition doesn’t say where the way begins'});
        else add(step,'distance',{from:anchor,to:item.position,paths:[0,1,2].map(axis=>[...path,'position',axis])},Math.round(apart(anchor,item.position)));
      }
    }
    for(const {effect,event,path} of effectsOf(node)){
      const here=[...base,...path];
      if(effect.type==='spawn'&&hostile(effect)){
        const group=effect.group;
        for(const [i,ship] of (effect.ships??[]).entries()){
          if((ship.count??1)>1)add(step,'count',{path:[...here,'ships',i,'count']},ship.count,{group,path:[i]});else fixed.push({step,what:`count of ${group}`,why:'there is one, and there are never none'});
          if(ship.toughness>0)add(step,'toughness',{path:[...here,'ships',i,'toughness']},ship.toughness,{group,path:[i]});else fixed.push({step,what:`toughness of ${group}`,why:`it comes from the hull (${ship.hullId}), not from the mission`});
        }
        const goal=spot(spawns.get(effect.attackGroup)?.position)??spot(leavesOf(node.objective).map(item=>item.position??item.destination).find(spot));
        if(places.get(effect.position)>1)fixed.push({step,what:`spawn distance of ${group}`,why:'something else uses the same place'});
        else if(spot(effect.position)&&goal&&apart(goal,effect.position)>1)add(step,'spawn',{from:goal,to:effect.position,paths:[0,1,2].map(axis=>[...here,'position',axis])},Math.round(apart(goal,effect.position)),{group});
        else fixed.push({step,what:`spawn distance of ${group}`,why:'the definition doesn’t say what it is measured from'});
      }
      if(effect.type==='spawn'&&effect.hostile===false&&effect.route?.speed>0)add(step,'wardSpeed',{path:[...here,'route','speed']},effect.route.speed,{group:effect.group});
      // When a wave comes: a spawn or a release of enemies on a clock.
      if(event&&elapsed(event)&&event.after>0&&(hostile(effect)||effect.type==='release'&&(effect.groups??[]).some(group=>spawns.has(group)&&hostile(spawns.get(group))))&&!movable.some(row=>row.path?.join()===[...base,'events',path[1],'after'].join()))
        add(step,'spacing',{path:[...base,'events',path[1],'after']},event.after,{group:effect.group??effect.groups[0],path:[path[1]]});
    }
  }
  return {movable,fixed};
}
/** Does this setting have a part in that step? Its own numbers, and those of the ships it is about. */
export const touches=(setting,definition,step)=>setting.step===step||!!setting.also?.includes(step)||!!setting.group&&JSON.stringify([definition.nodes[step]?.objective,definition.nodes[step]?.failWhen,definition.nodes[step]?.events]).includes(JSON.stringify(setting.group));

/** What to change in the definition for a setting to have this value. A place moves on its line from where the distance is measured. */
export function changesFor(setting,value){
  if(setting.path)return [{path:setting.path,value}];
  const share=value/apart(setting.from,setting.to);return setting.paths.map((path,axis)=>({path,value:Math.round(setting.from[axis]+(setting.to[axis]-setting.from[axis])*share)}));
}
/** A copy with these numbers changed, in every place that shares them (a clone keeps what is shared). Refuses a path that holds no number, so a patch can never touch a word. */
export function patched(definition,changes){
  const copy=structuredClone(definition);
  for(const {path,value} of changes){const parent=at(copy,path.slice(0,-1)),key=path.at(-1);if(!parent||!Number.isFinite(parent[key])||!Number.isFinite(value))throw Error(`${path.join('.')} is not a number of ${definition.id}`);parent[key]=value;}
  return copy;
}
/** Two lists of changes as one: the later value of a path wins. */
export const together=(...lists)=>[...new Map(lists.flat().map(row=>[row.path.join('\0'),row])).values()];
