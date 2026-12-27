// The search: one setting at a time, judged on flights it has seen, then confirmed on flights it has not. It flies nothing itself.
//   tune({definition, settings, base, target | find, fly, check, note, rounds, tries}) → {rounds:[…], changes, stopped}
//     settings   the movable ones of settings.mjs, with their limits as they were before the first flight
//     base       changes that are there from the start (a planted fault); a search never says anything about them
//     target     {what, step, goal, finding?}, or `find(flights)`: the targets that these flights of the whole mission show, the worst first
//     fly(changes, {step, seeds, player}) → flights of judge.mjs. `step`: only that step, else the whole mission. The same question twice is flown once.
//     check(changes) → why the game refuses such a mission, or null
//     done({rounds, changes})   after every round, for a search that is stopped in the next one
//     note(row)  one line for every trial: what, why, numbers, kept or not
// The same flights give the same search, so a search that was stopped goes on where it was: its flights are kept.
import {MEASURES,gainOf,isCleared,stepOf,valuesOf,worseThan} from './judge.mjs';
import {changesFor,isWard,patched,together,touches} from './settings.mjs';

export const SEEDS={search:[1,2,3],unseen:attempt=>[0,1,2].map(i=>101+10*attempt+i),whole:attempt=>[0,1].map(i=>501+10*attempt+i),idle:[1]};
/** Which settings can mend what, and in which direction. Tried in this order, those of pace before those of difficulty. */
export const CURES={
  waits:[['wait','down'],['hold','down'],['defence','down'],['spacing','down']],
  still:[['wait','down'],['hold','down'],['spacing','down'],['defence','down'],['wardSpeed','up'],['distance','down']],
  travel:[['distance','down'],['wardSpeed','up']],
  seconds:[['wait','down'],['hold','down'],['defence','down'],['spacing','down'],['distance','down'],['wardSpeed','up']],
  late:[['limit','up'],['hold','down'],['wait','down'],['distance','down'],['wardSpeed','up'],['count','down'],['toughness','down']],
  beaten:[['count','down'],['toughness','down'],['spacing','up'],['spawn','up'],['wardSpeed','up'],['defence','down'],['hold','down']],
  idle:[['count','up'],['toughness','up'],['spacing','down'],['spawn','down'],['limit','down']],
};
const BISECT=3;

/** Was the step lost to its clock? By the flights that lost it. */
export function lostToClock(definition,flights,step){
  const limit=definition.nodes[step]?.timeout,lost=flights.filter(flight=>flight.usable).map(flight=>stepOf(flight,step)).filter(row=>row&&['failed','open'].includes(row.ended));
  return !!limit&&lost.length>0&&lost.filter(row=>row.seconds>=limit*.95-1).length*2>=lost.length;
}
/** The settings to try for a target, each with the direction in which it can help. */
export function proposalsFor(target,{definition,settings,flights=[],values=new Map(),banned=new Set()}){
  const why={done:lostToClock(definition,flights,target.step)?'late':'beaten',clock:'late',least:'beaten',lost:'beaten',ward:'beaten'}[target.what]??target.what,rows=[];
  for(const [kind,way] of CURES[why]??[])for(const setting of settings)if(setting.kind===kind&&touches(setting,definition,target.step)&&!banned.has(setting.id)){
    const now=values.get(setting.id)??setting.value,far=way==='up'?setting.high:setting.low;if(way==='up'?far>now:far<now)rows.push({setting,way,now,far,why});}
  return rows.sort((a,b)=>(a.setting.tag==='difficulty')-(b.setting.tag==='difficulty'));
}
/** A value between two, as round as the setting is. */
export function between(setting,a,b){
  const half=(a+b)/2,whole=setting.whole?(setting.unit!=='ships'&&Math.abs(a-b)>20?5:1):Math.max(.01,Math.abs(a-b)/10),value=Math.round(half/whole)*whole,tidy=setting.whole?value:Math.round(value*100)/100;
  return tidy>Math.min(a,b)&&tidy<Math.max(a,b)?tidy:null;
}
const sizeOf=({setting,now},value)=>Math.abs(value-now)/setting.value;
/** Of two changes that both help: the one that is good enough, then pace before difficulty, then the smaller, unless the larger does clearly more. */
export function better(a,b){
  if(!b)return true;if(a.cleared!==b.cleared)return a.cleared;
  if(a.tag!==b.tag)return a.tag==='pace';
  if(!a.cleared&&Math.abs(a.gain-b.gain)>Math.max(a.spread??0,b.spread??0))return a.gain>b.gain;
  return a.size<b.size;
}

