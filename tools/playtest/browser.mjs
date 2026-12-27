// The page the real client runs in: a clock the harness turns, the globals main.js needs, and stand-ins for
// the three things that are not logic: the 3D scene, the sound and the network link.
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {Document,Element,Event,EventTarget,createElement} from './dom.mjs';
import {loadStyles} from './styles.mjs';
import {screenProjection} from '../../apps/client/target-view.mjs';
import {leadWeapon,projectileAim} from '../../apps/client/lead-weapon.mjs';
import {displayLoadout} from '../../apps/client/display-loadout.mjs';
import {AIM_ASSIST} from '../../apps/client/aim-assist.mjs';
import {radarContact,radarRange} from '../../apps/client/cockpit-radar.mjs';
import {fixedSightFrame} from '../../packages/sim/fixed-weapon-sight.mjs';

export const VIEW={width:1280,height:720,fov:.92};
const realImmediate=setImmediate;
/** Lets waiting promises run. The clock does not move. */
export const settle=()=>new Promise(done=>realImmediate(done));

// One clock for Date, performance and every timer, in milliseconds. It moves only in clock.advance().
export const clock={now:Date.UTC(2026,11,24),start:Date.UTC(2026,11,24),timers:new Map(),serial:0,errors:[],
  advance(ms){
    const until=this.now+ms;
    for(;;){
      let next;
      for(const row of this.timers.values())if(row.at<=until&&(!next||row.at<next.at))next=row;
      if(!next)break;
      this.now=Math.max(this.now,next.at);
      if(next.every)next.at+=next.every;else this.timers.delete(next.id);
      try{next.run(...next.args);}catch(error){this.errors.push(error);}
    }
    this.now=until;
  },
  add(run,ms,args,every){const id=++this.serial;this.timers.set(id,{id,run,args,at:this.now+Math.max(1,+ms||0),every:every?Math.max(1,+ms||0):0});return id;},
};
function installClock(){
  Date.now=()=>Math.round(clock.now);
  performance.now=()=>clock.now-clock.start;
  globalThis.setTimeout=(run,ms,...args)=>clock.add(run,ms,args);
  globalThis.setInterval=(run,ms,...args)=>clock.add(run,ms,args,true);
  globalThis.clearTimeout=globalThis.clearInterval=id=>{clock.timers.delete(id);};
  globalThis.requestAnimationFrame=run=>clock.add(()=>run(performance.now()),16,[]);
  globalThis.cancelAnimationFrame=globalThis.clearTimeout;
}

/** Where a place in space appears on the screen of a ship. The camera of the game banks with the ship (scene.js), so the picture does too:
 * without that, a pilot who has rolled steers the wrong way. A place behind keeps its true direction, as in target-view.mjs of the game. */
export function projectFrom(own,entity){
  if(![entity.x,entity.y,entity.z,own?.x,own?.y,own?.z].every(Number.isFinite))return null;
  const dx=entity.x-own.x,dy=entity.y-own.y,dz=entity.z-own.z,yaw=own.yaw??0,pitch=own.pitch??0,bank=own.roll??0,flat=dx*Math.sin(yaw)+dz*Math.cos(yaw),focal=VIEW.height/2/Math.tan(VIEW.fov/2);
  const right=dx*Math.cos(yaw)-dz*Math.sin(yaw),up=dy*Math.cos(pitch)-flat*Math.sin(pitch),ahead=flat*Math.cos(pitch)+dy*Math.sin(pitch);
  const point={x:right*Math.cos(bank)-up*Math.sin(bank),y:right*Math.sin(bank)+up*Math.cos(bank),z:ahead};
  if(ahead>1e-3)return {x:VIEW.width/2+focal*point.x/ahead,y:VIEW.height/2-focal*point.y/ahead,behind:false};
  return screenProjection(point,{0:focal*2/VIEW.width,5:focal*2/VIEW.height},VIEW.width,VIEW.height,4);
}

