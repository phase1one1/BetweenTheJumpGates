// The docked story scene, as data (owner 2026-12-19): one template for every docked scene, so every choice here follows from general
// fields of the mission row, never from a particular mission, scene or port. dock-scene.js draws it.
import {formatVoices} from '../../packages/sim/node-voices.mjs';
import {choiceButtonText,sceneSpeaker} from '../../packages/sim/departure-catch.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {portraitSlug} from './venue-slots.mjs';
import {quoteLabels,scenePerson} from './mission-scene-portrait.mjs';
import {sceneCardAnswers} from './mission-flight-scenes.mjs';
import {sceneWaitingText} from './mission-guidance.mjs';

// A debrief with no speaker of its own is the mission giver talking (owner 2026-12-03).
export const speakerOf=row=>row.scene?.debrief?sceneSpeaker(row):row.speaker;
const bare=name=>String(name??'').split(/,|\s+·\s+/u,1)[0].trim();
const labelsOf=row=>[...quoteLabels(row.text),...formatVoices(row.voices).map(voice=>voice.name)];
const afar=/message|record(?:ed|ing)|relay|channel|chip|debrief/i;

// Is the person shown only heard from elsewhere? True for a hail, a speaker on the message channel, or a person whose every label says so.
function isRemote(row,person){
  if(row.scene?.kind==='comms'||speakerOf(row)?.channel==='message')return true;
  const names=portraitSlug(person.name).split('-').filter(part=>part.length>3);
  const own=labelsOf(row).filter(label=>{const parts=portraitSlug(label).split('-');return names.some(name=>parts.includes(name));});
  return own.length>0&&own.every(label=>afar.test(label));
}
// What stands on the left: the scene's own picture, the opening's briefing illustration, the person, the person in a comms frame, or the port itself.
export function sceneArt(row,{year,portraits,plate,picture,failed}={}){
  const person=scenePerson({speaker:speakerOf(row),text:row.text,voices:row.voices},year,portraits);
  // A scene's own picture (`own`) shows its speaker, so the nameplate stays theirs.
  if(picture&&!failed?.has(picture))return {kind:'illustration',file:picture,person,own:true};
  if(row.scene?.opening&&plate&&!failed?.has(plate))return {kind:'illustration',file:plate,person};
  if(!person||failed?.has(person.id))return {kind:'port'};
  return {kind:isRemote(row,person)?'message':'person',person};
}
// The nameplate: the person over the port's name, or the port over its system. Never the berth name, which can read as a job title.
export function sceneName(art,{portId,systemId}){
  const port=portById.get(portId)?.name??'Port',system=systemNames[systemId]??systemId??'';
  if(art.kind!=='person'&&art.kind!=='message'&&!(art.own&&art.person))return {name:port,note:system};
  return {name:art.person.name,note:art.kind==='message'?'By message':port};
}
export const sceneTabLabel=(row,art)=>bare(speakerOf(row)?.name??art?.person?.name??labelsOf(row)[0])||'Scene';

// Who the departure catch names. Its written line mostly opens with whoever calls after the pilot, who need not be the mission giver that
// stands in when the scene has no speaker. A line about neither shows nobody.
export function catchSpeaker(row,{speaker,line},{year,portraits}={}){
  if(!speaker||row.speaker?.name||!row.departLine?.trim()||!line)return speaker;
  const person=scenePerson({text:line},year,portraits);
  if(person)return portraitSlug(person.name)===portraitSlug(speaker.name)?speaker:{name:person.name};
  const words=portraitSlug(line).split('-');
  return portraitSlug(speaker.name).split('-').some(part=>part.length>2&&words.includes(part))?speaker:null;
}

// One paragraph as labelled, spoken and narrated pieces. The text of the pieces joined is the paragraph.
export function textSegments(paragraph){
  const pieces=[];let rest=paragraph;
  const label=rest.match(/^[^:“"\n]{1,60}:(?=\s*“)/u);
  if(label){pieces.push({kind:'label',text:label[0]});rest=rest.slice(label[0].length);}
  for(const part of rest.split(/(“[^”]*(?:”|$))/u))if(part)pieces.push({kind:part.startsWith('“')?'quote':'plain',text:part});
  return pieces;
}

// The answers in order. Open ones take the number keys 1 to 9; a closed one says why and, when the server knows, where to go.
export function sceneAnswers(row){
  let key=0;
  return sceneCardAnswers(row).map(action=>{
    const locked=action.enabled===false;
    if(!locked)key++;
    return {action,...choiceButtonText(action),locked,key:!locked&&key<10?key:null,...(locked&&{reason:action.reason??'',course:action.unlockAt??null})};
  });
}

// Everything a drawn scene shows, for its change key: the same parts mean nothing to redraw.
export const sceneParts=({row,art,done,next},portId)=>[done,next,art,portId,row.runId,row.revision,row.title,row.nodeTitle,row.text,row.italicParagraphs,speakerOf(row),row.voices,row.scene,row.actions,row.keptPage];

// What comes after an answer, from the live mission row: the step's title and its first paragraph. A scene that waits at another berth
// keeps its words for the landing, so it only says who waits where.
export function nextStep(row){
  if(!row||['success','failure'].includes(row.status))return null;
  const title=row.nodeTitle||row.title||'';
  if(row.objectiveType==='choice'&&row.scene?.kind==='landing'&&!row.scene.here)return {title,text:sceneWaitingText(row)};
  return {title,text:String(row.text??'').split('\n\n')[0]};
}
