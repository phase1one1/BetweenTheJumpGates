// How far the test pilot is from the people in the playtest log, in dogfights: node tools/playtest/parity/parity.mjs <name> [--able a,b|none] [--held] [--minutes 8] [--seeds 1,2,3] [--enemy hull] [--ghost] [--player fighter]
// Flies the logged fights again (stage.mjs), one ship after another, and stops at the time given; the same command goes on. When all are flown
// it prints how far the flying is from people's and adds a row to table.json. How hard a fight was is compared only once ENOUGH fights surely flown
// alone are there. --held uses the fights the pilot was never fitted to, and counts each look at them.
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {harnessHash} from '../version.mjs';
import {DIFFICULTY,FLYING,losses,sample} from './fights.mjs';
import {ENOUGH} from '../trust.mjs';
import {distance} from './distance.mjs';

const args=process.argv.slice(2),flag=(name,other)=>{const at=args.indexOf('--'+name);return at<0?other:args[at+1];};
const name=args[0],part=args.includes('--held')?'held':'fit',player=flag('player','fighter'),able=flag('able'),until=Date.now()+60_000*flag('minutes',8);
const SEEDS=flag('seeds','1,2,3').split(',').map(Number);
const version=harnessHash()+createHash('sha1').update(['stage.mjs','ship.mjs','fights.mjs','split.json'].map(name=>readFileSync(new URL(name,import.meta.url),'utf8')).join('')).digest('hex').slice(0,4),dir=`.tmp/playtest/parity/${version}/${name}-${part}-${SEEDS.length}`,rows=sample(part).filter(row=>!flag('enemy')||row.enemies.some(enemy=>enemy.hull===flag('enemy')));mkdirSync(dir,{recursive:true});
const ships=Object.entries(Object.groupBy(rows,row=>row.ship)).flatMap(([ship,fights])=>Array.from({length:Math.ceil(fights.length/6)},(_,i)=>[ship,fights.slice(i*6,i*6+6)]));
let left=0,failed=0;
for(const [i,[ship,fights]] of ships.entries()){
  const out=`${dir}/${i}.json`;if(existsSync(out))continue;
  if(Date.now()>until){left++;continue;}
  const run=spawnSync(process.execPath,[fileURLToPath(new URL('stage.mjs',import.meta.url)),JSON.stringify({ship,fights,...(args.includes('--ghost')&&{ghost:true}),seeds:SEEDS,player,out,...(able&&{able:able==='none'?[]:able.split(',')})})],{encoding:'utf8',maxBuffer:1e8});
  if(run.status)failed++,console.log(`${ship.slice(0,40)} failed: ${run.stderr.split('\n').filter(line=>/Error|at /.test(line)).slice(0,4).join(' ')}`);else console.log(run.stdout.trim());
}
if(left){console.log(`${ships.length-left} of ${ships.length} groups flown; the same command goes on.`);process.exit(0);}
if(failed){console.log(failed+' groups failed: no row.');process.exit(1);}
// A check of the staging: only the flights, no row.
if(args.includes('--ghost')||flag('enemy')){console.log('flown: '+dir);process.exit(0);}
const flown=ships.flatMap((_,i)=>existsSync(`${dir}/${i}.json`)?JSON.parse(readFileSync(`${dir}/${i}.json`,'utf8')):[]),lines=flown.filter(row=>row.line&&!row.short).map(row=>row.line);
const quick=flown.filter(row=>row.short&&row.line.died).length,share=({fights,lost})=>Math.round(1000*lost/fights)/1000,lost={people:share(losses(part)),pilot:share({fights:lines.length+quick,lost:lines.filter(row=>row.died).length+quick})};
const result=distance(rows,lines,FLYING),alone=sample(part,{strict:true}),ids=new Set(alone.map(row=>row.id));
const hard=alone.length<ENOUGH?{fights:alone.length,verdict:'not enough data'}:{fights:alone.length,...distance(alone,flown.filter(row=>row.line&&!row.short&&ids.has(row.fight)).map(row=>row.line),DIFFICULTY)};
const file='tools/playtest/parity/table.json',table=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{about:'Distance between the test pilot and the people in the log, in dogfights. 0 is the same; `floor` is what two draws from the people themselves reach in 95 of 100 cases.',split:'split.json',heldLooks:0,rows:[]};
if(part==='held')table.heldLooks++;
table.rows.push({name,part,version,player,able:able??'all',seeds:SEEDS.length,fights:rows.length,flown:flown.length,counted:lines.length,noShot:flown.filter(row=>!row.line).length,tooShort:flown.filter(row=>row.short).length,
  distance:result.total,floor:result.floor,measures:result.rows,difficulty:{...hard,...(hard.total!==undefined&&{lost})}});
writeFileSync(file,JSON.stringify(table,null,1).replace(/\n {4,}/g,' ')+'\n');
console.log(`${name}, ${part}: flying ${result.total}, floor ${result.floor}; ${lines.length} of ${flown.length} flights counted against ${rows.length} fights. Difficulty: ${hard.verdict??`distance ${hard.total}, floor ${hard.floor}`} (${hard.fights} fights surely flown alone).`);
// Ships differ, and the two parts of the log hold different ones: the same comparison for each hull with enough fights.
const hullOf=new Map(rows.map(row=>[row.id,row.hull])),hulls={};
for(const hull of new Set(rows.map(row=>row.hull))){const people=rows.filter(row=>row.hull===hull),own=flown.filter(row=>row.line&&!row.short&&hullOf.get(row.fight)===hull).map(row=>row.line);if(people.length>=10&&own.length>=10){const {total,floor}=distance(people,own,FLYING);hulls[hull]={fights:people.length,distance:total,floor};console.log(`  ${hull}: distance ${total}, floor ${floor}, ${people.length} fights`);}}
Object.assign(table.rows.at(-1),{hulls});writeFileSync(file,JSON.stringify(table,null,1).replace(/\n {4,}/g,' ')+'\n');
for(const row of result.rows)console.log(`  ${row.measure}: people ${row.people.join(' / ')}, pilot ${row.pilot.join(' / ')}, distance ${row.distance} (floor ${row.floor})`);