// The scene stand-in: it draws nothing, but it projects marks through the pilot's nose, so the client's own cue code places them.
export function createFlightScene(canvas,onFrame,radar,diag,battle){
  let state,own,last=0;
  const project=entity=>{
    if(!own||!Number.isFinite(entity?.x))return null;
    return projectFrom(own,entity);
  };
  // What the client's own aim assist steers toward, as scene.js hands it over: the lead of a gun, or the hull under a beam.
  let aims=[];
  // The lead marker, from the same helpers scene.js draws it with. A beam needs none: the player aims at the ship.
  const lead=()=>{
    const {selected,velocity}=radar?.()??{},fit=displayLoadout(own.loadoutId);
    // While a gun winds up the marker is that gun's, as in scene.js.
    const winding=fit?.weaponGroups.secondary.find(row=>row.chargeSeconds&&(row.mountId===fit.secondary?.mountId?own:own.weaponControls?.[row.mountId])?.chargeProgress>0),weapon=selected&&leadWeapon(fit,own,winding);
    const aim=weapon&&projectileAim(fit,own,weapon,selected.entity,velocity),beam=selected&&!selected.entity.oreRock&&fit?.weaponGroups.primary.find(row=>row.primitive==='beam');
    aims=[aim&&{...aim,group:selected.group,markerZone:Math.atan(AIM_ASSIST.markerPx*Math.tan(VIEW.fov/2)/(VIEW.height/2))},
      beam&&{aim:selected.entity,group:selected.group,radius:selected.entity.radius??12,weapon:beam,from:fixedSightFrame(fit,own,beam),pilot:own}].filter(Boolean);
    return aim?project(aim.aim):null;
  };
  const scene={
    update(next,id){state=next;own=next.pilots?.find(row=>row.id===id);},
    projectContact:project,
    pickContact(x,y,contacts){
      let best,near=60;
      for(const row of contacts){const at=project(row.entity);if(!at||at.behind)continue;const off=Math.hypot(at.x-x,at.y-y);if(off<near){near=off;best=row;}}
      return best;
    },
    // The floating pieces of a broken asteroid, as mining-view.js lists them; without them the client cannot mark one.
    mineralContacts:()=>(state?.mining?.chunks??[]).map(piece=>({key:'chunks:'+piece.id,group:'chunks',entity:{...piece,name:piece.oreName+' chunk'},label:'Mineral chunk'})),aimAssistAims:()=>aims,targetViewActive:()=>false,toggleTargetView:()=>'no-target',startBlindExit:()=>false,
    beatFocusReady:()=>false,beatFocusScreen:()=>null,
    /** One drawn frame: places the marks. */
    frame(){
      const now=performance.now();battle?.((now-last)/1000);last=now;
      // The radar is a picture. These are the blips scene.js would draw on it, placed by the client's own radarContact; its reach is the square of the scale.
      const scope=document.getElementById('chaseRadar');
      if(scope&&own)scope.drawn=(radar?.()?.contacts??[]).filter(row=>!row.entity.oreRock).flatMap(({entity,hostile,friend})=>{const at=radarContact(own,entity);return at&&!at.far?[{type:entity.disabled?'disabled':hostile?'hostile':friend?'friend':'ship',ahead:at.ahead,range:radarRange*(at.x**2+at.y**2+at.z**2)}]:[];});
      if(own&&!own.jump&&!own.docked&&!own.trainingRecoverySeconds)onFrame(project,VIEW.width,VIEW.height,{x:VIEW.width/2,y:VIEW.height/2,behind:false},lead(),20,false,null,false,false,null);
    },
  };
  page.scene=new Proxy(scene,{get:(row,key)=>key in row?row[key]:key==='then'?undefined:()=>undefined});
  return page.scene;
}
const silent=()=>new Proxy({},{get:(_,key)=>key==='then'?undefined:()=>undefined});
/** What the harness shares with the stand-ins. `connect(options)` and `join(room)`, for a private flight, are set by the seat. */
export const page={connect:null,join:null,scene:null};
globalThis.b5Playtest={page,createFlightScene,silent};

