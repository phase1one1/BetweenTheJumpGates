// Staging host for navy-standdown-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// stage: finds a real standing Earth patrol ship in any Earth system, parks the pilot 2.4 km from it, sets attackedFactions.earth so the
// ship acquires the pilot on sight (acquirePilotTarget in the real fleet tick). clear: runs clearNavyMark (what paying the warrant does).
// report: telemetry. The pilot never moves or fires.
import {serveStaging} from './lib/host.mjs';
import {clearNavyMark,systemNavy} from '../../packages/sim/npc-engagement.mjs';

let world=null,ship=null,home=null;
const dist=(a,b)=>Math.round(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
await serveStaging({
  view:h=>{
    const p=h.pilotOf();
    return ship&&p&&{system:world.systemId,ship:ship.name,aggressor:ship.aggressor,alert:Math.round(ship.alertSeconds??0),speed:Math.round(Math.hypot(ship.vx??0,ship.vy??0,ship.vz??0)),
      toPilot:dist(ship,p),toRoute:home?dist(ship,home):null,mark:p.account.attackedFactions?.earth??0,returning:!!ship.returningToRoute,tick:world.tick};
  },
  commands:{
    stage(cmd,h){
      const pilot=h.pilotOf();
      for(const w of h.region.values()){
        if(w.systemId==='epsilon'||systemNavy(w)!=='earth')continue;
        const wave=(w.fleetWaves??[]).find(x=>x.standing&&x.faction==='earth'&&x.members.some(m=>m.hullId&&!m.destroyed&&!m.disabled&&m.hull>0));
        if(!wave)continue;
        ship=wave.members.find(m=>!m.destroyed&&!m.disabled&&m.hull>0&&m.fleetFaction==='earth')??wave.members[0];world=w;break;
      }
      if(!ship)throw Error('no standing earth patrol found');
      const free=p=>!world.sites.some(s=>(s.kind==='port'||s.kind==='gate')&&Math.hypot(s.x-p[0],s.y-p[1],s.z-p[2])<(s.radius??0)+400);
      const spot=[[2400,0,0],[-2400,0,0],[0,0,2400],[0,0,-2400],[1700,0,1700],[-1700,0,-1700]].map(([a,b,d])=>[ship.x+a,ship.y+b,ship.z+d]).find(free);
      if(!spot)throw Error('no free spot near '+ship.name);
      h.place(pilot,world.systemId,spot,{yaw:0,speed:0});
      pilot.account.attackedFactions={earth:600};
      // The staged pilot only has to survive the observation: a huge hull pool, so the chase ends by the ship's choice, not the pilot's death.
      for(const key of ['Hull','Armor','Shield']){if(Number.isFinite(pilot['max'+key])){pilot['max'+key]=1e7;pilot[key.toLowerCase()]=1e7;}}
      return world.systemId+' '+ship.name;
    },
    mark(cmd,h){home={x:ship.x,y:ship.y,z:ship.z};return 'ok';},
    clear(cmd,h){clearNavyMark(world,h.pilotOf().account,world.systemId);return 'cleared';},
    report(){return 'report';},
  },
});
