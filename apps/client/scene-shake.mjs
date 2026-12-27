// A quake in a mission step (`shake` on a node, packages/sim/node-presentation.mjs): one rumble and a short shake of whatever the pilot is looking at,
// the room at a berth or the flight view. Each plays once. With camera motion off only the rumble is left. No DOM here: main.js passes the hooks.
const MAX_PLAYED=64;
export function createSceneShake({motionAllowed=()=>true,rumble,shakeView,shakeBerth,now=()=>Date.now()}={}){
  const played=new Set();let due=new Map();
  return {
    // system: state.missionSystem; a scene counts only while the pilot has it open, a flown step while the pilot flies in the system it names.
    update(system,{docked=false,flying=false,systemId}={}){
      const at=now(),waiting=new Map();
      for(const row of system?.activeRuns??(system?.active?[system.active]:[])){
        const {shake,scene}=row;
        if(!shake || !row.joined || played.has(shake.id))continue;
        if(shake.systemId?!flying || shake.systemId!==systemId:!docked || !scene || scene.kind==='landing' && !scene.here)continue;
        const start=due.get(shake.id)??at+Math.max(0,shake.in)*1000;
        if(at<start){waiting.set(shake.id,start);continue;}
        played.add(shake.id);if(played.size>MAX_PLAYED)played.delete(played.values().next().value);
        rumble?.();
        if(!motionAllowed())continue;
        if(docked)shakeBerth?.(berthFrames(shake),shake.seconds*1000);else shakeView?.(shake.strength,shake.seconds);
      }
      due=waiting;
    },
    reset(){due=new Map();},
  };
}
// The room's picture: a jolt that dies away, at most 7 px.
export function berthFrames({seconds,strength}){
  const steps=Math.max(8,Math.round(seconds*22));
  return Array.from({length:steps+1},(_,i)=>{
    const left=(1-i/steps)**1.6*7*strength,t=i*1.9;
    return {transform:i===steps?'none':'translate('+(left*Math.sin(t*2.3+.4)).toFixed(2)+'px,'+(left*.8*Math.sin(t*3.1)).toFixed(2)+'px)'};
  });
}
