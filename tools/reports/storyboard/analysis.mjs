// Mission storyboard: path enumeration, the two-policy runs, per-node measures and the agency check (sections 2 and 3).
import {playStoryboardRun} from './run.mjs';
import {geometryFacts} from './geometry.mjs';
import {externalReads,seedLabel} from './flags.mjs';
import {evaluateExperience} from './card.mjs';
import {measureHumanPilot} from './pilots.mjs';

/** The world RNG seed of the base run (so a report repeats), and of seed variant v (1..K): only the world's simRandom streams differ. */
export const BASE_RNG_SEED=1000;
export const variantRngSeed=variant=>variant*7919+13;
/** Variant v also starts every fight node this many seconds late: the sim draws no random numbers in these fights, so only timing separates samples. */
export const variantStartJitter=variant=>Math.round(variant*0.37*100)/100;

const r1=value=>Math.round((value??0)*10)/10;
/** One node's measures from one run: what the card checks and the agency table prints. Dead air leaves jump time out (the quiet tracker). */
export function nodeMeasure(result,rec){
  const tracked=result.tracker?.nodes?.find(node=>node.nodeId===rec.nodeId)??{};
  const quiet=result.quiet?.nodes?.find(node=>node.nodeId===rec.nodeId);
  return {
    nodeId:rec.nodeId,policy:rec.policy,
    outcome:rec.viaSuccess?'success':'failure',lost:!!rec.lost,exit:rec.exit,
    ...(rec.lossSeconds?.length&&{firstLossSeconds:r1(rec.lossSeconds[0]),recoveries:rec.recoveries??0}),
    seconds:r1(tracked.seconds??rec.seconds),travelSeconds:r1(rec.travelSeconds),
    firstContactSeconds:tracked.firstContactSeconds??null,deadAirSeconds:quiet?.deadAirSeconds??tracked.deadAirSeconds??0,
    hostiles:rec.hostiles??0,kills:rec.kills??{},disables:rec.disables??{},byGroup:rec.byGroup??{},wards:rec.wards??{},
    enteredSeconds:rec.enteredSeconds??0,wardLossBeforeArrival:rec.wardLossBeforeArrival??{},friendlyFireHolds:r1(rec.friendlyFireHolds),stall:tracked.worstStall??0,unmarked:!!tracked.unmarked,
    // wardFinal: the lowest escorted ward's health (%) when the node ended (null: no ward); pilotMin: the pilot's lowest health (%) in the node;
    // downed: first disable or destruction per victim mission group, by the side of the last hit; objectiveGroups: the node's destroy, disable and board groups.
    wardFinal:Object.keys(rec.wards??{}).length?Math.min(...Object.values(rec.wards).map(row=>row.final)):null,pilotMin:rec.pilotMin??null,downed:rec.downed??{},objectiveGroups:rec.objectiveGroups??[]
  };
}
/**
 * Unfired beats of one run (the experience tracker's unfiredBeats), limited to nodes the bot actually flew. A node completed by
 * teleport (a leg flown on an earlier path, a scan or wait, a scene) never ran its fight, so its beats could not happen and are not judged.
 */
export function unfiredBeats(result){
  const flown=new Set((result.nodes??[]).filter(rec=>rec.flown&&!rec.scene).map(rec=>rec.nodeId));
  return (result.tracker?.unfiredBeats??[]).filter(beat=>flown.has(beat.node));
}
/** Tracker warnings for one run: stall and marker warnings from the plain tracker, dead air from the quiet one (jump time left out). */
export function runWarnings(result){
  const plain=(result.tracker?.warnings??[]).filter(text=>!/dead air/.test(text));
  return [...plain,...(result.quiet?.warnings??[]).filter(text=>/dead air/.test(text))];
}

/**
 * A leg that met hostiles is never reused (its no-fire run must fly it).
 * Plays every path (up to maxPaths) with the solo policy, then the no-fire policy at each node that had hostiles. A path is a seed (what
 * earlier missions decided: one flag or contact mark at a time, from flags.externalReads) plus the choices taken. The unseeded default
 * comes first; a seed is queued once a played path reaches a node that reads it, with that path's choices, so the branch it opens is met.
 */
