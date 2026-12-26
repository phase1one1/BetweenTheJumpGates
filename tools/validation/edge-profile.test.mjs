// Every fresh browser profile must carry the saved password check, or each launch counts as a failed Windows sign-in (lib/edge-profile.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {newEdgeProfile,seedEdgeProfile} from './lib/edge-profile.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');

test('every script that starts a browser with its own profile seeds that profile',()=>{
  const offenders=[];
  const walk=dir=>{for(const row of readdirSync(dir,{withFileTypes:true})){
    if(row.isDirectory()){if(!['archive','node_modules'].includes(row.name))walk(join(dir,row.name));continue;}
    if(!/\.(mjs|js|ps1)$/.test(row.name)||/\.test\.mjs$/.test(row.name)||row.name==='edge-profile.mjs')continue;
    const text=readFileSync(join(dir,row.name),'utf8');
    if(/['"]--user-data-dir=/.test(text)&&!text.includes('edge-profile.mjs'))offenders.push(relative(root,join(dir,row.name)));
  }};
  for(const dir of ['tools','scripts'])walk(join(root,dir));
  assert.deepEqual(offenders,[]);
});
test('a seeded profile states the password is set and since when; a used profile keeps its own state',{skip:process.platform!=='win32'&&'Windows only'},()=>{
  const dir=newEdgeProfile('b5-edge-profile-test-');
  try{
    const saved=JSON.parse(readFileSync(join(dir,'Local State'),'utf8')).password_manager;
    assert.equal(saved.os_password_blank,false);assert.match(saved.os_password_last_changed,/^\d{17}$/);
    writeFileSync(join(dir,'Local State'),'{"used":1}');seedEdgeProfile(dir);
    assert.equal(readFileSync(join(dir,'Local State'),'utf8'),'{"used":1}');
  }finally{rmSync(dir,{recursive:true,force:true});}
});
