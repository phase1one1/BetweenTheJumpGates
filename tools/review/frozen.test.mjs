import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn,spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {clearCopies,clearLeftovers,clearSaves,freeze,ownCopy,removeCopy,removeTree,wanted} from './frozen.mjs';
import {hereIs} from './places.mjs';

/** A small checkout with one commit. */
function checkout(t){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'b5-frozen-'))),git=(...words)=>{const run=spawnSync('git',['-c','user.name=t','-c','user.email=t@t','-c','core.autocrlf=false',...words],{cwd:root,encoding:'utf8'});assert.equal(run.status,0,run.stderr);};
  const put=(path,text)=>{mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),text);};
  t.after(()=>removeTree(root));
  put('.nvmrc','1.0.0\n');put('.gitignore','node_modules/\n.toolchain/\n');put('content/missions/one.mjs','one');put('apps/client/index.html','page');put('tools/review/places.mjs',readFileSync(fileURLToPath(new URL('./places.mjs',import.meta.url)),'utf8'));put('assets/source/big.png','raw');
  put('node_modules/pkg/index.js','package');put('.toolchain/node-v1.0.0-linux-x64/bin/node','node');
  git('init','-q');git('add','.');git('commit','-qm','one');return {root,put,git,home:join(root,'.tmp/mission-review/.source')};
}
const text=(copy,path)=>readFileSync(join(copy.folder,path),'utf8');

