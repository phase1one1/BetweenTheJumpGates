// Disposable host for gate-front-edge.mjs: puts a fitted ship in front of the Epsilon gate and records its flight in the gate's own frame.
import {serveStaging} from './lib/host.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {gateLocal,gatePoint,gateYaw} from '../../packages/sim/gate-frame.mjs';

let samples=[],recording=false;
function observe(h) {
  const p=h.region && h.pilotOf(),world=p && h.worldOf(p);
  if(!world)return null;
  const l=gateLocal(world.gate,p);
  return {system:world.systemId,hull:p.hullId,x:Math.round(l.x),y:Math.round(l.y),z:Math.round(l.z),speed:Math.round(p.speed),phase:p.gateStage?.gatePath?.phase??null,
    staging:!!p.gateStage,staged:!!p.gateStage?.staged,jump:p.jump?.phase??null,collision:p.lastCollision??null};
}
const h=await serveStaging({view:observe,commands:{
  // The ship sits `distance` metres from the gate, `degrees` off its axis on the side ships queue on, nose on the gate.
  front({fit,distance,degrees},h) {
    const pilot=h.pilotOf(),gate=h.region.get('epsilon').gate,a=degrees*Math.PI/180,ship=describeLoadout(fit);
    Object.assign(pilot,{jump:null,gateStage:null,course:null,hullId:ship.hullId,loadoutId:ship.id,lastCollision:null});
    const at=gatePoint(gate,Math.sin(a)*distance,0,-Math.cos(a)*distance);
    h.place(pilot,'epsilon',[at.x,at.y,at.z],{yaw:gateYaw(gate,-a)});
    samples=[];recording=true;return 'placed';
  },
  where() { return 'where'; },
  report() { recording=false; return samples; },
}});
setInterval(()=>{if(recording && samples.length<3000){const s=observe(h);if(s)samples.push(s);}},200);
