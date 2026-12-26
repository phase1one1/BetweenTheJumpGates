// What a fork changes, measured. Every answer of a fork is played from the same start and seed with the same answers before it, and what
// a player could notice afterwards is put side by side. The second half does the same for what a later mission shows because of an answer.
// It says what differs. Whether that is interesting is for a reader to judge.
import {conditionOf,forkAnswers,needsOf,pathTo} from './mission-routes.mjs';

const plain=text=>(text??'').replace(/[\W\d_]+/g,'').toLowerCase(),unique=list=>[...new Set(list)],byKey=(a,b)=>JSON.stringify(a)<JSON.stringify(b)?-1:1;
/** {runs:[{name,answers,given,targets}], forks:[{node,title,answers:[{id,label,run}],closed?}]}. Forks with the same start share their first run. */
export function planForks(definition){
  const all=forkAnswers(definition),words=unique(all.filter(row=>row.when).flatMap(row=>needsOf(definition,row.when)).filter(row=>row.given?.word).map(row=>row.given.word)).map(word=>({word}));
  const runs=new Map(),forks=[];
  for(const node of unique(all.map(row=>row.node))){
    const choices=all.filter(row=>row.node===node),title=choices[0].title,path=node===definition.start?[]:pathTo(definition,edge=>edge.to===node);
    if(!path){forks.push({node,title,closed:conditionOf(definition,choices[0]),answers:[]});continue;}
    const wants=[...path.map(edge=>edge.when),...choices.map(row=>row.when)].flatMap(when=>needsOf(definition,when));
    const given=[...words,...unique(wants.filter(row=>row.given&&!row.given.word).map(row=>JSON.stringify(row.given))).sort().map(text=>JSON.parse(text))];
    const before=new Map(path.filter(edge=>edge.label).map(edge=>[edge.node,edge.label]));for(const {answer} of wants)if(answer&&before.has(answer.node))before.set(answer.node,answer.label);
    forks.push({node,title,answers:choices.map(({id,label})=>{
      const picks=[...before,[node,label]],turned=picks.filter(([name,words])=>definition.nodes[name].choices[0].label!==words),key=JSON.stringify([given,turned.toSorted(byKey)]);
      let run=runs.get(key);if(!run)runs.set(key,run={name:'fork-'+(turned.length?node+'-'+id:'base'+(given.length>words.length?'-'+node:'')),answers:[],given,targets:[]});
      run.answers=unique([...run.answers,...picks.map(([,words])=>words)]);run.targets.push(node+'/'+id);return {id,label,run:run.name};
    })});
  }
  return {runs:[...runs.values()],forks};
}

const foe=label=>label.replace(/ · (Behind|[\d.]+ k?m|\d+%).*$/,'').replace(/^.* · /,'');
/** What followed an answer in one run, as the screen showed it. Null when the run never came to that scene or gave another answer. */
export function aftermath(run,node,id){
  const choice=run?.choices.find(row=>row.node===node&&row.id===id);if(!choice)return null;
  const from=run.steps.findIndex((step,i)=>(run.steps[i+1]?.at??Infinity)>choice.at-1&&step.objective==='choice'&&step.at<=choice.at+.5),steps=run.steps.slice(from+1),result=run.result??{};
  const flown=steps.filter(step=>!['choice','wait'].includes(step.objective)&&!['success','failure'].includes(step.status));
  return {shown:choice.shown,end:run.status,length:Math.round(run.seconds-choice.at),deaths:run.deaths,
    scenes:steps.filter(step=>step.status==='active').map(step=>step.title),words:steps.map(step=>step.words??step.scene).join('\n'),radio:(run.radio??[]).filter(row=>row.at>choice.at).map(row=>row.text),
    flying:flown.map(step=>`${step.objective} in ${step.system}: ${step.title}`),fights:unique(steps.flatMap(step=>step.met??[]).filter(row=>/^(Target|Objective|Drive off)/.test(row)).map(foe)).sort(),
    beside:unique(steps.flatMap(step=>step.met??[]).filter(row=>/^(Protect|Avoid)/.test(row)).map(row=>row.split(' · ')[0]+' '+foe(row))).sort(),
    reward:[result.credits?result.credits+' cr':'',...(result.items??[]).map(row=>row.name??row.id??row),...(result.licenses??[]).map(row=>'licence '+(row.name??row.id??row)),...(result.permits??[]).map(row=>'permit '+(row.name??row.id??row))].filter(Boolean),
    standing:(result.reputation??[]).map(row=>`${row.name??row.faction??row.factionId} ${row.change>0||row.amount>0?'+':''}${row.change??row.amount??row.delta??''}`),
    pull:Object.entries(result.pull??{}).filter(([,value])=>value).map(([side,value])=>`${side} ${value>0?'+':''}${value}`),remembers:(result.remembers??[]).map(row=>row.name+(row.remember==='-'?' (badly)':'')),
    closing:result.epilogue??''};
}
const parts={scenes:row=>row.scenes,flying:row=>[...row.flying,...row.beside],fights:row=>row.fights,reward:row=>row.reward,standing:row=>row.standing,pull:row=>row.pull,'who remembers':row=>row.remembers};
/** The measured line for two answers: which parts differ; “words only” when nothing but what is said does; “nothing” when not even that. */
export function differs(a,b){
  const found=Object.entries(parts).filter(([,of])=>JSON.stringify(of(a))!==JSON.stringify(of(b))).map(([name])=>name);
  return found.length?found:plain(a.closing)!==plain(b.closing)||plain(a.words)!==plain(b.words)?['words only']:['nothing'];
}

