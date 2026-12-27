// A flight that begins at one step of a mission, reached the way the game reaches it. The steps before the last berth on the way are walked:
// the real orders, answers, effects and spawns, without the flying (packages/sim/mission-walk.mjs). From that berth a practised pilot flies on
// until the step begins, so ships, damage, cargo and everybody's place in the world are what a player finds there.
// What only a pilot with a past has (a solved gossip case, a word heard in a bar, a flag of an earlier mission) is read from the conditions
// on the way and set before the mission starts. Whoever uses this says what was set: `sayGiven`.
import {place,prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {walkMission} from '../../packages/sim/mission-walk.mjs';
import {sceneOf} from '../../packages/sim/mission-offers.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {createMissionPlayer} from './mission-player.mjs';
import {edgesOf,needsOf,say} from './mission-routes.mjs';
import {exitsOf,leavesOf} from './mechanics.mjs';
import {playSession} from './session.mjs';

/** What a condition needs from before the mission: [{case:…}, {flag:…,equals:…}, …]. The first way of an `any`; nothing for what must not be. */
export function givenFor(definition,test){
  if(!test||test.not)return [];
  if(test.all)return test.all.flatMap(child=>givenFor(definition,child));if(test.any)return givenFor(definition,test.any[0]);
  if(test.case||test.pull||test.pullLeads)return [test];
  return needsOf(definition,test).flatMap(row=>row.given??[]);
}
/** The same in words, for the output. */
export const sayGiven=test=>test.case?`the gossip case “${test.case.id}” is ${test.case.is}`:test.pull?`${test.pull.side} pull of at least ${test.pull.min}`:test.pullLeads?`more ${test.pullLeads} pull than the other`:say(test);
const answersFor=(definition,test)=>needsOf(definition,test).flatMap(row=>row.answer??[]);

/** The way a player takes to a step: the fewest steps, no step lost if there is another way, and conditions only where they must be.
 * {nodes, labels: the answers to give, picks: {node: choice id}, letFail: steps to lose, given, chance: conditions that only the play decides}, or null. */
export function wayTo(definition,target){
  const cost=new Map([[definition.start,0]]),came=new Map(),open=new Set([definition.start]);
  while(open.size){
    const name=[...open].reduce((a,b)=>cost.get(a)<=cost.get(b)?a:b);open.delete(name);if(name===target)break;
    const node=definition.nodes[name];if(!node)continue;const {failed}=exitsOf(node);
    for(const edge of edgesOf(definition,name)){
      const lost=failed.includes(edge.to),settled=!edge.when||givenFor(definition,edge.when).length||answersFor(definition,edge.when).length;
      const sum=cost.get(name)+1+(lost?1000:0)+(edge.when?settled?10:40:0);
      if(sum<(cost.get(edge.to)??Infinity)){cost.set(edge.to,sum);came.set(edge.to,{from:name,edge,lost});open.add(edge.to);}
    }
  }
  if(!definition.nodes[target]||!cost.has(target))return null;
  const path=[];for(let at=target;at!==definition.start;){const row=came.get(at);path.unshift(row);at=row.from;}
  const earlier=path.flatMap(row=>answersFor(definition,row.edge.when)),picks=Object.fromEntries(path.filter(row=>row.edge.id).map(row=>[row.from,row.edge.id]));
  const given=[...new Map(path.flatMap(row=>givenFor(definition,row.edge.when)).map(row=>[JSON.stringify(row),row])).values()];
  return {nodes:[definition.start,...path.map(row=>row.edge.to)],picks,labels:[...path.filter(row=>row.edge.label).map(row=>row.edge.label),...earlier.map(row=>row.label)],letFail:path.filter(row=>row.lost).map(row=>row.from),given,
    chance:path.filter(row=>row.edge.when&&!givenFor(definition,row.edge.when).length&&!answersFor(definition,row.edge.when).length).map(row=>say(row.edge.when))};
}
/** The last step on the way (the wanted one included) that a pilot begins in a berth: from there on it is flown. */
export function berthBefore(definition,way){
  const lands=node=>leavesOf(node.objective).some(item=>item.type==='dock'||item.type==='supply'||['deliver','smuggle'].includes(item.type)&&item.portId);
  for(let i=way.nodes.length-1;i>0;i--)if(sceneOf(definition,way.nodes[i])?.kind==='landing'||lands(definition.nodes[way.nodes[i-1]])&&!way.letFail.includes(way.nodes[i-1]))return way.nodes[i];
  return definition.start;
}

/** The steps from which the wanted one can still come. */
function leadingTo(definition,target){
  const found=new Set([target]);for(let grew=true;grew;){grew=false;for(const name of Object.keys(definition.nodes))if(!found.has(name)&&edgesOf(definition,name).some(edge=>found.has(edge.to))){found.add(name);grew=true;}}
  return found;
}
const runOf=(region,definition)=>region.missionGraph?.runs.findLast(run=>run.definitionId===definition.id&&run.stage==='active');
/** Takes the job and goes through its steps without flying, up to the beginning of `to`. The pilot is in the ship and the port it starts from. */
export function walkUpTo({region,pilotId,definition,way,to}){
  const pilotNow=()=>locate(region,pilotId).pilots.get(pilotId),reached=Symbol(),seen=[];let error=null;
  if(way.given.length)prepare(region,{requirements:{when:{all:way.given}}},pilotNow());
  try{error=walkMission(region,pilotNow(),definition,{pick:(row,node,choices)=>choices.find(choice=>choice.id===way.picks[node]),lose:()=>way.letFail.includes(seen.at(-1)),onStep(active,run){seen.push(run.node);if(run.node===to)throw reached;}}).error;}
  catch(thrown){if(thrown!==reached)throw thrown;
    const scene=sceneOf(definition,to),run=runOf(region,definition);if(scene?.kind==='landing')place(region,pilotNow(),scene.systemId,{portId:scene.portId});
    // The walk took no time, so the radio of its steps would still be waiting. What belongs to this step has not been said yet.
    delete run.hailEvents;delete run.beatEvents;return {seen};}
  return {seen,error:error??`the walk went ${seen.join(' → ')} and never came to ${to}`};
}
/** Takes a flight that stands apart from the campaign, in the Journal, with the player's hands. Says why when that failed. */
export async function openApart({seat,definition,random}){
  const over=Symbol(),pilot=createMissionPlayer('fighter',random,{title:definition.title,apart:true,skims:true});
  try{await playSession({seat,player:pilot,checks:[],seconds:90,onLook:({truth})=>{if(runOf(truth.region,definition)||pilot.done)throw over;}});}catch(thrown){if(thrown!==over)throw thrown;}
  return runOf(seat.truth.region,definition)?null:pilot.done??'the Journal did not open that flight';
}
const MOST=1500; // seconds of flight from the last berth to the step
/** Brings the pilot of an open seat to the beginning of `step`. {how, seconds} when it is there, {error} when it could not get there. */
export async function reachScene({seat,definition,way,step,from=berthBefore(definition,way),random,by,walked=()=>{}}){
  if(definition.apart){const why=await openApart({seat,definition,random});if(why)return {error:why};}
  const {region,pilotId}=seat.truth,went=walkUpTo({region,pilotId,definition,way,to:from});if(went.error)return {error:went.error};
  walked();
  const docked=!!locate(region,pilotId).pilots.get(pilotId).docked,pilot=from===step?{step(){}}:Object.assign(createMissionPlayer('fighter',random,{title:definition.title,by,prefer:way.labels,skims:true}),{accepted:true,launched:!docked});
  const began=seat.time,over=Symbol(),path=[],hopeful=leadingTo(definition,step);let error=null,seen=false,heard='';
  const onLook=({truth,screen})=>{
    const run=runOf(region,definition),node=run?.node;pilot.at=node;pilot.letFail=way.letFail.filter(id=>id!==step);
    if(node&&path.at(-1)!==node)path.push(node);
    if(node===step){if(truth.state.missionSystem?.active?.nodeTitle===definition.nodes[step].title&&(from!==step||truth.state.systemId===locate(region,pilotId).systemId)){seen=true;heard=screen.line('flightRadio').slice(0,700);throw over;}return;}
    error=!run?`the mission ended after ${path.join(' → ')}`:!hopeful.has(node)?`the flight from “${from}” went to “${node}”, and from there no way leads to it`:pilot.deaths?`the test pilot was shot down in “${node}”`:pilot.done?`the test pilot stopped in “${node}”: ${pilot.done}`:null;
    if(error)throw over;
  };
  try{await playSession({seat,player:pilot,checks:[],seconds:MOST,onLook});}catch(thrown){if(thrown!==over)throw thrown;}
  if(!seen)return {error:error??`the test pilot was still in “${path.at(-1)}” after ${MOST} s`};
  return {heard,seconds:Math.round(seat.time-began),from,walked:went.seen.slice(0,-1),flown:path.slice(0,-1),docked:!!locate(region,pilotId).pilots.get(pilotId).docked};
}
/** Has the scene been played to its end? `steps`: those since it began, the running one last; `count`: how many belong to it. */
export const sceneOver=(steps,count)=>steps.filter(step=>step.status==='active'&&step.node).length>count;
/** The result of a flight cut to its scene: what came after counts for how the last step ended, and for nothing else. `heard`: the line that was still
 * on the radio when it began. It is the step before's, and how long it could be read is not known here.
 * `after`: the lines of the next step that a recording, which goes on for a moment, still holds. */
export const TAIL=3;
export function cutToScene(output,{step,count,heard,...more}){
  const next=output.steps.filter(row=>row.node)[count],end=next?.at??output.seconds,steps=output.steps.filter(row=>row.at<end&&row.node);
  const ended=steps.length?steps.every(row=>['done','other'].includes(row.ended)):false;
  return {...output,steps,seconds:end,status:next?ended?'scene over':'scene lost':output.status,radio:output.radio.filter(row=>row.at<end&&!(heard&&row.text===heard&&row.at<1)),scene:{step,count,heard,after:next?output.radio.filter(row=>row.at>=end&&row.at<end+TAIL):[],...more}};
}
