import {flightFrameOf} from './flight-motion.mjs';
// Snapshot events repeat for reliability; keep IDs across system changes so a return never replays one.
export function createNuclearLaunchAlert(){
  const seen=new Set();
  let alert,until=0,lastCue=-Infinity,frame;
  return (state,at,active=true)=>{
    const nextFrame=flightFrameOf(state);
    if(frame!==undefined && frame!==nextFrame){alert=undefined;until=0;}
    frame=nextFrame;
    const fresh=[];
    for(const event of state?.nuclearLaunches??[]){
      const key=(event.worldId??state.systemId??'')+':'+event.id;
      if(seen.has(key))continue;
      seen.add(key);if(active)fresh.push(event);
    }
    if(seen.size>4096)for(const key of [...seen].slice(0,2048))seen.delete(key);
    if(!active){alert=undefined;until=0;}
    let cue=false;
    if(fresh.length){
      const sameSalvo=at<until && at-lastCue<1.5;
      alert={...fresh.at(-1),count:(sameSalvo?alert.count:0)+fresh.length};
      until=at+4;
      if(!sameSalvo){cue=true;lastCue=at;}
    }
    return {alert:at<until?alert:undefined,cue};
  };
}
export function nuclearLaunchText(alert){
  const bearing=Math.round(alert.bearing)%360;
  const distance=alert.distance>=1000?(alert.distance/1000).toFixed(1)+' km':Math.round(alert.distance)+' m';
  const direction=bearing<45||bearing>=315?'ahead':bearing<135?'to starboard':bearing<225?'astern':'to port';
  return `${distance} ${direction} · relative bearing ${String(bearing).padStart(3,'0')}°${alert.count>1?' · '+alert.count+' launches':''}`;
}
