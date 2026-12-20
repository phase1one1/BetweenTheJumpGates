// Staging host for ch4-engine-edge.mjs (Linux Node in WSL): the chapter 4 engine in a real build, with no mission content yet. Real one-off
// missions are built from the fixture shapes (plan docs/plans/chapters/ch4-civil-war.md 4.3 `line`/`cover`, 4.4 `grid`/`glassed`) and accepted
// through the real missionOrder; the cripple goes through the real effect dispatch. Nothing here fakes a result.
// Args come from startStagingHost; env-free. Commands: stage {scenario: battle|cover|grid}, hover, cripple, report.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities,applyMissionEffect} from '../../packages/sim/mission-scenarios.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {definition,lineNode,spawn,at,AT} from '../../packages/sim/fleet-battle-fixture.mjs';

let run=null,scenario=null,craftCount=0;
const find=(h,group)=>run?findMissionEntities(h.region,run,group):[];
const living=ships=>ships.filter(ship=>!ship.destroyed&&ship.hull>0);
const face=(pilot,target)=>{
  const dx=target.x-pilot.x,dy=target.y-pilot.y,dz=target.z-pilot.z;
  Object.assign(pilot,{yaw:Math.atan2(dx,dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),roll:0,vx:0,vy:0,vz:0,speed:0});
};
const C=[planetBody.x,planetBody.y,planetBody.z],R=planetBody.radius;
const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
const DIR=unit([0.5,0.3,-0.8]);

const coverNode=()=>({title:'Cover',text:'Cover the flagship.',
  enter:[spawn('flagship',at(0,0,0),[{hullId:'white-star',name:'Ivanova White Star',invulnerable:true}],{hostile:false,attackGroup:'hybrids'}),
    spawn('hybrids',at(0,0,2200),[{hullId:'omega-hybrid',name:'Earthforce destroyer',count:12}],{hostile:true,attackGroup:'flagship',awake:true}),
    spawn('fleet',at(-700,120,300),[{hullId:'white-star',name:'White Star',count:2,toughness:2}],{hostile:false,attackGroup:'hybrids'})],
  ward:{group:'flagship',strain:6000},failWhen:{wardStrained:'flagship'},objective:{type:'destroy',group:'hybrids'},timeout:900,onSuccess:'success',onFailure:'failure'});
const gridBase=()=>C.map((x,i)=>Math.round(x+DIR[i]*(R+1500)));
const gridDefinition=()=>({...definition(),id:'grid-test',title:'Grid test',start:'grid',nodes:{
  grid:{title:'The grid',text:'Hold.',enter:[
    {type:'spawn',group:'grid',systemId:'sol',position:gridBase(),ships:[{hullId:'grid-satellite',name:'Defence grid platform',count:6}],formation:'line',hostile:true,awake:true},
    {type:'chargeBeam',group:'grid',seconds:40}],objective:{type:'wait',seconds:600},timeout:40,onSuccess:'success',onFailure:'glassed'},
  glassed:{title:'Glassed',text:'The grid fires.',enter:[
    {type:'bodyStrike',systemId:'sol',kind:'glass',by:'grid',chargeSeconds:3},
    {type:'hailBurst',systemId:'sol',spacing:1.5,lines:[{speaker:'Earth Control',text:'All stations, the grid is firing.'},{speaker:'Earth Control',text:'Surface contact lost.'},{speaker:'Earth Control',text:'Say again. Say again.'},{speaker:'Earth Control',text:'Nothing is left to answer.'}]}],
    objective:{type:'wait',seconds:600},timeout:900,onSuccess:'success',onFailure:'failure'}}});

await serveStaging({
  view:h=>{
    if(!run||!h.region)return null;
    const pl=h.pilotOf();const out={yaw:pl&&+pl.yaw.toFixed(2),pos:pl&&[pl.x,pl.y,pl.z].map(Math.round),scenario,stage:run.stage,node:run.node,clock:Math.round(h.region.missionGraph.clock??0)};
    if(scenario==='battle'){out.hybrids=living(find(h,'hybrids')).map(s=>s.id);out.fleet=living(find(h,'fleet')).length;}
    if(scenario==='cover'){const f=find(h,'flagship')[0];out.flagship=f&&{crippled:!!f.crippled,hull:f.hull,maxHull:f.maxHull,strain:run.wardStrain?.flagship??0,speed:Math.round(f.speed??0)};out.hybrids=living(find(h,'hybrids')).length;}
    if(scenario==='grid'){out.platforms=living(find(h,'grid')).length;out.charge=run.chargeBeams?.length??0;out.strikes=run.bodyStrikes?.length??0;}
    return out;
  },
  commands:{
    stage(cmd,h){
      scenario=cmd.scenario;
      const pilot=h.pilotOf(),def=scenario==='grid'?gridDefinition():definition(scenario==='cover'?coverNode():lineNode({enter:[spawn('fleet',at(0,0,0),[{hullId:'white-star',name:'White Star',count:5,tier:'veteran',toughness:2}],{hostile:false,attackGroup:'hybrids'}),spawn('hybrids',at(0,0,3300),[{hullId:'omega-hybrid',name:'Earthforce destroyer',count:14}],{hostile:true,attackGroup:'fleet',awake:true})]})),definitions=[...missionDefinitions,def],state=h.region.missionGraph;
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:def.id,offerRevision:state.worldRevision},definitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      Object.assign(pilot,{hull:99999,maxHull:99999,shield:99999,maxShield:99999});
      if(scenario==='grid'){
        const from=C.map((x,i)=>Math.round(x+DIR[i]*(R+5800)));
        h.place(pilot,'sol',from);face(pilot,{x:C[0],y:C[1],z:C[2]});
      }else if(scenario==='cover'){h.place(pilot,'sol',[AT[0]+450,AT[1]+110,AT[2]-380]);face(pilot,{x:AT[0],y:AT[1],z:AT[2]});}
      else{h.place(pilot,'sol',[AT[0]+300,AT[1]+60,AT[2]+1000]);Object.assign(pilot,{yaw:0,pitch:0,roll:0});}
      return 'staged';
    },
    hover(cmd,h){// 1.1 km off the first living destroyer, nose on it: what a flown lock needs
      const pilot=h.pilotOf(),mark=living(find(h,'hybrids'))[0];if(!mark)return 'none';
      Object.assign(pilot,{x:mark.x+900,y:mark.y+30,z:mark.z-700});face(pilot,mark);return mark.id;
    },
    cripple(cmd,h){
      craftCount++;
      applyMissionEffect(h.region,h.region.missionGraph,run,{type:'cripple',group:'flagship',by:'hybrids',systemId:'sol'},'stage:cripple:'+craftCount);
      return 'crippled';
    },
    look(cmd,h){const pilot=h.pilotOf(),flag=find(h,'flagship')[0];if(!flag)return 'none';Object.assign(pilot,{x:flag.x+cmd.dx,y:flag.y+cmd.dy,z:flag.z+cmd.dz});face(pilot,flag);return 'looked';},
    report(){return 'report';},
  },
});
