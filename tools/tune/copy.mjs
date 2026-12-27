// The game that a search flies: one throwaway copy in the Linux temp folder, whose mission list applies the changes of a trial as it is loaded.
// Nothing in the game's own code knows of it, and content/ of the live tree stays as it is.
//   const copy=await makeCopy(root)     {folder, key, load(), remove()}     a flight in it takes its changes from the file that B5_TUNE_PATCH names
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {copyOf} from '../playtest/revisions.mjs';

const GAME='index.game.mjs';
/** The list of missions in the copy: the game's own, with the numbers of the trial. A patch that doesn't fit stops the flight. */
const INDEX=`import {readFileSync} from 'node:fs';
import * as game from './${GAME}';
const trial=process.env.B5_TUNE_PATCH?JSON.parse(readFileSync(process.env.B5_TUNE_PATCH,'utf8')):null;
const change=definition=>{
  if(definition.id!==trial?.mission)return definition;const copy=structuredClone(definition);
  for(const {path,value} of trial.changes){const parent=path.slice(0,-1).reduce((row,key)=>row?.[key],copy),key=path.at(-1);if(!Number.isFinite(parent?.[key])||!Number.isFinite(value))throw Error('the trial changes no number at '+path.join('.'));parent[key]=value;}
  return copy;
};
export const legacyMissionDefinitions=game.legacyMissionDefinitions.map(change);
export const missionDefinitions=game.missionDefinitions.map(change);
`;
const hashed=folder=>{
  const hash=createHash('sha1'),walk=path=>{for(const row of readdirSync(join(folder,path),{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){
    if(row.name==='node_modules'||row.name==='dist'||/\.test\.mjs$/.test(row.name))continue;const next=path+'/'+row.name;if(row.isDirectory())walk(next);else if(/\.(mjs|js|json|html)$/.test(row.name))hash.update(next+'\0').update(readFileSync(join(folder,next))).update('\0');}};
  for(const part of ['content','packages','apps'])walk(part);return hash.digest('hex').slice(0,10);
};
const NAME=/^b5-tune-(\d+)-/,alive=pid=>{try{process.kill(pid,0);return true;}catch(error){return error.code==='EPERM';}};
/** Clears the copies of searches that were killed. The name of a copy says whose it is. */
function clearLeftovers(){for(const name of readdirSync(tmpdir())){const pid=NAME.exec(name)?.[1];if(pid&&!alive(+pid))rmSync(join(tmpdir(),name),{recursive:true,force:true});}}
export function makeCopy(root){
  clearLeftovers();const scratch=mkdtempSync(join(tmpdir(),`b5-tune-${process.pid}-`)),remove=()=>rmSync(scratch,{recursive:true,force:true}); // links go as links
  try{
    const folder=copyOf(root,scratch),key=hashed(folder),missions=join(folder,'content/missions'),patches=join(scratch,'patches');mkdirSync(patches);
    // The harness's watchers read the limits of the review.
    if(!existsSync(join(folder,'tools/review')))cpSync(join(root,'tools/review'),join(folder,'tools/review'),{recursive:true});
    renameSync(join(missions,'index.mjs'),join(missions,GAME));writeFileSync(join(missions,'index.mjs'),INDEX);let count=0;
    return {folder,scratch,key,remove,
      /** The missions as they are in the copy, without any change. */
      load:async()=>(await import(pathToFileURL(join(missions,GAME)))).missionDefinitions,
      patch(mission,changes){const file=join(patches,`${++count}.json`);writeFileSync(file,JSON.stringify({mission,changes}));return file;},
      /** All missions as text, read afresh from the files of the copy as they are now. */
      dump:()=>execFileSync(process.execPath,['--input-type=module','-e',"const {missionDefinitions:rows}=await import('./content/missions/"+GAME+"');process.stdout.write(JSON.stringify(rows))"],{cwd:folder,encoding:'utf8',maxBuffer:1<<28,stdio:['ignore','pipe','ignore']})};
  }catch(error){remove();throw error;}
}
