// Stands in for the network link of the real client: hands it what the server sent during a recorded flight, at the same moments, and does
// with the page what the test pilot's hands did. The client itself is the one players get. Only in the build of tools/review/packet.mjs.
import {EngineStore} from '@babylonjs/core/Engines/engineStore.js';
import {readScreen} from '../../playtest/screen.mjs';
import {DEAD_ZONE,FULL_DEFLECTION} from '../../../apps/client/flight-stick.js';

const realTimeout=setTimeout.bind(globalThis),byId=id=>document.getElementById(id),listeners=new Map(),wait=ms=>new Promise(done=>realTimeout(done,ms));
let info,began=null,queue=[],loaded=-1,loading=null,frozen=false,last=null;const missed=[];
// The clock on the wall is the recording's: notices and clocks run out when they did.
const realNow=Date.now.bind(Date);
const now=()=>began===null?0:(performance.now()-began)/1000;
Date.now=()=>info?Math.round(info.clock+now()*1000):realNow();

const key=(type,code,shift)=>(document.activeElement??document.body).dispatchEvent(new KeyboardEvent(type,{bubbles:true,cancelable:true,code,key:code.replace(/^Key|^Digit/,'').toLowerCase(),shiftKey:!!shift}));
function deflection(command){const c=Math.min(1,Math.abs(command));if(c<.004)return 0;const travel=(-.3+Math.sqrt(.09+2.8*c))/1.4;return Math.sign(command)*(DEAD_ZONE+travel*(FULL_DEFLECTION-DEAD_ZONE));}
const mouse=(type,extra)=>new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'mouse',clientX:innerWidth/2,clientY:innerHeight/2,...extra});
const acts={
  down(code){key('keydown',code);},up(code){key('keyup',code);},
  press(code){const plain=code.replace('Shift+','');key('keydown',plain,plain!==code);key('keyup',plain,plain!==code);},
  steer([turn,look]){const marker=byId('stickMarker'),at=name=>(parseFloat(marker?.style.getPropertyValue(name))||0)*FULL_DEFLECTION;
    const dx=(deflection(turn)-at('--sx'))*innerWidth/2,dy=-(deflection(byId('invertPitch')?.checked?-look:look)-at('--sy'))*innerHeight/2;
    if(Math.abs(dx)>=.5||Math.abs(dy)>=.5)byId('space').dispatchEvent(mouse('pointermove',{button:-1,movementX:dx,movementY:dy}));},
  fire(button){byId('space').dispatchEvent(mouse('pointerdown',{button,buttons:1}));},cease(button){byId('space').dispatchEvent(mouse('pointerup',{button}));},
  click([,label],late){const row=readScreen(document).buttons.find(row=>(row.text||row.id)===label);if(row)row.node.click();else if(!late)realTimeout(()=>acts.click([0,label],true),600);else missed.push(label);},
  type([label,value]){const page=readScreen(document),field=[...page.fields,...page.lists].find(row=>row.label===label);if(field){field.node.value=value;field.node.dispatchEvent(new Event(field.options?'change':'input',{bubbles:true}));}},
  room(){for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();},
  looks(){},
};
const tell=(type,message)=>{if(type==='state')last=message;try{listeners.get(type)?.(structuredClone(message));}catch(error){console.error(error);}};
async function load(until){
  while(loaded+1<info.chunks&&(loaded+1)*info.chunkSeconds<=until){const next=loaded+1;queue.push(...await(await fetch(`/recording/${next}.json`)).json());loaded=next;}
}
document.hasFocus=()=>true;
const takeControls=()=>{if(!document.querySelector('dialog:modal'))byId('space').focus({preventScroll:true});if(!byId('flightPaused').hidden)acts.press('KeyL');};
async function run(){
  await load(20);began=performance.now();
  for(;;){
    // A player at the controls has the page in front of him and the pointer in the view.
    if(last&&!byId('flightPaused')?.hidden)takeControls();
    if(!frozen){
      const at=now();
      if(at+15>(loaded+1)*info.chunkSeconds&&!loading)loading=load(at+20).finally(()=>{loading=null;});
      // Late already: the client gets the newest picture of the world and every other message.
      const due=[];while(queue.length&&queue[0][0]<=at)due.push(queue.shift());
      const newest=due.findLastIndex(row=>row[1]==='state');
      for(const [i,[,type,message]] of due.entries()){
        if(type==='act'){const [act,argument]=message;try{acts[act]?.(argument);}catch(error){console.error(error);}}
        else if(type!=='state'||i===newest||due.length<4)tell(type,message);
      }
    }
    await wait(15);
  }
}
// `display:contents` has no box, so checkVisibility() calls it hidden though everything in it shows. Its children are asked instead.
const boxless=()=>{for(const node of document.querySelectorAll('body *'))if(getComputedStyle(node).display==='contents')node.hides??=()=>getComputedStyle(node).display!=='contents'&&!node.checkVisibility();};
/** For the script that takes the pictures. */
globalThis.b5Play={
  now,missed,get seconds(){return info?.seconds??0;},get done(){return began!==null&&now()>=info.seconds;},
  /** The words on the screen by part of the page. The packet leaves the names of the parts out. */
  words(){boxless();const page=readScreen(document),mark=row=>row?.label;return {view:page.view,parts:[...page.text].filter(([area])=>!/^(gameTitle|atlas|page)$/.test(area)),marks:[...new Set([page.marks.mission,page.marks.target,...page.ships].map(mark).filter(Boolean))]};},
  /** Is anything firing, or any ship within a distance in front of the pilot? */
  busy(metres=6000){
    const me=last?.pilots?.find(row=>row.id===info.link.sessionId);if(!me||me.docked)return false;
    if(last.shots?.some(shot=>Math.hypot(shot.x-me.x,shot.y-me.y,shot.z-me.z)<metres)||last.bodyStrikes?.length||last.fallingFire)return true;
    const nose=[Math.sin(me.yaw)*Math.cos(me.pitch),Math.sin(me.pitch),Math.cos(me.yaw)*Math.cos(me.pitch)];
    return (last.traffic??[]).some(ship=>{const d=[ship.x-me.x,ship.y-me.y,ship.z-me.z],far=Math.hypot(...d);return far<metres&&(d[0]*nose[0]+d[1]*nose[1]+d[2]*nose[2])/far>.7;});
  },
  /** From here on only the world is drawn: no words, marks or windows, and not the pilot's own ship. */
  bare(){
    const style=document.createElement('style');style.textContent='body *{visibility:hidden!important}#space{visibility:visible!important}';document.head.append(style);
    const scene=EngineStore.LastCreatedScene;scene.onBeforeRenderObservable.add(()=>{
      const eye=scene.activeCamera?.globalPosition;if(!eye)return;
      // The ship is what hangs within 150 m of the camera; the views are farther than that from every place.
      for(const mesh of scene.meshes){const ball=mesh.getBoundingInfo?.().boundingSphere;mesh.visibility0??=mesh.isVisible;mesh.isVisible=mesh.visibility0&&!(ball&&ball.radiusWorld<100&&ball.centerWorld.subtract(eye).length()<150);}
    });
  },
  /** Stops the flight and shows one recorded moment with the pilot's ship somewhere else. */
  async pose(state,at){
    frozen=true;const me=state.pilots.find(row=>row.id===info.link.sessionId);Object.assign(me,at,{roll:0,vx:0,vy:0,vz:0,speed:0,docked:false,jump:undefined});
    for(let i=0;i<40;i++){for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();tell('state',{...state,tick:(state.tick??0)+i});await wait(100);}
    return true;
  },
};
export class Client{
  async joinOrCreate(){
    info=await(await fetch('/recording/info.json')).json();
    realTimeout(run,0);
    return {...info.link,send(){},leave:async()=>{},onMessage(type,run){listeners.set(type,run);return ()=>listeners.delete(type);},onDrop(){},onReconnect(){},onLeave(){},onError(){}};
  }
  joinById(){throw Error('no replays in a recording');}
}
