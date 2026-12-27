// The frozen source of a review run. A review and its film take up to forty minutes, and the game may be edited meanwhile. So every run works
// in its own copy of the source, as it stood at the start: tracked files with their uncommitted edits, and new files that git does not ignore.
//   const copy=await freeze(root)      {folder, label, files, megabytes, seconds}: run everything with `folder` as its working directory
//   removeCopy(copy.folder)            at the end, also after a failure
// With `revision`, the copy holds that commit instead of the tree as it stands (for comparing two versions: scripts/mission-pair.mjs).
// Copied and not served through import (scripts/test-snapshot.mjs), because much is read as a file: index.html and the client's JSON
// (tools/playtest/browser.mjs), the design cards, the list of harness files behind its hash, and everything Vite builds the client from,
// pictures and sounds included. Only what git ignores is linked: node_modules and the pinned Linux Node.
// Results go to the live tree: places.mjs reads which one that is from frozen.json in the copy.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,realpathSync,rmdirSync,statSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {copyFile,stat} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {hereIs,MARK} from './places.mjs';

const TOP=new Set(['apps','packages','content','tools','scripts','assets','docs']),AT_ONCE=32,ROUNDS=5;
// What no flight, build or page reads: drawings the game's own were made from, written plans and reviews (the sounds under evidence/ are built in), and the old saves of the tests.
const UNREAD=/^(assets\/source|docs\/(?!missions\/|canon\/|reviews\/evidence\/)|packages\/sim\/fixtures\/saves)/;
/** Does a review read this file? `path`: from the root, as git names it. Files at the root itself all count. */
export const wanted=path=>!path.includes('/')||TOP.has(path.split('/')[0])&&!UNREAD.test(path);
// The label says which version of the game was flown. The harness has a hash of its own (tools/playtest/version.mjs).
const GAME=/^(apps|packages|content)\//;

// A worktree made under Windows names its git folder the Windows way, which git under Linux cannot follow.
const gitFolder=root=>{try{const found=/^gitdir: (.*?)\s*$/m.exec(readFileSync(join(root,'.git'),'utf8'))?.[1];return found&&hereIs(found)!==found?['--git-dir='+hereIs(found),'--work-tree='+root]:[];}catch{return [];}};
const gitWith=(root,words,more)=>{const run=spawnSync('git',[...gitFolder(root),...words],{cwd:root,encoding:'utf8',maxBuffer:1<<28,...more});if(run.status)throw Error('git '+words[0]+' failed: '+run.stderr);return run.stdout;},git=(root,...words)=>gitWith(root,words);
const list=text=>text.split('\0').filter(Boolean);
const files=root=>[...new Set(list(git(root,'ls-files','-z','--cached','--others','--exclude-standard')))].filter(wanted);
const edited=root=>[...list(git(root,'diff','HEAD','--name-only','--no-renames','-z')),...list(git(root,'ls-files','-z','--others','--exclude-standard'))].filter(path=>GAME.test(path)&&wanted(path));

/** Copies the source of `root` into `folder`, and goes over it again until nothing was edited while it was being read: the copy is the tree at one moment. */
export async function copySource(root,folder){
  const have=new Map(),made=new Set(),dirty=new Set();let head='';
  for(let round=0;round<ROUNDS;round++){
    const names=files(root),here=new Set(names),now=git(root,'rev-parse','--short=8','HEAD').trim();let changed=now!==head;head=now;
    for(const path of edited(root))dirty.add(path);
    for(const path of have.keys())if(!here.has(path)){have.delete(path);unlinkSync(join(folder,path));changed=true;}
    let next=0;await Promise.all(Array.from({length:AT_ONCE},async()=>{
      while(next<names.length){
        const path=names[next++],to=join(folder,path);let row;try{row=await stat(join(root,path));}catch{row=null;} // deleted, and the deletion not committed
        const stamp=row?.isFile()?row.mtimeMs+'/'+row.size:null;if((have.get(path)?.stamp??null)===stamp)continue;
        changed=true;if(!stamp){have.delete(path);unlinkSync(to);continue;}
        const parent=dirname(to);if(!made.has(parent)){mkdirSync(parent,{recursive:true});made.add(parent);}
        try{await copyFile(join(root,path),to);have.set(path,{stamp,size:row.size});}catch(error){if(existsSync(join(root,path)))throw error;}
      }
    }));
    if(round&&!changed)return {head,dirty:[...dirty].sort(),files:have.size,bytes:[...have.values()].reduce((sum,row)=>sum+row.size,0)};
  }
  throw Error('The source is being changed all the time, so no copy of one moment could be made. Try again when the others are done.');
}
/** Writes the source of a commit into `folder`, through an index of its own: the checkout and its index are not touched. */
export function copyRevision(root,folder,revision){
  const index=join(folder,'.index'),env={...process.env,GIT_INDEX_FILE:index},head=git(root,'rev-parse','--verify','--short=8','--end-of-options',revision+'^{commit}').trim();
  try{
    gitWith(root,['read-tree',head],{env});const names=list(gitWith(root,['ls-files','-z'],{env})).filter(wanted);
    gitWith(root,['-c','core.longpaths=true','checkout-index','-z','--stdin','--prefix='+folder.replaceAll('\\','/')+'/'],{env,input:names.join('\0')+'\0'});
    return {head,dirty:[],files:names.length,bytes:names.reduce((sum,name)=>sum+(statSync(join(folder,name),{throwIfNoEntry:false})?.size??0),0)};
  }finally{for(const file of [index,index+'.lock'])if(existsSync(file))unlinkSync(file);}
}
/** The name of the version in `folder`: the commit, and a hash of the edits in it. Flights are kept under this name. */
export function labelOf(folder,head,dirty){
  if(!dirty.length)return head;
  const hash=createHash('sha256');for(const path of dirty){const file=join(folder,path);hash.update(path+'\0').update(existsSync(file)?readFileSync(file):'deleted').update('\0');}
  return head+'dirty'+hash.digest('hex').slice(0,8);
}
/** The same name for a tree as it stands, without a copy. */
export const versionOf=root=>labelOf(root,git(root,'rev-parse','--short=8','HEAD').trim(),[...new Set(edited(root))].sort());

