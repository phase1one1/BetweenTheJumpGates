// Staging host for mage-sunhawk-edge.mjs (Linux Node in WSL, started by startStagingHost). Real sim paths only:
// purchases go through the client's shipyard buttons and serviceOrder; this script only moves the pilot.
// Commands: haven (berth at the The Rim haven with haven authorization and 10,000 cr), drazi (berth at Zhabar),
// near (undock 600 m off the current berth), pair (park NPC set-piece copies of both ships ahead, invulnerable).
import {serveStaging} from './lib/host.mjs';

const berth=(h,systemId,portId)=>h.region.get(systemId).sites.find(site=>site.id===portId);
await serveStaging({
  commands:{
    haven(cmd,h){const p=h.pilotOf(),s=berth(h,'outer_veil','outer_veil-port');p.account.patrons={...p.account.patrons,haven:true};
      h.place(p,'outer_veil',[s.x,s.y,s.z],{portId:'outer_veil-port'});p.account.credits=10000;return 'haven';},
    drazi(cmd,h){const p=h.pilotOf(),s=berth(h,'zhabar','zhabar-port');h.place(p,'zhabar',[s.x,s.y,s.z],{portId:'zhabar-port'});p.account.credits=10000;return 'drazi';},
    near(cmd,h){
      const p=h.pilotOf(),w=h.worldOf(p),s=w.sites.find(site=>site.kind==='port')??w.sites[0],from=[s.x+300,s.y+60,s.z-600];
      h.place(p,w.systemId,from,{yaw:Math.atan2(s.x-from[0],s.z-from[2])});return 'near';
    },
    pair(cmd,h){
      const p=h.pilotOf(),w=h.worldOf(p),f=[Math.sin(p.yaw),Math.cos(p.yaw)];
      w.traffic=w.traffic.filter(t=>!t.id.startsWith('review-'));
      for(const [id,hullId,ahead,side] of [['review-mage','technomage',140,-45],['review-hawk','sun-hawk',260,70]]){
        const at={x:p.x+f[0]*ahead+f[1]*side,y:p.y+10,z:p.z+f[1]*ahead-f[0]*side};
        w.traffic.push({id,name:hullId==='technomage'?'Techno-mage transport':'Sun-Hawk',kind:'freighter',hullId,...at,from:{...at},to:{...at},progress:1,
          yaw:p.yaw+.6,pitch:0,status:'Holding',arrivalStatus:'Holding',invulnerable:true,boardable:false,hull:100,maxHull:100,armor:50,maxArmor:50,shield:50,maxShield:50});
      }
      return 'pair';
    },
    status(){return 'status';},
  },
  view:h=>{const p=h.pilotOf();if(!p)return null;
    return {hullId:p.hullId,loadoutId:p.loadoutId,docked:p.docked,portId:p.portId,credits:p.account.credits,receipt:p.account.receipt};},
});
