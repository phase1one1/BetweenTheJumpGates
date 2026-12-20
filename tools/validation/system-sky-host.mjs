// Staging host for system-sky-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Commands: look {system, at, toward} hovers the pilot at a point in any system with the nose on `toward`; jump {destination} asks the real
// gate for a jump from Epsilon (the pilot is placed at the gate first), for the hyperspace frame. Staging only: the pilot cannot be hurt.
import {serveStaging} from './lib/host.mjs';
import {plotCourse} from '../../packages/sim/regional.mjs';
await serveStaging({
  view:h=>{const p=h.pilotOf();return p&&{system:p.systemId??null,x:Math.round(p.x),y:Math.round(p.y),z:Math.round(p.z),jump:!!p.jump,hyper:!!p.hyper};},
  commands:{
    look(cmd,h){
      const pilot=h.pilotOf(),[x,y,z]=cmd.at,[tx,ty,tz]=cmd.toward,dx=tx-x,dy=ty-y,dz=tz-z;
      h.place(pilot,cmd.system,[x,y,z],{yaw:Math.atan2(dx,dz)});
      Object.assign(pilot,{pitch:Math.atan2(dy,Math.hypot(dx,dz)),hull:99999,maxHull:99999,vx:0,vy:0,vz:0,speed:0});
      return 'look';
    },
    jump(cmd,h){
      const pilot=h.pilotOf();
      h.place(pilot,'epsilon',[0,0,2500],{yaw:0});Object.assign(pilot,{hull:99999,maxHull:99999});
      // A single hop is the instant gate swap and never enters hyperspace: plot a multi-hop course (2026-12-05: 'new_harbor' never got there).
      if(!plotCourse(h.region.get('epsilon'),pilot.id,{destination:cmd.destination}))return 'no course';
      return pilot.jumpMessage??'requested';
    },
  },
});
