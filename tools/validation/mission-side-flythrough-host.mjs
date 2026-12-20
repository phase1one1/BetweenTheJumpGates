// Staging host for mission-side-flythrough-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Stages the real ch2-coming-of-shadows mission to its 'escort' node at Narn through the real mission orders, then gives the pilot the
// state from the owner's bug report (attackedFactions narn, a leftover Drazi contractSide) and flies it with the server-side combat bot.
// Commands: stage, fly, stop, report.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,advanceMissionSystem} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {sceneOf} from '../../packages/sim/mission-offers.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {activeFleetContacts} from '../../packages/sim/faction-fleet.mjs';
import {createBot} from '../../packages/sim/combat-bot.mjs';

const ID='ch2-coming-of-shadows';
let run=null,mover=null;
const health=s=>Math.round(s.hull+s.armor+s.shield);
const navyOf=world=>[...activeFleetContacts(world),...(world.ambientTraffic??[])].filter(c=>(c.fleetFaction??c.faction)==='narn'&&c.hullId!=='cargo');
const view=h=>{
  if(!h.region||!run)return null;
  const p=h.pilotOf(),world=h.region.get('narn');
  const raiders=findMissionEntities(h.region,run,'raiders'),ward=findMissionEntities(h.region,run,'relief')[0];
  return {node:run.node,stage:run.stage,pilot:p&&{x:Math.round(p.x),y:Math.round(p.y),z:Math.round(p.z),hull:Math.round(p.hull),side:p.account.missionSide?.faction,marked:p.account.attackedFactions},
    ward:ward&&{health:health(ward),z:Math.round(ward.z)},
    raiders:raiders.map(r=>({health:health(r),destroyed:!!r.destroyed,x:Math.round(r.x),z:Math.round(r.z)})),
    navy:navyOf(world).map(c=>({id:c.id,x:Math.round(c.x),z:Math.round(c.z),target:c.npcTarget??null,aggressor:c.aggressor??null,status:c.status}))};
};
await serveStaging({
  view,
  commands:{
    stage(cmd,h){
      const definition=missionDefinitions.find(item=>item.id===ID),state=h.region.missionGraph,pilot=h.pilotOf();
      prepare(h.region,definition,pilot);
      h.place(pilot,definition.contact.systemId,[0,0,0],{portId:definition.contact.portId});
      if(!missionOrder(h.region,pilot,{action:'accept',missionId:ID,offerRevision:state.worldRevision},missionDefinitions))throw Error('accept refused: '+state.notice);
      run=state.runs.at(-1);
      for(let guard=0;guard<30&&run.node!=='escort';guard++){
        const node=run.definitionSnapshot.nodes[run.node],scene=sceneOf(run.definitionSnapshot,run.node),objective=node.objective;
        if(objective.type==='dock'){h.place(pilot,objective.systemId,[0,0,0],{portId:objective.portId});advanceMissionSystem(h.region,.5,missionDefinitions);continue;}
        if(objective.type==='travel'){h.place(pilot,objective.systemId,objective.position);advanceMissionSystem(h.region,.5,missionDefinitions);continue;}
        if(scene?.kind==='landing')h.place(pilot,scene.systemId,[0,0,0],{portId:scene.portId});
        const choice=node.choices?.[0];
        if(!choice||!missionOrder(h.region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choice.id},missionDefinitions))throw Error('choose refused at '+run.node+': '+state.notice);
      }
      if(run.node!=='escort')throw Error('did not reach escort: '+run.node);
      h.place(pilot,'narn',[-120,60,640],{yaw:0,speed:0});
      Object.assign(pilot.account,{attackedFactions:{narn:180},contractSide:{faction:'drazi',seconds:6}});
      // The owner's Narn fleet: if the system has none on station, two Frazi patrol the lane the raiders come down.
      const world=h.region.get('narn');
      if(!navyOf(world).length)for(const [i,x] of [700,1100].entries())world.ambientTraffic.push({id:'flythrough-narn-'+i,name:'Narn patrol '+(i+1),kind:'patrol',faction:'narn',fleetFaction:'narn',hullId:'frazi',
        maxHull:400,hull:400,maxShield:100,shield:100,maxArmor:50,armor:50,x,y:140,z:1500,yaw:Math.PI,aggressor:null,npcTarget:null,alertSeconds:0,responseDelay:0});
      return 'escort:'+navyOf(world).length+' navy ships';
    },
    fly(cmd,h){
      const bot=createBot();mover?.stop();
      mover=startServerBot(h,(pilot)=>{
        const ward=findMissionEntities(h.region,run,'relief')[0],raiders=findMissionEntities(h.region,run,'raiders');
        return bot.step(pilot,{hostiles:raiders.filter(r=>!r.destroyed&&r.hull>0),goal:ward&&{x:ward.x,y:ward.y+80,z:ward.z-300},hold:450,dt:1/30});
      });
      return 'flying';
    },
    stop(){mover?.stop();return 'stopped';},
    report(){return 'report';},
  },
});