export function runMission(definition,{definitions,maxPaths=8,quick=false,maxFlownSeconds=1500,wallBudgetMs=Infinity,variants=5,card=null,log=()=>{},loadout=null,rank=0,humanSeeds=0}={}){
  // humanSeeds: seeds per start of the human-model pilot (pilots.mjs) over the mission's combat nodes, in the same ship; 0 = off.
  const started=Date.now(),cap=quick?1:maxPaths,paths=[],queue=[{seed:{},forced:{},priority:0,tag:'default'}],seen=new Set(),scheduled=new Set(['']),skipped=[];
  const external=externalReads(definition,definitions),seedsQueued=new Set(),seedNotes=[],flownLegs=new Map(),nofireRuns=new Map();
  const opts=extra=>({definitions,maxFlownSeconds,rngSeed:BASE_RNG_SEED,loadout,rank,...extra});
  const seedKey=seed=>seedLabel(seed);
  // A wall-clock budget per mission keeps a chapter run bounded (4.3 has many branches): the first path always plays; once the budget is spent
  // the remaining paths and no-fire runs are not played and are listed as skipped, so the report shows them as a warning rather than hiding them.
  const overBudget=()=>Date.now()-started>wallBudgetMs;
  while(queue.length&&paths.length<cap&&(!paths.length||!overBudget())){
    queue.sort((a,b)=>a.priority-b.priority);
    // A flight leg with no fight is flown once per mission; later paths teleport it (unless it reads the path's seed).
    const item=queue.shift(),reuseLegs=new Map([...flownLegs].filter(([nodeId])=>!item.seedRow?.nodes.includes(nodeId)).map(([nodeId,id])=>[nodeId,'flight leg flown on '+id+'; teleported here']));
    const result=playStoryboardRun(definition,opts({forced:item.forced,policy:'solo',seed:item.seed,reuseLegs}));
    const prefix0=seedKey(item.seed)?'['+seedKey(item.seed)+'] ':'';
    const key=prefix0+result.choices.map(choice=>choice.nodeId+':'+choice.took).join(' > ');
    if(seen.has(key))continue;seen.add(key);
    // A seed that changed nothing (no node that reads it was met) adds no path.
    const visited=new Set(result.nodes.map(rec=>rec.nodeId));
    if(item.seedRow&&!item.seedRow.nodes.some(nodeId=>visited.has(nodeId))){seedNotes.push(item.tag+': no node that reads it was reached');continue;}
    const forcedAll=Object.fromEntries(result.choices.map(choice=>[choice.nodeId,choice.took]));
    const path={id:'P'+(paths.length+1),key,seed:item.seed,seedText:!!item.seedRow?.text,forced:forcedAll,result,nofire:{}};
    for(const rec of result.nodes)if(rec.flown&&rec.leg&&!rec.scene&&!rec.hostiles&&!flownLegs.has(rec.nodeId))flownLegs.set(rec.nodeId,path.id);
    paths.push(path);log(definition.id+' '+path.id+' solo'+(prefix0?' '+prefix0.trim():'')+': '+result.outcome+(result.error?' ('+result.error+')':'')+' '+result.wallMs+' ms');
    // A seed that only changes words (a voice or hail line) plays one path: its choices cannot differ from the unseeded ones.
    for(const [index,choice] of (item.seedRow?.text?[]:result.choices.entries())){
      const prefix=prefix0+result.choices.slice(0,index).map(row=>row.nodeId+':'+row.took).join(' > ');
      for(const option of choice.options){
        if(option.id===choice.took)continue;
        const id=prefix+(prefix&&!prefix.endsWith('] ')?' > ':'')+choice.nodeId+':'+option.id;
        if(scheduled.has(id))continue;scheduled.add(id);
        const takenNext=choice.options.find(row=>row.id===choice.took)?.next;
        queue.push({seed:item.seed,forced:{...Object.fromEntries(result.choices.slice(0,index).map(row=>[row.nodeId,row.took])),[choice.nodeId]:option.id},priority:option.next!==takenNext?0:1,tag:id});
      }
    }
    // Seeds: route reads (a branch, a choice gate, a spawn) before text-only reads (a voice or hail line).
    if(Object.keys(item.seed).length)continue;
    for(const row of external){
      if(!row.nodes.some(nodeId=>visited.has(nodeId)))continue;
      for(const value of row.values){
        const seed={[row.key]:value},tag='['+seedKey(seed)+']';
        if(seedsQueued.has(tag))continue;seedsQueued.add(tag);
        queue.push({seed,seedRow:row,forced:forcedAll,priority:row.text?2:0,tag});
      }
    }
  }
  for(const item of queue)skipped.push(item.tag);
  for(const row of external)for(const value of row.values){const tag='['+seedKey({[row.key]:value})+']';if(!seedsQueued.has(tag))seedNotes.push(tag+': no played path reached a node that reads it ('+row.nodes.join(', ')+')');}
  for(const path of paths){
    const hostileNodes=[...new Set(path.result.nodes.filter(rec=>rec.flown&&rec.hostiles>0).map(rec=>rec.nodeId))];
    for(const nodeId of hostileNodes){
      if(overBudget()){skipped.push('no-fire run at '+nodeId+' ('+path.id+', time budget)');continue;}
      // The same choices before the fight (and no seed that changes the route) give the same no-fire run: play it once.
      const before=path.result.choices.filter(choice=>path.result.nodes.findIndex(rec=>rec.nodeId===choice.nodeId)<path.result.nodes.findIndex(rec=>rec.nodeId===nodeId)).map(choice=>choice.nodeId+':'+choice.took).join(' > ');
      const nofireKey=nodeId+'|'+before+'|'+(path.seedText?'':seedKey(path.seed));
      if(nofireRuns.has(nofireKey)){path.nofire[nodeId]=nofireRuns.get(nofireKey);continue;}
      const reuseLegs=new Map([...flownLegs].map(([id,pathId])=>[id,'flight leg flown on '+pathId+'; teleported in the no-fire run']));
      const result=playStoryboardRun(definition,opts({forced:path.forced,policy:'solo',nofireAt:new Set([nodeId]),seed:path.seed,reuseLegs}));
      path.nofire[nodeId]=result;nofireRuns.set(nofireKey,result);
      log(definition.id+' '+path.id+' no-fire at '+nodeId+': '+result.outcome+' '+result.wallMs+' ms');
    }
  }
  const summary=summarise(definition,paths,skipped,Date.now()-started,{external,seedNotes,loadout,rank});
  if(variants>0&&!quick)replayVariants(definition,summary,{paths,variants,card,flownLegs,opts,log,skipped,over:()=>Date.now()-started>wallBudgetMs*1.5});
  summary.human=humanSeeds>0?measureHumanPilot(definition,{definitions,loadout,rank,seeds:humanSeeds,log}):null;
  summary.agency=agencyRows(summary.measures,new Set(Object.entries(card?.block?.nodes??{}).filter(([,expected])=>['success','any'].includes(expected.withoutPlayer)).map(([id])=>id)));summary.wallMs=Date.now()-started;
  return summary;
}

