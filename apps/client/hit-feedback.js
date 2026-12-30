import {weapons} from '../../packages/sim/flight-content.mjs';
import {classifyHit,incomingTrauma} from './weapon-feel.mjs';

// Crosshair hit and kill markers, and the brief edge and shield-gauge flash when the pilot is hit.
// The markers live inside #reticle so they follow the aim point in the chase view. Presentation only: it reads
// the published impact events and never touches the simulation. Each impact id is shown once.
const tick=(angle,tone)=>`<i style="position:absolute;left:50%;top:50%;width:9px;height:2px;margin:-1px 0 0 -4.5px;background:${tone};box-shadow:0 0 4px ${tone};transform:rotate(${angle}deg) translateX(15px)"></i>`;
const tones={shield:'#7fdaff',armor:'#ffc358',hull:'#ff6441'};

export function createHitFeedback({reticle,gauges,doc=globalThis.document}){
  const seen=new Set();
  let lastTick=-1,primed=false;
  let hitMarker,killMarker,breakMarker,edge,beamPulse;
  function build(){
    if(!doc || !reticle || hitMarker)return;
    hitMarker=doc.createElement('div');hitMarker.className='hit-marker';hitMarker.setAttribute('aria-hidden','true');
    hitMarker.style.cssText='position:absolute;inset:0;opacity:0;pointer-events:none';
    hitMarker.innerHTML=[45,135,225,315].map(a=>tick(a,'currentColor')).join('');
    breakMarker=doc.createElement('div');breakMarker.className='shield-break-marker';breakMarker.setAttribute('aria-hidden','true');
    breakMarker.style.cssText='position:absolute;inset:5px;opacity:0;pointer-events:none;border:2px solid #71f6ff;border-radius:50%;box-shadow:0 0 6px #46dfff';
    killMarker=doc.createElement('div');killMarker.className='kill-marker';killMarker.setAttribute('aria-hidden','true');
    killMarker.style.cssText='position:absolute;inset:0;opacity:0;pointer-events:none';
    killMarker.innerHTML=[45,135,225,315].map(a=>tick(a,'#ffd562').replace('width:9px','width:15px').replace('height:2px','height:3px').replace('translateX(15px)','translateX(22px)')).join('')+
      '<u style="position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border:2px solid #ffe09b;border-radius:50%;box-shadow:0 0 8px #ffc748"></u>';
    reticle.append(hitMarker,breakMarker,killMarker);
    edge=doc.createElement('div');edge.className='hit-edge';edge.setAttribute('aria-hidden','true');
    edge.style.cssText='position:fixed;inset:0;pointer-events:none;opacity:0;z-index:5';
    doc.body.append(edge);
  }
  // The animation each element is playing. Asking the element (getAnimations) would make the browser lay the page out mid-frame.
  const playing=new Map();
  const stop=element=>{playing.get(element)?.cancel();playing.delete(element);};
  const play=(element,frames,duration,easing='ease-out')=>{
    if(!element?.animate)return;
    stop(element);
    const animation=element.animate(frames,{duration,easing});
    playing.set(element,animation);
    return animation;
  };
  function showHit(event,hit,weapon){
    if(event.kind==='kill'){
      play(killMarker,[{opacity:1,transform:'scale(.6)'},{opacity:1,transform:'scale(1.15)',offset:.25},{opacity:0,transform:'scale(1.35)'}],720);
    }else if(event.kind==='hit'){
      if(hit.shieldBreak)play(breakMarker,[{opacity:1,transform:'scale(.75)'},{opacity:.94,transform:'scale(1.2)',offset:.36},{opacity:0,transform:'scale(1.7)'}],450);
      if(!hitMarker)return;
      hitMarker.style.color=tones[event.layer]??'#f4fbff';
      const peak=.55+.45*event.strength;
      if(weapon?.beamSeconds){
        // The server samples sustained contacts every four ticks. Advance
        // through the pulse, rewinding one cycle only while hits continue.
        if(beamPulse?.playState==='running' || beamPulse?.pending){
          if(beamPulse.currentTime>=220)beamPulse.currentTime%=200;
          return;
        }
        beamPulse=play(hitMarker,[{opacity:peak,offset:0},{opacity:peak*.68,offset:.2},{opacity:peak,offset:.4},
          {opacity:peak*.68,offset:.6},{opacity:peak,offset:.8},{opacity:0}],500,'linear');
        return;
      }
      beamPulse=undefined;
      play(hitMarker,[{opacity:peak,transform:'scale(.78)'},{opacity:peak,transform:'scale(1)',offset:.3},{opacity:0,transform:'scale(1.12)'}],event.layer==='shield'?200:260);
    }else if(event.kind==='incoming'){
      const shield=event.layer==='shield';
      const colour=shield?'rgba(90,200,255,':'rgba(255,90,60,';
      const peak=.25+.5*event.strength;
      if(edge){
        edge.style.boxShadow=`inset 0 0 ${shield?110:150}px ${shield?20:34}px ${colour}${peak})`;
        play(edge,[{opacity:1},{opacity:0}],shield?320:480);
      }
      if(gauges)play(gauges,[{filter:shield?'brightness(2.1) saturate(1.5)':'brightness(1.7) hue-rotate(-12deg)'},{filter:'none'}],360);
    }
  }
  return {
    // Returns the classified events from this snapshot so the scene can shake the camera for incoming hits.
    sync(state,localId){
      build();
      const events=[];
      if(!state?.impacts || !localId)return events;
      if(state.tick<lastTick){seen.clear();primed=false;}
      lastTick=state.tick??lastTick;
      for(const hit of state.impacts){
        if(seen.has(hit.id))continue;
        seen.add(hit.id);
        if(!primed)continue;
        const weapon=weapons[hit.weaponId],event=classifyHit(hit,localId,weapon);
        if(event.kind==='none')continue;
        if(event.kind==='incoming')event.trauma=incomingTrauma(weapon,hit.layer);
        events.push(event);showHit(event,hit,weapon);
      }
      primed=true;
      if(seen.size>256)for(const id of [...seen].slice(0,128))seen.delete(id);
      return events;
    },
    reset(){
      seen.clear();primed=false;lastTick=-1;beamPulse=undefined;
      for(const element of [...playing.keys()])stop(element);
    },
  };
}
