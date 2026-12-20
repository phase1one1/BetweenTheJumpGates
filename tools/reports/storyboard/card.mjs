// Mission storyboard, section 5: the design card's `json experience` block, parsed and checked against what the runs measured.
// Schema and rules: docs/plans/mission-storyboard.md. Pure functions (no I/O except readCard).
import {existsSync,readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

/**
 * The missions authored before the strict rules (legacy-missions.json, frozen 2026-12-11). Any other mission, and every mission under
 * --strict, is strict: a missing design card and "bots disagree" are FAIL instead of WARN.
 */
export function legacyMissionIds(){
  const path=join(dirname(fileURLToPath(import.meta.url)),'legacy-missions.json');
  return new Set(JSON.parse(readFileSync(path,'utf8')).missions);
}
export const isStrict=(missionId,{strict=false,legacy=legacyMissionIds()}={})=>strict||!legacy.has(missionId);

/** The parsed block of a card's text, or null when it has none (or it is not valid JSON: then {error}). */
export function parseExperienceBlock(markdown){
  const found=/```json[ \t]+experience[ \t]*\r?\n([\s\S]*?)```/.exec(markdown??'');
  if(!found)return null;
  try{return JSON.parse(found[1]);}catch(error){return {error:'experience block is not valid JSON: '+error.message};}
}
/** The parsed `json threads` block (story plants, payoffs, secret; schema in docs/plans/mission-storyboard.md), null, or {error}. */
export function parseThreadsBlock(markdown){
  const found=/```json[ \t]+threads[ \t]*\r?\n([\s\S]*?)```/.exec(markdown??'');
  if(!found)return null;
  try{return JSON.parse(found[1]);}catch(error){return {error:'threads block is not valid JSON: '+error.message};}
}
/** Chapter cards live under ch<chapter>. Independent arcs share docs/missions/arcs. */
export function readCard(root,definition){
  const folder=definition.chapter!=null?'ch'+definition.chapter:definition.kind==='arc'?'arcs':null;
  if(!folder)return null;
  const path=join(root,'docs','missions',folder,definition.id+'.md');
  if(!existsSync(path))return null;
  const text=readFileSync(path,'utf8');
  return {path,block:parseExperienceBlock(text),threads:parseThreadsBlock(text)};
}

const inWindow=(value,[low,high])=>value!==null&&value>=low&&value<=high;
const num=value=>value===null||value===undefined?'none':String(Math.round(value*10)/10);

/**
 * Checks a card block against `measures`: {nodeId: {solo:[m], nofire:[m]}} where each m is
 * {outcome:'success'|'failure', seconds, firstContactSeconds, deadAirSeconds, hostiles, kills:{player,friendly,hostile}, disables:{...}}
 * from one run of the node (see analysis.mjs). Returns [{level:'PASS'|'WARN'|'FAIL'|'SKIP', nodeId, field, text}], one per node and field.
 * When several paths reached a node every run is checked and the worst result is kept.
 */
export function evaluateExperience(block,measures,missionId){
  if(!block)return null;
  if(block.error)return [{level:'FAIL',nodeId:'-',field:'card',text:block.error}];
  const rows=[];
  if(block.missionId&&missionId&&block.missionId!==missionId)rows.push({level:'FAIL',nodeId:'-',field:'missionId',text:'card says '+block.missionId+', mission is '+missionId});
  for(const [nodeId,expected] of Object.entries(block.nodes??{})){
    const got=measures[nodeId]??{solo:[],nofire:[]};
    for(const field of FIELDS){
      if(expected[field]===undefined)continue;
      const first=fieldChecks(field,expected,got);
      let row=worst(nodeId,field,first.checks,first.missing);
      // A failure that is a single sample is replayed with other world seeds (analysis.mjs): when every replayed fight has a seed that
      // passes, the failure is a knife edge and only a WARN; the spread of the measured value is printed.
      const groups=VARIANT_FIELDS[field]?got.variants??[]:[];
      if(row.level==='FAIL'&&groups.length&&groups.every(group=>group.runs.length)){
        const total=groups.reduce((sum,group)=>sum+group.runs.length,0),passing=groups.map(group=>group.runs.filter(run=>!fieldChecks(field,expected,{solo:[run],nofire:[]}).checks.some(check=>check.ok===false)).length);
        const values=groups.flatMap(group=>group.runs).map(run=>run[VARIANT_FIELDS[field]]).filter(value=>Number.isFinite(value));
        const unit=field==='wardFloor'?'%':' s',spread=values.length?'; measured '+num(Math.min(...values))+'-'+num(Math.max(...values))+unit+' over the variants':'';
        if(passing.every(count=>count>0))row={...row,level:'WARN',text:row.text+' on the base seed, but within the expectation in '+passing.reduce((a,b)=>a+b,0)+' of '+total+' seed variants (knife edge'+spread+')'};
        else row={...row,text:row.text+' and in '+(total-passing.reduce((a,b)=>a+b,0))+' of '+total+' seed variants too'+spread};
      }
      rows.push(row);
    }
  }
  return rows;
}
// Fields whose single-sample failure is replayed with seed variants, and the measure each one reads (for the printed spread).
const VARIANT_FIELDS={withPlayer:'seconds',firstContactSeconds:'firstContactSeconds',maxDeadAirSeconds:'deadAirSeconds',maxSeconds:'seconds',threatOwner:'seconds',minSeconds:'seconds',wardFloor:'wardFinal'};
const FIELDS=['withoutPlayer','withPlayer','firstContactSeconds','maxDeadAirSeconds','maxSeconds','threatOwner','minSeconds','wardFloor','objectiveDownedBy'];
function fieldChecks(field,expected,got){
  const solo='not measured: the node was completed by teleport or not reached with the solo policy';
  if(field==='withoutPlayer')return {checks:got.nofire.map(m=>expected.withoutPlayer==='any'?{ok:true,text:'no-fire result '+m.outcome+' (expected any)'}:{ok:m.outcome===expected.withoutPlayer,text:'no-fire result '+m.outcome+', expected '+expected.withoutPlayer}),missing:'not measured: the node was completed by teleport, had no hostiles or was not reached with the no-fire policy'};
  // ownerAccepted (a reason string): the owner played the node and judged a bot loss a difficulty matter, not a defect. A solo loss is reported, not failed.
  if(field==='withPlayer'){
    const accepted=typeof expected.ownerAccepted==='string'&&expected.ownerAccepted?' (owner accepted: '+expected.ownerAccepted+')':'';
    return {checks:got.solo.map(m=>expected.withPlayer==='any'?{ok:true,text:'solo result '+m.outcome+' (expected any)'}:{ok:m.outcome===expected.withPlayer||!!accepted,text:'solo result '+m.outcome+', expected '+expected.withPlayer+(m.outcome===expected.withPlayer?'':accepted)}),missing:solo};
  }
  if(field==='firstContactSeconds')return {checks:got.solo.map(m=>expected.firstContactSeconds===null
    ?{ok:m.firstContactSeconds===null,text:'first contact '+(m.firstContactSeconds===null?'none':'at '+num(m.firstContactSeconds)+' s')+', expected no contact'}
    :{ok:inWindow(m.firstContactSeconds,expected.firstContactSeconds),text:'first contact '+(m.firstContactSeconds===null?'none':'at '+num(m.firstContactSeconds)+' s')+', expected '+expected.firstContactSeconds.join('-')+' s'}),missing:solo};
  if(field==='maxDeadAirSeconds')return {checks:got.solo.map(m=>({ok:(m.deadAirSeconds??0)<=expected.maxDeadAirSeconds,text:'longest dead air '+num(m.deadAirSeconds)+' s, limit '+expected.maxDeadAirSeconds+' s'})),missing:solo};
  if(field==='maxSeconds')return {checks:got.solo.map(m=>({ok:m.seconds<=expected.maxSeconds,text:'node lasted '+num(m.seconds)+' s, limit '+expected.maxSeconds+' s'})),missing:solo};
  // minSeconds: a node that is over too soon (a 17 s travel leg) is not the beat the card describes.
  if(field==='minSeconds')return {checks:got.solo.map(m=>({ok:m.seconds>=expected.minSeconds,text:'node lasted '+num(m.seconds)+' s, minimum '+expected.minSeconds+' s'})),missing:solo};
  // wardFloor (a fraction): the escorted wards' lowest health when the node succeeded; failed runs are withPlayer's business.
  if(field==='wardFloor'){
    const won=got.solo.filter(m=>m.outcome==='success'),floor=Math.round(expected.wardFloor*100);
    if(got.solo.length&&!won.length)return {checks:[],missing:'no solo run succeeded at this node (withPlayer reports it)'};
    return {checks:won.filter(m=>Number.isFinite(m.wardFinal)).map(m=>({ok:m.wardFinal>=floor,text:'lowest ward health at node success '+num(m.wardFinal)+'%, floor '+floor+'%'})),missing:got.solo.length?'no escorted ward at this node':solo};
  }
  if(field==='objectiveDownedBy')return {checks:downedChecks(expected.objectiveDownedBy,got),missing:solo};
  return {checks:threatChecks(expected.threatOwner,got),missing:'node not reached'};
}
// objectiveDownedBy 'player': every ship of the node's destroy, disable or board groups that was downed (first disable or destruction)
// was downed by the pilot's hit, not by an NPC (the recorder credits the side of the last recorded impact).
function downedChecks(owner,got){
  if(owner!=='player')return [{ok:false,text:'unknown objectiveDownedBy "'+owner+'" (only "player")'}];
  return got.solo.map(m=>{
    const groups=m.objectiveGroups??[];
    if(!groups.length)return {info:true,text:'the node has no destroy, disable or board objective'};
    const sum=key=>groups.reduce((total,group)=>total+(m.downed?.[group]?.[key]??0),0),player=sum('player'),total=player+sum('friendly')+sum('hostile')+sum('unknown');
    return {ok:total>0&&player===total,text:total?'the pilot downed '+player+' of '+total+' objective ships ('+groups.join(', ')+')'+(player<total?'; '+(total-player)+' by NPCs or with no recorded hit':''):'no objective ship ('+groups.join(', ')+') was destroyed or disabled in the solo run'};
  });
}
function threatChecks(owner,got){
  if(owner==='shared'||owner==='npc')return [{info:true,text:'threatOwner '+owner+' is informational'}];
  if(owner==='none')return got.solo.map(m=>({ok:!m.hostiles,text:m.hostiles+' hostile ships appeared, expected none'}));
  if(owner!=='player')return [{ok:false,text:'unknown threatOwner "'+owner+'"'}];
  const checks=got.solo.map(m=>{
    const friendly=(m.kills?.friendly??0)+(m.disables?.friendly??0),total=friendly+(m.kills?.player??0)+(m.disables?.player??0)+(m.kills?.hostile??0)+(m.disables?.hostile??0)+(m.kills?.unknown??0)+(m.disables?.unknown??0);
    return {ok:!(total>0&&friendly*2>=total),text:'NPC friendlies made '+friendly+' of '+total+' hostile kills and disables in the solo run'+(total?'':' (none recorded)')};
  });
  for(const m of got.nofire)checks.push({ok:m.outcome!=='success',text:'no-fire run '+(m.outcome==='success'?'succeeded: the player is not needed':'failed (the player is needed)')});
  return checks;
}
function worst(nodeId,field,checks,missing){
  if(!checks.length)return {level:'SKIP',nodeId,field,text:missing??'not measured'};
  if(checks.every(check=>check.info))return {level:'SKIP',nodeId,field,text:checks[0].text};
  const failed=checks.filter(check=>check.ok===false);
  return failed.length?{level:'FAIL',nodeId,field,text:failed[0].text+(checks.length>1?' ('+failed.length+' of '+checks.length+' runs)':'')}:{level:'PASS',nodeId,field,text:checks.at(-1).text};
}
/** One-line summary counts for the index. */
export function cardSummary(rows){
  if(!rows)return 'no design card';
  const count=level=>rows.filter(row=>row.level===level).length;
  return count('PASS')+' pass, '+(count('WARN')?count('WARN')+' warn, ':'')+count('FAIL')+' fail, '+count('SKIP')+' skip';
}