test('the copy holds the edits of the start, and no later one',async t=>{
  const {root,put}=checkout(t);put('content/missions/one.mjs','edited');put('content/missions/new.mjs','new');put('.tmp/notes.mjs','scratch');
  const copy=await freeze(root);t.after(()=>removeCopy(copy.folder));
  put('content/missions/one.mjs','edited again');rmSync(join(root,'content/missions/new.mjs'));
  assert.equal(text(copy,'content/missions/one.mjs'),'edited');assert.equal(text(copy,'content/missions/new.mjs'),'new');assert.equal(text(copy,'apps/client/index.html'),'page');
  assert.ok(!existsSync(join(copy.folder,'.tmp')));assert.ok(!existsSync(join(copy.folder,'assets/source')));assert.equal(text(copy,'node_modules/pkg/index.js'),'package');
});
test('the label names the version in the copy',async t=>{
  const {root,put,git}=checkout(t),label=async()=>{const copy=await freeze(root);removeCopy(copy.folder);return copy.label;},clean=await label();
  assert.match(clean,/^[0-9a-f]{8}$/);
  put('content/missions/one.mjs','a');const a=await label();put('content/missions/one.mjs','b');const b=await label();put('content/missions/one.mjs','a');
  assert.match(a,/^[0-9a-f]{8}dirty[0-9a-f]{8}$/);assert.notEqual(a,b);assert.equal(await label(),a);
  put('content/missions/one.mjs','one');assert.equal(await label(),clean);put('content/missions/new.mjs','new');assert.notEqual(await label(),clean,'a new file is an edit too');
  rmSync(join(root,'content/missions/new.mjs'));rmSync(join(root,'content/missions/one.mjs'));assert.notEqual(await label(),clean,'and so is a deleted one');git('checkout','--','.');assert.equal(await label(),clean);
});
test('a copy of a commit is that commit, and the checkout stays as it is',async t=>{
  const {root,put,git}=checkout(t);put('content/missions/one.mjs','two');git('commit','-qam','two');put('content/missions/one.mjs','edited');put('content/missions/new.mjs','new');
  const state=()=>spawnSync('git',['status','--porcelain','--',':!.tmp'],{cwd:root,encoding:'utf8'}).stdout,before=state(),copy=await freeze(root,{revision:'HEAD~1'});t.after(()=>removeCopy(copy.folder));
  assert.equal(text(copy,'content/missions/one.mjs').trim(),'one');assert.ok(!existsSync(join(copy.folder,'content/missions/new.mjs')));assert.ok(!existsSync(join(copy.folder,'assets/source')));assert.match(copy.label,/^[0-9a-f]{8}$/);
  assert.equal(text(copy,'node_modules/pkg/index.js'),'package');assert.equal(state(),before);assert.equal(readFileSync(join(root,'content/missions/one.mjs'),'utf8'),'edited');
  await assert.rejects(freeze(root,{revision:'no-such-commit'}),/rev-parse/);
});
test('removing a copy leaves everything behind a link alone',async t=>{
  const {root}=checkout(t),copy=await freeze(root),deep=join(copy.folder,'content/deep');
  mkdirSync(deep);symlinkSync(join(root,'content'),join(deep,'link'),'junction');
  assert.equal(removeCopy(copy.folder),true);
  assert.ok(!existsSync(copy.folder));assert.equal(readFileSync(join(root,'node_modules/pkg/index.js'),'utf8'),'package');assert.equal(readFileSync(join(root,'content/missions/one.mjs'),'utf8'),'one');
  assert.ok(existsSync(join(root,'.toolchain/node-v1.0.0-linux-x64/bin/node')));assert.deepEqual(readdirSync(dirname(copy.folder)),[]);
});
test('two runs at once have a copy each, and only those of dead runs are cleared',async t=>{
  const {root,home}=checkout(t),[a,b]=await Promise.all([freeze(root),freeze(root)]);t.after(()=>{removeCopy(a.folder);removeCopy(b.folder);});assert.notEqual(a.folder,b.folder);
  const gone=spawnSync(process.execPath,['-e','0']).pid;mkdirSync(join(home,'dead'));writeFileSync(join(home,'dead/file'),'x');writeFileSync(join(home,'dead.json'),JSON.stringify({pid:gone,platform:process.platform,at:Date.now()}));
  mkdirSync(join(home,'half'));writeFileSync(join(home,'elsewhere.json'),JSON.stringify({pid:gone,platform:'another',at:Date.now()}));
  assert.deepEqual(clearLeftovers(home).sort(),['dead','half']);
  assert.ok(existsSync(a.folder)&&existsSync(b.folder)&&existsSync(join(home,'elsewhere.json')),'a live run, and one that cannot be seen from here');
});
test('a run that is stopped, or that fails, leaves no copy',async t=>{
  const {root,home}=checkout(t);rmSync(join(root,'.nvmrc'));await assert.rejects(freeze(root));assert.deepEqual(readdirSync(home),[]);
});
test('old copies of the game go, at most five are kept, and none that a living program uses',{skip:process.platform==='win32'&&'copies stand under Linux'},async t=>{
  const home=realpathSync(mkdtempSync(join(tmpdir(),'copies-'))),behind=join(home,'behind'),HOUR=36e5;t.after(()=>removeTree(home));mkdirSync(behind);writeFileSync(join(behind,'kept'),'x');
  const make=async(name,owner)=>{const folder=join(home,'b5-steps',name);for(const part of ['apps','packages','content','tools/playtest'])mkdirSync(join(folder,part),{recursive:true});symlinkSync(behind,join(folder,'node_modules'));if(owner){mkdirSync(join(folder,'.owners'));writeFileSync(join(folder,'.owners',String(owner)),'');}await new Promise(done=>setTimeout(done,20));return folder;};
  const dead=spawnSync(process.execPath,['-e','0']).pid,clear=hours=>clearCopies({home,now:Date.now()+hours*HOUR}).map(path=>path.split('/').at(-1)).sort();
  const mine=await make('mine');ownCopy(mine);await make('nobody');for(let i=1;i<=6;i++)await make('d'+i,dead);
  const stands=await make('stands',dead),child=spawn('sleep',['60'],{cwd:join(stands,'apps')});t.after(()=>child.kill());
  mkdirSync(join(home,'b5-notes/packages'),{recursive:true});
  assert.deepEqual(clear(0),['d1'],'five of the dead are kept, and one of unknown owner is too young');assert.deepEqual(clear(7),['nobody'],'older than the five');
  assert.deepEqual(clear(49),['d2','d3','d4','d5','d6']);assert.deepEqual(readdirSync(join(home,'b5-steps')).sort(),['mine','stands']);assert.ok(existsSync(join(behind,'kept')));assert.ok(existsSync(join(home,'b5-notes/packages')),'no copy of the game');
});
test('saves older than two days go, with their story',t=>{
  const folder=mkdtempSync(join(tmpdir(),'saves-'));t.after(()=>removeTree(folder));mkdirSync(join(folder,'m/flights'),{recursive:true});
  for(const name of ['a.order.gz','a.order.story','a.fighter.json'])writeFileSync(join(folder,'m/flights',name),'x');
  assert.equal(clearSaves(folder).length,0);assert.equal(clearSaves(folder,{now:Date.now()+49*36e5}).length,1);assert.deepEqual(readdirSync(join(folder,'m/flights')),['a.fighter.json']);
});
test('results go to the live tree',async t=>{
  const {root}=checkout(t),copy=await freeze(root);t.after(()=>removeCopy(copy.folder));
  const told=spawnSync(process.execPath,['--input-type=module','-e',`import {root,results,folderOf} from ${JSON.stringify(new URL('file://'+join(copy.folder,'tools/review/places.mjs').replaceAll('\\','/')).href)};console.log(JSON.stringify([root,results,folderOf('m','s')]));`],{encoding:'utf8'});
  assert.deepEqual(JSON.parse(told.stdout),[copy.folder,join(root,'.tmp/mission-review'),join(root,'.tmp/mission-review/m/scenes/s')]);
  assert.equal(hereIs('C:\\a b\\c','linux'),'/mnt/c/a b/c');assert.equal(hereIs('/mnt/c/a b/c','win32'),'C:/a b/c');
});
test('what a review reads',()=>{
  for(const path of ['package.json','docs/missions/ch5/ch5-veil.md','docs/reviews/evidence/sound-library/drop_001.ogg','apps/client/public/a.png','tools/review/limits.json'])assert.ok(wanted(path),path);
  for(const path of ['samples/x','.tmp/x','assets/source/x.png','docs/status.md'])assert.ok(!wanted(path),path);
});
