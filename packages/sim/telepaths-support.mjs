// Test-only setup for 5.1 A Tragedy of Telepaths: a pilot (and a wing) taken to a step through the real choices and berths, then flown.
import assert from 'node:assert/strict';
import {addPilot,setInput} from './flight.mjs';
import {tickRegion,requestJump,locate} from './regional.mjs';
import {definitions,newRegion,place,prepare,order} from './mission-autoplay-support.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {navigationPoint} from './mission-combat-flight.mjs';
import {createBot} from './combat-bot.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {gateArrival} from './mission-routes.mjs';

export const DT=1/30,telepaths=definitions.find(item=>item.id==='ch5-tragedy');
// `mission` flies another story mission with the same tools (cheap-seats.test.mjs).
export function telepathsRun({mission=telepaths,extra=[],flags={},completed=[],resolved=[],fit='white-star-ranger',choices={}}={}){
  const region=newRegion(),home=region.get('epsilon');seedSimRandom(region,7948);
  const pilots=['p',...extra].map(id=>{addPilot(home,id,'Pilot '+id,fit);const pilot=home.pilots.get(id);pilot.legalId='seat:'+id;return pilot;}),[pilot]=pilots;
  prepare(region,mission,pilot);
  const graph=region.missionGraph;Object.assign(graph.flags,flags);
  graph.completed=[...new Set([...graph.completed,...completed])];graph.resolved=[...new Set([...graph.resolved,...completed,...resolved])];
  for(const each of pilots)place(region,each,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:mission.id,offerRevision:graph.worldRevision},definitions),graph.notice);
  const id=graph.runs.at(-1).id,run=()=>region.missionGraph.runs.find(item=>item.id===id);
  for(const each of pilots.slice(1))assert.ok(order(region,each,{action:'helpAndTrack'},run()),graph.notice);
  const heard=new Map(pilots.map(each=>[each.id,new Map()])),bots=new Map();let seq=0;
  const send=(who,cmd)=>setInput(locate(region,who.id),who.id,{seq:seq=Math.max(seq,who.seq??0)+1,...cmd});
  const step=(dt=DT)=>{advanceMissionSystem(region,dt,definitions);tickRegion(region,dt);
    for(const each of pilots)if(locate(region,each.id))for(const hail of missionHailsFor(region,each)){const key=hail.id.split(':').at(-1);if(!heard.get(each.id).has(key))heard.get(each.id).set(key,{...hail,node:run().node});}};
  const choose=(choiceId,who=pilot)=>{assert.ok(order(region,who,{action:'choose',choiceId},run()),choiceId+': '+region.missionGraph.notice);step();};
  const launch=who=>{for(const interact of [true,false]){send(who,{interact});tickRegion(region,DT);}assert.equal(who.docked,false,'lifts off');};
  // Steers by the marker the client shows; `via` is a point to pass first.
  const fly=(who,{via,hold=0,...input}={})=>{
    const world=locate(region,who.id);if(!world||who.jump||who.gateStage||who.docked)return;
    const leaf=leafObjectives(run().definitionSnapshot.nodes[run().node].objective)[0];
    if(leaf?.systemId&&leaf.systemId!==world.systemId){requestJump(world,who.id,{destination:leaf.systemId});if(who.gateStage)return;}
    const goal=via??navigationPoint(region,who,run,definitions);if(!bots.has(who))bots.set(who,createBot());
    send(who,goal?{...bots.get(who).step(who,{hostiles:[],goal,hold,dt:DT}),...input}:{brake:true});
  };
  const until=(done,seconds,each=()=>{},dt=DT)=>{for(let t=0;t<seconds;t+=dt){if(done())return t;each(t);step(dt);}return done()?seconds:null;};
  const dock=(systemId,portId,who=pilot)=>{place(region,who,systemId,{portId});step();};
  const picks={byron:'dossier',...choices};
  // To the start of a step the short way: berths by placing, scenes by their real choices, the night at the lock on the clock.
  const to=node=>{
    for(let i=0;i<4000&&run().node!==node&&run().stage==='active';i++){
      const now=run().node,step1=run().definitionSnapshot.nodes[now],goal=step1.objective.type==='any'?step1.objective.objectives[0]:step1.objective;
      if(goal.type==='choice'){if(step1.at)for(const each of pilots)place(region,each,step1.at.systemId,{portId:step1.at.portId});choose(picks[now]??step1.choices[0].id);}
      else if(['dock','smuggle'].includes(goal.type)){for(const each of pilots)place(region,each,goal.systemId,{portId:goal.portId});step(.1);}
      else if(goal.type==='travel'){for(const each of pilots)place(region,each,goal.systemId,{position:goal.position});step(.1);}
      else step(.25);
    }
    assert.equal(run().node,node,'reaches '+node);
  };
  // Out of the jumpgate, on the way in.
  const arrive=(systemId,who=pilot)=>{const at=gateArrival(systemId),gate=region.get(systemId).gate;place(region,who,systemId,{position:at});
    who.yaw=Math.atan2(at[0]-gate.x,at[2]-gate.z);who.pitch=0;step();};
  return {region,run,pilots,pilot,place:(systemId,position,who=pilot)=>place(region,who,systemId,{position}),heard:(who=pilot)=>heard.get(who.id),send,step,choose,launch,fly,until,dock,to,arrive,
    order:(fields,who=pilot)=>order(region,who,fields,run()),flags:()=>region.missionGraph.flags,ships:group=>findMissionEntities(region,run(),group),
    view:(who=pilot)=>missionSystemView(region,who,definitions).active};
}