/**
 * Seed variants (the verdict on a fight must not rest on one sample). A fight node that failed on the base seed, or whose measure broke a
 * card expectation, is replayed with K other world seeds: same choices and flags, only simRandom differs. Paths whose fight does not
 * depend on the path are one fight and are replayed once. The result is measures[nodeId].variants = [{pathId, runs:[nodeMeasure]}]; agencyRows
 * and card.evaluateExperience turn "lost in every variant" into FAIL and a mixed result into a WARN (knife edge). The replays get half the
 * wall budget again beyond the mission's own; what does not fit is listed in skipped.
 */
function replayVariants(definition,summary,{paths,variants,card,flownLegs,opts,log,skipped,over}){
  const bad=(nodeId,m)=>{
    if(m.hostiles>0&&m.outcome!=='success')return true;
    return !!card&&evaluateExperience(card,{[nodeId]:{solo:[m],nofire:[]}},definition.id).some(row=>row.nodeId===nodeId&&row.level==='FAIL');
  };
  for(const [nodeId,got] of Object.entries(summary.measures)){
    const failing=new Set(got.solo.filter(m=>bad(nodeId,m)).map(m=>m.path));
    if(!failing.size)continue;
    const groups=[],seenFights=new Set();
    for(const path of paths){
      if(!failing.has(path.id))continue;
      const index=path.result.nodes.findIndex(rec=>rec.nodeId===nodeId);
      const before=path.result.choices.filter(choice=>path.result.nodes.findIndex(rec=>rec.nodeId===choice.nodeId)<index).map(choice=>choice.nodeId+':'+choice.took).join(' > ');
      const key=before+'|'+(path.seedText?'':seedLabel(path.seed));
      if(seenFights.has(key))continue;seenFights.add(key);
      const runs=[];
      for(let variant=1;variant<=variants;variant++){
        if(over()){skipped.push('seed variant '+variant+' of '+nodeId+' ('+path.id+', time budget)');continue;}
        // The leg under test is flown again: a teleported one has no result to judge.
        const reuseLegs=new Map([...flownLegs].filter(([id])=>id!==nodeId).map(([id,pathId])=>[id,'flight leg flown on '+pathId+'; teleported in the variant run']));
        const result=playStoryboardRun(definition,opts({forced:path.forced,policy:'solo',seed:path.seed,reuseLegs,rngSeed:variantRngSeed(variant),startJitter:variantStartJitter(variant)}));
        const rec=result.nodes.find(row=>row.nodeId===nodeId&&row.flown&&row.policy!=='nofire');
        runs.push(rec?{...nodeMeasure(result,rec),variant}:{nodeId,outcome:'failure',notReached:true,variant,hostiles:0,seconds:0,deadAirSeconds:0,firstContactSeconds:null,kills:{},disables:{},wards:{}});
        log(definition.id+' '+path.id+' variant '+variant+' at '+nodeId+': '+runs.at(-1).outcome+' '+result.wallMs+' ms');
      }
      groups.push({pathId:path.id,runs});
    }
    got.variants=groups;
  }
}

