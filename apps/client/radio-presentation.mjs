import {categoryVolumeGain,currentAutomationSilent,percentGain,volumeStore} from './audio-volume.mjs';
import {allSystemNames,galaxyPorts,systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import epsilonPorts from '../../content/systems/epsilon-ports.json' with {type:'json'};
import regionalPorts from '../../content/systems/regional-ports.json' with {type:'json'};

// Local channel markings. Unknown contacts never borrow the identity of an enemy.
const channels={
  earth:['EarthForce','#8ac8ff',[628,942],'M5 20 16 4 27 20 16 15ZM9 24H23'],
  security:['Babylon 5 Security','#94dbff',[740,987],'M6 6 16 3 26 6V16L16 28 6 16ZM11 15H21M16 10V20'],
  narn:['Narn Regime','#ff997e',[392,294],'M4 6 16 16 28 6 22 22 16 28 10 22ZM16 16V27'],
  centauri:['Centauri Republic','#d5acff',[554,830],'M4 8 11 15 16 5 21 15 28 8 24 22H8ZM10 26H22'],
  minbari:['Minbari Federation','#a6deff',[784,1175],'M16 3 22 15 16 28 10 15ZM4 10 8 20M28 10 24 20'],
  drazi:['Drazi Freehold','#c0eb80',[415,622],'M5 6H27L16 27ZM10 13H22L16 5Z'],
  rangers:['Rangers','#8de2bf',[659,988],'M16 3 19 13 27 16 19 19 16 29 13 19 5 16 13 13Z'],
  outlaw:['Open frequency','#f0ad75',[330,294],'M6 6 26 26M6 26 26 6M4 16H10M22 16H28'],
  civilian:['Civilian channel','#a0e3d6',[587,740],'M4 13 16 6 28 13 16 20ZM4 19 16 26 28 19'],
  control:['Traffic Control','#99dfed',[660,880],'M16 25V16M11 21H21M10 6Q3 13 10 20M22 6Q29 13 22 20M14 12H18V16H14Z'],
  aboard:['In your hold','#9de8dd',[600,800],'M5 9H27V25H5ZM5 15H27M16 9V25'],
  lamp:['Signal lamp','#f2dfa0',[600,800],'M16 6A10 10 0 1 0 16 26 10 10 0 1 0 16 6ZM12 12V20M16 12V20M20 12V20'],
  open:['Open channel','#9de8dd',[600,800],'M4 16H8L11 9 15 23 19 5 23 19 25 16H28'],
};
const svg=(size,body)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'">'+body+'</svg>');
const artwork=new Map();
function channelArt(key,color,path){
  if(artwork.has(key))return artwork.get(key);
  const insignia=svg(32,'<path stroke="'+color+'" stroke-width="2.3" stroke-linejoin="round" fill="none" d="'+path+'"/>');
  artwork.set(key,insignia);return insignia;
}

const locationKey=value=>value?.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ');
const ports=[...epsilonPorts.ports.map(port=>({...port,systemId:epsilonPorts.systemId})),...regionalPorts.ports,...galaxyPorts];
const portNames=new Map(ports.map(port=>[locationKey(port.name),port]));
const systemsByName=new Map(Object.entries(allSystemNames).flatMap(([id,name])=>[[locationKey(id),id],[locationKey(name),id]]));
const primaryStation=new Map(ports.filter(port=>port.kind==='station').map(port=>[port.systemId,port.name]));
const babylonName=/^(?:babylon\s*5|b5)$/i;
const controlPattern=/^(?:(.*?)\s+)?(traffic|flight|dock|departure|arrivals?)\s+control$/i;
const namedControlPattern=/^(.+?)\s+control$/i;
const controllerTiles={earth:[1,2],narn:[3],centauri:[4],minbari:[5],drazi:[6],neutral:[7,8],frontier:[7,8]};

function flightController(speaker,location){
  if(typeof speaker!=='string')return;
  const name=speaker.trim();
  const match=controlPattern.exec(name)??namedControlPattern.exec(name);
  if(!match)return;
  const [,prefix,role]=match;
  const port=portNames.get(locationKey(prefix));
  const namedSystem=(prefix&&babylonName.test(prefix)?'epsilon':undefined)??port?.systemId??systemsByName.get(locationKey(prefix));
  // Bare "Control" needs a known call sign. A traffic/flight/dock call may carry its own authored prefix.
  if(!role&&!namedSystem)return;
  const local=location?.(),system=namedSystem??local?.systemId;
  const heading=role?role[0].toUpperCase()+role.slice(1).toLowerCase()+' Control':'Traffic Control';
  const station=port?.name??(!prefix&&role?.toLowerCase()==='dock'?primaryStation.get(system):undefined);
  const site=station??(system==='epsilon'&&(!prefix||namedSystem)?'Babylon 5':
    (namedSystem?allSystemNames[namedSystem]:prefix??local?.systemName??allSystemNames[system]));
  const variants=controllerTiles[systemProfiles[system]?.culture];
  const tile=system==='epsilon'&&(!station||station==='Babylon 5')?0:
    variants?.[Array.from(system??'').reduce((sum,char)=>sum+char.charCodeAt(0),0)%variants.length];
  return {speaker:[site,heading].filter(Boolean).join(' '),tile};
}

let preference='full',driver;
export const radioPreference=()=>preference;
// "Isa, aboard" is a passenger in the pilot's own hold: nobody calls her over a channel.
const isAboard=hail=>typeof hail.speaker==='string'&&/, aboard$/.test(hail.speaker.trim());
const factionKey=(hail,controller)=>hail.lamp?'lamp':controller?'control':isAboard(hail)?'aboard':Object.hasOwn(channels,hail.faction)?hail.faction:'open';

export function radioIdentity(hail,options=driver){
  const speaker=typeof hail.speaker==='string'?hail.speaker.trim():'';
  const controller=flightController(speaker,options?.location);
  const key=factionKey(hail,controller);
  const [label,color,,path]=channels[key],insignia=channelArt(key,color,path);
  // Traffic controllers are local crew. Only an actual named speaker may use the existing year-gated portrait lookup.
  const named=controller?undefined:options?.portrait?.(speaker);
  const controllerTile=options?.controllers?controller?.tile:undefined;
  const portrait=controllerTile===undefined?(named||insignia):options.controllers;
  const portraitKind=controllerTile!==undefined?'controller':named?'portrait':'badge';
  return {speaker:controller?.speaker??speaker,faction:key,label,color,insignia,portrait,portraitKind,controllerTile};
}

export function configureRadio(options){
  driver=options;
  const {byId,recall,remember}=driver;
  const select=byId('radioChatter');
  const saved=recall('epsilon.radio');
  preference=select.value=['off','reduced'].includes(saved)?saved:'full';
  select.onchange=()=>{preference=select.value;remember('epsilon.radio',preference);};
}

export function radioCue(hail,options=driver){
  const key=factionKey(hail,flightController(hail.speaker,options?.location));
  const urgent=!!hail.urgent||hail.channel==='distress';
  return {kind:'transmission',notes:urgent?[920,690,920]:channels[key][2],urgent};
}

export function playRadioCall(hail){
  if(!driver)return;
  if(driver.byId('mute').checked||document.hidden||currentAutomationSilent())return;
  const volume=volumeStore.get(),gain=percentGain(volume.master)*categoryVolumeGain(volume,'hail');
  if(!gain)return;
  driver.play(radioCue(hail));
}
