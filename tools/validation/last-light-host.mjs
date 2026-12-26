// Staging host for last-light-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Plays Sleeping in Light (content/missions/last-light.mjs) through its real orders in the pilot's own room. A command only sets where the pilot
// stands and which story flags the campaign holds. Commands: stage {flags}, choose {id}, stand {at, toward}, finish, report.
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {rowPlaces} from '../../content/missions/last-light.mjs';
import {emptySystem} from '../../packages/sim/apart-flight.mjs';
import {accountConsequences} from '../../packages/sim/consequences.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-entities.mjs';

const SYSTEM='epsilon';
const run=h=>h.region?.missionGraph?.runs.findLast(row=>row.definitionId==='sleeping-in-light');
await serveStaging({
  view:h=>{
    if(!h.region)return null;
    const me=h.pilotOf(),live=me&&{portId:me.portId,docked:me.docked,hull:me.hull,ship:me.account?.shipId??me.shipId??null,ships:me.account?.ships?.length??null,credits:me.account?.credits,year:h.region.missionGraph?.year};
    const active=run(h);if(!active)return {live};
    return {node:active.node,stage:active.stage,ships:Object.fromEntries(Object.keys(active.groups).map(group=>[group,findMissionEntities(h.region,active,group).length])),
      breakups:active.stationBreakups?.length??0,hails:active.hailReceipts?.length??0};
  },
  commands:{
    stage(cmd,h){
      const pilot=h.pilotOf(),state=h.region.missionGraph;
      Object.assign(state,{year:2262,apart:'sleeping-in-light',shownYear:2281});Object.assign(state.flags,cmd.flags??{});
      for(const list of [state.resolved,state.completed])if(!list.includes('ch5-fall'))list.push('ch5-fall');
      emptySystem(h.region.get(SYSTEM));// as prepareApartFlight does for `apart.empty`
      h.place(pilot,SYSTEM,[0,0,-110],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:'sleeping-in-light',offerRevision:state.worldRevision},missionDefinitions))throw Error('accept refused: '+state.notice);
      return 'staged';
    },
    choose(cmd,h){
      const active=run(h);
      if(!missionOrder(h.region,h.pilotOf(),{action:'choose',runId:active.id,runRevision:active.revision,choiceId:cmd.id},missionDefinitions))throw Error('choice refused: '+h.region.missionGraph.notice);
      return 'chose '+cmd.id;
    },
    // stand {at, toward}: hover the pilot at `at` (or a row place by name) with the nose on `toward`.
    stand(cmd,h){
      const [x,y,z]=typeof cmd.at==='string'?rowPlaces[cmd.at]:cmd.at,[tx,ty,tz]=cmd.toward,dx=tx-x,dy=ty-y,dz=tz-z;
      h.place(h.pilotOf(),SYSTEM,[x,y,z],{yaw:Math.atan2(dx,dz)});Object.assign(h.pilotOf(),{pitch:Math.atan2(dy,Math.hypot(dx,dz)),vx:0,vy:0,vz:0,speed:0});
      return 'standing';
    },
    // A campaign with some past, for the record screen: one answered fork a year from the real definitions.
    past(cmd,h){
      const pilot=h.pilotOf(),state=h.region.missionGraph,key=pilot.legalId||pilot.id;
      for(const [chapter,pull] of cmd.years){
        const definition=missionDefinitions.find(row=>row.kind==='campaign'&&!row.retired&&row.chapter===chapter&&Object.values(row.nodes).some(node=>node.choices?.length>1&&node.choices.some(choice=>choice.pull===pull)));
        const [node,entry]=Object.entries(definition.nodes).find(([,row])=>row.choices?.length>1&&row.choices.some(choice=>choice.pull===pull)),choice=entry.choices.find(row=>row.pull===pull);
        state.runs.unshift({id:'past-'+chapter,definitionId:definition.id,definitionVersion:definition.version,definitionSnapshot:structuredClone(definition),title:definition.title,stage:'success',members:[{id:key,name:pilot.name,paid:true}],groups:{},cargo:{},receipts:[],history:[{node},{choice:choice.id}]});
      }
      pilot.account.career={seconds:41*3600,escorted:23,lost:4,carried:6};
      return 'past';
    },
    // A plausible finished campaign, for last-light-path-edge.mjs: all five years answered, friends kept, one loss. The flight itself is not begun.
    finished(cmd,h){
      const state=h.region.missionGraph,years=[[1,'order'],[2,'ambition'],[3,'order'],[4,'order'],[5,'order']].filter(([chapter,pull])=>missionDefinitions.some(row=>row.kind==='campaign'&&!row.retired&&row.chapter===chapter&&Object.values(row.nodes).some(node=>node.choices?.length>1&&node.choices.some(choice=>choice.pull===pull))));
      this.past({years},h);
      Object.assign(state,{year:2262});
      Object.assign(state.flags,{'ch1.ionaFate':'free','ch1.ruskHidden':true,'ch2.clinicOpen':true,'ch3.lastLightLost':true,'ch4.colony':'warned','ch5.convoy':'clean'});
      for(const list of [state.resolved,state.completed])if(!list.includes('ch5-fall'))list.push('ch5-fall');
      const known=accountConsequences(h.pilotOf().account).contacts;
      for(const [id,remembers] of [['iona_vale','+'],['mara_venn','+'],['jessa','+'],['harbor_broker','+'],['pier_warden','-']])(known[id]??={}).remembers=remembers;
      h.place(h.pilotOf(),SYSTEM,[0,0,-110],{portId:'station'});
      return years.length+' years';
    },
    live(){return 'live';},
    report(){return 'report';},
  },
});
