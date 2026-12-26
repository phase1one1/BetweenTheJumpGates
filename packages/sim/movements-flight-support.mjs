// Flies 5.5 Movements of Fire and Shadow with the real controls in a chapter 5 ship (mission-movements.test.mjs, mission-burning-sky.test.mjs).
import assert from 'node:assert/strict';
import {addPilot,setInput} from './flight.mjs';
import {tickRegion,requestJump,locate} from './regional.mjs';
import {definitions,newRegion,place,prepare,order} from './mission-autoplay-support.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {navigationPoint,benchmarkFit} from './mission-combat-flight.mjs';
import {createBot} from './combat-bot.mjs';

export const DT=1/30,definition=definitions.find(item=>item.id==='ch5-movements'),court='centauri_prime-surface';
const alive=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0;

export function start({flags={},extra=[],mission=definition}={}){
  const region=newRegion(),home=region.get('epsilon');
  const pilots=['p',...extra].map(id=>{addPilot(home,id,'Pilot '+id,benchmarkFit(5).loadout);const pilot=home.pilots.get(id);pilot.legalId='seat:'+id;return pilot;}),[pilot]=pilots;
  prepare(region,mission,pilot);for(const each of pilots)place(region,each,'epsilon',{portId:'station'});
  const graph=region.missionGraph;Object.assign(graph.flags,flags);
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:mission.id,offerRevision:graph.worldRevision},definitions),graph.notice);
  const id=graph.runs.at(-1).id,run=()=>region.missionGraph.runs.find(item=>item.id===id),heard=new Map();
  for(const each of pilots.slice(1))assert.ok(order(region,each,{action:'helpAndTrack'},run()),graph.notice);
  const choose=(choiceId,who=pilot)=>assert.ok(order(region,who,{action:'choose',choiceId},run()),choiceId+': '+region.missionGraph.notice);
  let seq=0,clock=0;
  const send=(who,cmd)=>setInput(locate(region,who.id),who.id,{seq:seq=Math.max(seq,who.seq??0)+1,...cmd});
  const step=()=>{advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);clock+=DT;for(const hail of missionHailsFor(region,pilot)){const key=hail.id.split(':').at(-1);if(!heard.has(key))heard.set(key,clock);}};
  const until=(done,seconds,each=()=>{})=>{for(let t=0;t<seconds;t+=DT){if(done())return t;each(t);step();}return null;};
  const launch=(who=pilot)=>{for(const interact of [true,false]){send(who,{interact});tickRegion(region,DT);}assert.equal(who.docked,false,'lifts off');};
  const group=name=>findMissionEntities(region,run(),name);
  const hand=createHand({region,run,now:()=>clock}),fly=(who=pilot,options)=>{const cmd=hand(who,options);if(cmd)send(who,cmd);};
  return {region,run,pilot,pilots,heard,choose,launch,fly,send,step,until,group,get clock(){return clock;},view:(who=pilot)=>missionSystemView(region,who,definitions).active};
}
/** The pilot's hand: what it does this tick on whatever step the run is at (null: nothing to do). The browser host flies with it too. */
export function createHand({region,run,now}){
  const bots=new Map(),opening=new Map(),find=name=>findMissionEntities(region,run(),name);
  // What a player shoots at: the step's own targets, or whoever is after the ships it counts.
  const targetsOf=node=>{
    const names=leafObjectives(node.objective).filter(item=>['down','destroy','disable'].includes(item.type)).map(item=>item.group);
    const wards=node.counter?.departures?.group,hunters=wards?Object.entries(run().groups).filter(([,record])=>record.config?.attackGroup===wards).map(([name])=>name):[];
    return [...names,...hunters].flatMap(find).filter(ship=>alive(ship)&&!ship.missionHold&&!ship.missionCeased);
  };
  return (who,{fight=true}={})=>{
    const world=locate(region,who.id);if(!world||who.jump||who.gateStage)return;
    const node=run().definitionSnapshot.nodes[run().node],leaf=leafObjectives(node.objective)[0];if(!leaf||leaf.type==='choice')return;
    if(leaf.systemId&&leaf.systemId!==world.systemId){requestJump(world,who.id,{destination:leaf.systemId});if(who.gateStage)return;}
    if(!bots.has(who))bots.set(who,createBot());
    if(leaf.maxSpeed&&Math.hypot(who.x-leaf.position[0],who.y-leaf.position[1],who.z-leaf.position[2])<leaf.radius)return {brake:true};// beside her: stop, as the step asks
    const targets=fight?targetsOf(node):[],chase=leaf.type==='disable',goal=navigationPoint(region,who,run,definitions);
    // On top of the ship it chases, the nose can't come down far enough to bear: a player opens the range and comes round again.
    const prey=chase?targets[0]:undefined;
    if(prey){
      const [dx,dz]=[who.x-prey.x,who.z-prey.z],flat=Math.hypot(dx,dz)||1;
      if(Math.abs(who.y-prey.y)>flat*.8||flat<120)opening.set(who,{x:prey.x+dx/flat*520,y:prey.y+20,z:prey.z+dz/flat*520,until:now()+2.5});
      const out=opening.get(who);
      if(out&&now()<out.until){return {...bots.get(who).step(who,{hostiles:[],goal:out,dt:DT}),fire:false};}
    }
    const cmd=targets.length||goal?bots.get(who).step(who,{hostiles:targets,goal:chase?null:goal,hold:leaf.type==='travel'?160:0,standoff:chase?600:undefined,dt:DT}):{brake:true};
    // Down to a berth or up to a marker: slow in good time, as a player does.
    if(!targets.length&&goal&&(leaf.maxSpeed||['dock','deliver','travel'].includes(leaf.type))&&who.speed>Math.max(18,Math.hypot(goal.x-who.x,goal.y-who.y,goal.z-who.z)/5))Object.assign(cmd,{thrust:0,brake:true});
    return {...cmd,fire:!!cmd.fire&&!who.beamSpent};// a beam that ran dry fires again only after the trigger is let go
  };
}
/** At Zhabar's dock, with the doctor's answer given. `way`: 'yard', or 'rivet' for a pilot who solved the case. */
export function atTheYard({way='yard',...options}={}){
  const s=start(options);s.choose('go');s.step();assert.equal(s.run().node,'passage');
  if(way==='rivet')for(const each of s.pilots)each.account.word={...each.account.word,cases:{...each.account.word?.cases,'it-isnt-them':{solved:'right'}}};
  for(const each of s.pilots)place(s.region,each,'zhabar',{portId:'zhabar-port'});s.until(()=>s.run().node==='denied',3);
  assert.equal(s.run().node,'denied');s.choose(way);s.step();return s;
}
/** Puts the run into a later step as a real change of step would, without flying the ones before it. */
export function skipTo(s,node){
  const run=s.run();run.node=node;run.elapsed=0;run.flightElapsed=0;run.eventTimes={};delete run.clockStart;run.bombard=null;run.history.push({node,at:s.region.missionGraph.clock??0});
}
/** Over Centauri Prime, at the start of the approach, a little inside the gate, with Vir's message aboard. */
export function overThePlanet(options={}){
  const s=start(options);s.choose('go');s.step();
  for(const each of s.pilots)place(s.region,each,'meridian_spur',{portId:'spur'});
  skipTo(s,'carry');s.until(()=>s.run().node==='pod',3);s.choose('inquiry');s.step();assert.equal(s.run().node,'approach');
  for(const each of s.pilots){place(s.region,each,'centauri_prime',{position:[1700,350,2400]});each.docked=false;each.portId=null;each.yaw=Math.atan2(-2400,-400);}
  s.step();return s;
}
