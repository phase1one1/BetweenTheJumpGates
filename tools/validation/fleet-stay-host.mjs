// Staging host for fleet-stay-edge.mjs (Linux Node in WSL). Shortens the stay to ~34 s, rebases one real station-plan wave to just before
// its midpoint hold and places the pilot beside its lead. The wave's own hold, route and resume run through the real sim.
import {serveStaging} from './lib/host.mjs';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {vortexSeconds,gateChargeSweep} from '../../packages/sim/jump-timing.mjs';

const holdAt=vortexSeconds+(trafficRules.visitSeconds-gateChargeSweep-vortexSeconds)/2;
let watch=null;
const lead=()=>watch&&watch.wave.members[0];
await serveStaging({
  commands: {
    setup(cmd, h) {
      trafficRules.stayFactor=[1.3,1.3];
      for(const [systemId,world] of h.region){
        const wave=world.fleetWaves.find(w=>!w.standing&&!w.gatePhase&&w.seconds>0&&w.members.length>=2&&trafficRules.contracts[w.contractId]?.plan==='station'&&!w.members.some(c=>c.destroyed));
        if(!wave)continue;
        wave.seconds=holdAt-cmd.before;delete wave.stayExtra;delete wave.heldSeconds;
        watch={wave,systemId,world};
        const c=lead();h.place(h.pilotOf(),systemId,[c.x+260,c.y+50,c.z-480],{yaw:0});
        return `${systemId} ${wave.id} ${wave.members.length} ships holdAt ${holdAt.toFixed(1)}`;
      }
      throw new Error('no station wave found');
    },
    follow(cmd, h) {
      const c=lead(),dx=-260,dz=480;
      h.place(h.pilotOf(),watch.systemId,[c.x+260,c.y+50,c.z-480],{yaw:Math.atan2(dx,dz)});
      return 'following';
    },
    probe() {return 'probe';},
  },
  view: h => {const c=lead();return c&&{sec:+watch.wave.seconds.toFixed(1),held:+(watch.wave.heldSeconds??0).toFixed(1),extra:+(watch.wave.stayExtra??0).toFixed(1),
    x:Math.round(c.x),y:Math.round(c.y),z:Math.round(c.z),v:Math.round(Math.hypot(c.vx??0,c.vy??0,c.vz??0)),n:watch.wave.members.length,phase:watch.wave.gatePhase};},
});
