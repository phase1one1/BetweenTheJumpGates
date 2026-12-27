// The only door through which the search writes. What is not allowed here can't be written by it, whatever the rest of it does.
//   put(live, path, text), add(live, path, text)   results: only in .tmp/mission-tune/ of the live tree
//   putCopy(copy, path, text)                     a file of the throwaway copy in the temp folder
//   putNumbers(live, [{path, text}])               mission files, each text one number away from the one before it. All of them or none
// Not to be written, ever: the limits, waivers and ledger of the review, its exam, AGENTS.md, and any word the player is shown.
import {appendFileSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,relative,resolve,sep} from 'node:path';

const inside=(folder,path)=>{const way=relative(folder,path);return way&&!way.startsWith('..')&&resolve(folder,way)===resolve(path)?way.split(sep).join('/'):null;};
const refuse=(path,why)=>{throw Error(`The tuning loop may not write ${path}: ${why}.`);};
export const homeOf=live=>join(live,'.tmp/mission-tune');
function result(live,path){
  if(!inside(homeOf(live),path))refuse(path,'its results go to .tmp/mission-tune/');
  mkdirSync(dirname(path),{recursive:true});
  // Not through a link that leads out of it either.
  if(!inside(realpathSync(live),join(realpathSync(dirname(path)),'x'))?.startsWith('.tmp/mission-tune/'))refuse(path,'a link leads out of the folder');
  return path;
}
export const put=(live,path,text)=>writeFileSync(result(live,path),text);
export const add=(live,path,text)=>appendFileSync(result(live,path),text);

export function putCopy(copy,path,text){
  if(!inside(tmpdir(),copy.scratch)?.startsWith('b5-tune-')||!inside(copy.scratch,path))refuse(path,'it is not in the copy');writeFileSync(path,text);
}

/** Is one number all that differs? Returns it as {at, was, is}, or null. */
export function oneNumber(before,after){
  if(before===after)return null;let from=0;while(before[from]===after[from])from++;let end=0;while(end<Math.min(before.length,after.length)-from&&before.at(-1-end)===after.at(-1-end))end++;
  const digit=/[\d.]/;while(from>0&&digit.test(before[from-1]))from--;while(end>0&&digit.test(before[before.length-end]))end--;
  if(before[from-1]==='-'&&!/[\w$)\]]\s*$/.test(before.slice(0,from-1)))from--; // a sign, and not “less”
  const was=before.slice(from,before.length-end),is=after.slice(from,after.length-end),number=/^-?\d+(\.\d+)?$/;
  return number.test(was)&&number.test(is)&&!/[\w$]/.test(before[from-1]??'')&&!/[\w$]/.test(before[before.length-end]??'')?{at:from,was:+was,is:+is}:null;
}
export function putNumbers(live,rows){
  const now=new Map(),changes=rows.map(({path,text})=>{
    if(!/^content\/missions\/[a-z0-9-]+\.mjs$/.test(inside(live,path)??''))refuse(path,'of the game it may only change mission files');
    const change=oneNumber(now.get(path)??readFileSync(path,'utf8'),text);if(!change)refuse(path,'more than one number would change');
    now.set(path,text);return change;});
  for(const [path,text] of now)writeFileSync(path,text);return changes;
}
