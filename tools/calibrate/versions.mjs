// The game a flight was flown in: the commit on the first-parent history before it whose mission has the version in the log. Runs under Linux Node.
// Versions only ever go up, so the commits are searched by halves. Only `content` and `packages` of a commit are unpacked, into the Linux temp folder.
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {root} from '../playtest/revisions.mjs';

const main=root.replace(/\/\.claude\/worktrees\/.*$/,''),scratch='/tmp/b5-calibrate/defs';
const git=(...words)=>execFileSync('git',['-c','safe.directory=*',...words],{cwd:main,encoding:'utf8',maxBuffer:1e8});
/** [{hash,at}] oldest first: the commits of the main line that touched the missions, and the time from which each held. */
export const history=(tip='main')=>git('log','--first-parent','-m','--format=%h %ct',tip,'--','content/missions').split('\n').filter(Boolean).map(line=>line.split(' ')).map(([hash,at])=>({hash,at:+at})).reverse();
export const lastBefore=(time,tip='main')=>git('log','--first-parent','-1','--format=%h',`--before=${Math.floor(Date.parse(time)/1000)}`,tip).trim();
/** Seconds between a commit and a time. */
export const ageOf=(hash,time)=>Math.round(Date.parse(time)/1000-Number(git('show','-s','--format=%ct',hash)));

const known=new Map();
export async function definitionsAt(hash){
  if(known.has(hash))return known.get(hash);
  const at=join(scratch,hash);
  if(!existsSync(join(at,'content'))){mkdirSync(at,{recursive:true});execFileSync('sh',['-c',`git -c safe.directory='*' archive "$1" content packages package.json | tar x -C "$0"`,at,hash],{cwd:main});}
  let rows=null;try{rows=new Map((await import(at+'/content/missions/index.mjs')).missionDefinitions.map(row=>[row.id,row]));}catch{}
  known.set(hash,rows);return rows;
}
/** Finds the commit for a mission and version flown at `time`. {hash,definition,note} or {why}. `commits`: history(). `versionAt(hash)`: for tests. */
export async function findRevision({mission,version,time},commits,versionAt=async hash=>(await definitionsAt(hash))?.get(mission)?.version??null){
  const when=Date.parse(time)/1000,before=commits.filter(row=>row.at<=when);
  // The first commit from which the version is at least the one wanted.
  const first=async list=>{let low=0,high=list.length;while(low<high){const mid=low+high>>1,value=await versionAt(list[mid].hash);if(value!==null&&value>=version)high=mid;else low=mid+1;}return low;};
  const i=await first(commits);
  if(i===commits.length||await versionAt(commits[i].hash)!==version)return {why:'no commit has this version: it was flown before it was committed'};
  let last=i;while(commits[last+1]&&commits[last+1].at<=when&&await versionAt(commits[last+1].hash)===version)last++;
  return {hash:commits[last].hash,note:i<before.length?null:'committed only after the flight'};
}