export async function tune({definition,settings,base=[],target:fixed=null,find=()=>[],fly,check=()=>null,note=()=>{},done=()=>{},rounds=4,tries=5}){
  const values=new Map(),banned=new Set(),given=new Set(),history=[];let changes=base,missed=0,stopped=null,attempt=0;
  const now=()=>patched(definition,changes),withThese=(setting,value)=>together(changes,changesFor(setting,value));
  /** Flights of one step alone. Where nobody can be brought to it alone, the whole mission is flown for it, from then on every time. */
  const alone=new Map();
  async function flyScene(patch,step,seeds,player='fighter'){
    if(alone.get(step)!==false){
      const flights=await fly(patch,{step,seeds,player});if(player==='idle'||alone.has(step))return flights;
      alone.set(step,flights.some(flight=>flight.usable&&stepOf(flight,step)));if(alone.get(step))return flights;
    }
    return fly(patch,{seeds,player});
  }

  /** Flies one value on the seeds of the search. */
  async function tryValue(row,value,before,target){
    const {setting}=row,patch=withThese(setting,value),refused=check(patch),base={target,setting:setting.id,tag:setting.tag,from:row.now,to:value,why:row.why};
    if(refused){note({...base,kept:false,said:'the game refuses such a mission: '+refused});return {refused,value};}
    const after=await flyScene(patch,target.step,SEEDS.search),gain=gainOf(before,after,target),{worse}=worseThan(before,after,target),cleared=gain.better&&isCleared(after,target);
    const ok=gain.better&&!worse.length;note({...base,before:gain.before,after:gain.after,spread:gain.spread,cleared,worse,kept:false,said:!gain.better?gain.why??'no gain beyond the difference between flights':worse.length?'something else got worse':cleared?'good enough':'better, and not good enough yet'});
    return {setting,row,value,patch,tag:setting.tag,size:sizeOf(row,value),gain:gain.gain,spread:gain.spread,better:gain.better,cleared,ok,worse};
  }
  /** The smallest change of one setting that will do: first as far as it may go, then back by halves. Every value that did is kept, the best first. */
  async function tryOut(row,before,target){
    // One flight as far as it goes says whether this setting has anything to do with it.
    if(!check(withThese(row.setting,row.far))){
      const seed=SEEDS.search[0],one=await flyScene(withThese(row.setting,row.far),target.step,[seed]),was=valuesOf(before.filter(flight=>flight.seed===seed),target)[0],is=valuesOf(one,target)[0],up=MEASURES[target.what].up;
      const perfect=was!==undefined&&MEASURES[target.what].share&&was===(up?1:0);
      if(was!==undefined&&!perfect&&(is===undefined||(up?is<=was:is>=was))){note({target,setting:row.setting.id,tag:row.setting.tag,from:row.now,to:row.far,why:row.why,before:was,after:is??null,kept:false,said:'as far as it may go, it changes nothing for the better'});return [];}
    }
    const good=[];let near=row.now,far=row.far,value=far;
    for(let i=0;i<=BISECT&&value!==null;i++){
      const result=await tryValue(row,value,before,target);if(result.ok)good.push(result);
      // Too far when it is refused, does harm or is more than enough; not far enough otherwise.
      if(result.refused||result.worse?.length||result.cleared)far=value;else{if(value===row.far)break;near=value;}
      value=between(row.setting,near,far);
    }
    return good.sort((a,b)=>better(a,b)?-1:1);
  }
  /** Flights the search never saw: the same step with other seeds, a pilot who does nothing, and the whole mission. */
  async function confirm(best,target){
    const seeds=SEEDS.unseen(attempt),whole=SEEDS.whole(attempt),steps=new Set([target.step,best.setting.step]);attempt++;
    const definitionNow=now(),wards=[...steps].filter(step=>definitionNow.nodes[step]&&isWard(definitionNow.nodes[step]));
    for(const step of wards){
      const [idle]=await flyScene(best.patch,step,SEEDS.idle,'idle'),row=idle&&stepOf(idle,step);
      if(!row)return {ok:false,worse:[],unknown:[],why:`whether a pilot who does nothing would win “${definitionNow.nodes[step].title}” could not be found out`};
      if(row?.ended==='done'){const [was]=await flyScene(changes,step,SEEDS.idle,'idle'),did=was&&stepOf(was,step)?.ended==='done';return {ok:false,worse:[`a pilot who does nothing wins “${row.title}”${did?', as he did before the change: mend that first':''}`],unknown:[]};}
    }
    const before=await flyScene(changes,target.step,seeds),after=await flyScene(best.patch,target.step,seeds),
      gain=target.what==='idle'?gainOf(await flyScene(changes,target.step,seeds,'idle'),await flyScene(best.patch,target.step,seeds,'idle'),target):gainOf(before,after,target),part=worseThan(before,after,target);
    if(!gain.better||part.worse.length)return {ok:false,gain,worse:part.worse,unknown:part.unknown,why:gain.better?null:gain.why??'no gain beyond the difference between flights'};
    const wide=[await fly(changes,{seeds:whole,player:'fighter'}),await fly(best.patch,{seeds:whole,player:'fighter'})],all=worseThan(...wide,target);
    return {ok:!all.worse.length&&all.compared,gain,...(!all.compared&&!all.worse.length&&{why:'the whole mission could not be compared: '+all.unknown[0]}),cleared:target.what==='idle'?gain.better:isCleared(after,target),worse:all.worse,unknown:[...new Set([...part.unknown,...all.unknown])],whole:wide.map(flights=>flights.map(({seed,status,seconds})=>({seed,status,seconds}))),wards};
  }

  while(history.length<rounds){
    let target=fixed;
    if(!target){const flights=await fly(changes,{seeds:SEEDS.search,player:'fighter'});target=find(flights,now()).find(row=>!given.has(row.what+'@'+row.step))??null;}
    if(!target){stopped=history.some(row=>row.kept)?'nothing is left that a number could mend':'nothing to mend was found';break;}
    const before=await flyScene(changes,target.step,SEEDS.search,target.what==='idle'?'idle':'fighter'),was=valuesOf(before,target),round={target,before:was,tried:[],kept:false};
    if(!was.length&&!before.some(flight=>flight.usable&&stepOf(flight,target.step))){history.push({...round,why:`no usable flight came to “${definition.nodes[target.step]?.title}”: ${[...new Set(before.map(flight=>flight.why))].filter(Boolean).join('; ')||'unknown why'}`});stopped='the step could not be flown';if(fixed)break;given.add(target.what+'@'+target.step);if(++missed>=2)break;continue;}
    if(isCleared(before,target)){
      if(fixed){stopped=history.some(row=>row.kept)?'the target is good enough':'it was good enough from the start';break;}
      history.push({...round,why:'flown by itself, the step is good enough'});given.add(target.what+'@'+target.step);if(++missed>=2){stopped='nothing was gained twice in a row';break;}continue;
    }
    const proposals=proposalsFor(target,{definition:now(),settings,flights:before,values,banned}).slice(0,tries);
    let good=[];
    for(const row of proposals){
      const found=target.what==='idle'?await tryIdle(row,target):await tryOut(row,before,target);round.tried.push({setting:row.setting.id,from:row.now,far:row.far,helped:found.length>0});
      good.push(...found);
      // A change of pace that does it is not beaten by one of difficulty, and one that does it at all ends the looking among its like.
      if(found[0]?.cleared&&!proposals.slice(proposals.indexOf(row)+1).some(next=>next.setting.tag===found[0].tag&&touches(next.setting,definition,target.step)))break;
    }
    good.sort((a,b)=>better(a,b)?-1:1);
    // The best on flights it has not seen. If that fails, or is better there but no longer good enough, the next larger one of the same setting:
    // just enough on three flights may be too little on the fourth.
    const second=good[0]&&good.filter(row=>row.setting===good[0].setting&&row.size>good[0].size).sort((a,b)=>a.size-b.size)[0];
    let holds=null;const keep=({best,sure})=>{Object.assign(round,{kept:true,setting:best.setting,from:best.row.now,to:best.value,sure});changes=best.patch;values.set(best.setting.id,best.value);};
    for(const best of [good[0],second].filter(Boolean)){
      const sure=await confirm(best,target),enough=sure.ok&&(sure.cleared||!best.cleared);if(!holds)Object.assign(round,{setting:best.setting,from:best.row.now,to:best.value,sure});
      note({target,setting:best.setting.id,tag:best.setting.tag,from:best.row.now,to:best.value,why:'unseen flights',before:sure.gain?.before??null,after:sure.gain?.after??null,spread:sure.gain?.spread??null,cleared:!!sure.cleared,worse:sure.worse,kept:enough,said:enough?'kept':sure.ok?'it holds, and is no longer good enough':sure.why??'something else got worse'});
      if(enough){keep({best,sure});holds=null;break;}if(sure.ok)holds??={best,sure};
    }
    if(holds)keep(holds);
    if(round.kept)missed=0;
    else{missed++;if(good[0])banned.add(good[0].setting.id);round.why??=!proposals.length?'no number of this step can mend it: that is for a person':good.length?'what helped did not hold on flights it had not seen':'nothing that was tried helped';if(!good.length)given.add(target.what+'@'+target.step);}
    history.push(round);done({rounds:[...history],changes});
    if(missed>=2){stopped='nothing was gained twice in a row';break;}
    if(fixed&&!round.kept&&!good.length){stopped=round.why;break;}
  }
  return {rounds:history,changes,values:Object.fromEntries(values),stopped:stopped??`the ${rounds} rounds are used up`};

  async function tryIdle(row,target){
    // Whether a pilot who does nothing wins is asked first; that others still can is asked with the confirmation.
    const patch=withThese(row.setting,row.far),refused=check(patch),base={target,setting:row.setting.id,tag:row.setting.tag,from:row.now,to:row.far,why:row.why};
    if(refused){note({...base,kept:false,said:'the game refuses such a mission: '+refused});return [];}
    const before=await flyScene(changes,target.step,SEEDS.idle,'idle'),after=await flyScene(patch,target.step,SEEDS.idle,'idle'),gain=gainOf(before,after,target);
    note({...base,before:gain.before,after:gain.after,cleared:gain.better,worse:[],kept:false,said:gain.better?'he loses it now':'he still wins it'});
    return gain.better?[{setting:row.setting,row,value:row.far,patch,tag:row.setting.tag,size:sizeOf(row,row.far),gain:gain.gain,spread:0,better:true,cleared:true,ok:true,worse:[]}]:[];
  }
}
