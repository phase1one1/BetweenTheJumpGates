// Staging host for cap-explosion-edge.mjs (Linux Node in WSL). A real one-off mission spawns capital hulls (default one octurion)
// in Ventari. `kill` destroys them through the real destroyShip path (the same one every kill uses), which queues the reactor blast.
// Commands: stage {hull, second}, face {yaw}, range {dist, yaw}, hurt {fraction}, kill {gap}, move {back}, report.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {destroyShip} from '../../packages/sim/ship-destruction.mjs';
import {battleDamageScars} from '../../packages/sim/battle-damage.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

let run=null;
const SYSTEM='kar_desh_belt';
let LOOK=2.1;// away from the planet with the sun behind the pilot; stage {look} overrides
const mission=(hulls)=>({id:'cap-explosion',version:1,brief:testBrief,kind:'campaign',title:'Capital explosion check',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A staged check.',stakes:'None.',requirements:{},start:'hold',rewards:{credits:1},
  nodes:{hold:{title:'Hold',text:'Wait.',objective:{type:'wait',seconds:3},enter:[],onSuccess:'show',onFailure:'failure',timeout:60},
    show:{title:'Show',text:'Watch.',objective:{type:'wait',seconds:600},enter:[{type:'spawn',group:'cap',systemId:SYSTEM,position:[-295,-30,190],ships:hulls.map((hullId,i)=>({hullId,name:'Staged warship '+(i+1),role:'set-piece'})),hostile:false}],onSuccess:'success',onFailure:'failure',timeout:900}}});
const shipsOf=h=>run?findMissionEntities(h.region,run,'cap'):[];
const ship=h=>shipsOf(h)[0];
// `range` holds the ships still at matched poses, so two client builds show the same picture.
const held=new Map();
setInterval(()=>{for(const [s,pose] of held)if(!s.destroyed)Object.assign(s,pose,{speed:0,vx:0,vy:0,vz:0});},30).unref?.();
await serveStaging({
  view:h=>{const s=h.region&&ship(h);return s?{hull:s.hullId,ships:shipsOf(h).length,x:Math.round(s.x),y:Math.round(s.y),z:Math.round(s.z),destroyed:!!s.destroyed,tick:h.region.get(SYSTEM)?.tick}:null;},
  commands:{
    stage(cmd,h){
      if(Number.isFinite(cmd.look))LOOK=cmd.look;
      const pilot=h.pilotOf(),definition=mission([cmd.hull??'octurion',cmd.second].filter(Boolean)),definitions=[...missionDefinitions,definition],state=h.region.missionGraph;
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},definitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      h.place(pilot,SYSTEM,[0,0,0],{yaw:LOOK});Object.assign(pilot,{pitch:0,hull:99999,maxHull:99999});
      cmd.yaw!==undefined&&(globalThis.__capYaw=cmd.yaw);
      return 'staged';
    },
    face(cmd,h){const s=ship(h);if(!s)return 'none';Object.assign(s,{yaw:cmd.yaw??1.3,pitch:0,roll:0,speed:0,vx:0,vy:0,vz:0,invulnerable:false});return 'faced';},
    // Ships side by side ahead of the pilot at `dist`, everything else cleared from the sky.
    range(cmd,h){
      const ships=shipsOf(h),world=h.worldOf(h.pilotOf()),dist=cmd.dist??800;
      world.traffic=world.traffic.filter(t=>ships.includes(t));
      ships.forEach((s,i)=>{
        const a=LOOK+(ships.length>1?(i?.22:-.2):0),d=dist*(i?1.25:1);
        s.invulnerable=false;
        held.set(s,{x:Math.sin(a)*d,y:i?190:110,z:Math.cos(a)*d,yaw:(cmd.yaw??.35)+i*.9,pitch:0,roll:0});
      });
      return ships.length;
    },
    // Same scars a gun fight leaves; the hull fraction is what the snapshot row publishes.
    hurt(cmd,h){
      shipsOf(h).forEach((s,i)=>{
        Object.assign(s,{hull:s.maxHull*cmd.fraction,armor:0,shield:0});
        s.hullScars??=battleDamageScars(s.hullId,.8,'cap-'+i);
      });
      return 'hurt';
    },
    kill(cmd,h){
      const pilot=h.pilotOf(),world=h.worldOf(pilot),ships=shipsOf(h).filter(s=>!s.destroyed);
      world.serial=Math.max(world.serial,900000);// the event id seeds the breakup: same id, same wreck
      ships.forEach((s,i)=>setTimeout(()=>{Object.assign(s,{vx:0,vy:0,vz:0,speed:0});destroyShip(world,s,pilot.id);},i*(cmd.gap??0)));
      return 'destroyed';
    },
    move(cmd,h){const p=h.pilotOf();Object.assign(p,{x:Math.sin(LOOK)*cmd.ahead,y:cmd.up??0,z:Math.cos(LOOK)*cmd.ahead,yaw:LOOK,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});return 'moved';},
    report(){return 'report';},
  },
});
