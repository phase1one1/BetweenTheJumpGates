// One pilot, the whole campaign in story order: node tools/playtest/campaign.mjs '{"character":"order","folder":"…","label":"…"}'
// Every mission is its own process that opens the save the last one left, so a stop loses one mission and the same command goes on.
// `from`: the history before that mission is walked, not flown. `to`: the last one. `fly`: 'all', 'story', or the ids to fly; the rest is walked.
// A flight that fails is tried once more with another seed, as a player tries again; after that the mission is walked and marked so.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {sameHarness} from './version.mjs';

const job=JSON.parse(process.argv[2]);sameHarness(job);
const {character,label,from,to,fly='all',player='fighter',tries=2,minutes=20}=job,folder=join(job.folder,character),state=join(folder,'state.json');mkdirSync(folder,{recursive:true});
const file=name=>join(folder,name),stop=Date.now()+(job.hours??99)*3600e3;
const node=(tool,task)=>spawnSync(process.execPath,['tools/playtest/'+tool,JSON.stringify({...task,label})],{stdio:'inherit'}).status;
const story=existsSync(state)?JSON.parse(readFileSync(state,'utf8')):{character,label,done:[],save:null};
if(story.label!==label){console.error(`${folder} was flown by ${story.label}. Give another --out, or remove it.`);process.exit(3);}
const keep=()=>writeFileSync(state,JSON.stringify(story,null,1));
const walked=(task,name)=>{const saveTo=file(name+'.gz'),book=file(name+'.story.json');const code=node('past-run.mjs',{past:character,...(story.save&&{save:file(story.save)}),saveTo,story:book,...task});
  if(code)process.exit(code);story.done.push(...JSON.parse(readFileSync(book,'utf8')));rmSync(book);story.save=name+'.gz';keep();};
if(!story.done.length&&from)walked({to:from},'00-before-'+from);
while(Date.now()<stop&&!story.over){
  const nth=String(story.done.length+1).padStart(2,'0'),skip=story.done.map(row=>row.mission);let last=null;
  for(let attempt=1;attempt<=tries;attempt++){
    const out=file(`${nth}-try${attempt}.json`),saveTo=file(nth+'.gz');
    const code=node('mission-run.mjs',{past:character,skip,...(story.save&&{save:file(story.save)}),saveTo,out,player,seed:attempt,minutes,...(fly!=='all'&&{only:fly})});
    if(code||!existsSync(out)){console.error('Stopped: the run ended with code '+code);process.exit(code||1);}
    last=JSON.parse(readFileSync(out,'utf8'));
    if(last.status==='story over'||last.status==='not offered'){story.over=true;story.left=last.left;rmSync(out);keep();break;}
    if(last.status==='skipped'){rmSync(out);break;}
    if(last.status==='success'||last.status==='declined'){story.done.push({mission:last.mission,how:'flown',status:last.status,result:`${nth}-try${attempt}.json`});story.save=nth+'.gz';keep();break;}
  }
  if(story.over)break;
  if(story.done.length<+nth)walked({only:last.mission},nth),Object.assign(story.done.at(-1),last.status==='skipped'?{}:{how:'walked after '+tries+' failed flights',result:`${nth}-try${tries}.json`}),keep();
  if(story.done.at(-1).mission===to){story.over=true;keep();}
}
console.log(`${character}: ${story.done.length} missions, ${story.done.filter(row=>row.how==='flown').length} flown.${story.over?'':' Stopped at the time given; the same command goes on.'}`);
