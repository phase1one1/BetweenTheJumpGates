// How to slow the test pilot down to the owner's time: for each step the seconds to spend reading or at the berth, and how fast to fly.
import {isFlown} from '../playtest/mechanics.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

/** `run`: a flight of the test pilot. `owner`: {step: seconds}. Returns {step: {read, berth, share}}; a step the owner never took is left out. */
export function paceFor(run,owner,definition=missionDefinitions.find(row=>row.id===run.mission)){
  const pace={};
  // A scene is read for as long as the owner stood in it, whether or not this flight came to it.
  for(const [id,seconds] of Object.entries(owner))if(definition?.nodes[id]&&!isFlown(definition.nodes[id]))pace[id]={read:Math.max(3,Math.round(seconds-1))};
  for(const [i,step] of run.steps.entries()){
    const wanted=owner[step.node],node=definition?.nodes[step.node];if(!wanted||!node||pace[step.node])continue;
    const took=(run.steps[i+1]?.at??run.seconds)-step.at,extra=wanted-took;
    if(extra<=2)continue;
    // It began in port when the scene before it was one, or when it is the first: most of the extra time went by there.
    const berthed=i===0||run.steps[i-1].objective==='choice';
    // A quarter of a minute there at most, because nothing new is on that screen. The rest is flown more slowly.
    const berth=berthed?Math.min(15,Math.round(extra)):0,slow=extra-berth;
    pace[step.node]={...(berth&&{berth}),...(slow>2&&{share:Math.max(.3,Math.round(100*(took-berth)/(wanted-berth))/100)})};
  }
  return pace;
}
const clock=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
/** For the judge: every stretch in which what the reader saw came from the test pilot and may not be the mission's doing. `rows`: timing.json. */
export function pilotsOwn(run,rows){
  const pace=run.job?.pace??{},lines=[];
  for(const row of rows){
    const slow=pace[row.step]??{},why=[];
    if(slow.berth)why.push(`waited up to ${slow.berth} s in port before it left`);
    if(slow.read)why.push(`took ${slow.read} s to read the scene`);
    if(slow.share)why.push(`flew at no more than ${Math.round(slow.share*100)} % of the ship's speed`);
    if(slow.look)why.push(`flew at under 90 m/s for up to ${slow.look} s of the way`);
    if(why.length)lines.push({at:row.from,text:`“${row.title}” (${row.seconds} s${row.owner?`, the owner ${row.owner} s`:''}): to take the owner's time it ${why.join(', and ')}.`});
    if(row.owner&&row.seconds<row.owner*.9)lines.push({at:row.from,text:`“${row.title}” went by in ${row.seconds} s; the owner took ${row.owner} s. The reader saw less waiting here than he had.`});
  }
  for(const row of run.hands??[])if(['watches','waits'].includes(row.what)&&row.seconds>=8)lines.push({at:row.at,text:`For ${Math.round(row.seconds)} s it gave no orders. Whether the mission asked for any is for you to say.`});
  for(const row of run.log??[])if(/again|back|lost|detour|round|missed|wander|cannot|gives up|slow|breaks off|collision|turns to look/i.test(row.what))lines.push({at:row.at,text:'The pilot '+row.what+'.'});
  return lines.sort((a,b)=>a.at-b.at).slice(0,120).map(row=>`- ${clock(row.at)}  ${row.text}`);
}
/** The pace for the next flight, after one that kept `pace` and was still too quick in some steps. He flies slowly for the rest of the time. */
export function slower(pace,run,owner){
  const next=structuredClone(pace);
  for(const [i,step] of run.steps.entries()){
    const took=(run.steps[i+1]?.at??run.seconds)-step.at,wanted=owner[step.node];if(!wanted||took>=wanted*.9||step.ended!=='done'||step.objective==='choice')continue;
    next[step.node]={...next[step.node],look:Math.min(90,Math.round((next[step.node]?.look??0)+wanted-took))};
  }
  return next;
}
