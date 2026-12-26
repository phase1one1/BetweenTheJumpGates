// The flights of finished rows against two sets of the people's fitting fights: node tools/playtest/parity/score.mjs <row> … [--seeds 3]
// Flying: against every fight without a sound reason against it. Difficulty: only against those without a doubt either (fights.mjs), and of the
// fitting part they are too few to judge by: shown to find faults, never as a verdict. Only the flights of the same fights count.
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {DIFFICULTY,FLYING,sample} from './fights.mjs';
import {distance} from './distance.mjs';

const args=process.argv.slice(2),at=args.indexOf('--seeds'),seeds=at<0?3:+args.splice(at,2)[1],base='.tmp/playtest/parity';
for(const name of args){
  const flown=readdirSync(base).map(version=>`${base}/${version}/${name}-fit-${seeds}`).filter(existsSync).flatMap(dir=>readdirSync(dir).flatMap(file=>JSON.parse(readFileSync(`${dir}/${file}`,'utf8'))));
  for(const [set,strict,measures] of [['flying',false,FLYING],['difficulty, not enough data to judge',true,DIFFICULTY]]){
    const ids=new Set(flown.map(row=>row.fight)),people=sample('fit',{strict}).filter(row=>ids.has(row.id)),here=new Set(people.map(row=>row.id)),own=flown.filter(row=>here.has(row.fight)),lines=own.filter(row=>row.line&&!row.short).map(row=>row.line);
    const {total,floor,rows}=distance(people,lines,measures),show=row=>`${row.measure} ${row.people.join('/')} | ${row.pilot.join('/')} (${row.distance}, floor ${row.floor})`;
    console.log(`${name}, ${set}: distance ${total}, floor ${floor}; ${people.length} fights, ${lines.length} of ${own.length} flights counted, ${own.filter(row=>row.line?.died).length} of ${own.length} lost\n  ${rows.map(show).join('\n  ')}`);
  }
}
