// Disposable telemetry host. The pilot starts at the real Epsilon port; no position is staged.
import {serveStaging} from './lib/host.mjs';
import {gateLocal,gateLocalDir,gateLocalYaw} from '../../packages/sim/gate-frame.mjs';

let recording=false, samples=[], collisions=[], lastTick=-1;
function observe(h) {
  const p=h.region && h.pilotOf(), world=p && h.worldOf(p);
  if(!p || !world)return null;
  const gate=world.gate, local=gateLocal(gate,p), velocity=gateLocalDir(gate,p.vx??0,p.vy??0,p.vz??0);
  return {tick:world.tick,system:world.systemId,docked:!!p.docked,local,velocity,yaw:gateLocalYaw(gate,p.yaw),pitch:p.pitch,roll:p.roll,
    speed:p.speed,gate,stage:p.gateStage?{target:p.gateStage.target,targetLocal:gateLocal(gate,p.gateStage.target),slot:p.gateStage.slot,phase:p.gateStage.gatePath?.phase??null}:null,
    jump:p.jump?.phase??null,collision:p.lastCollision??null};
}
const h=await serveStaging({view:observe,commands:{
  seed(_cmd,h) {
    const pilot=h.pilotOf(), world=h.region.get('epsilon'), port=world.sites.find(site=>site.id==='station');
    if(!pilot || !port)throw Error('pilot or real Epsilon port missing');
    h.place(pilot,'epsilon',[port.x,port.y,port.z],{portId:port.id});
    return 'docked at the real Epsilon port before flight';
  },
  record(_cmd,h) { recording=true; samples=[]; collisions=[]; lastTick=-1; return 'recording'; },
  report() { return {samples,collisions}; },
}});
setInterval(()=>{
  if(!recording)return;
  const s=observe(h); if(!s)return;
  if(samples.length<6000)samples.push(s);
  if(s.collision && s.collision.tick!==lastTick){lastTick=s.collision.tick;collisions.push(s.collision);}
},100);
