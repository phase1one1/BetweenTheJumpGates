// Staging host for cap-explosion-edge.mjs (Linux Node in WSL). A real one-off mission spawns a Centauri-class capital hull (default octurion)
// in Ventari. `kill` destroys it through the real destroyShip path (the same one every kill uses), which queues the reactor blast.
// Commands: stage {hull, yaw}, kill, report.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {destroyShip} from '../../packages/sim/ship-destruction.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

let run=null;
const SYSTEM='kar_desh_belt';
const mission=(hull)=>({id:'cap-explosion',version:1,brief:testBrief,kind:'campaign',title:'Capital explosion check',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A staged check.',stakes:'None.',requirements:{},start:'hold',rewards:{credits:1},
  nodes:{hold:{title:'Hold',text:'Wait.',objective:{type:'wait',seconds:3},enter:[],onSuccess:'show',onFailure:'failure',timeout:60},
    show:{title:'Show',text:'Watch.',objective:{type:'wait',seconds:600},enter:[{type:'spawn',group:'cap',systemId:SYSTEM,position:[-295,-30,190],ships:[{hullId:hull,name:'Centauri cruiser',role:'set-piece'}],hostile:false}],onSuccess:'success',onFailure:'failure',timeout:900}}});
const ship=h=>run&&findMissionEntities(h.region,run,'cap')[0];
await serveStaging({
  view:h=>{const s=h.region&&ship(h);return s?{hull:s.hullId,x:Math.round(s.x),y:Math.round(s.y),z:Math.round(s.z),destroyed:!!s.destroyed,tick:h.region.get(SYSTEM)?.tick}:null;},
  commands:{
    stage(cmd,h){
      const pilot=h.pilotOf(),definition=mission(cmd.hull??'octurion'),definitions=[...missionDefinitions,definition],state=h.region.missionGraph;
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},definitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      h.place(pilot,SYSTEM,[0,0,0],{yaw:-1});Object.assign(pilot,{pitch:0,hull:99999,maxHull:99999});
      cmd.yaw!==undefined&&(globalThis.__capYaw=cmd.yaw);
      return 'staged';
    },
    face(cmd,h){const s=ship(h);if(!s)return 'none';Object.assign(s,{yaw:cmd.yaw??1.3,pitch:0,roll:0,speed:0,vx:0,vy:0,vz:0,invulnerable:false});return 'faced';},
    kill(cmd,h){const s=ship(h),pilot=h.pilotOf();if(!s)return 'none';const world=h.worldOf(pilot);Object.assign(s,{vx:0,vy:0,vz:0,speed:0});destroyShip(world,s,pilot.id);return 'destroyed';},
    report(){return 'report';},
  },
});
