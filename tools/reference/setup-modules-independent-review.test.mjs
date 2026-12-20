// Isolated Linux fixtures with fake pnpm; never installs packages.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,copyFile,symlink,readFile,readlink,rm,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve,delimiter} from 'node:path';
import {spawnSync} from 'node:child_process';
const source=new URL('../../scripts/',import.meta.url);
async function fixture(){
  const base=resolve(tmpdir()),dir=await mkdtemp(join(base,'b5-setup-independent-'));
  await mkdir(join(dir,'scripts'));await mkdir(join(dir,'bin'));
  for(const file of ['setup.mjs','install-state.mjs'])await copyFile(new URL(file,source),join(dir,'scripts',file));
  await writeFile(join(dir,'.env.example'),'TEST=1\n');await writeFile(join(dir,'.nvmrc'),process.versions.node+'\n');
  await writeFile(join(dir,'package.json'),JSON.stringify({packageManager:'pnpm@11.25.0',engines:{node:`>=${process.versions.node} <${Number(process.versions.node.split('.')[0])+1}`}}));
  await writeFile(join(dir,'pnpm-lock.yaml'),'lockfileVersion: 9\n');
  const fake=join(dir,'bin','pnpm');await writeFile(fake,'#!/bin/sh\nif [ "$1" = "--version" ]; then printf "11.25.0\\n"; else printf invoked > "$B5_REVIEW_LOG"; fi\n');await chmod(fake,0o755);
  const env={...process.env,PATH:[join(dir,'bin')].join(delimiter),B5_REVIEW_LOG:join(dir,'install.log'),NODE_OPTIONS:''};
  const run=extra=>spawnSync(process.execPath,[join(dir,'scripts','setup.mjs'),'--install'],{cwd:dir,env:{...env,...extra},encoding:'utf8'});
  const cleanup=async()=>{assert.equal(dirname(resolve(dir)),base);await rm(dir,{recursive:true,force:true});};
  return {dir,run,cleanup};
}
async function absent(path){try{await readFile(path);return false;}catch(e){if(e.code==='ENOENT')return true;throw e;}}

test('existing regular-file node_modules is preserved and fake install is not invoked',{skip:process.platform==='win32'},async()=>{
  const x=await fixture();try{
    const path=join(x.dir,'node_modules');await writeFile(path,'preserve');const r=x.run();
    assert.notEqual(r.status,0);assert.equal(await readFile(path,'utf8'),'preserve');assert.equal(await absent(join(x.dir,'install.log')),true);
  }finally{await x.cleanup();}
});
test('existing live symlink is refused without touching its target',{skip:process.platform==='win32'},async()=>{
  const x=await fixture();try{
    const target=join(x.dir,'other-modules'),link=join(x.dir,'node_modules');await mkdir(target);await writeFile(join(target,'keep'),'preserve');await symlink(target,link);
    const r=x.run();assert.notEqual(r.status,0);assert.equal(await readlink(link),target);assert.equal(await readFile(join(target,'keep'),'utf8'),'preserve');assert.equal(await absent(join(x.dir,'install.log')),true);
  }finally{await x.cleanup();}
});
test('non-ENOENT lstat failures preserve an existing directory and never invoke fake install',{skip:process.platform==='win32'},async()=>{
  const x=await fixture();try{
    const preload=join(x.dir,'preload.mjs'),target=join(x.dir,'node_modules');
    await mkdir(target);await writeFile(join(target,'keep'),'preserve');
    await writeFile(preload,"import fs from 'node:fs'; import {syncBuiltinESMExports} from 'node:module'; const old=fs.lstatSync; fs.lstatSync=function(p,...a){if(String(p)===process.env.B5_REVIEW_TARGET)throw Object.assign(new Error('fixture denied'),{code:process.env.B5_REVIEW_ERROR});return old.call(this,p,...a)}; syncBuiltinESMExports();\n");
    for(const code of ['EACCES','EPERM','EIO','ELOOP']){
      const r=x.run({NODE_OPTIONS:`--import=${preload}`,B5_REVIEW_TARGET:target,B5_REVIEW_ERROR:code});
      assert.equal(r.status,1,code);assert.match(r.stderr,/Cannot inspect node_modules/);
      assert.doesNotMatch(r.stderr,/fixture denied|\n\s+at /);
      assert.equal(await readFile(join(target,'keep'),'utf8'),'preserve');assert.equal(await absent(join(x.dir,'install.log')),true);
    }
  }finally{await x.cleanup();}
});
