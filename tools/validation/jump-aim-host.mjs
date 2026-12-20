// Staging host for jump-aim-edge.mjs (pinned Linux Node in WSL). Places the pilot 1.2 km short of the Epsilon gate and requests the jump as the
// jump button does; the flight computer stages and runs in. Commands: stage, report. The report carries the ship's pose and the angle between its
// nose and the funnel point so the browser check can print the aim.
import {serveStaging} from './lib/host.mjs';
import {requestJump} from '../../packages/sim/regional.mjs';
import {setInput} from '../../packages/sim/flight.mjs';

const view=h=>{
  const p=h.pilotOf(),w=p&&h.worldOf(p);
  if(!p||!w)return null;
  const g=w.gate,nose=[Math.sin(p.yaw)*Math.cos(p.pitch),Math.sin(p.pitch),Math.cos(p.yaw)*Math.cos(p.pitch)];
  const off=(z)=>{const d=[g.x-p.x,g.y-p.y,g.z+z-p.z],n=Math.hypot(...d);return Math.round(Math.acos(Math.max(-1,Math.min(1,(d[0]*nose[0]+d[1]*nose[1]+d[2]*nose[2])/n)))*5730)/100;};
  return {system:w.systemId,phase:p.jump?.phase??null,staged:!!p.gateStage,elapsed:p.jump?Math.round(p.jump.elapsed*100)/100:null,
    at:[Math.round(p.x-g.x),Math.round(p.y-g.y),Math.round(p.z-g.z)],degToGateCentre:off(0),degToThroat:off(56*5.3)};
};
await serveStaging({
  view,
  commands:{
    stage(cmd,h){
      const p=h.pilotOf(),w=h.worldOf(p);
      h.place(p,'epsilon',[w.gate.x+60,w.gate.y+40,w.gate.z-1200]);
      setInput(w,p.id,{seq:5e7,flightAssist:true});
      requestJump(w,p.id,{destination:'new_harbor'});
      return 'jump requested';
    },
    report(){return 'report';},
  },
});
