// Shared setup for the two season 5 "calls" missions (no-answer.mjs, left-on-tuesday.mjs): the real missions, accepted at the real berth and
// flown with the real controls by the objective marker. The long legs between systems are placed; everything inside a scene is flown.
import assert from 'node:assert/strict';
import {setInput} from './flight.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {tickRegion,locate} from './regional.mjs';
import {definitions,newRegion,place,prepare,order} from './mission-autoplay-support.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-entities.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {navigationPoint} from './mission-combat-flight.mjs';
import {createBot} from './combat-bot.mjs';
import {park} from './cover-pilot.mjs';
export {definitions,place,order};
export const DT=1/20;
export function enlist(id,{flags={},extra=[],loadout='white-star-ranger',setup}={}){
  const definition=definitions.find(item=>item.id===id),region=newRegion(),home=region.get('epsilon');
  const pilots=['p',...extra].map(name=>{addFittedPilot(home,name,'Pilot '+name,loadout);const pilot=home.pilots.get(name);pilot.legalId='seat:'+name;return pilot;}),[pilot]=pilots;
  prepare(region,definition,pilot);Object.assign(region.missionGraph.flags,flags);setup?.(region);
  for(const each of pilots)place(region,each,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const s={region,pilots,pilot,said:[],get graph(){return region.missionGraph;},get run(){return region.missionGraph.runs.findLast(row=>row.definitionId===id);}};
  for(const each of pilots.slice(1))assert.ok(order(region,each,{action:'helpAndTrack'},s.run),s.graph.notice);
  const bots=new Map(),marks=new Map(),known=new Set();let seq=0;
  s.time=0;
  s.group=name=>findMissionEntities(region,s.run,name);
  s.view=(who=pilot)=>missionSystemView(region,who,definitions).active;
  s.choose=(choiceId,who=pilot)=>assert.ok(order(region,who,{action:'choose',choiceId},s.run),choiceId+': '+s.graph.notice);
  s.send=(who,cmd)=>setInput(locate(region,who.id),who.id,{seq:seq=Math.max(seq,who.seq??0)+1,...cmd});
  s.step=()=>{
    advanceMissionSystem(region,DT,definitions);tickRegion(region,DT);s.time+=DT;
    for(const each of pilots)for(const hail of missionHailsFor(region,each))if(!known.has(hail.id)){known.add(hail.id);s.said.push({at:s.time,node:s.run.node,id:hail.id.split(':').at(-1),speaker:hail.speaker,text:hail.text});}
  };
  // Flies to the marker and holds there; `fight` also shoots what the mission calls hostile.
  s.fly=(who=pilot,{fight=true}={})=>{
    const world=locate(region,who.id);if(!world||who.docked||who.jump||who.gateStage)return;
    if(!bots.has(who))bots.set(who,createBot());
    const goal=navigationPoint(region,who,()=>s.run,definitions),hostiles=fight?world.traffic.filter(ship=>ship.missionHostile&&!ship.destroyed&&!ship.disabled&&ship.hull>0&&s.run.node.startsWith('crossfire')&&s.wanted?.includes(ship.missionGroup)):[];
    const last=marks.get(who),moved=goal&&last?Math.hypot(goal.x-last.x,goal.y-last.y,goal.z-last.z)/DT:0;if(goal)marks.set(who,{...goal});
    s.send(who,hostiles.length?bots.get(who).step(who,{hostiles,goal,hold:60,dt:DT,world}):goal?park(who,goal,moved<120?moved:0):{brake:true});
  };
  s.until=(done,seconds,each=()=>{})=>{const from=s.time;while(s.time-from<seconds){if(done())return s.time-from;each();s.step();}return null;};
  s.heard=id=>s.said.some(row=>row.id===id);
  return s;
}
