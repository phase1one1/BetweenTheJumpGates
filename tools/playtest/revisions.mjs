// A throwaway copy of the game in the Linux temp folder with this harness laid over it, so that one harness can judge two versions.
// `source` is a revision, or the folder of another worktree as it stands. Nothing in the repository or in that worktree changes.
import {execFileSync} from 'node:child_process';
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {fitHarness} from '../calibrate/older.mjs';
import {clearOld,ownCopy} from '../review/frozen.mjs';
import {STAMP,harnessHash} from './version.mjs';

export const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const parts=['apps','packages','content','tools/reports','package.json'];
/** What this harness needs from a game older than itself. `at`: a throwaway copy of that game. */
export function fitGame(at){
  // A branch cut before the harness was merged has the same server room without the word that lets the harness open it.
  const server=join(at,'apps/server/main.mjs');writeFileSync(server,readFileSync(server,'utf8').replace(/^function createFlightRoom/m,'export function createFlightRoom'));
  // The ships the harness flies with are named in a file an older game may not have.
  if(!existsSync(join(at,'packages/sim/benchmark-loadouts.mjs')))cpSync(join(root,'packages/sim/benchmark-loadouts.mjs'),join(at,'packages/sim/benchmark-loadouts.mjs'));
  // The walker is part of the harness; an older game does not have it.
  cpSync(join(root,'packages/sim/mission-walk.mjs'),join(at,'packages/sim/mission-walk.mjs'));
  return at;
}
let cleared=!!process.env.NODE_TEST_CONTEXT; // once in a run, and no test clears what others left
export function copyOf(source,scratch){
  if(!cleared){cleared=true;clearOld();}
  const folder=source.includes('/')?resolve(source):null,at=join(scratch,folder?basename(folder):source);
  if(folder)rmSync(at,{recursive:true,force:true}); // a working folder may have changed since the last time
  if(!existsSync(at)){
    mkdirSync(at,{recursive:true});
    if(folder)execFileSync('sh',['-c',`tar c --exclude=node_modules --exclude=dist --exclude=apps/client/public ${parts.join(' ')} | tar x -C "$0"`,at],{cwd:folder});
    // The worktree's own .git names a Windows path, so git runs in the main checkout, which has every commit.
    else execFileSync('sh',['-c',`git -c safe.directory='*' archive "$1" ${parts.join(' ')} ':!apps/client/public' | tar x -C "$0"`,at,source],{cwd:root.replace(/\/\.claude\/worktrees\/.*$/,'')});
    for(const name of ['.','apps/client','apps/server',...readdirSync(join(root,'packages')).map(name=>'packages/'+name)]){
      const modules=join(root,name,'node_modules');
      if(existsSync(modules)&&existsSync(join(at,name))&&!existsSync(join(at,name,'node_modules')))symlinkSync(realpathSync(modules),join(at,name,'node_modules'));
    }
  }
  rmSync(join(at,'tools/playtest'),{recursive:true,force:true});cpSync(join(root,'tools/playtest'),join(at,'tools/playtest'),{recursive:true});
  // Its watchers and the verdict of a flight read the review.
  rmSync(join(at,'tools/review'),{recursive:true,force:true});cpSync(join(root,'tools/review'),join(at,'tools/review'),{recursive:true});
  fitGame(at);
  // Names and files that came into the game after this revision: stood in for where it matters, or they say so when they are called.
  fitHarness(at,root);
  writeFileSync(join(at,'tools/playtest',STAMP),harnessHash()+'\n');ownCopy(at);
  return at;
}