const isLink=path=>{try{return lstatSync(path).isSymbolicLink();}catch{return false;}},unlink=path=>{try{rmdirSync(path);}catch{unlinkSync(path);}}; // a junction goes with rmdir, a Linux link with unlink
/** Deletes a folder and never follows a link: what a junction or link points to stays as it is. (A delete that followed junctions once emptied the main checkout.) */
export function removeTree(folder){
  if(isLink(folder))return unlink(folder);
  if(!existsSync(folder))return;
  for(const row of readdirSync(folder,{withFileTypes:true})){const path=join(folder,row.name);
    if(row.isSymbolicLink()||isLink(path))unlink(path);else if(row.isDirectory())removeTree(path);else unlinkSync(path);}
  rmdirSync(folder);
}
const homeOf=root=>join(root,'.tmp/mission-review/.source'),markerOf=folder=>folder+'.json';
/** Removes one copy: the links first, then the files, then the note that says whose it was. Tries again while a program that is just ending still holds a file. */
export function removeCopy(folder){
  for(let i=0;;i++)try{
    for(const link of [join(folder,'node_modules'),...(existsSync(join(folder,'.toolchain'))?readdirSync(join(folder,'.toolchain')).map(name=>join(folder,'.toolchain',name)):[])])if(isLink(link))unlink(link);
    removeTree(folder);if(existsSync(markerOf(folder)))unlinkSync(markerOf(folder));return true;
  }catch(error){if(i>=10){console.error(`The frozen copy could not be removed (${error.code??error.message}): ${folder}. The next review clears it.`);return false;}Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,300);}
}
const alive=pid=>{try{process.kill(pid,0);return true;}catch(error){return error.code==='EPERM';}};
/** Clears the copies of runs that are dead. Each copy has a note beside it, written before the folder and deleted after it. */
export function clearLeftovers(home){
  if(!existsSync(home))return [];
  const gone=[],names=new Set(readdirSync(home).map(name=>name.replace(/\.json$/,'')));
  for(const name of names){
    const folder=join(home,name);let note=null;try{note=JSON.parse(readFileSync(markerOf(folder),'utf8'));}catch{}
    // Linux cannot see a Windows process, nor the other way round: such a copy is only cleared when it is two days old.
    const old=note&&Date.now()-note.at>2*864e5;if(note&&!old&&(note.platform!==process.platform||alive(note.pid)))continue;
    if(removeCopy(folder))gone.push(name);
  }
  return gone;
}
// ---- What the flights leave behind ----
// Copies of the game under /tmp/b5-*, made by copyOf (tools/playtest/revisions.mjs) and by the calibration, and the saves that flights begin from. All
// of it can be made again. Each copy names in OWNERS the programs that asked for it.
const DAY=864e5,OLD=2*DAY,KEPT=5,UNKNOWN=6*36e5,OWNERS='.owners';
export const ownCopy=at=>{mkdirSync(join(at,OWNERS),{recursive:true});writeFileSync(join(at,OWNERS,String(process.pid)),'');};
const at=path=>{try{return statSync(path);}catch{return null;}},listed=folder=>{try{return readdirSync(folder,{withFileTypes:true});}catch{return [];}};
function copiesIn(home){
  const found=[],walk=(folder,deep)=>{
    const rows=listed(folder).filter(row=>row.isDirectory()),has=name=>rows.some(row=>row.name===name);
    // The game with the harness in it, or only the missions of a commit (tools/calibrate/versions.mjs).
    if(has('packages')&&has('content')){const whole=!!at(join(folder,'tools/playtest'));if(whole||/\/b5-calibrate\/defs\/[^/]+$/.test(folder))found.push({folder,whole});return;}
    if(deep)for(const row of rows)walk(join(folder,row.name),deep-1);};
  for(const row of listed(home))if(row.isDirectory()&&row.name.startsWith('b5-'))walk(join(home,row.name),2);
  return found;
}
/** Where the running programs stand, and what they were started with. */
const running=()=>listed('/proc').filter(row=>/^\d+$/.test(row.name)).flatMap(({name})=>{try{return [realpathSync(`/proc/${name}/cwd`),...readFileSync(`/proc/${name}/cmdline`,'utf8').split('\0')];}catch{return [];}});
/** Removes copies older than two days, and all but the newest five of the rest. Never one that a living program asked for, stands in or names; one that does
 * not say whose it is stays for six hours all the same. Linux only. Returns what it removed. */
