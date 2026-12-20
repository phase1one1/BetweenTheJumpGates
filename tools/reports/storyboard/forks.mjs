// Mission storyboard: fork distinctness (docs/plans/mission-storyboard.md, section 8). A static pass over one mission's choice nodes:
// two options that go to the same next node, carry the same effects apart from flags, and differ only in flags that nothing reads,
// play the same (WARN "fork options play the same"). Pull (◇ against ◆) is on every fork by design and does not by itself change play.

// Choice fields that are words or design marks, not play: they never make two options distinct.
const WORDING=new Set(['id','label','pull','consequence','epilogue','when','next','effects']);
const canonical=value=>JSON.stringify(value,(key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);
// What an option does besides its flags: its other effects (credits, reputation, rewards, permits, cargo, contacts) and any other field.
const play=choice=>canonical({effects:(choice.effects??[]).filter(effect=>effect.type!=='flag').map(effect=>canonical(effect)).sort(),rest:Object.fromEntries(Object.entries(choice).filter(([key])=>!WORDING.has(key)))});
const flagsOf=choice=>Object.fromEntries((choice.effects??[]).filter(effect=>effect.type==='flag').map(effect=>[effect.key,effect.value]));

/**
 * One row per choice node with two or more options: {nodeId, options:[{id, next}], pairs:[{a, b, verdict, why}], flags:[text]}.
 * `flagRead(key)` says whether any mission predicate, game code or the canon envelope reads a flag (threads.mjs knows; default: read).
 */
export function forkRows(definition,{flagRead=()=>true}={}){
  const rows=[];
  for(const [nodeId,node] of Object.entries(definition.nodes??{})){
    const choices=node.choices??[];
    if(node.objective?.type!=='choice'||choices.length<2)continue;
    const pairs=[],flags=[];
    for(let i=0;i<choices.length;i++)for(let j=i+1;j<choices.length;j++){
      const a=choices[i],b=choices[j];
      if(a.next!==b.next){pairs.push({a:a.id,b:b.id,verdict:'distinct',why:'next node `'+a.next+'` against `'+b.next+'`'});continue;}
      if(play(a)!==play(b)){pairs.push({a:a.id,b:b.id,verdict:'distinct',why:'same next node `'+a.next+'`; different effects or rewards'});continue;}
      const fa=flagsOf(a),fb=flagsOf(b),keys=[...new Set([...Object.keys(fa),...Object.keys(fb)])].filter(key=>canonical(fa[key])!==canonical(fb[key]));
      const read=keys.filter(key=>flagRead(key));
      if(read.length){pairs.push({a:a.id,b:b.id,verdict:'distinct',why:'same next node `'+a.next+'`; sets '+read.map(key=>'`'+key+'`').join(', ')+', which is read later'});continue;}
      const why='`'+a.id+'` and `'+b.id+'` both go to `'+a.next+'` with the same effects'+(keys.length?', and the flags that differ ('+keys.map(key=>'`'+key+'`').join(', ')+') are never read':', and set no different flag')+(a.pull!==b.pull?' (only the pull differs)':'');
      pairs.push({a:a.id,b:b.id,verdict:'same',why});
      flags.push('fork options play the same at '+nodeId+': '+why);
    }
    rows.push({nodeId,options:choices.map(choice=>({id:choice.id,next:choice.next})),pairs,flags});
  }
  return rows;
}
/** flagRead for forkRows from threads.analyseThreads(): read by any mission predicate, game code or the canon envelope. */
export const threadsFlagRead=analysis=>key=>{const entry=analysis?.flags?.get(key);return !!entry&&(entry.reads.length>0||entry.codeReads||entry.engine);};
