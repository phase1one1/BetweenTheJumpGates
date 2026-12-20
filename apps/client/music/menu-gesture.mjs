import {currentAutomationSilent,volumeStore} from '../audio-volume.mjs';

// Trigger once on real interaction with the server menu. The same-origin
// handoff can finish over the roster. Departure always releases it first.
export function armTitle(menu,launch,mute){
  if(!window.AudioContext || currentAutomationSilent())return;
  const controller=new AbortController(),{signal}=controller;
  let context,timer;
  function close(){
    controller.abort();
    clearTimeout(timer);
    if(context){void context.close().catch(()=>{});context=undefined;}
  }
  async function begin(event){
    if(!event.isTrusted || context || signal.aborted)return;
    try{
      const volumes=volumeStore.get();
      if(localStorage.getItem('epsilon.muted')==='true' || !volumes.master || !volumes.music)return close();
      context=new AudioContext();
      timer=setTimeout(close,15000);
      const [module]=await Promise.all([import('./title-score.mjs'),context.resume()]);
      if(signal.aborted)return;
      const length=await module.playTitle(context,signal);
      if(!length || signal.aborted)return close();
      clearTimeout(timer);
      timer=setTimeout(close,Math.ceil(length*1000));
    }catch{close();} // A blocked audio gesture must never obstruct joining.
  }
  menu.addEventListener('click',begin,{signal,capture:true});
  menu.addEventListener('keydown',begin,{signal,capture:true});
  launch.addEventListener('submit',close,{signal,capture:true});
  mute.addEventListener('change',close,{signal});
  window.addEventListener('pagehide',close,{signal});
}
