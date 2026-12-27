// Mission storyboard: which paths there are, whether each can be finished, and which lines were heard on the way. Nothing here judges a fight.
import {playStoryboardRun} from './run.mjs';
import {externalReads,seedLabel} from './flags.mjs';

/** The world RNG seed of the first try (so a report repeats), and of try n+1. The seed alone changes little: the fights draw few random numbers. */
export const BASE_RNG_SEED=1000;
export const retryRngSeed=n=>n*7919+13;
/** Try n+1 also starts every fight node this many seconds late, which is what makes it another fight. */
export const retryStartJitter=n=>Math.round(n*0.37*100)/100;

/**
 * Unfired beats of one run (the experience tracker's unfiredBeats), limited to nodes the bot actually flew. A node completed by
 * teleport (a leg flown on an earlier path, a scan or wait, a scene) never ran its fight, so its beats could not happen and are not judged.
 */
export function unfiredBeats(result){
  const flown=new Set((result.nodes??[]).filter(rec=>rec.flown&&!rec.scene).map(rec=>rec.nodeId));
  return (result.tracker?.unfiredBeats??[]).filter(beat=>flown.has(beat.node));
}

const RANK={finished:0,lost:1,'cut short':2,stuck:3};
/**
 * How a run ended: {kind, at:[nodeId], why}. `finished`: to its end, every flown step done. `lost`: to its end, but the pilot lost the steps `at`.
 * `cut short`: the pilot was destroyed or the harness gave up, which says nothing about the mission. `stuck`: the mission itself did not go on.
 */
export function endOf(result){
  if(result.error)return {kind:result.cause==='mission'?'stuck':'cut short',at:[result.nodes.at(-1)?.nodeId].filter(Boolean),why:result.error};
  const at=result.nodes.filter(rec=>rec.flown&&!rec.scene&&!rec.viaSuccess).map(rec=>rec.nodeId);
  return {kind:at.length?'lost':'finished',at,why:null};
}
/** The choices a run made before it came to a node, and the seed when it can change the route: the same key means the same fight. */
function wayTo(result,nodeId,seed){
  const index=id=>result.nodes.findIndex(rec=>rec.nodeId===id),until=index(nodeId);
  return nodeId+'|'+result.choices.filter(choice=>index(choice.nodeId)<until).map(choice=>choice.nodeId+':'+choice.took).join(' > ')+'|'+seed;
}

/**
 * Plays every path (up to maxPaths). A path is a seed (what earlier missions decided: one flag or contact mark at a time, from
 * flags.externalReads) plus the choices taken. The unseeded default comes first; a seed is queued once a played path reaches a node that reads
 * it, with that path's choices, so the branch it opens is met. A path that did not come to a good end is tried again up to `retries` times,
 * because what follows a lost fight can't be heard otherwise; the best try counts. Then each fight is met once by a pilot who never fires: the
 * lines for a player who loses are heard there. A leg that met hostiles is never reused (that run must fly it).
 */
