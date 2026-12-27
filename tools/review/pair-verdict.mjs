// What the readers of a pair decided: node tools/review/pair-verdict.mjs <pair folder>     (also `verdictOf(folder)`)
// Reads key.json and answers/one*.txt and answers/two*.txt: the readers' answers as they came, named after the folder each reader had. Writes verdict.json.
// The rules, fixed before the first answer was read:
//  1. An answer counts when its last line with {"prefer": …} says "A", "B" or "none", and "sure" from 1 to 5. Otherwise it says nothing.
//  2. At least two answers, and at least one from each folder. Otherwise: not known.
//  3. Every answer must count and be sure to SURE or more. Otherwise: not known. A doubtful answer is not left out in favour of a sure one.
//  4. All prefer the new version: new. All prefer the old one: old. All say "none": no difference. Anything else: the readers disagree.
//  5. Only "new" is a reason to keep a change. A disagreement is settled by a fresh pair of readers, not by asking the same ones again.
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const SURE=3;
/** The reader's own verdict, from the last line of the answer that holds one. {prefer:'A'|'B'|'none', sure} or null. */
export function answerIn(text){
  for(const [row] of [...String(text).matchAll(/\{[^{}]*"prefer"[^{}]*\}/g)].reverse()){
    let said;try{said=JSON.parse(row);}catch{return null;}
    return ['A','B','none'].includes(said.prefer)&&Number.isInteger(said.sure)&&said.sure>=1&&said.sure<=5?{prefer:said.prefer,sure:said.sure}:null;
  }
  return null;
}
/** `answers`: [{reader:'one'|'two', name, text}], `key`: key.json. {verdict:'new'|'old'|'no difference'|'readers disagree'|'not known', why, readers} */
export function judge(answers,key){
  const readers=answers.map(({reader,name,text})=>{const said=answerIn(text);return {reader,name,...said,meant:!said?null:said.prefer==='none'?'none':key[reader][said.prefer]};}),result=(verdict,why)=>({verdict,why,readers});
  if(readers.length<2||!['one','two'].every(folder=>readers.some(row=>row.reader===folder)))return result('not known','There must be an answer from each of the two folders.');
  const silent=readers.filter(row=>!row.meant);if(silent.length)return result('not known',`No verdict could be read in ${silent.map(row=>row.name).join(', ')}.`);
  const unsure=readers.filter(row=>row.sure<SURE);if(unsure.length)return result('not known',`${unsure.map(row=>`${row.name} is sure to only ${row.sure} of 5`).join(', ')}; ${SURE} is needed.`);
  const meant=new Set(readers.map(row=>row.meant));
  if(meant.size===1){const [one]=meant;return one==='none'?result('no difference','No reader would rather play one of them.'):result(one,`Every reader would rather play the ${one} version.`);}
  const letters=new Set(readers.map(row=>row.prefer));
  return result('readers disagree',letters.size===1?`All chose the one called ${[...letters][0]}, which was not the same version for all: they may have chosen the place and not the game.`:'They would not rather play the same one.');
}
export function verdictOf(folder){
  const key=JSON.parse(readFileSync(join(folder,'key.json'),'utf8')),at=join(folder,'answers'),names=existsSync(at)?readdirSync(at).filter(name=>/^(one|two)\b.*\.(txt|md)$/.test(name)).sort():[];
  return judge(names.map(name=>({reader:name.slice(0,3),name,text:readFileSync(join(at,name),'utf8')})),key);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const folder=resolve(process.argv[2]??'');if(!existsSync(join(folder,'key.json'))){console.error('usage: node tools/review/pair-verdict.mjs <pair folder>   (the one with key.json in it)');process.exit(2);}
  const found=verdictOf(folder);writeFileSync(join(folder,'verdict.json'),JSON.stringify(found,null,1));
  console.log([`${found.verdict==='new'||found.verdict==='old'?'Preferred: '+found.verdict:found.verdict[0].toUpperCase()+found.verdict.slice(1)}. ${found.why}`,...found.readers.map(row=>`  ${row.name}: ${row.prefer?`“${row.prefer}”, which is ${row.meant==='none'?'neither':'the '+row.meant+' version'}, sure to ${row.sure} of 5`:'no verdict'}`)].join('\n'));
}
