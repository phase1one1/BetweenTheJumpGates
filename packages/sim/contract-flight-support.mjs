// Test support: flies a generated raider contract from the undock to its end, steering only by what a pilot is told. `hunt` lists the groups the
// pilot goes for first (a courier, a ship calling for help), `answer` the choices taken ({nodeId: choiceId}); a choice left out is never answered,
// with `idle` the pilot leaves the named steps alone, and in the steps of `home` it flies to the marked berth and docks. Between the fights of an operation the ship is repaired at the port (`repair`).
// `sturdy` keeps the ship whole all through: for a test of how a long job hangs together, which must not depend on the bot winning a duel.
import {addPilot,interactionPoint,interactionRadius,withinSiteRange} from './flight.mjs';
import {contactSpeedLimit} from './jump-timing.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {locate} from './regional.mjs';
import {createBot,botAlive} from './combat-bot.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {createExperienceTracker} from './mission-experience.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {arrival,clearAim,friendlyShips,lineOfFireClear} from './mission-combat-flight.mjs';
import {definitions as sweepDefinitions,newRegion,place,prepare} from './mission-autoplay-support.mjs';

export function acceptContract(def,{level=1,pilots=['ace'],loadout,account={},seed=1}={}){
  const region=newRegion(),{contact}=def,definitions=[...sweepDefinitions.filter(item=>item.id!==def.id),def],world=region.get(contact.systemId);
  seedSimRandom(region,seed*7919+29);(region.worldHooks??=[]).push(made=>seedSimRandom(made,seed*7919+29));
  const crew=pilots.map(id=>{
    addPilot(world,id,id,loadout);
    const pilot=world.pilots.get(id);pilot.legalId='seat:'+id;Object.assign(pilot.account,{contractLevel:level,credits:1000},structuredClone(account));
    prepare(region,def,pilot);place(region,pilot,contact.systemId,{portId:contact.portId});return pilot;
  });
  const [pilot]=crew,card=missionSystemView(region,pilot,definitions).contracts.find(row=>row.id===def.id);
  if(!missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},definitions))throw Error('accept refused: '+region.missionGraph.notice);
  const run=()=>region.missionGraph.runs.at(-1);
  return {region,definitions,crew,pilot,card,run,ships:group=>findMissionEntities(region,run(),group),
    order:(fields,who=pilot)=>missionOrder(region,who,{runId:run().id,runRevision:run().revision,...fields},definitions)};
}

function detour(from,to,sites=[],clear=900){
  for(const site of sites){
    const line=lineOfFireClear(from,to,[{x:site.x,y:site.y,z:site.z,radius:clear}],0);
    if(!line.clear)return {x:site.x+line.side[0]*clear*1.3,y:site.y+line.side[1]*clear*1.3,z:site.z+line.side[2]*clear*1.3};
  }
  return to;
}
// Flies to a berth, brakes at its edge and docks.
function dockAt(bot,pilot,berth){
  if(withinSiteRange(pilot,berth)&&pilot.speed<=contactSpeedLimit)return {thrust:0,brake:true,fire:false,interact:true};
  return bot.step(pilot,{hostiles:[],goal:interactionPoint(berth),hold:interactionRadius(berth)*.8+pilot.speed*1.2,dt:1/30});
}
const full=pilot=>Object.assign(pilot,{hull:pilot.maxHull,armor:pilot.maxArmor,shield:pilot.maxShield});
export function flyContract(def,{hunt=[],answer={},idle=[],home=[],repair=true,sturdy=false,limit=1500,...options}={}){
  const game=acceptContract(def,options),{region,pilot,definitions,run}=game,log={path:[],hails:[],lost:false};
  const driver=createFlightDriver(region,definitions,[pilot]),bot=createBot(),tracker=createExperienceTracker({definitions});
  const world=()=>locate(region,pilot.id),system=()=>{const node=run().definitionSnapshot.nodes[run().node];return run().groups[node?.objective.group]?.systemId??world().systemId;};
  let node=null,since=0;
  const heard=new Set();
  place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
  const undock=()=>{// off the berth, into the lane toward the gate; another system is reached through its gate
    const here=world().systemId,site=world().sites.find(entry=>entry.id===pilot.portId),start=arrival(region,system(),site&&here===system()?{systemId:here,x:site.x,y:site.y,z:site.z,radius:500,docked:true}:null);
    place(region,pilot,system(),{position:[start.x,start.y,start.z]});
  };
  while(run().stage==='active'&&driver.seconds<limit){
    if(run().node!==node){
      if(node)log.path.at(-1).seconds=+(driver.seconds-since).toFixed(1);
      node=run().node;since=driver.seconds;log.path.push({node,health:+((pilot.hull+pilot.armor+pilot.shield)/(pilot.maxHull+pilot.maxArmor+pilot.maxShield)).toFixed(2)});
      if(log.path.length===1)undock();
      else if(def.requirements.contractLevel){if(repair)full(pilot);undock();}
    }
    const step=run().definitionSnapshot.nodes[node];
    if(answer[node]&&step.objective.type==='choice'&&driver.seconds-since>2&&!game.order({action:'choose',choiceId:answer[node]}))throw Error('refused '+region.missionGraph.notice);
    const hostile=world().traffic.filter(ship=>ship.missionRun===run().id&&ship.missionHostile&&botAlive(ship)&&!ship.escaped),goalGroup=leafObjectives(step?.objective??{}).find(item=>item.group)?.group,marked=hostile.filter(ship=>ship.missionGroup===goalGroup);
    // The hunted ships first, else the marked ones; a pilot who is shot at by others answers when nothing marked is left.
    const wanted=[hostile.filter(ship=>hunt.includes(ship.missionGroup)&&!ship.missionHold||hunt.includes(ship.missionGroup)&&run().hailEvents?.length),marked].find(list=>list.length)??[];
    const friends=friendlyShips(world(),pilot),targets=wanted.map(ship=>clearAim(pilot,ship,friends)),away=idle.includes(node)||step?.objective.type==='choice';
    const near=targets.length&&Math.min(...targets.map(({target})=>Math.hypot(target.x-pilot.x,target.y-pilot.y,target.z-pilot.z)))<6000;
    // Fly round a station that lies on the way, as a player does.
    const goal=targets.length?detour(pilot,targets[0].target,world().sites):null;
    const berth=home.includes(node)&&world().sites.find(site=>site.id===leafObjectives(step.objective).find(item=>item.orLeave).portId);
    const cmd=berth?dockAt(bot,pilot,berth):away?{thrust:0,brake:true,fire:false}:bot.step(pilot,{hostiles:near?targets.map(entry=>entry.target):[],goal,hold:450,dt:1/30});
    if(!away&&targets.some(entry=>entry.blocked&&entry.target.id===cmd.target))Object.assign(cmd,{fire:false,kinetic:false});
    if(sturdy)full(pilot);
    driver.step([[pilot,cmd]]);
    tracker.sample(region,1/30);
    for(const hail of run().hailEvents??[])if(!heard.has(hail.id)){heard.add(hail.id);log.hails.push({at:+driver.seconds.toFixed(1),speaker:hail.speaker,text:hail.text});}
    if(pilot.hull<=0||pilot.trainingRecoverySeconds>0){log.lost=true;break;}
  }
  if(log.path.length)log.path.at(-1).seconds??=+(driver.seconds-since).toFixed(1);
  tracker.close(run().id,run().stage);const report=tracker.report(run().id);
  return {...game,...log,report,seconds:+driver.seconds.toFixed(1),stage:run().stage,bonuses:run().bonuses??[],result:pilot.account.missionResult};
}
