// What the Journal's Campaign tab tells about a run and a chapter in short lines, derived from the runs' own history (nothing is saved for it).
import {chosenChoices} from './mission-result.mjs';
import {plainLine} from './plain-line.mjs';

export const STORY_ROWS=12,RECENT_STEPS=2;

// The last things that happened in a run: steps flown (their instruction, or their title in a run stored before instructions) and forks answered.
// Steps nobody flies (a zero-second wait that only branches) and pages with one answer are left out.
export function recentSteps(definition,run,most=RECENT_STEPS){
  const rows=[];let node;
  for(const event of run.history??[]){
    if(event.node){
      node=definition.nodes[event.node];
      const objective=node?.objective;
      if(event.completed&&objective&&objective.type!=='choice'&&!(objective.type==='wait'&&!objective.seconds&&!objective.until))
        rows.push((event.completed.outcome==='failure'?'Not done: ':'Done: ')+(node.instruction??node.title));
    }else if(event.choice&&node?.choices?.length>1){
      const choice=node.choices.find(row=>row.id===event.choice);
      if(choice&&choice.record!==false)rows.push('You chose: '+choice.label);
    }
  }
  return rows.slice(-most);
}

// The chapter a pilot is in: that of the story mission they fly (the tracked one first), else of the next story contact, else of the last one finished.
function currentChapter(runs,tracked,leads){
  const story=runs.filter(run=>run.definitionSnapshot?.kind==='campaign'&&Number.isInteger(run.definitionSnapshot.chapter));
  const flying=story.filter(run=>run.stage==='active'),lead=Math.min(...leads.map(row=>row.chapter).filter(Number.isInteger));
  return (flying.find(run=>run.id===tracked)??flying[0])?.definitionSnapshot.chapter??(Number.isFinite(lead)?lead:story.at(-1)?.definitionSnapshot.chapter);
}

// "The story so far": one line for each mission of the current chapter this pilot finished, in the order they ended, from how it ended for them.
export function storySoFar(state,key,leads,titleOf=()=>undefined){
  const runs=state.runs.filter(run=>run.members?.some(member=>member.id===key)),chapter=currentChapter(runs,state.tracked?.[key],leads);
  if(chapter===undefined)return null;
  const rows=new Map();
  for(const run of runs){
    const definition=run.definitionSnapshot;
    if(run.stage==='active'||definition?.chapter!==chapter||!['campaign','arc'].includes(definition.kind))continue;
    const text=plainLine(run.epilogue||(definition.nodes&&chosenChoices(definition,run.history).at(-1)?.consequence));
    rows.delete(run.definitionId);// a mission flown again tells its latest ending
    rows.set(run.definitionId,{id:run.definitionId,title:titleOf(run.definitionId)??run.title,status:run.stage,...(text&&{text})});
  }
  return rows.size?{chapter,rows:[...rows.values()].slice(-STORY_ROWS)}:null;
}
