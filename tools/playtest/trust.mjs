// What a flight of the test pilot says about people, for each kind of fight. Written down before the first look at the held-out fights.
// node tools/playtest/trust.mjs prints the table. Every output that speaks of deaths or difficulty carries `trustNote()`.
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const TABLE=new URL('parity/table.json',import.meta.url);
export const KINDS=['dogfight','escort','disable','capital','hiding','flight only'];
/** Fewer held-out fights than this and nothing can be said. How somebody flies is his own doing and is judged on every fight that counts; how hard a
 *  fight was depends on who else was there, and is judged only on fights surely flown alone. FAR: a single measure this many times its own floor is far outside. */
export const ENOUGH=20,FAR=1.5,SEEDS=3;
/** The verdict on the flying of one row of the table. All must hold; the reasons name those that do not. */
export function judge(row){
  if(!row)return {verdict:'not measured yet',why:['no held-out look has been taken']};
  const why=[];
  if(row.fights<ENOUGH)return {verdict:'not enough data',why:[`${row.fights} fights, ${ENOUGH} are needed`]};
  if(row.seeds<SEEDS)why.push(`${row.seeds} seeds, ${SEEDS} are needed`);
  if(!(row.distance<=row.floor))why.push(`distance ${row.distance}, people from themselves at most ${row.floor}`);
  for(const one of row.measures)if(one.distance>one.floor*FAR)why.push(`${one.measure}: ${one.distance}, floor ${one.floor}`);
  return {verdict:why.length?'does not fly like people':'flies like people',why};
}
/** The verdict on how hard a fight is for the pilot. Without enough fights surely flown alone: no pass and no fail. */
export function judgeDifficulty(row){
  const hard=row?.difficulty;if(!hard||!(hard.fights>=ENOUGH)||!Number.isFinite(hard.total))return {verdict:'not enough data',why:[`${hard?.fights??0} held-out fights surely flown alone, ${ENOUGH} are needed`]};
  const why=[];if(!(hard.total<=hard.floor))why.push(`distance ${hard.total}, floor ${hard.floor}`);
  for(const one of hard.rows)if(one.distance>one.floor*FAR)why.push(`${one.measure}: ${one.distance}, floor ${one.floor}`);
  if(!(hard.lost?.pilot<=hard.lost?.people))why.push(`loses the ship in ${Math.round(100*hard.lost?.pilot)} of 100 fights, people in ${Math.round(100*hard.lost?.people)}`);
  if(judge(row).verdict!=='flies like people')why.push('it does not fly like people');
  return {verdict:why.length?'does not match people':'matches people',why};
}
/** `counts`: held-out fights by kind, that can be flown again. Only dogfights are flown again so far. */
export function trust(table,counts={}){
  const held=table?.rows.findLast(row=>row.part==='held');
  return KINDS.map(kind=>{
    if(kind==='dogfight')return {kind,held:held?.fights??counts[kind]??0,distance:held?.distance??null,floor:held?.floor??null,...judge(held),difficulty:judgeDifficulty(held)};
    return {kind,held:counts[kind]??0,distance:null,floor:null,verdict:'too few logged fights to say',why:[],difficulty:{verdict:'not enough data',why:[]}};
  });
}
const table=()=>existsSync(TABLE)?JSON.parse(readFileSync(TABLE,'utf8')):null;
/** One line for reports. No word on difficulty for a kind that is not known to match. */
export function trustNote(){
  const row=trust(table())[0];
  const flies=row.verdict==='flies like people'?`In dogfights the pilot flies like people (distance ${row.distance}, floor ${row.floor}).`:`The pilot is not known to fly like people in any kind of fight (dogfights: ${row.verdict}).`;
  return flies+(row.difficulty.verdict==='matches people'?' Dogfights are also as hard for it as for people. Deaths and times in every other kind of fight say nothing about how hard it is.'
    :` How hard a fight is for people is not known from it (dogfights: ${row.difficulty.verdict}). Its deaths and times say nothing about how hard a mission is.`);
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const {loggedFights}=await import('./parity/fights.mjs'),counts={};for(const row of loggedFights())if(row.part==='held'&&!row.why)counts[row.kind]=(counts[row.kind]??0)+1;
  console.log('| Kind | Held-out fights | Distance | Floor | Flying | Difficulty |\n|---|---|---|---|---|---|');
  for(const row of trust(table(),counts))console.log(`| ${row.kind} | ${row.held} | ${row.distance??'-'} | ${row.floor??'-'} | ${row.verdict}${row.why.length?': '+row.why.join('; '):''} | ${row.difficulty.verdict}${row.difficulty.why.length?': '+row.difficulty.why.join('; '):''} |`);
}
