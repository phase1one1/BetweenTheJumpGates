// Staging host for sun-shadows-edge.mjs (Linux Node in WSL): pins the pilot and any staged ships so a view repeats exactly.
//   stage {system, fit, at, yaw, pitch, ships:[{hull,d:[x,y,z],yaw,pitch,spin,phase}], drift}   enter {destination}   dock {}
import {serveStaging} from './lib/host.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {systemStar} from '../../packages/sim/system-bodies.mjs';
import {stationOrigin} from '../../packages/sim/station-bodies.mjs';
import {plotCourse} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
const keep=[];let hold=null,serial=0;
setInterval(()=>{const now=performance.now();
  for(const k of keep){const s=k.ship,t=(now-k.t0)/1000;Object.assign(s,{x:k.x+k.vx*t,y:k.y,z:k.z+k.vz*t,vx:0,vy:0,vz:0,speed:0,yaw:k.yaw+k.spin*t,pitch:k.pitch,roll:k.roll});}
  if(hold){Object.assign(hold.pilot,hold.pose);if(hold.drift){const t=(now-hold.t0)/1000;hold.pilot.x+=hold.drift[0]*t;hold.pilot.y+=hold.drift[1]*t;hold.pilot.z+=hold.drift[2]*t;}}
},16);
await serveStaging({commands:{
  stage(cmd,h){
    const pilot=h.pilotOf();
    if(cmd.fit){const fit=describeLoadout(cmd.fit);pilot.hullId=fit.hullId;pilot.loadoutId=fit.id;}
    pilot.hull=pilot.maxHull=1e7;pilot.shield=pilot.maxShield=1e7;
    if(cmd.orbit){ // look at the system's port from a bearing around it
      const port=h.region.get(cmd.system).sites.find(s=>s.kind==='port'&&!s.surface),{bearing:b,distance:d,up}=cmd.orbit;
      const c=stationOrigin(port,cmd.system==='epsilon');
      cmd.at=[c.x-Math.sin(b)*d,c.y+up,c.z-Math.cos(b)*d];cmd.yaw=b;cmd.pitch=-Math.atan2(up,d)+.06;
    }
    h.place(pilot,cmd.system,cmd.at,{yaw:cmd.yaw??0});
    const w=h.worldOf(pilot);
    if(!cmd.keepTraffic){w.traffic=[];w.ambientTraffic=[];w.raiders=[];w.fleetWaves=[];}
    keep.length=0;
    hold={pilot,drift:cmd.drift,t0:performance.now(),pose:{x:cmd.at[0],y:cmd.at[1],z:cmd.at[2],vx:0,vy:0,vz:0,speed:0,yaw:cmd.yaw??0,pitch:cmd.pitch??0,roll:cmd.roll??0}};
    for(const c of cmd.ships??[]){
      const fit=fleetFits[c.hull]??{hull:120,armor:30,shield:40,name:c.hull},x=cmd.at[0]+c.d[0],y=cmd.at[1]+c.d[1],z=cmd.at[2]+c.d[2];
      const ship={id:'shade-'+(++serial),name:fit.name??c.hull,kind:'escort',hullId:c.hull,x,y,z,yaw:c.yaw??0,pitch:c.pitch??0,roll:c.roll??0,vx:0,vy:0,vz:0,speed:0,
        hull:1e6,maxHull:1e6,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,from:{x,y,z},to:{x,y,z},progress:0,arrivalStatus:'Holding',responseDelay:0,alertSeconds:0,
        motivation:'Shade',status:'Holding',boardable:false,legalRole:'civilian',faction:'civilian',stock:2,cargoStock:2,creditStock:0};
      w.traffic.push(ship);keep.push({ship,x,y,z,yaw:c.yaw??0,pitch:c.pitch??0,roll:c.roll??0,spin:c.spin??0,vx:c.vx??0,vz:c.vz??0,t0:performance.now()});
    }
    return {sites:w.sites?.map(s=>({id:s.id,kind:s.kind,x:s.x,y:s.y,z:s.z})),star:systemStar(cmd.system)};
  },
  // Send the pilot through the gate into hyperspace.
  enter(cmd,h){hold=null;keep.length=0;const p=h.pilotOf(),w=h.worldOf(p);if(!plotCourse(w,p.id,{destination:cmd.destination??'minbar'}))throw Error('no course');placeAtSlot(w,p);p.gateStage.staged=true;return 'entering';},
  dock(cmd,h){const p=h.pilotOf();hold=null;h.place(p,'epsilon',[0,0,-110],{portId:'station'});return 'docked';},
  pose(cmd){Object.assign(hold.pose,cmd.pose);return hold.pose;},
},view:h=>{const p=h.pilotOf();return p&&{x:p.x,y:p.y,z:p.z,hull:p.hullId,fit:p.loadoutId};}});
