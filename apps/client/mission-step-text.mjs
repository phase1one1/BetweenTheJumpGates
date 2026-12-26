// What the flight panel and the Journal say about the step a pilot is on: a small story heading with the place, and one line that says what to do.
// The line is the step's own `instruction`; a run stored before instructions, or a generated contract, falls back to its objective's line, then its title.
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {plainLine} from '../../packages/sim/plain-line.mjs';
import {sceneWaitingText} from './mission-guidance.mjs';
import {passiveWait} from './mission-navigation.mjs';
import {checklistView} from './mission-objective-view.mjs';

const GENERIC='Complete the objective';
const berthLabel=(systemId,portId)=>[systemNames[systemId]||systemId,portById.get(portId)?.name].filter(Boolean).join(' · ');
const systemLabel=row=>{const id=row.systemId||row.contact?.systemId;return id?systemNames[id]||id:'';};
const plain=text=>String(text??'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const says=(text,part)=>!!plain(part)&&(' '+plain(text)+' ').includes(' '+plain(part)+' ');
export const terminalRow=row=>['success','failure'].includes(row?.status);
const nextOf=row=>typeof row.next==='string'?row.next:row.next?.text||row.nextAction||'';
// A landing scene the pilot is not at yet (E6): the one case where a choice stage still needs a course.
export const awayFromScene=row=>row?.objectiveType==='choice'&&row.scene?.kind==='landing'&&!row.scene.here;
export const responseStage=row=>passiveWait(row)||row?.objectiveType==='choice'&&!awayFromScene(row);

// The one objective's own line. Several goals are the checklist's to tell, and a line the checklist already shows is not said twice.
function objectiveText(row){
  const rows=(row.objectives??[]).filter(item=>!String(item.id).includes(':optional:'));
  const text=rows.length===1&&(rows[0].line||rows[0].text)||'';
  return !text||text===GENERIC||checklistView(row).some(item=>says(item.text,text))?'':text;
}
function choiceText(row){
  if(row.departureChoice)return row.departureRequested?'':row.text;
  return row.speaker?.name?'Answer '+row.speaker.name+'.':'';
}
function taskText(row){
  if(awayFromScene(row))return sceneWaitingText(row)+' Land at '+berthLabel(row.scene.systemId,row.scene.portId)+' to continue.';
  if(row.objectiveType==='choice')return choiceText(row);
  return row.instruction||objectiveText(row)||(passiveWait(row)&&row.radio!=='clear'?'Stand by':'');
}
// {title, line, place}: `title` is empty when the line already says it, `place` when there is nowhere to go or the title names it.
export function stepText(row){
  if(!row)return {title:'',line:'',place:''};
  if(terminalRow(row)||row.objectiveType==='complete')return {title:'',line:nextOf(row)||row.text||'',place:''};
  const title=row.nodeTitle||nextOf(row),line=taskText(row)||title||row.text||'',shown=says(line,title)?'':title;
  const place=row.objectiveType==='choice'||passiveWait(row)?'':systemLabel(row);
  return {title:shown,line,place:says(shown,place)?'':place};
}
export const stepHeading=step=>[step.title,step.place].filter(Boolean).join(' · ');

// Why: the first sentences of the step's text that neither give an order nor repeat what the instruction says. A scene the pilot has not reached yet is not given away.
const ORDER=/^(?:Beat|Bring|Break|Buy|Carry|Come|Cover|Destroy|Disable|Dock|Draw|Drive|Find|Fly|Follow|Form|Get|Go|Hold|Join|Jump|Keep|Land|Launch|Match|Mine|Move|Plot|Protect|Run|Stay|Stop|Take|Turn|Undock|Warn)\b/;
export function stepReason(row){
  if(!row?.text||awayFromScene(row)||row.departureChoice||terminalRow(row))return '';
  const said=stepText(row),known=new Set(plain(said.line+' '+said.title).split(' '));
  return plainLine(row.text,220,{skip:sentence=>{if(ORDER.test(sentence))return true;const words=plain(sentence).split(' ');return words.filter(word=>known.has(word)).length>=words.length*.7;}});
}

// "Navigate to Vega Drillworks": the berth, else the marker and its system.
export function navigateLabel(row){
  const berth=portById.get(row?.siteId)?.name,system=row&&systemLabel(row);
  return berth?'Navigate to '+berth:system?'Navigate to the marker in '+system:'Navigate to objective';
}
