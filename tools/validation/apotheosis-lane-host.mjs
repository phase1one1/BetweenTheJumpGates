// Staging host for apotheosis-lane-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Accepts the real 4.1 Falling Toward Apotheosis through the real mission order and walks it to `eclipse`, the lift (choices by missionOrder, travel and
// dock by placing the pilot at the objective, as a flown run arrives; the three small ships by placing it beside each until she is told), then holds the pilot beside the lift lane so the transports climb past.
// Commands: setup {loadout?}, advance (one step toward `eclipse`), watch {at,toward}, tow {lead} (the server flies: it fights the raiders, then takes
// the last transport's line, from behind her or, with `lead`, from ahead), report. Staging only: the transports are made invulnerable so the
// frames show their movement, not the fight.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {refit} from './lib/refit.mjs';
import {botAlive,createBot} from '../../packages/sim/combat-bot.mjs';
import {formUp,towStation} from '../../packages/sim/cover-pilot.mjs';
import {clearAim,friendlyShips,navigationPoint} from '../../packages/sim/mission-combat-flight.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {applyAccessChanges} from '../../packages/sim/consequences.mjs';

const chapters123=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight','ch3-severed-dreams','ch3-ship-of-tears','ch3-shadow-dancing'];
const wards=['coop-long-tare','coop-second-shift','coop-night-scale'];
let run=null,mover=null,lead=false,held=false,drops=0;
const raiders=['raid-a','raid-b'],boats=['clinic','barge','school'];
await serveStaging({
  view:h=>{
    if(!h.region||!run)return null;
    const world=h.region.get('kar_desh_belt'),gate=world.gate;
    const ships=wards.flatMap(g=>run.groups[g]?findMissionEntities(h.region,run,g):[]);
    const night=ships.find(s=>s.name.endsWith('Night Scale')),pilot=h.pilotOf();
    return {node:run.node,stage:run.stage,elapsed:Math.round(run.elapsed??0),count:h.region.missionGraph.flags['ch4.coopSurvivors'],
      tow:night&&{by:!!night.missionTow?.by,drops,gap:Math.round(Math.hypot(night.x-pilot.x,night.y-pilot.y,night.z-pilot.z)),speed:Math.round(Math.hypot(night.vx??0,night.vy??0,night.vz??0)),mine:Math.round(pilot.speed)},
      foes:raiders.flatMap(g=>run.groups[g]?findMissionEntities(h.region,run,g):[]).filter(botAlive).length,
      ships:ships.map(s=>({name:s.name,status:s.status,gate:Math.round(Math.hypot(s.x-gate.x,s.y-gate.y,s.z-gate.z)),speed:Math.round(s.speed??0),through:!!s.missionGateDone}))};
  },
  commands:{
    setup(cmd,h){
      const pilot=h.pilotOf(),state=h.region.missionGraph;
      state.year=2261;state.resolved=[...new Set([...(state.resolved??[]),...chapters123])];
      applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'command',grant:true}]);
      h.place(pilot,'epsilon',[0,0,0],{portId:'station'});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:'ch4-apotheosis',offerRevision:state.worldRevision},missionDefinitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);if(cmd.loadout)refit(h,pilot,cmd.loadout);else Object.assign(pilot,{hull:99999,maxHull:99999});
      return 'accepted';
    },
    advance(cmd,h){
      const pilot=h.pilotOf(),node=run.definitionSnapshot.nodes[run.node],o=node.objective;
      if(o.type==='choice'){
        if(node.at)h.place(pilot,node.at.systemId,[0,0,0],{portId:node.at.portId});
        const choiceId=run.node==='decideN'?'list':node.choices[0].id;
        if(!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions))throw Error('choice refused');
        return 'chose '+choiceId;
      }
      const boat=run.node==='warn'&&boats.find(g=>!h.region.missionGraph.flags['ch4.told.'+g]&&run.groups[g]);
      if(boat){const [ship]=findMissionEntities(h.region,run,boat);h.place(pilot,'kar_desh_belt',[ship.x+250,ship.y,ship.z]);return 'beside '+boat;}
      if(o.type==='travel')h.place(pilot,o.systemId,o.position);
      if(o.type==='dock')h.place(pilot,o.systemId,[0,0,0],{portId:o.portId});
      return 'placed for '+run.node;
    },
    watch(cmd,h){
      const pilot=h.pilotOf(),[x,y,z]=cmd.at,[tx,ty,tz]=cmd.toward,dx=tx-x,dy=ty-y,dz=tz-z;
      h.place(pilot,'kar_desh_belt',[x,y,z],{yaw:Math.atan2(dx,dz)});Object.assign(pilot,{pitch:Math.atan2(dy,Math.hypot(dx,dz)),hull:99999,maxHull:99999,shield:99999});
      for(const g of wards)for(const s of run.groups[g]?findMissionEntities(h.region,run,g):[])s.invulnerable=true;
      return 'watching';
    },
    tow(cmd,h){
      lead=!!cmd.lead;if(mover)return 'flying';
      const bot=createBot();
      mover=startServerBot(h,(pilot,world,dt)=>{
        if(!run||run.stage!=='active'||pilot.gateStage)return pilot.gateStage?null:{brake:true};
        const foes=raiders.flatMap(g=>run.groups[g]?findMissionEntities(h.region,run,g):[]).filter(ship=>botAlive(ship)&&!ship.missionDeparted),friends=friendlyShips(world,pilot),aims=new Map(foes.map(ship=>[ship.id,clearAim(pilot,ship,friends)]));
        let goal=navigationPoint(h.region,pilot,()=>run,missionDefinitions);
        // Off her stern or off her bow, 160 m along her own course, so the camera sees what a player there sees.
        const ship=findMissionEntities(h.region,run,'coop-night-scale')[0],spot=ship&&!ship.destroyed&&towStation(ship);
        if(spot){const to=ship.missionRoute.destination,way=[to[0]-ship.x,to[1]-ship.y,to[2]-ship.z],far=Math.hypot(...way)||1,side=lead?160:-160;goal={...spot,x:ship.x+way[0]/far*side,y:ship.y+way[1]/far*side+45,z:ship.z+way[2]/far*side};}
        const by=!!ship?.missionTow?.by;if(held&&!by&&spot)drops++;held=by;// counted every tick: a report can miss a short one
        if(!goal&&!foes.length)return {brake:true};
        const cmd=formUp(pilot,goal,foes)??bot.step(pilot,{hostiles:foes.map(item=>aims.get(item.id).target),goal,hold:0,dt});
        return aims.get(cmd.target)?.blocked?{...cmd,fire:false}:cmd;
      });
      return 'flying';
    },
    report(){return 'report';},
  },
});