export function clearCopies({home='/tmp',now=Date.now()}={}){
  if(process.platform==='win32')return [];
  const words=running(),used=folder=>listed(join(folder,OWNERS)).some(row=>alive(+row.name))||words.some(word=>word===folder||word.includes(folder+'/')),gone=[];let kept=0;
  const rows=copiesIn(home).map(row=>({...row,made:Math.max(...[row.folder,join(row.folder,'tools/playtest')].map(path=>at(path)?.ctimeMs??0))})).sort((a,b)=>b.made-a.made);
  for(const {folder,whole,made} of rows){
    const age=now-made;if(used(folder)||age<UNKNOWN&&!at(join(folder,OWNERS)))continue;
    if(age<OLD&&(!whole||kept++<KEPT))continue;
    try{removeTree(folder);gone.push(folder);for(let up=dirname(folder);up!==home&&!readdirSync(up).length;up=dirname(up))rmdirSync(up);}catch(error){console.error(`An old copy could not be removed: ${folder} (${error.code??error.message}).`);}
  }
  return gone;
}
/** Removes the saves in a folder of results that are older than two days, each with the story beside it. */
export function clearSaves(folder,{now=Date.now()}={}){
  const gone=[];
  for(const row of listed(folder)){const path=join(folder,row.name);
    if(row.isDirectory()){if(!['.source','client'].includes(row.name))gone.push(...clearSaves(path,{now}));}
    else if(row.name.endsWith('.gz')&&now-(at(path)?.mtimeMs??now)>OLD){for(const file of [path,path.replace(/gz$/,'story')])if(existsSync(file))unlinkSync(file);gone.push(path);}}
  return gone;
}
/** Both, at the start of a run, and says what went. */
export function clearOld(folder){
  const copies=clearCopies(),saves=folder?clearSaves(folder):[];
  if(copies.length)console.log(`Removed ${copies.length} old copies of the game: ${copies.join(', ')}.`);if(saves.length)console.log(`Removed ${saves.length} saves older than two days: ${saves.join(', ')}.`);
}
let count=0;
/** Makes the copy for this run. `live`: the tree whose .tmp/ gets the results. `home`: where the copy stands. `revision`: a commit to copy instead of the tree. */
export async function freeze(root,{live=root,home=homeOf(live),revision,onStart}={}){
  const began=performance.now(),cleared=(mkdirSync(home,{recursive:true}),clearLeftovers(home)),folder=join(home,process.pid+'-'+Date.now().toString(36)+(count++||''));
  writeFileSync(markerOf(folder),JSON.stringify({pid:process.pid,platform:process.platform,at:Date.now()}));onStart?.(folder);
  try{
    mkdirSync(folder);
    const {head,dirty,files,bytes}=revision?copyRevision(root,folder,revision):await copySource(root,folder),label=labelOf(folder,head,dirty);
    const pin=readFileSync(join(folder,'.nvmrc'),'utf8').trim(),runtime=`node-v${pin}-linux-x64`;mkdirSync(join(folder,'.toolchain'));
    // The real folders, not the links a worktree has to them.
    for(const name of ['node_modules','.toolchain/'+runtime]){const from=join(root,name);if(existsSync(from))symlinkSync(realpathSync(from),join(folder,name),'junction');}
    writeFileSync(join(folder,MARK),JSON.stringify({live,label}));
    return {folder,label,files,cleared,megabytes:Math.round(bytes/1e6),seconds:Math.round((performance.now()-began)/100)/10};
  }catch(error){removeCopy(folder);throw error;}
}
