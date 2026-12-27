// The search for one mission, under Linux Node. Run through scripts/mission-tune.mjs. One JSON argument:
//   {mission, target, jobs, hours, rounds, apply, allowed, planted, command}
//   planted   a file with [{path, value}]: numbers made worse on purpose, to test the loop. Never applied to a file.
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {validateMissionDefinitions} from '../../packages/sim/mission-graph.mjs';
import {live,root} from '../review/places.mjs';
import {applyChanges} from './apply.mjs';
import {makeCopy} from './copy.mjs';
import {OUT_OF_TIME,flyer} from './flights.mjs';
import {add,homeOf,put} from './guard.mjs';
import {joined,othersIn,targetFrom,targetsIn} from './measure.mjs';
import {resultPage} from './report.mjs';
import {SEEDS,tune} from './search.mjs';
import {patched,settingsOf} from './settings.mjs';

const {mission,target:asked=null,jobs=2,hours=8,rounds=4,apply=false,allowed=false,planted=null,command=''}=JSON.parse(process.argv[2]),began=Date.now(),until=began+hours*3600e3;
const copy=makeCopy(root);let code=0;process.on('exit',copy.remove);
try{
  const missions=await copy.load(),game=missions.find(row=>row.id===mission);if(!game)throw Error('There is no mission '+mission);
  const base=planted?JSON.parse(readFileSync(planted,'utf8')):[],definition=patched(game,base),folder=join(homeOf(live),planted?mission+'-planted':mission),wanted=()=>{try{return asked&&targetFrom(asked,definition);}catch(error){console.error(error.message);process.exit(2);}},target=wanted();
  const valid=changes=>{try{validateMissionDefinitions(missions.map(row=>row===game?patched(game,changes):row));return null;}catch(error){return error.message.replace(/^Mission configuration: /,'');}};
  const wrong=base.length&&valid(base);if(wrong)throw Error('The game refuses the planted numbers: '+wrong);
  // The limits come from the definition alone and are on disk before the first flight. A search that goes on keeps to them.
  const {movable,fixed}=settingsOf(definition),limitsFile=join(folder,'settings.json'),fly=flyer({copy,mission,definitions:missions,folder,live,jobs,until,say:console.log,definitionOf:changes=>patched(game,changes)});
  put(live,limitsFile,JSON.stringify({version:fly.version,movable,fixed},null,1));
  const log=join(folder,'log.jsonl'),logged=new Set(existsSync(log)?readFileSync(log,'utf8').split('\n').filter(Boolean).map(row=>{const {at,...rest}=JSON.parse(row);return JSON.stringify(rest);}):[]);
  const note=row=>{
    const {target:{what,step},...rest}=row,line={version:fly.version,target:what+'@'+step,...rest};
    console.log(`  ${row.setting} ${row.from} -> ${row.to}: ${row.said}${row.before===undefined?'':` (${what} ${row.before} -> ${row.after})`}${row.worse?.length?'. '+row.worse.join('; '):''}`);
    if(!logged.has(JSON.stringify(line))){logged.add(JSON.stringify(line));add(live,log,JSON.stringify({...line,at:new Date().toISOString()})+'\n');}
  };
  console.log(`${game.title} (${mission}, version ${game.version}): ${movable.length} numbers can move, ${movable.filter(row=>row.tag==='pace').length} of them pace. ${asked??'Looking for what is wrong.'}`);
  let result,complete=true;let soFar={rounds:[],changes:base};
  try{result=await tune({definition:game,settings:movable,base,target,find:targetsIn,fly,check:valid,note,rounds,done:state=>{soFar=state;}});}
  catch(error){if(error!==OUT_OF_TIME)throw error;complete=false;result={...soFar,stopped:'the time was up'};code=3;}
  const kept=result.rounds.filter(row=>row.kept),mayApply=row=>!row.setting.said&&(row.setting.tag==='pace'||allowed);let applied=null;
  if(apply&&complete&&kept.length){
    const first=kept.filter(mayApply);
    applied=planted?{why:'this was a test with planted numbers'}:first.length<kept.length?{why:`${kept.length-first.length} of the ${kept.length} changes are only proposals, and the ones after the first were judged together with it`}:applyChanges({copy,live,missions,mission,changes:result.changes});
  }
  const whole=complete&&!target?await fly(base,{seeds:SEEDS.search,player:'fighter'}):[],spent=fly.spent(),seconds=(Date.now()-began)/1000;
  const page=resultPage(game,result,{target:asked,planted:base.length,settings:movable,fixed,others:othersIn(whole,[]),spent,seconds,applied,allowed,joined,complete,command});
  put(live,join(folder,'result.md'),page);put(live,join(folder,'result.json'),JSON.stringify({mission,version:game.version,asked,complete,spent,seconds:Math.round(seconds),stopped:result.stopped,changes:result.changes,planted:base,applied,rounds:result.rounds},null,1));
  console.log(`\n${page.split('\n## Round')[0]}\nThe page: ${join(folder,'result.md')}\n${spent.flown} flights, ${Math.round(spent.wall)} s of flying, ${Math.round(seconds)} s in all.`);
}catch(error){console.error(error.stack??String(error));code=1;}
process.exit(code);
