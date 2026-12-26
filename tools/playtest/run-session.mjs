// One session in one process: node tools/playtest/run-session.mjs '{"seed":1,"player":"wanderer","seconds":1800,"out":"file.json"}'
// With "replay": a result file, it plays that tape again and prints the screens around `at`.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {openSeat} from './seat.mjs';
import {createPlayer} from './players.mjs';
import {playSession,playTape,randomFrom} from './session.mjs';
import {allChecks} from './checks.mjs';
import {battleCount} from './battle-count.mjs';
import {sessionNumbers} from './session-numbers.mjs';
import {sameHarness} from './version.mjs';

const job=JSON.parse(process.argv[2]),wall=()=>Number(process.hrtime.bigint())/1e9,began=wall();
const digest=tape=>createHash('sha1').update(JSON.stringify(tape)).digest('hex').slice(0,12);
const print=screen=>[...screen.text].map(([area,text])=>`    ${area}: ${text.slice(0,200)}`).join('\n')+'\n    marks: '+JSON.stringify(screen.marks);
// Only for a chapter: `prove` plays old revisions, where these parts of the game do not exist yet.
const starts=job.chapter||job.replay&&JSON.parse(readFileSync(job.replay,'utf8')).chapter?await import('./mission-start.mjs'):{};
if(!job.replay)sameHarness(job);
if(job.replay){
  const old=JSON.parse(readFileSync(job.replay,'utf8')),tape=[];
  const seat=await openSeat({seed:old.seed,callsign:old.callsign,loadout:old.loadout,board:old.chapter?starts.boardChapter(old.chapter):undefined,tape:(act,argument)=>tape.push([seat?.room.steps??0,act,argument])});
  if(old.chapter)starts.openChapter(old.chapter,seat.truth);
  const {history}=await playTape({seat,tape:old.tape,seconds:job.at?job.at+3:old.seconds,onLook({time,screen}){
    if(job.at&&[job.at-10,job.at-.2,job.at+2].some(at=>time>=at&&time<at+.2))console.log(`\n${time.toFixed(1)} s (${screen.view})\n${print(screen)}`);
  }});
  if(job.at){console.log('\nWhat changed on the screen before it:');for(const row of history.filter(row=>row.at>job.at-30&&row.at<=job.at))console.log(`  ${row.at.toFixed(1)} ${row.area}: “${row.was.slice(0,90)}” → “${row.now.slice(0,120)}”`);}
  const same=old.tape.filter(row=>row[0]<=seat.room.steps-6);
  console.log(`\nReplay ${digest(tape.slice(0,same.length))===digest(same)?'matches':'DIFFERS FROM'} the tape. Digest ${digest(tape)}.`);
  process.exit(0);
}

const tape=[],checks=allChecks(),numbers=sessionNumbers(),battles=battleCount(),offers=checks.find(check=>check.id==='offer-holds');
let seat;
seat=await openSeat({seed:job.seed,loadout:job.loadout,board:job.chapter?starts.boardChapter(job.chapter):undefined,tape(act,argument){
  tape.push([seat?.room.steps??0,act,argument]);
  if(act==='click'&&seat)offers.pressed(argument[1],seat.time);
}});
const player=createPlayer(job.player,randomFrom(job.seed*31+7)),opened=wall();
if(job.chapter)starts.openChapter(job.chapter,seat.truth);
let stopped;
try{await playSession({seat,player,checks:[...checks,numbers,battles],seconds:job.seconds});}catch(error){stopped=String(error.stack??error).split('\n').slice(0,5).join(' ');}
const result={label:job.label,seed:job.seed,player:job.player,loadout:job.loadout,chapter:job.chapter,seconds:Math.round(seat.time),wall:Math.round(wall()-began),pace:Math.round(seat.time/(wall()-opened)*10)/10,
  digest:digest(tape),stopped,checks:checks.map(({id,title,chances,findings,numbers})=>({id,title,chances,findings,numbers})),numbers:numbers.result(),battles:[...battles.rows.values()],offeredBattles:[...battles.offered],strays:player.strays,log:player.log,tape};
if(job.out)writeFileSync(job.out,JSON.stringify(result));
console.log(`${job.player}${job.chapter?' chapter '+job.chapter:''} seed ${job.seed}: ${result.seconds} s of play in ${result.wall} s (${result.pace}x), ${checks.reduce((sum,check)=>sum+check.findings.length,0)} findings, digest ${result.digest}${stopped?', STOPPED: '+stopped:''}`);
process.exit(0);