// Does the condition hold for a pilot with this flag? Terms about other things count as met.
const mentions=(test,key)=>JSON.stringify(test??null).includes(`"flag":"${key}"`);
function holds(test,key,value){
  if(test.all)return test.all.every(row=>holds(row,key,value));if(test.any)return test.any.some(row=>mentions(row,key)&&holds(row,key,value));
  if(test.not)return !mentions(test.not,key)||!holds(test.not,key,value);return test.flag!==key||test.equals===value;
}
/** Everything in a mission that reads this flag: [{node,kind,when,text,ships,next}]. */
export function readersOf(definition,key){
  const found=[];
  for(const [node,row] of Object.entries(definition.nodes)){
    const visit=(item,kind)=>{
      if(!item||typeof item!=='object')return;
      if(item.when&&mentions(item.when,key))found.push({node,kind,when:item.when,text:item.text??item.hail?.text??item.label??'',ships:(item.ships??[]).map(ship=>ship.name),next:item.next});
      for(const [name,child] of Object.entries(item))if(name!=='when')visit(child,Array.isArray(item)?kind:name);
    };
    visit(row,'scene');
  }
  return found;
}
/** Every answer whose flag a later mission reads: [{mission,node,id,label,key,value,later,reader,claims}]. `claims`: this answer's value turns it on. */
export function payoffs(definitions){
  const rows=[];
  for(const from of definitions)for(const {node,id,label} of forkAnswers(from))for(const effect of from.nodes[node].choices.find(choice=>choice.id===id).effects??[])if(effect.type==='flag')
    for(const later of definitions)if(later.id!==from.id)for(const reader of readersOf(later,effect.key))rows.push({mission:from.id,node,id,label,key:effect.key,value:effect.value,later:later.id,reader,claims:holds(reader.when,effect.key,effect.value)});
  return rows;
}
/** The runs of a later mission, one for each state its earlier forks can leave: the first answers of all of them, the second answers, … */
export function planPayoffs(definition,rows){
  const forks=new Map();for(const row of rows.filter(row=>row.later===definition.id)){const key=row.mission+'/'+row.node;(forks.get(key)??forks.set(key,new Map()).get(key)).set(row.id,row);}
  const most=Math.max(0,...[...forks.values()].map(answers=>answers.size)),runs=[];
  for(let turn=0;turn<most;turn++){
    const after=[],given=new Map();
    for(const [fork,answers] of forks){const id=[...answers.keys()][turn%answers.size],flags=rows.filter(row=>row.later===definition.id&&row.mission+'/'+row.node===fork&&row.id===id);
      if(flags.some(row=>given.has(row.key)&&given.get(row.key)!==row.value))continue; // another scene of the same story already settled it
      for(const row of flags)given.set(row.key,row.value);after.push(fork+'/'+id);}
    runs.push({name:'after-'+(turn+1),answers:[],given:[...given].map(([flag,equals])=>({flag,equals})),after,targets:[]});
  }
  return runs;
}
/** What the runs of the later mission showed of one reader: 'shown', 'not shown', or why nobody can say. */
export function payoffSeen(row,runs){
  const mine=runs.filter(run=>run.job.after?.includes(`${row.mission}/${row.node}/${row.id}`));if(!mine.length)return 'not played';
  const there=mine.filter(run=>run.nodes?.includes(row.reader.node));if(!there.length)return 'not played: the road flown does not pass that scene';
  const text=plain(row.reader.text),said=run=>plain([...run.steps.map(step=>step.words??''),...(run.radio??[]).map(line=>line.text)].join(' ')).includes(text.slice(0,80));
  if(text)return there.some(said)?'shown':'not shown';
  if(row.reader.next)return there.some(run=>run.nodes.includes(row.reader.next))?'shown: the story goes on to that scene':'not shown';
  if(row.reader.ships.length)return there.some(run=>run.steps.some(step=>(step.met??[]).some(label=>row.reader.ships.some(name=>label.includes(name)))))?'shown: '+unique(row.reader.ships).join(', '):'no mark on the screen names '+unique(row.reader.ships).join(', ');
  return 'played; it has no words, ship or scene of its own to look for';
}
