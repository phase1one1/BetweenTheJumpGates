// Staging host for ward-gate-edge.mjs (flythrough of 1.2 Mind War's ferry to the New Harbor gate). Runs under Linux Node in WSL.
// Staging only: it sets the campaign state before 1.2, docks the pilot, and removes the mission raiders (the ferry's own flight is under test).
import {serveStaging} from './lib/host.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
const active=h=>h.region.missionGraph?.runs?.find(run=>run.stage==='active');
const ferry=h=>{const run=active(h);return run&&findMissionEntities(h.region,run,'quiet-ash')[0];};
let clearing=null;
await serveStaging({
  commands: {
    dock(cmd,h){const s=h.region.get(cmd.systemId).sites.find(e=>e.id===cmd.siteId);h.place(h.pilotOf(),cmd.systemId,[s.x,s.y,s.z],{portId:cmd.siteId});return 'docked';},
    chapter(cmd,h){const g=h.region.missionGraph;for(const id of cmd.resolved){if(!g.resolved.includes(id))g.resolved.push(id);if(!g.completed.includes(id))g.completed.push(id);}g.year=cmd.year;
      const acc=h.pilotOf().account.consequences??={};(acc.access??={}).epsilon=['blue'];g.worldRevision++;g.revision++;return 'ok';},
    clear(cmd,h){clearing??=setInterval(()=>{const w=h.region.get('new_harbor');for(const s of w.traffic)if(s.missionHostile){s.destroyed=true;s.hull=0;}w.traffic=w.traffic.filter(s=>!s.missionHostile);},200);return 'clearing';},
    at(cmd,h){h.place(h.pilotOf(),'new_harbor',cmd.position,{yaw:cmd.yaw});return 'placed';},
    ferry(cmd,h){const f=ferry(h),w=h.region.get('new_harbor'),p=h.pilotOf();return f?{x:f.x,y:f.y,z:f.z,speed:f.speed,arrived:f.missionArrived,atGate:f.missionAtGate,yielded:f.gateYielded??0,gate:[w.gate.x,w.gate.y,w.gate.z],pilot:[p.x,p.y,p.z],node:active(h)?.node}:{none:true,node:active(h)?.node};},
  },
  view: h=>{const p=h.pilotOf(),f=ferry(h);return p&&{node:active(h)?.node??null,docked:p.docked,ferry:f&&[Math.round(f.x),Math.round(f.y),Math.round(f.z)]};},
});
