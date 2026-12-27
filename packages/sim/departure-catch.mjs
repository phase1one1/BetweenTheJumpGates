// The departure catch (plan 3.5, owner decision 2026-11-28): when a pilot asks to leave a berth while a mission scene there is still
// waiting for their answer, departure pauses and the scene's speaker steps in. Everything here is pure; the client draws the modal.
import {sceneOf} from './mission-offers.mjs';
import {heardFromAfar,quoteLabels} from './node-voices.mjs';

// Fallback lines, used only when a scene has no authored `departLine`. `tone` limits a line to speakers of that kind; 'any' fits all.
export const departureTemplates=[
  {tone:'any',text:'{name} catches your sleeve as you get up. “Hang on. You still owe me an answer.”'},
  {tone:'any',text:'{name} steps between you and the hatch. “You haven’t answered me. One minute.”'},
  {tone:'any',text:'{name} calls after you at the hatch: “Wait. This won’t keep.”'},
  {tone:'any',text:'{name} is at your shoulder before the lock cycles. “A word first. Then go.”'},
  {tone:'solemn',text:'{name} raises a hand. “You have not answered me. Stay a moment longer, and do.”'},
  {tone:'solemn',text:'{name} stands and steps into the corridor. “Do not leave this unanswered, my friend.”'},
  {tone:'official',text:'{name} meets you at the lock, datapad out. “I need your decision before you undock. For the record.”'},
  {tone:'official',text:'{name} falls into step beside you. “Not so fast. What are you going to do?”'},
  {tone:'trade',text:'{name} slides in front of you, smiling thinly. “Leaving? We haven’t settled anything.”'},
  {tone:'trade',text:'{name} speaks low as you pass. “Walk out now and the offer walks with you.”'},
  {tone:'plain',text:'{name} hurries after you down the dock arm. “Please. I need to know where I stand.”'},
  {tone:'plain',text:'{name} stops you at the lock. “Before you go. So what’s it to be?”'}
];

const tones=[['solemn',/elder|priest|monk|prophet|speaker|master|teacher|ambassador|minister|mentor|keeper|abbot/i],
  ['official',/security|officer|commander|captain|agent|inspector|chief|director|admiral|constable|marshal|customs|command/i],
  ['trade',/broker|trader|merchant|dealer|smuggler|fixer|vendor|agent of|proprietor|owner|banker|fence/i]];
export const speakerTone=role=>tones.find(([,pattern])=>pattern.test(role??''))?.[0]??'plain';

// FNV-1a: stable across runs and platforms, so the same scene always gets the same line.
export function stableHash(text){
  let hash=0x811c9dc5;
  for(let index=0;index<text.length;index++){hash^=text.charCodeAt(index);hash=Math.imul(hash,0x01000193)>>>0;}
  return hash>>>0;
}

const named=(text,name)=>text.replaceAll('{name}',name);

export function departureLine({missionId='',nodeKey='',speaker,departLine}={}){
  const name=speaker?.name||'Someone';
  if(typeof departLine==='string'&&departLine.trim())return named(departLine.trim(),name);
  const tone=speakerTone(speaker?.role);
  const pool=departureTemplates.filter(entry=>entry.tone==='any'||entry.tone===tone);
  return named(pool[stableHash(missionId+'|'+nodeKey)%pool.length].text,name);
}

