// The owner's own flights, from the play log of the main checkout. Read only. Rows of another version of a mission are counted, never used.
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {live} from './places.mjs';

/** The checkout the owner plays in: this one, or the one this worktree belongs to. */
export function mainCheckout(folder=live){
  const file=join(folder,'.git');
  try{const text=readFileSync(file,'utf8'),found=/^gitdir: (.*?)[\\/]\.git[\\/]worktrees[\\/]/m.exec(text)?.[1];
    if(found)return process.platform==='win32'?found:found.replace(/^([A-Za-z]):/,(_,drive)=>'/mnt/'+drive.toLowerCase());}catch{} // a folder, not a file: this is the main checkout
  return folder;
}
let rows=null;
function read(){
  if(rows)return rows;rows=[];const folder=join(mainCheckout(),'logs/playtest');if(!existsSync(folder))return rows;
  for(const name of readdirSync(folder).filter(name=>/^captain-.*\.jsonl$/.test(name)))for(const line of readFileSync(join(folder,name),'utf8').split('\n')){
    try{const row=JSON.parse(line);if(!row.kind&&row.missionId&&row.nodes)rows.push(row);}catch{} // the last line may be half written
  }
  return rows;
}
/** {rows: flights of this version, others: how many of other versions}. The definition here already carries the co-op policy's version. */
export function ownerFlights(definition,all=read()){
  const mine=all.filter(row=>row.missionId===definition.id),same=mine.filter(row=>row.version===definition.version);
  return {rows:same,others:mine.length-same.length};
}
