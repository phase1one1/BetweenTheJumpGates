// Lights on a port that a mission switches (effect `stationLights`): a row of windows or a single lamp, seen by the crew of that mission only.
//   {type:'stationLights', systemId, portId, row, state:'on'|'off'|'sweep'|'flash', color?, times?, seconds?, uneven?}
//  - on / off: lit in `color` (kept from before when left out), or dark;
//  - sweep: a white flash runs along the row, one window after another, over `seconds`, and each goes black behind it;
//  - flash: `times` bright flashes of `seconds` each, `uneven` for a hand that has stopped counting; then it is as it was before.
// Where the lights are is content (content/systems/station-lights.json): metres from the port's marker, along the system's axes.
// The same file gives an orbital port the work lights it always burns, for everybody (drawn by apps/client/station-floods.js; no mission switches them):
//   floods [{at, mount, reach, color, strength?}]    a lamp at `at` on an arm from `mount`, which lights the plating within `reach` metres
//   markers [{from, to, count, color}]               a line of small lamps that light nothing: the edge of a pier or a deck
//   piers [{from, to, width}]                        a bare footway out from the hull, for the lamps to stand on
// Kept on the run (`run.stationLights`, additive, one entry a light, at most MAX_LIGHTS); it shows until it is changed or the mission ends.
import fixtures from '../../content/systems/station-lights.json' with {type:'json'};
import {stationDesignFor} from './station-designs.mjs';

export const MAX_LIGHTS=12;
export const LIGHT_STATES=Object.freeze(['on','off','sweep','flash']);
export const LIGHT_COLORS=Object.freeze({warm:'#ffd79a',white:'#ffffff',amber:'#ffab2e',green:'#4dff8a',red:'#ff3b30',blue:'#7db8ff'});
export const SWEEP_TAIL=.9;// a window's own flare and fade behind the running flash
const LENGTH={sweep:4,flash:.9};
const between=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
export const lightFixture=(portId,row)=>Object.hasOwn(fixtures,portId)&&Object.hasOwn(fixtures[portId].rows??{},row)?fixtures[portId].rows[row]:null;

export const MAX_FLOODS=8,MAX_MARKERS=60;// a port: the shader looks at every flood for every pixel of the station
/** The lights a port always burns: {piers, floods:[{at,reach,color,strength}], lamps:[{at,mount?,color,size,glow}]}, a lamp for each flood and each marker. */
export function standingLights(portId,data=fixtures){
  const {floods=[],markers=[],piers=[]}=Object.hasOwn(data,portId)?data[portId]:{};
  return {piers,floods:floods.map(({at,reach,color,strength=1})=>({at,reach,color,strength})),
    lamps:[...floods.map(({at,mount,color})=>({at,mount,color,size:2.2,glow:3})),
      ...markers.flatMap(({from,to,count,color})=>Array.from({length:count},(_,i)=>({at:from.map((value,k)=>value+(to[k]-value)*i/(count-1)),color,size:1,glow:2.6})))]};
}

