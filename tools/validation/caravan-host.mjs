// Staging host for caravan-edge.mjs (Linux Node in WSL, started by startStagingHost). Real sim paths only:
// orders go through serviceOrder, targets are ordinary drones that attack the pilot. Never writes pilot health.
// Commands: dock (berth at Babylon 5 with 10,000 cr), fit (buy six pulse cannons onto the side hardpoints),
// near (undock 700 m off the Babylon 5 approach, nose toward the station), fight (one drone ahead, one on each beam, 5 km out).
import {serveStaging} from './lib/host.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {createDrone} from '../../packages/sim/flight-combat.mjs';
import {broadsideMounts} from '../../packages/sim/caravan.mjs';

const station=h=>h.region.get('epsilon').sites.find(site=>site.id==='station');
await serveStaging({
  commands:{
    dock(cmd,h){const p=h.pilotOf(),s=station(h);h.place(p,'epsilon',[s.x,s.y,s.z],{portId:'station'});p.account.credits=10000;return 'docked';},
    fit(cmd,h){
      const p=h.pilotOf(),w=h.worldOf(p);
      for(const {id} of broadsideMounts)serviceOrder(p,{id:p.account.lastOrder+1,action:'buyOutfit',outfitId:'pulseHead',mountId:id},w);
      return p.account.receipt;
    },
    near(cmd,h){
      const p=h.pilotOf(),s=station(h),from=[s.x+260,s.y+40,s.z-700],yaw=Math.atan2(s.x-from[0],s.z-from[2]);
      h.place(p,'epsilon',from,{yaw});
      // A parked NPC cargo freighter (the same model at traffic scale) off the starboard bow, for comparison.
      const w=h.worldOf(p),at={x:from[0]+Math.cos(yaw)*150+Math.sin(yaw)*170,y:from[1]+15,z:from[2]-Math.sin(yaw)*150+Math.cos(yaw)*170};
      w.traffic=w.traffic.filter(t=>t.id!=='review-freighter');
      w.traffic.push({id:'review-freighter',name:'Review freighter',kind:'freighter',hullId:'cargo',...at,from:{...at},to:{...at},progress:1,
        yaw:yaw+.5,pitch:0,status:'Holding',arrivalStatus:'Holding'});
      return 'near';
    },
    fight(cmd,h){
      const p=h.pilotOf(),s=station(h),at=[s.x+5000,s.y,s.z-5000];
      h.place(p,'epsilon',at,{yaw:0});
      const w=h.worldOf(p);
      // The side guns must hit raider-0 and leave the attackers abeam alone. Those sit beyond the point-defense turret's reach.
      w.traffic=w.traffic.filter(t=>t.id!=='review-freighter');
      w.targets=[[0,0,900],[-700,10,0],[700,10,0]].map(([x,y,z],i)=>{
        const d=createDrone('raider-'+i,'Raider '+(i+1),at[0]+x,at[1]+y,at[2]+z,9000,i?15:45);d.aggressor=p.id;d.responseDelay=1e6;return d;});
      return 'fight';
    },
    status(){return 'status';},
  },
  view:h=>{const p=h.pilotOf();if(!p)return null;const w=h.worldOf(p);
    return {hullId:p.hullId,loadoutId:p.loadoutId,docked:p.docked,credits:p.account.credits,receipt:p.account.receipt,
      sideShots:w?.shots.filter(s=>s.ownerId===p.id&&s.mountId?.startsWith('broadside')).length??0,
      targets:(w?.targets??[]).map(t=>({id:t.id,hull:Math.round(t.hull+t.armor+t.shield)}))};},
});
