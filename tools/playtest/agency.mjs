// Did the mission need the player, and did it tell the truth about what happened? Findings read from finished runs, one rule each.
// Every rule says how many chances it had. Rules marked “to read” raise a question for a reader and never call something a fault.
import {contactById,contacts} from '../../packages/sim/consequences.mjs';

const TALK=new Set(['choice']),flown=step=>!['choice','wait'].includes(step.objective)&&step.status==='active';
const sentences=text=>(text??'').split(/(?<=[.!?”])\s+|\n+/).map(row=>row.trim()).filter(Boolean);
const rule=(id,title,run,read=false)=>({id,title,read,run});

// 1. Taking the job and then doing nothing must not be enough.
const idleWins=rule('idle-wins','A pilot who does nothing does not win',run=>{
  if(run.player!=='idle'||run.idleFrom===undefined)return null;
  const last=run.steps.findLast(step=>flown(step));
  return run.status==='success'?[`The pilot did nothing from ${run.idleFrom} s on (“${run.steps.findLast(step=>step.at<=run.idleFrom)?.title}”) and the mission was won at ${run.seconds} s. Last step: “${last?.title}”.`]:[];
});
// 2. A step with a job in it that is done while the pilot does nothing.
const notNeeded=rule('not-needed','Every step with a job needs the pilot',run=>{
  if(run.player!=='idle'||run.idleFrom===undefined)return null;
  return run.steps.flatMap((step,i)=>{const next=run.steps[i+1];return flown(step)&&next&&next.at>run.idleFrom+5&&next.status!=='failure'&&step.ended!=='failed'&&(step.at>=run.idleFrom-1||!['travel','dock','deliver'].includes(step.objective))&&!failed(run,next)?[`“${step.title}” (${step.objective}) was done in ${Math.round(next.at-Math.max(step.at,run.idleFrom))} s by a pilot who did nothing.`]:[];});
});
const failed=(run,next)=>run.status==='failure'&&run.steps.indexOf(next)>=run.steps.length-2;
// 3. Screens with one button, one after another, with no flying between.
export function buttonRuns(run){
  const rows=[];let open=null;
  for(const choice of run.choices){
    const flew=open&&run.steps.some(step=>flown(step)&&step.at>open.at(-1).at-.5&&step.at<choice.at-1);
    if(choice.offered.length===1){if(flew||!open)rows.push(open=[]);open.push(choice);}else open=null;
  }
  return rows;
}
const oneButton=rule('one-button','Never more than three screens in a row with one button',run=>run.choices.length?buttonRuns(run).filter(row=>row.length>3).map(row=>
  `${row.length} screens in a row had one button, from ${row[0].at} s to ${row.at(-1).at} s: ${[...new Set(row.map(choice=>'“'+choice.label+'”'))].join(', ')}.`):null);