function summarise(definition,paths,skipped,wallMs,extra){
  const measures={},snapshots=new Map(),fired=new Set(),flagsSet=new Map();
  const push=(nodeId,policy,measure)=>{(measures[nodeId]??={solo:[],nofire:[]})[policy].push(measure);};
  for(const path of paths){
    const runs=[{result:path.result,policyAt:null},...Object.entries(path.nofire).map(([nodeId,result])=>({result,policyAt:nodeId}))];
    for(const {result} of runs){
      for(const [id,snap] of result.snapshots)if(!snapshots.has(id))snapshots.set(id,snap);
      for(const id of result.hailIds??[])fired.add(id);
      for(const key of Object.keys(result.flagsSet??{}))(flagsSet.get(key)??flagsSet.set(key,new Set()).get(key)).add(path.id);
      for(const rec of result.nodes.filter(row=>row.flown&&!row.scene))push(rec.nodeId,rec.policy==='nofire'?'nofire':'solo',{...nodeMeasure(result,rec),path:path.id});
    }
  }
  const geometry=[...snapshots.values()].map(snap=>geometryFacts(snap));
  return {definition,paths,skipped,measures,geometry,firedHails:fired,flagsSet,agency:agencyRows(measures),wallMs,...extra};
}

/** Section 3: one row per node that had hostiles (`noFireOk`: node ids whose card expects success without firing). Flags "player does not matter" and "unwinnable". */
export function agencyRows(measures,noFireOk=new Set()){
  const rows=[];
  for(const [nodeId,got] of Object.entries(measures)){
    const fights=[...got.solo,...got.nofire].some(m=>m.hostiles>0);
    if(!fights)continue;
    const sum=(runs,group,key)=>runs.reduce((total,m)=>total+(m[group]?.[key]??0),0);
    const solo=got.solo[0],nofire=got.nofire[0];
    const friendly=sum(got.solo,'kills','friendly')+sum(got.solo,'disables','friendly'),player=sum(got.solo,'kills','player')+sum(got.solo,'disables','player'),hostile=sum(got.solo,'kills','hostile')+sum(got.solo,'disables','hostile'),total=friendly+player+hostile+sum(got.solo,'kills','unknown')+sum(got.solo,'disables','unknown');
    const flags=[];
    // A card that says the node succeeds without the pilot firing (an evade or outrun job: the flying is the player's part) is not a defect.
    if(got.nofire.some(m=>m.outcome==='success')&&!noFireOk.has(nodeId))flags.push('player does not matter: the node succeeds when the player never fires');
    if(total>0&&friendly*2>=total)flags.push('player does not matter: NPC friendlies made '+friendly+' of '+total+' kills and disables while the solo player made '+player);
    const lostText='the solo pilot '+(got.solo.some(m=>m.lost)?'was destroyed':'failed the node')+' in '+got.solo.filter(m=>m.outcome!=='success').length+' of '+got.solo.length+' runs';
    if(got.solo.some(m=>m.outcome!=='success')){
      const groups=(got.variants??[]).filter(group=>group.runs.length),total=groups.reduce((sum,group)=>sum+group.runs.length,0),won=groups.map(group=>group.runs.filter(run=>run.outcome==='success').length);
      const wards=groups.flatMap(group=>group.runs).flatMap(run=>Object.values(run.wards??{}).map(ward=>ward.min)).filter(Number.isFinite);
      const range=wards.length?'; ward lowest health '+Math.min(...wards)+'-'+Math.max(...wards)+'%':'';
      if(!groups.length)flags.push('unwinnable: '+lostText);
      else if(won.every(count=>count>0))flags.push('knife edge: '+lostText+' on the base seed, but won '+won.reduce((a,b)=>a+b,0)+' of '+total+' seed variants'+range);
      else flags.push('unwinnable: '+lostText+', and lost in '+(total-won.reduce((a,b)=>a+b,0))+' of '+total+' seed variants too ('+won.reduce((a,b)=>a+b,0)+' won)'+range);
    }
    if(!got.nofire.length)flags.push('no no-fire run reached this node');
    rows.push({nodeId,variants:got.variants??[],nofire,solo,got,friendly,player,hostile,total,flags});
  }
  return rows;
}

/** Hostile kills plus disables that one mission group scored at one node, summed over the solo runs (0 when the node was not flown). */
export function groupScore(measures,nodeId,group){
  return (measures[nodeId]?.solo??[]).reduce((total,m)=>total+(m.byGroup?.[group]?.kills??0)+(m.byGroup?.[group]?.disables??0),0);
}
