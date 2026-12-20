import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const names=['coop-v2-e07-report','coop-v2-concurrent-report','coop-mission-ui-review','coop-core-implementation-review','coop-reward-implementation','coop-mission-review'];
const base=new URL('../../docs/reviews/',import.meta.url),sha=b=>createHash('sha256').update(b).digest('hex');
for(const name of names){let md=await readFile(new URL(name+'.md',base),'utf8');
 for(const match of [...md.matchAll(/\]\(((?:coop-v2-e07|coop-v2-concurrent)\/[\w-]+\.png)\)/g)]){
  const source=match[1],target='evidence/'+source;await mkdir(new URL(target.slice(0,target.lastIndexOf('/')+1),base),{recursive:true});await copyFile(new URL(source,base),new URL(target,base));md=md.replaceAll(']('+source+')',']('+target+')');
 }
 await writeFile(new URL(name+'.md',base),md);
}
execFileSync(process.execPath,['tools/reports/write-engagement-details.mjs',...names],{stdio:'inherit'});
for(const name of names){const path=new URL(name+'.html',base),html=await readFile(path,'utf8');await writeFile(path,html.replace('href="engagement-validation.html">Engagement validation tracker','href="coop-mission-progress.html">Co-op mission progress'));}
const out=new URL('evidence/coop-v2-review/',base);await mkdir(out,{recursive:true});
const log=await readFile('.toolchain/coop-suite.log','utf8');
assert.ok(!/"(?:hostKey|ownerKey|deviceKey|password|recoveryKey|accessToken|DATABASE_URL)"\s*:/.test(log),'Potential credentials in public check log');
const checks=Object.fromEntries(['tests','pass','fail','skipped'].map(k=>[k,Number(log.match(new RegExp('ℹ '+k+' (\\d+)'))?.[1])]));assert.equal(checks.tests,670);assert.equal(checks.pass,670);assert.equal(checks.fail,0);assert.equal(checks.skipped,0);
await writeFile(new URL('integrated-tests.txt',out),log);
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
await writeFile(new URL('integrated-tests.html',out),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>670 integrated checks</title><style>body{background:#071018;color:#e3edf2;padding:18px;font:15px/1.5 system-ui}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>670 integrated checks</h1><pre>'+esc(log)+'</pre>');
const release=JSON.parse(await readFile(new URL('release.json',out),'utf8').catch(()=> 'null')),preservation=JSON.parse(await readFile(new URL('preservation.json',out),'utf8').catch(()=> 'null'));
const sourceRevision=process.argv[2]??release?.gameplayCommit??'HEAD';assert.ok(sourceRevision==='HEAD'||/^[a-f0-9]{7,40}$/.test(sourceRevision));
const commit=execFileSync('git',['rev-parse',sourceRevision],{encoding:'utf8'}).trim(),paths=execFileSync('git',['show','--format=','--name-only',commit],{encoding:'utf8'}).trim().split(/\r?\n/).filter(Boolean);
const hashes=Object.fromEntries(await Promise.all(paths.map(async path=>[path,sha(await readFile(path))])));
const released=release?.health&&preservation?.comparisonPassed&&commit.startsWith(release.gameplayCommit),status=released?'released_to_saved_host_2644':'reviewed_pending_release';
await writeFile(new URL('coop-mission-results.json',base),JSON.stringify({updated:new Date().toISOString(),status,gameplayCommit:commit,...(released&&{invite:release.invite,release:'evidence/coop-v2-review/release.json',preservation:'evidence/coop-v2-review/preservation.json'}),regression:{...checks,postgresPilotTestsEnabled:true,postgresRoomTestsEnabled:true,log:'evidence/coop-v2-review/integrated-tests.html'},hashes,sourceId:sha(JSON.stringify(hashes)),actualEvidence:['coop-v2-e07-report.html','coop-v2-concurrent-report.html','coop-mission-ui-review.html'],review:'coop-mission-review.html',formattingExceptions:['The design version line uses the existing Markdown two-space line break.','Verbatim console output preserves a trailing space after an expected connection-close diagnostic.','Archived component and flight drivers retain their tested EOF bytes for source provenance; product source whitespace check passed.'],limits:['Controlled catalog traversal is not flight evidence.','Browser pilots are automated and do not establish human novice fun or balance.','Two ordinary ore were staged before the concurrent flight; mining was not tested by that run.','Final blocked-collection and redraw-focus changes have targeted component/runtime checks rather than a repeat of the entire prior flight.','The lost-ack case simulates a caller error after a real durable commit, separately from an actual backend-termination test.','An unbounded pending backlog needs a future explicit pagination policy; 100 pending claims were measured.','Known narrow-screen acquisition-feed/header overlap remains.']},null,2)+'\n');
console.log(JSON.stringify({checks,reports:names.length,gameplayCommit:commit,status}));