export function runMission(definition,{definitions,maxPaths=8,quick=false,maxFlownSeconds=1500,wallBudgetMs=Infinity,retries=5,log=()=>{},loadout=null,rank=0}={}){
  const started=Date.now(),cap=quick?1:maxPaths,paths=[],queue=[{seed:{},forced:{},priority:0,tag:'default'}],seen=new Set(),scheduled=new Set(['']),skipped=[];
  const external=externalReads(definition,definitions),seedsQueued=new Set(),seedNotes=[],flownLegs=new Map(),nofireRuns=new Map(),hopeless=new Set(),firedHails=new Set();
  const seedKey=seed=>seedLabel(seed);
  const play=extra=>{
    const result=playStoryboardRun(definition,{definitions,maxFlownSeconds,rngSeed:BASE_RNG_SEED,loadout,rank,policy:'solo',...extra});
    for(const id of result.hailIds??[])firedHails.add(id);
    return result;
  };
  // A wall-clock budget per mission keeps a chapter run bounded (4.3 has many branches): the first path always plays; once the budget is spent
  // the remaining paths and no-fire runs are not played and are listed as skipped, so the report shows them as a warning rather than hiding them.
  const overBudget=()=>Date.now()-started>wallBudgetMs;
  const playToTheEnd=options=>{
    let result=play(options),end=endOf(result),tries=1;
    const key=()=>wayTo(result,end.at[0],seedKey(options.seed)),first=key();
    if(end.kind==='finished'||hopeless.has(first))return {result,end,tries};
    while(tries<=(quick?0:retries)&&end.kind!=='finished'&&!overBudget()){
      const next=play({...options,rngSeed:retryRngSeed(tries),startJitter:retryStartJitter(tries)}),nextEnd=endOf(next);tries++;
      if(RANK[nextEnd.kind]<RANK[end.kind]){result=next;end=nextEnd;}
    }
    if(end.kind!=='finished'){hopeless.add(first);hopeless.add(key());}
    return {result,end,tries};
  };
  while(queue.length&&paths.length<cap&&(!paths.length||!overBudget())){
    queue.sort((a,b)=>a.priority-b.priority);
    // A flight leg with no fight is flown once per mission; later paths teleport it (unless it reads the path's seed).
    const item=queue.shift(),reuseLegs=new Map([...flownLegs].filter(([nodeId])=>!item.seedRow?.nodes.includes(nodeId)).map(([nodeId,id])=>[nodeId,'flight leg flown on '+id+'; teleported here']));
    const {result,end,tries}=playToTheEnd({forced:item.forced,seed:item.seed,reuseLegs});
    const prefix0=seedKey(item.seed)?'['+seedKey(item.seed)+'] ':'';
    const key=prefix0+result.choices.map(choice=>choice.nodeId+':'+choice.took).join(' > ');
    if(seen.has(key))continue;seen.add(key);
    // A seed that changed nothing (no node that reads it was met) adds no path.
    const visited=new Set(result.nodes.map(rec=>rec.nodeId));
    if(item.seedRow&&!item.seedRow.nodes.some(nodeId=>visited.has(nodeId))){seedNotes.push(item.tag+': no node that reads it was reached');continue;}
    const forcedAll=Object.fromEntries(result.choices.map(choice=>[choice.nodeId,choice.took]));
    const path={id:'P'+(paths.length+1),key,seed:item.seed,seedText:!!item.seedRow?.text,forced:forcedAll,result,end,tries,nofire:{}};
    for(const rec of result.nodes)if(rec.flown&&rec.leg&&!rec.scene&&!rec.hostiles&&!flownLegs.has(rec.nodeId))flownLegs.set(rec.nodeId,path.id);
    paths.push(path);log(definition.id+' '+path.id+(prefix0?' '+prefix0.trim():'')+': '+end.kind+(end.why?' ('+end.why+')':'')+', '+tries+(tries>1?' tries, the last ':' try, ')+result.wallMs+' ms');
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
      const nofireKey=wayTo(path.result,nodeId,path.seedText?'':seedKey(path.seed));
      if(nofireRuns.has(nofireKey)){path.nofire[nodeId]=nofireRuns.get(nofireKey);continue;}
      const reuseLegs=new Map([...flownLegs].map(([id,pathId])=>[id,'flight leg flown on '+pathId+'; teleported in the no-fire run']));
      const result=play({forced:path.forced,nofireAt:new Set([nodeId]),seed:path.seed,reuseLegs});
      path.nofire[nodeId]=result;nofireRuns.set(nofireKey,result);
      log(definition.id+' '+path.id+' no-fire at '+nodeId+': '+result.outcome+' '+result.wallMs+' ms');
    }
  }
  // `geometry`: the hostile groups each node brought in (arcs.mjs).
  const snapshots=new Map(),flagsSet=new Map();
  for(const path of paths)for(const result of [path.result,...Object.values(path.nofire)]){
    for(const [id,snap] of result.snapshots)if(!snapshots.has(id))snapshots.set(id,snap);
    for(const key of Object.keys(result.flagsSet??{}))(flagsSet.get(key)??flagsSet.set(key,new Set()).get(key)).add(path.id);
  }
  return {definition,paths,skipped,geometry:[...snapshots.values()],firedHails,flagsSet,external,seedNotes,loadout,rank,wallMs:Date.now()-started};
}