const root=new URL('../../',import.meta.url).href,client=root+'apps/client/';
const stand={
  [client+'scene.js']:'export const createFlightScene=(...args)=>b5Playtest.createFlightScene(...args);',
  [client+'home-menu.js']:'export const createHomeMenu=()=>b5Playtest.silent();',
  [client+'flight-audio.js']:'export const createFlightAudio=()=>b5Playtest.silent();',
};
function installLoader(){
  registerHooks({
    resolve(url,context,next){
      if(url==='@colyseus/sdk')return {url:'playtest:link',shortCircuit:true};
      if(/^\.{1,2}\/.*\.(css|jpe?g|png|webp|svg|mp3|ogg|wav|glb)(\?.*)?$/.test(url))return {url:'playtest:asset/'+url,shortCircuit:true};
      return next(url,context);
    },
    load(url,context,next){
      const plain=source=>({format:'module',source,shortCircuit:true});
      if(url==='playtest:link')return plain('export class Client{joinOrCreate(name,options){return b5Playtest.page.connect(options);}async joinById(room){return b5Playtest.page.join(room);}}');
      if(url.startsWith('playtest:asset/'))return plain('export default '+JSON.stringify(url.slice(15)));
      if(stand[url])return plain(stand[url]);
      if(url.startsWith(client)&&url.endsWith('.json'))return plain('export default '+readFileSync(new URL(url),'utf8'));
      const module=next(url,context);
      // `prove` runs this harness on revisions from before the room was exported.
      if(url===root+'apps/server/main.mjs'&&!String(module.source).includes('export function createFlightRoom'))module.source=String(module.source)+'\nexport {createFlightRoom};';
      if(url.startsWith(client)&&String(module.source).includes('import.meta.'))module.source=String(module.source).replaceAll('import.meta.glob','(()=>({}))').replaceAll('import.meta.env','({BASE_URL:"/",PROD:true})');
      return module;
    },
  });
}

let installed=false;
/** Sets the page up once per process. A process holds one client. */
export function openPage(){
  if(installed)throw Error('one client per process');
  installed=true;
  installClock();installLoader();loadStyles();
  const window=new EventTarget(),store=new Map();
  const document=new Document(readFileSync(new URL('../../apps/client/index.html',import.meta.url),'utf8'),window);
  class MutationObserver{
    constructor(run){this.run=run;}
    observe(root,options={}){document.observers.push(this.row={root,filter:options.attributeFilter,queue:record=>{if(!this.waiting)queueMicrotask(()=>{const rows=this.waiting;this.waiting=null;this.run(rows,this);});(this.waiting??=[]).push(record);}});}
    disconnect(){document.observers=document.observers.filter(row=>row!==this.row);}
  }
  const quiet=class{observe(){}unobserve(){}disconnect(){}};
  const media=()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){}});
  const values={window:globalThis,self:globalThis,document,Element,HTMLElement:Element,HTMLButtonElement:class{static [Symbol.hasInstance](node){return node?.localName==='button';}},
    HTMLInputElement:class{static [Symbol.hasInstance](node){return node?.localName==='input';}},Event,CustomEvent:Event,MutationObserver,ResizeObserver:quiet,IntersectionObserver:quiet,
    Option:function(text,value){const option=createElement('option');option.append(text??'');if(value!==undefined)option.setAttribute('value',value);return option;},
    Image:function(){return createElement('img');},CSS:{escape:text=>String(text),supports:()=>false},
    localStorage:{getItem:key=>store.get(key)??null,setItem:(key,value)=>{store.set(key,String(value));},removeItem:key=>{store.delete(key);}},
    location:{origin:'http://localhost',hostname:'localhost',hash:'',href:'http://localhost/',search:'',pathname:'/'},history:{replaceState(){},pushState(){}},
    navigator:{userActivation:{isActive:false},getGamepads:()=>[],maxTouchPoints:0,language:'en-US',userAgent:'playtest'},
    matchMedia:media,getComputedStyle:()=>({fontSize:'16px',getPropertyValue:()=>''}),innerWidth:VIEW.width,innerHeight:VIEW.height,devicePixelRatio:1,
    fetch:async()=>({ok:false,status:404,json:async()=>({})})};
  values.sessionStorage={getItem:()=>null,setItem(){},removeItem(){}};
  for(const name of ['addEventListener','removeEventListener','dispatchEvent'])values[name]=window[name].bind(window);
  for(const [name,value] of Object.entries(values))Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});
  // server-menu.js leaves the title page like this before it loads the game.
  document.getElementById('serverMenu').hidden=true;document.body.classList.remove('title-screen');document.getElementById('brief').hidden=false;
  return {document,window};
}