const slug=text=>String(text??'').toLowerCase().replace(/[’']/g,'').split(/[^\p{L}\p{N}]+/u);
const titles=/^(?:the|dr|mr|ms|captain|commander|lieutenant|ambassador)$/;
const mentions=(text,name)=>{const words=new Set(slug(text));return slug(name).some(part=>part.length>2&&!titles.test(part)&&words.has(part));};
// Who speaks a scene: the node's own speaker; else, when the text says who talks ("Rusk: “…”"), the mission's contact if they are one of them,
// or the first who is; else the contact, for a report on finished work and for a scene that names them. Nobody else is waiting there: null.
export function sceneSpeaker(row){
  if(row?.speaker?.name)return row.speaker;
  const contact=row?.contact&&typeof row.contact==='object'&&row.contact.name?{name:row.contact.name,role:row.contact.role}:null;
  const labels=quoteLabels(row?.text);
  if(labels.length){
    if(contact&&labels.some(label=>mentions(label,contact.name)))return contact;
    return {name:labels[0].split(',',1)[0].trim(),...(heardFromAfar(labels[0])&&{channel:'message'})};
  }
  if(!contact||row.scene?.debrief||row.scene?.opening||!row.text)return contact;
  return mentions([row.text,...(row.voices??[]).map(voice=>voice.speaker)].join(' '),contact.name)?contact:null;
}

// Which waiting scene, if any, blocks departure for this pilot at this berth. `rows` are the pilot's mission rows (the projection's
// activeRuns, or [active]). A scene waits when the pilot is committed, it is a landing scene at this berth and at least one answer is open.
export function waitingSceneAt(rows,{docked,systemId,portId}={}){
  if(!docked)return null;
  return (rows??[]).find(row=>row&&row.joined&&row.status==='active'&&row.objectiveType==='choice'&&row.scene?.kind==='landing'&&
    row.scene.systemId===systemId&&row.scene.portId===portId&&(row.actions??[]).some(action=>action.action==='choose'&&action.enabled!==false))??null;
}

// Scene presentation (owner 2026-11-29). Every story scene card leads with its own title and place; the mission name sits above it, smaller.
// `placeName` is the berth's display name (the caller owns the system/port name tables). A comms scene has no place.
export function sceneHeading(row,placeName=''){
  const title=(row?.nodeTitle||'').trim()||row?.title||'';
  const comms=row?.scene?.kind==='comms';
  const mission=row?.title&&row.title!==title?row.title:'';
  return {kicker:comms?'Incoming hail'+(mission?' · '+mission:''):mission,title,place:comms?'':placeName,
    heading:[title,comms?'':placeName].filter(Boolean).join(' · ')};
}

// What a choice button says: its label and, underneath, what it does. Same for lone options and forks.
export const choiceButtonText=action=>({label:action?.label||'',consequence:typeof action?.consequence==='string'?action.consequence.trim():''});

// The departure guard: names the open scene and labels each button by what it does.
const normalise=text=>String(text??'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function departureGuard(row){
  const choices=(row?.actions??[]).filter(action=>action.action==='choose');
  const speaker=sceneSpeaker(row);
  const heading=(row?.nodeTitle||'').trim()||row?.title||'';
  const authored=typeof row?.departLine==='string'&&row.departLine.trim()?named(row.departLine.trim(),speaker?.name||'Someone'):'';
  // An authored line that only repeats what the scene card already says adds nothing.
  const seen=normalise([row?.text,...(row?.voices??[]).map(voice=>voice.text)].join(' '));
  const repeat=authored&&seen.includes(normalise(authored));
  const line=authored?(repeat?'':authored):departureLine({missionId:row?.missionId,nodeKey:row?.nodeTitle,speaker,departLine:row?.departLine});
  const single=choices.length===1;
  return {kicker:'Before you go · '+(row?.title||''),openScene:'An open scene here: '+heading,speaker,line,
    answers:single?choices.map(action=>({choiceId:action.id,...choiceButtonText(action),action})):[],
    openLabel:single?null:'Open the scene',
    leave:{label:'Leave · finish it later',note:'The scene stays in your Journal.'}};
}

// Where the HUD and Navigate to objective send a pilot for a node. Always resolves, or says why nothing is needed.
const leaves=objective=>objective?.objectives?objective.objectives.flatMap(leaves):[objective];
function spawnSystems(definition){
  const found=new Map();
  const walk=value=>{
    if(!value||typeof value!=='object')return;
    if(Array.isArray(value)){value.forEach(walk);return;}
    if(value.type==='spawn'&&value.group&&value.systemId&&!found.has(value.group))found.set(value.group,value.systemId);
    Object.values(value).forEach(walk);
  };
  walk(definition.nodes);
  return found;
}
export function nodeNavigationTarget(definition,nodeId){
  const node=definition.nodes[nodeId];
  if(!node)return {kind:'none',reason:'unknown node'};
  const objective=node.objective;
  if(objective.type==='choice'){
    const scene=sceneOf(definition,nodeId);
    return scene?.kind==='landing'?{kind:'berth',systemId:scene.systemId,portId:scene.portId}:{kind:'none',reason:'comms scene in flight'};
  }
  if(objective.type==='wait')return objective.position?{kind:'position',systemId:objective.systemId}:{kind:'none',reason:'wait'};
  const groups=spawnSystems(definition);
  for(const item of leaves(objective)){
    if(item.type==='wait'||item.type==='choice')continue;
    const systemId=item.systemId??groups.get(item.group)??definition.contact?.systemId;
    if(!systemId)continue;
    if(item.portId)return {kind:'berth',systemId,portId:item.portId};
    if(item.position||item.destination)return {kind:'position',systemId};
    const group=item.group??item.cover?.group;// a run hidden beneath a ship is marked by that ship
    if(group)return {kind:'group',systemId,group};
  }
  return leaves(objective).every(item=>['wait','choice'].includes(item.type))?{kind:'none',reason:'wait'}:null;
}
