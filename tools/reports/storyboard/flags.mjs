// Mission storyboard: static flag analysis over mission definitions (pure, no I/O). Where each mission flag and contact "remembers" mark
// is read (a {flag, equals} or {remembers} predicate) and written (a flag or contact effect), and which reads of one mission can only be
// decided by an earlier mission: those become seeded path dimensions in analysis.mjs and the rows of threads.md (threads.mjs).

/** Every predicate leaf under `test`: {kind:'flag', flag, equals} or {kind:'remembers', id, remember}. */
export function predicateLeaves(test,out=[]){
  if(!test||typeof test!=='object')return out;
  if(Array.isArray(test)){for(const child of test)predicateLeaves(child,out);return out;}
  if(typeof test.flag==='string'&&Object.hasOwn(test,'equals'))out.push({kind:'flag',flag:test.flag,equals:test.equals});
  else if(test.remembers&&typeof test.remembers.id==='string')out.push({kind:'remembers',id:test.remembers.id,remember:test.remembers.remember});
  else for(const child of Object.values(test))predicateLeaves(child,out);
  return out;
}

// Where a mission evaluates predicates. `text` reads only change words (a voice or a hail); every other read can change the route.
function readSites(definition){
  const sites=[];
  const add=(nodeId,where,test,text=false)=>{if(test)sites.push({nodeId,where,test,text});};
  add(null,'offer gate (requirements.when)',definition.requirements?.when);
  add(null,'conditional gear reward (rewards.gearWhen)',definition.rewards?.gearWhen);
  for(const [nodeId,node] of Object.entries(definition.nodes??{})){
    add(nodeId,'failWhen',node.failWhen);
    for(const branch of node.branches??[])add(nodeId,'opening branch to '+branch.next,branch.when);
    for(const choice of node.choices??[]){
      add(nodeId,'choice '+choice.id,choice.when);
      for(const effect of choice.effects??[])add(nodeId,'choice '+choice.id+' '+effect.type+' effect',effect.when);
    }
    for(const effect of node.enter??[])add(nodeId,effect.type==='spawn'?'spawn '+effect.group:effect.type+' on entry',effect.when);
    for(const event of node.events??[])add(nodeId,'encounter event '+event.id,event.when);
    for(const hail of node.hails??[])add(nodeId,'hail '+hail.id,hail.when,true);
    for(const [index,voice] of (node.voices??[]).entries())add(nodeId,'voice '+(index+1)+' ('+voice.speaker+')',voice.when,true);
  }
  return sites;
}

/** Reads of one mission: [{kind, flag|id, equals|remember, missionId, nodeId, where, text}]. */
export function missionReads(definition){
  const rows=[];
  for(const site of readSites(definition))for(const leaf of predicateLeaves(site.test))rows.push({...leaf,missionId:definition.id,nodeId:site.nodeId,where:site.where,text:site.text});
  return rows;
}

const rememberMark=effect=>effect.remember??(effect.trust>0?'+':effect.trust<0?'-':null);
/** Writes of one mission: [{kind:'flag', flag, value} | {kind:'remembers', id, remember}, plus missionId, nodeId, where, trigger]. */
export function missionWrites(definition){
  const rows=[];
  const take=(nodeId,where,effects,trigger=null)=>{
    for(const effect of effects??[]){
      if(effect.type==='flag')rows.push({kind:'flag',flag:effect.key,value:effect.value,missionId:definition.id,nodeId,where,trigger});
      else if(effect.type==='bodyStrike'&&typeof effect.flag==='string')rows.push({kind:'flag',flag:effect.flag,value:true,missionId:definition.id,nodeId,where,trigger});
      else if(effect.type==='contact'&&rememberMark(effect))rows.push({kind:'remembers',id:effect.contactId,remember:rememberMark(effect),missionId:definition.id,nodeId,where,trigger});
    }
  };
  for(const [nodeId,node] of Object.entries(definition.nodes??{})){
    take(nodeId,'on entry',node.enter);
    for(const choice of node.choices??[])take(nodeId,'choice '+choice.id,choice.effects);
    for(const branch of node.branches??[])take(nodeId,'opening branch to '+branch.next,branch.effects);
    for(const event of node.events??[])take(nodeId,'encounter event '+event.id+' ('+event.trigger?.kind+(event.trigger?.group?' '+event.trigger.group:'')+')',event.effects,event.trigger??null);
  }
  return rows;
}

const keyOf=row=>row.kind==='flag'?'flag:'+row.flag:'remembers:'+row.id;
const valueOf=row=>row.kind==='flag'?(row.equals!==undefined?row.equals:row.value):row.remember;
export const seedLabel=seed=>Object.entries(seed??{}).map(([key,value])=>key.startsWith('flag:')?key.slice(5)+'='+JSON.stringify(value):key.slice(10)+' remembers '+value).join(', ');

/**
 * The reads of `definition` that an earlier mission decides: a flag (or contact mark) read by a route or text predicate that another
 * mission writes, or that no mission writes at all. Reads in the offer gate and the gear reward are left out (the gate is met by
 * prepare(); the reward does not change the route). Returns [{key, label, values:[...], text (only text reads), nodes:[nodeId],
 * writers:[missionId]}], one row per flag or contact; each value is a seed {key:value} that analysis.mjs plays as its own path.
 */
export function externalReads(definition,definitions){
  const reads=missionReads(definition).filter(row=>row.nodeId!==null);
  const writes=new Map();
  for(const other of definitions)for(const row of missionWrites(other))(writes.get(keyOf(row))??writes.set(keyOf(row),[]).get(keyOf(row))).push(row);
  const rows=new Map();
  for(const read of reads){
    const key=keyOf(read),all=writes.get(key)??[],elsewhere=all.filter(row=>row.missionId!==definition.id),own=all.filter(row=>row.missionId===definition.id);
    if(own.length&&!elsewhere.length)continue;
    const row=rows.get(key)??{key,label:key.replace(/^flag:/,'').replace(/^remembers:/,'contact '),values:[],text:true,nodes:[],writers:[...new Set(elsewhere.map(w=>w.missionId))]};
    for(const value of [valueOf(read),...elsewhere.map(valueOf)])if(value!==undefined&&value!==null&&!row.values.some(v=>v===value))row.values.push(value);
    if(!read.text)row.text=false;
    if(!row.nodes.includes(read.nodeId))row.nodes.push(read.nodeId);
    rows.set(key,row);
  }
  return [...rows.values()];
}
