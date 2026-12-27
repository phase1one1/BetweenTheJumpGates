// Writes a change that was kept into the mission's file, when it is certain which number in the source it is. That is not guessed from the text:
// each number with this value is changed in the copy, and the missions are loaded again. Only the one that changes exactly what is wanted, in
// this mission and in no other, is the one.
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {putCopy,putNumbers} from './guard.mjs';
import {patched} from './settings.mjs';

const MOST=150; // numbers to try, about a third of a second each
const written=value=>new RegExp(`(?<![\\w.$])${String(value).replace('.','\\.')}(?![\\w.])`,'g');
/** Where a number stands in the source: {file, line, at, text}, or {why}. `missions`: all of them, as loaded from the files as they are.
 * `less`: how much smaller the number in the source is (the co-op policy adds 1 to a mission's version). */
export function findLiteral({copy,missions,mission,change,less=0}){
  const folder=join(copy.folder,'content/missions'),was=change.path.reduce((row,key)=>row[key],missions.find(row=>row.id===mission)),same=JSON.stringify(missions);
  const wanted=JSON.stringify(missions.map(row=>row.id===mission?patched(row,[change]):row));if(wanted===same)return {why:'nothing would change'};
  // The files that name the mission first. The id must stand there as an id, not only as somebody's prerequisite.
  const files=readdirSync(folder).filter(name=>name.endsWith('.mjs')&&!name.startsWith('index.')).map(name=>({name,text:readFileSync(join(folder,name),'utf8')})),names=row=>new RegExp(`id:\\s*['"]${mission}['"]`).test(row.text);
  const key=change.path.at(-1),places=files.filter(names).concat(files.filter(row=>!names(row))).flatMap(row=>[...row.text.matchAll(written(was-less))].map(found=>({...row,at:found.index,home:names(row),keyed:new RegExp(`${key}\\s*:\\s*$`).test(row.text.slice(Math.max(0,found.index-40),found.index))})))
    .sort((a,b)=>b.home-a.home||b.keyed-a.keyed);
  const found=[];
  for(const place of places.slice(0,MOST)){
    const after=place.text.slice(0,place.at)+(change.value-less)+place.text.slice(place.at+String(was-less).length),path=join(folder,place.name);
    putCopy(copy,path,after);
    try{if(copy.dump()===wanted)found.push({file:'content/missions/'+place.name,line:place.text.slice(0,place.at).split('\n').length,at:place.at,text:after,was:was-less,is:change.value-less});}catch{/* a file that no longer loads is not the one */}finally{putCopy(copy,path,place.text);}
  }
  if(found.length===1&&places.length<=MOST)return found[0];
  return {why:found.length>1?`${found.length} numbers in the source would each do it`:places.length>MOST?`${places.length} numbers in the source have this value, too many to try`:`no single ${was} in content/missions makes this change alone: a helper or a sum makes it`};
}
/** Applies the changes of a search, all or none, and raises the mission's version by one. Returns {done:[…]} or {why}. */
export function applyChanges({copy,live,missions,mission,changes}){
  const version=missions.find(row=>row.id===mission).version,wanted=[...changes,{path:['version'],value:version+1}],done=[],put=[];let now=missions;
  for(const change of wanted){
    let found=findLiteral({copy,missions:now,mission,change});if(found.why&&change.path[0]==='version')found=findLiteral({copy,missions:now,mission,change,less:1});if(found.why){for(const row of put)putCopy(copy,row.path,row.text);return {why:`${change.path.join('.')}: ${found.why}`,change};}
    const path=join(copy.folder,found.file);put.unshift({path,text:readFileSync(path,'utf8')});putCopy(copy,path,found.text);done.push(found);now=now.map(row=>row.id===mission?patched(row,[change]):row);
  }
  // The live file must still be the one that was flown.
  const first=new Map();for(const row of put)first.set(row.path,row.text);
  for(const found of done){const text=first.get(join(copy.folder,found.file));if(readFileSync(join(live,found.file),'utf8')!==text)return {why:`${found.file} was edited since the search began`};}
  putNumbers(live,done.map(({file,text})=>({path:join(live,file),text})));
  return {done:done.map(({file,line,was,is})=>({file,line,was,is}))};
}