export function stationLightsProblem(effect){
  const {systemId,portId,row,state,color,times,seconds,uneven}=effect;
  if(!lightFixture(portId,row)||fixtures[portId].systemId!==systemId)return 'stationLights knows no row '+row+' on '+portId+' in '+systemId+' (content/systems/station-lights.json)';
  if(!LIGHT_STATES.includes(state)||state==='sweep'&&lightFixture(portId,row).kind!=='windows')return 'stationLights state must be '+LIGHT_STATES.join(', ')+' (a sweep needs a row of windows)';
  if(color!==undefined&&(state!=='on'||!Object.hasOwn(LIGHT_COLORS,color)))return 'stationLights color goes with on: '+Object.keys(LIGHT_COLORS).join(', ');
  if(state==='flash'?!Number.isInteger(times)||!between(times,1,12):times!==undefined)return 'stationLights flash needs times 1 to 12';
  if(uneven!==undefined&&(uneven!==true||state!=='flash'))return 'stationLights uneven must be true, on a flash';
  if(seconds!==undefined&&!(state==='sweep'?between(seconds,1,20):state==='flash'&&between(seconds,.3,3)))return 'stationLights seconds: a sweep 1 to 20, a flash 0.3 to 3';
  return null;
}
export function setStationLights(state,run,effect){
  const key=effect.portId+'/'+effect.row,old=run.stationLights?.find(light=>light.key===key),{state:kind}=effect;
  const light={key,systemId:effect.systemId,node:run.node,lit:kind==='on'||kind==='flash'&&!!old?.lit,color:effect.color??old?.color??'warm',
    ...(['sweep','flash'].includes(kind)&&{play:{kind,at:Math.max(0,state.clock??0),seconds:effect.seconds??LENGTH[kind],...(kind==='flash'&&{times:effect.times,...(effect.uneven&&{uneven:true})}),...(kind==='sweep'&&{from:!!old?.lit})}})};
  run.stationLights=[...(run.stationLights??[]).filter(row=>row!==old),light].slice(-MAX_LIGHTS);
}
const playSeconds=play=>play.kind==='sweep'?play.seconds+SWEEP_TAIL:play.seconds*play.times;
/** The rows one member sees in this system: {key, lit, color, play?:{kind, age, seconds, times?, uneven?, from?}}. */
export function lightRows(run,systemId,clock){
  return (run.stationLights??[]).filter(light=>light.systemId===systemId&&lightFixture(...light.key.split('/'))).map(({key,lit,color,play})=>{
    const age=play?Math.max(0,clock-play.at):Infinity,{at,...shown}=play??{};
    return {key,lit,color,...(play&&age<playSeconds(play)&&{play:{...shown,age:Math.round(age*100)/100}})};
  });
}
/** Content check for station-lights.json. `r` is the validator's report (content-validation.mjs). */
export function checkStationLights(data,refs,r){
  const spot=(value,path)=>{if(!Array.isArray(value)||value.length!==3||!value.every(Number.isFinite))r.error(path,'must be [x, y, z] in metres from the port marker');};
  for(const [portId,port] of Object.entries(r.object(data,'$'))){
    if(portId!=='station'&&!stationDesignFor(portId))r.ref(portId,refs.portIds,portId,'port');
    r.ref(port.systemId,refs.systemIds,portId+'.systemId','system');
    const floods=port.floods??[],markers=port.markers??[],color=(row,path)=>{if(!Object.hasOwn(LIGHT_COLORS,row.color))r.error(path+'.color','must be one of '+Object.keys(LIGHT_COLORS).join(', '));};
    if(!Array.isArray(floods)||floods.length>MAX_FLOODS)r.error(portId+'.floods','must be a list of at most '+MAX_FLOODS);
    else floods.forEach((row,i)=>{const path=portId+'.floods.'+i;spot(row.at,path+'.at');spot(row.mount,path+'.mount');color(row,path);
      if(!between(row.reach,10,200))r.error(path+'.reach','must be 10 to 200');if(row.strength!==undefined&&!between(row.strength,.1,4))r.error(path+'.strength','must be 0.1 to 4');});
    if(!Array.isArray(markers)||markers.reduce((sum,row)=>sum+(Number.isInteger(row.count)?row.count:0),0)>MAX_MARKERS)r.error(portId+'.markers','must be a list of at most '+MAX_MARKERS+' lamps');
    else markers.forEach((row,i)=>{const path=portId+'.markers.'+i;spot(row.from,path+'.from');spot(row.to,path+'.to');color(row,path);if(!Number.isInteger(row.count)||!between(row.count,2,40))r.error(path+'.count','must be 2 to 40');});
    if(!Array.isArray(port.piers??[])||port.piers?.length>4)r.error(portId+'.piers','must be a list of at most 4');
    else (port.piers??[]).forEach((row,i)=>{const path=portId+'.piers.'+i;spot(row.from,path+'.from');spot(row.to,path+'.to');if(!between(row.width,2,20))r.error(path+'.width','must be 2 to 20');});
    for(const [id,row] of Object.entries(r.object(port.rows??{},portId+'.rows'))){
      const path=portId+'.rows.'+id;
      if(row.kind==='lamp'){spot(row.at,path+'.at');spot(row.mount,path+'.mount');}
      else if(row.kind==='windows'){for(const key of ['from','to','out'])spot(row[key],path+'.'+key);if(!Number.isInteger(row.count)||!between(row.count,2,40))r.error(path+'.count','must be 2 to 40');}
      else r.error(path+'.kind','must be windows or lamp');
    }
  }
  return r.problems;
}
