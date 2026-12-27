// A copy of the game with one fault in one mission. The copy shares its files with the clean one through hard links, so it takes no time and no
// room; the one file that differs is written anew.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const INDEX='content/missions/index.mjs',MADE='export const missionDefinitions = ',body=plant=>String(plant).replace(/^(async\s+)?(function\s*)?\w*\s*(?=\()/,'function plant');
/** The names of a case's flights change with its fault. */
export const hashOf=plant=>createHash('sha1').update(String(plant)).digest('hex').slice(0,6);
/** The list of missions, with the fault worked into one of them. Breaks off when the change changes nothing: the mission is no longer what it was made for. */
export function planted(source,{id,mission,plant}){
  if(source.split(MADE).length!==2)throw Error('The list of missions is no longer made the way the exam knows it: '+INDEX);
  return source.replace(MADE,'const soundMissions = ')+`
${body(plant)}
export const missionDefinitions = soundMissions.map(row=>{
  if(row.id!==${JSON.stringify(mission)})return row;
  const mission=structuredClone(row),was=JSON.stringify(mission);plant(mission);
  if(JSON.stringify(mission)===was)throw Error(${JSON.stringify(`The fault “${id}” changes nothing in ${mission}`)});
  return mission;
});
if(!soundMissions.some(row=>row.id===${JSON.stringify(mission)}))throw Error(${JSON.stringify(`The fault “${id}” is for ${mission}, and there is no such mission`)});
`;
}
export function plantedCopy(clean,at,row){
  if(existsSync(at))return at;
  execFileSync('cp',['-al',clean,at]);
  const file=join(at,INDEX),text=planted(readFileSync(file,'utf8'),row);
  rmSync(file);writeFileSync(file,text); // removed first: written over, it would change the clean copy too
  return at;
}