// 4. Being shot down must not finish a step.
const byDying=rule('done-by-dying','Being shot down never finishes a step',run=>{
  if(!run.diedIn?.length)return null;
  return run.diedIn.flatMap(death=>{const at=run.steps.findIndex(step=>step.at===death.since),next=run.steps[at+1];
    return next&&next.status==='active'&&next.at-death.at<12&&['travel','dock','escort'].includes(death.objective)?[`The pilot was shot down in “${death.step}” at ${death.at} s, and ${Math.round((next.at-death.at)*10)/10} s later the step was done: “${next.title}”.`]:[];});
});
// 5. The result says a ship lived or got away, or that it was destroyed, and the room says otherwise.
const alive=/\b(survived?|alive|safe(?:ly)?|escaped|got away|gets away|made it|came through|intact|lived)\b/i,dead=/\b(destroyed|was lost|were lost|blew up|broke up|didn’t make it|went down|killed)\b/i,no=/\b(no|not|never|nobody|none|without|if|could|might|before|n’t)\b/i;
const wordsOf=name=>name.toLowerCase().split(/[^\p{L}’']+/u).filter(word=>word.length>4&&!/^(earthforce|centauri|narn|minbari|drazi|raider|babylon|shadow|vorlon|white|star)$/.test(word));
const falseEnd=rule('false-ending','The result agrees with what became of the ships',run=>{
  const text=[run.result?.epilogue,...(run.result?.effects??[]),...(run.result?.choices??[]).map(row=>row.consequence)].filter(Boolean).join(' '),ships=(run.ships??[]).filter(ship=>wordsOf(ship.name).length);
  if(run.status==='unfinished'||!ships.length||!text)return null;
  const says=[];
  for(const sentence of sentences(text)){
    const about=ships.filter(ship=>wordsOf(ship.name).some(word=>new RegExp('\\b'+word+'(?:’s)?\\b','i').test(sentence)));if(!about.length||no.test(sentence))continue;
    if(alive.test(sentence)&&!dead.test(sentence)&&about.every(ship=>ship.fate==='destroyed'))says.push(`The result says “${sentence}”, but the ${about[0].name} was destroyed.`);
    if(dead.test(sentence)&&!alive.test(sentence)&&about.every(ship=>ship.fate!=='destroyed'))says.push(`The result says “${sentence}”, but the ${about[0].name} was ${about[0].fate} when the mission ended.`);
  }
  // One result that says both of the same ship.
  for(const ship of ships){const mine=sentences(text).filter(sentence=>wordsOf(ship.name).some(word=>new RegExp('\\b'+word+'\\b','i').test(sentence))&&!no.test(sentence)),a=mine.find(row=>/\b(escaped|got away|gets away)\b/i.test(row)),b=mine.find(row=>/\bdestroyed\b/i.test(row));
    if(a&&b&&a!==b)says.push(`The result says both “${a}” and “${b}” of the ${ship.name}.`);}
  return [...new Set(says)];
});
// 6. A line the server gave this pilot for its past, which never stood on the screen.
const squash=text=>text.replace(/[\W_]+/g,'').toLowerCase();
const lostLine=rule('line-lost','A line chosen for this pilot’s past reaches the screen',run=>{
  if(!run.sent?.length)return null;
  const screen=squash([...(run.said??[]).map(row=>row.text),...run.steps.map(step=>step.words??'')].join(' '));
  return run.sent.filter(row=>!screen.includes(squash(row.text).slice(0,80))).map(row=>`${row.speaker}’s line in “${row.step}” was sent and never shown: “${row.text.slice(0,140)}”`);
});
// 7. The owner's rule: an escort whose pilot never fires must lose the ward.
const silentEscort=rule('silent-escort','An escort is not won by a pilot who never fires',run=>{
  const at=run.steps.findIndex(step=>['escort','defend'].includes(step.objective)),next=run.steps[at+1];if(run.player!=='follower'||at<0)return null;
  return next&&next.status!=='failure'&&!(run.status==='failure'&&at+3>run.steps.length)&&Object.values(run.wards??{}).some(hull=>hull>0)?[`“${run.steps[at].title}” was brought through by a pilot who never fired. Left of the ships to protect: ${Object.entries(run.wards).map(([name,hull])=>`${name} ${hull}%`).join(', ')}. Under attack for ${run.threatSeconds} s.`]:[];
});
export const RULES=[idleWins,notNeeded,silentEscort,oneButton,byDying,falseEnd,lostLine];
// 8. A step that goes wrong for every pilot who tries. One flight cannot show it, so this one reads all flights of a mission together.
const beyond={id:'beyond',title:'A pilot who tries can do every step',read:false,runs(list){
  const steps=new Map();
  for(const run of list.filter(run=>['fighter','newcomer'].includes(run.player)))for(const [i,step] of run.steps.entries()){
    if(!['done','failed'].includes(step.ended))continue;const key=run.mission+'|'+step.node;(steps.get(key)??steps.set(key,{mission:run.mission,title:step.title,ends:[],next:run.steps[i+1]?.title}).get(key)).ends.push(step.ended);}
  return {chances:steps.size,findings:[...steps.values()].filter(row=>!row.ends.includes('done')).map(row=>({mission:row.mission,run:row.ends.length+' flights',saw:`“${row.title}” went wrong for every test pilot who tried (${row.ends.length} of ${row.ends.length}), and “${row.next}” followed. Either nobody can do it, or the test pilot cannot.`}))};
}};

// ---- what needs the pilot's whole story: one campaign, its runs in order --------------------------------------------------------------
const praise=/\b(thank you|thanks|grateful|proud of you|trust you|good friend|loyal(?:ty)?|you did well|kept faith|you never)\b/i,cold=/\b(not|never|won’t|don’t|no)\b[^.]{0,20}\b(thank|trust|grateful)/i;
/** What the world has said of itself. Hand-written: add a row when a review finds two scenes that disagree. `turn`: the only change allowed. */
export const FACTS=[
  {about:'Narn',is:/\bNarn (?:is|’s) free\b|occupation (?:is over|ends|has ended)|Centauri (?:have|are) (?:left|leaving|withdrawn from) Narn|Narn patrols have resumed|occupation patrols have withdrawn/i,isnt:/\bNarn (?:is|under|has been) (?:still )?occupi|occupation (?:patrol|picket)|\bThe occupation (?:has|banned)|\bOccupied Narn\b|sneak[^.]{0,30}past[^.]{0,20}(?:Centauri|occupation)/i,once:'is'},
  {about:'Kosh',is:/\bKosh (?:is|was) (?:dead|killed|gone)\b/i,isnt:/\bKosh (?:will|is waiting|is watching|remembers|wants)\b/i,once:'is'},
  {about:'Sheridan’s return',is:/Sheridan (?:is|has come|came) back|Sheridan(?:’s)? (?:return|returned|alive)/i,isnt:/Sheridan (?:is|was|’s) (?:missing|dead|gone|lost)|nobody has heard from (?:Captain )?Sheridan/i,once:'is'},
];
const strings=item=>typeof item==='string'?[item]:item&&typeof item==='object'?Object.values(item).flatMap(strings):[];
const textsOf=run=>[...run.steps.flatMap(step=>[step.title,step.scene,step.words]),...(run.said??[]).map(row=>row.text),...strings(run.result)].filter(Boolean);
/** Two scenes of one pilot's story that cannot both be true: [{check,mission,saw}], and `chances`. */
export function contradictions(runs){
  const found=[];let chances=0;
  for(const fact of FACTS){
    let settled=null;
    for(const run of runs)for(const sentence of textsOf(run).flatMap(sentences)){
      if(settled&&settled.mission!==run.mission&&fact.isnt.test(sentence)&&!fact.is.test(sentence)&&!/\b(was|were|had|used to|before|’5\d|’6\d)\b/i.test(sentence)){chances++;if(!found.some(row=>row.mission===run.mission&&row.about===fact.about))found.push({check:'story-order',mission:run.mission,about:fact.about,saw:`${run.mission} says “${sentence.slice(0,160)}”, after ${settled.mission} said “${settled.sentence.slice(0,160)}”.`});}
      else if(!settled&&fact.is.test(sentence)){chances++;settled={mission:run.mission,sentence};}
    }
  }
  // Warm words from somebody this pilot wronged earlier.
  const wronged=new Map();
  for(const run of runs){
    for(const line of run.sent??[]){const mark=[...wronged].find(([name])=>line.speaker.includes(name.split(' ').at(-1)));if(!mark)continue;chances++;
      if(praise.test(line.text)&&!cold.test(line.text))found.push({check:'warm-to-a-wrong',mission:run.mission,read:true,saw:`${line.speaker} says “${line.text.slice(0,160)}” in “${line.step}”, to a pilot who ${mark[1]}.`});}
    for(const step of run.steps){const speaker=(step.words??'').slice(0,80);const mark=[...wronged].find(([name])=>speaker.includes(name));if(!mark)continue;chances++;
      const warm=sentences(step.scene).find(row=>praise.test(row)&&!cold.test(row));if(warm)found.push({check:'warm-to-a-wrong',mission:run.mission,read:true,saw:`${mark[0]} says “${warm.slice(0,160)}” in “${step.title}”, to a pilot who ${mark[1]}.`});}
    for(const row of run.result?.remembers??[]){const name=row.name??contactById(row.contactId)?.name;if(!name)continue;if(row.remember==='-')wronged.set(name,`answered “${run.choices.find(choice=>choice.forks>1&&choice.shown?.includes(name))?.label??'against them'}” in ${run.mission}`);else wronged.delete(name);}
  }
  // An answer that leans on somebody this pilot has never met or heard of.
  const heard=new Set(),people=Object.values(contacts.contacts??contacts).map(row=>row.name);
  // Any part of the name counts: “Bester”, “Nella”.
  const named=(text,name)=>name.replaceAll("'",'’').split(' ').some(part=>part.length>3&&!/^(Ambassador|Captain)$/.test(part)&&new RegExp('(?<![\\p{L}])'+part+'(?![\\p{L}])','u').test(text));
  for(const run of runs){
    for(const [i,choice] of run.choices.entries()){
      // What was told before this question, and the scene that asks it. A line of the person's own beside the question introduces nobody.
      const ask=run.steps.findLastIndex(step=>step.at<=choice.at&&step.objective==='choice'),told=[...run.steps.slice(0,Math.max(0,ask)).flatMap(step=>[step.scene,step.words]),run.steps[ask]?.scene,...(run.said??[]).filter(row=>row.at<(run.steps[ask]?.at??0)).map(row=>row.text)].join(' ');
      const answers=run.worth?.find(row=>row.node===choice.node)?.answers??[],words=[choice.label,...answers.flatMap(row=>[row.label,row.says])].join(' ');if(answers.length<2)continue;
      for(const name of people){if(heard.has(name)||!named(words,name))continue;chances++;
        if(!named(told,name)&&!found.some(row=>row.check==='stranger'&&row.name===name))found.push({check:'stranger',name,read:true,mission:run.mission,saw:`The answers in “${run.steps.findLast(step=>step.at<=choice.at)?.title}” name ${name}, and nothing this pilot was shown before (${i} answers into the mission) says who that is.`});}
    }
    const all=textsOf(run).join(' ');for(const name of people)if(named(all,name))heard.add(name);
  }
  return {chances,found};
}
/** Every finding of a set of runs: {rules:[{id,title,read,chances,findings:[{mission,run,saw}]}]}. */
export function review(runs){
  return RULES.map(({id,title,read,run:test})=>{const row={id,title,read,chances:0,findings:[]};
    for(const run of runs.filter(run=>run.steps)){const saw=test(run);if(!saw)continue;row.chances++;for(const text of saw)row.findings.push({mission:run.mission,run:[run.past??run.player,run.name,'seed '+run.seed].filter(Boolean).join(', '),saw:text});}
    return row;}).concat([beyond].map(({id,title,read,runs:test})=>({id,title,read,...test(runs.filter(run=>run.steps))})));
}
