import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseLines,readRecords,summarize,redact} from './diag-summary.mjs';

const fixture=[
  {time:'2026-11-29T10:00:00.000Z',kind:'error',source:'frame',message:'boom A'},
  {time:'2026-11-29T10:00:05.000Z',kind:'error',source:'frame',message:'boom A'},
  {time:'2026-11-29T10:00:06.000Z',kind:'error',source:'window.onerror',message:'boom B invite=abcdefgh12345678'},
  {time:'2026-11-29T10:01:00.000Z',kind:'slow-action',source:'repair',durationMs:2500},
  {time:'2026-11-29T10:02:00.000Z',kind:'frame-gap',durationMs:400},
  {time:'2026-11-29T10:02:30.000Z',kind:'state-gap',durationMs:900},
  {time:'2026-11-29T10:03:00.000Z',kind:'link-drop',durationMs:3000},
  {time:'2026-11-29T10:04:00.000Z',kind:'growth',counter:'nodes',start:1000,end:1500,panel:'port:outfitter'},
  {time:'2026-11-29T10:05:00.000Z',kind:'churn',source:'port-desk:market',message:'account',count:14},
  {time:'2026-11-29T10:06:00.000Z',kind:'server-tick',durationMs:180},
  {time:'2026-11-29T10:07:00.000Z',kind:'server-tick',durationMs:120},
  {time:'2026-11-29T10:07:30.000Z',kind:'server-tick-gap',durationMs:650},
  {time:'2026-11-29T10:08:00.000Z',kind:'checkpoint',durationMs:75},
];

test('the summary counts kinds, names the top errors, worst tick and range in at most 15 lines',()=>{
  const lines=summarize(parseLines(fixture.map(r=>JSON.stringify(r)).join('\n')+'\nnot json\n'));
  const text=lines.join('\n');
  assert.ok(lines.length<=15,'at most 15 lines, got '+lines.length);
  assert.match(text,/Range: 2026-11-29T10:00:00.000Z to 2026-11-29T10:08:00.000Z/);
  assert.match(text,/Errors: 3 by source: frame x2, window.onerror x1/);
  assert.match(text,/Slow actions: 1: repair x1/);
  assert.match(text,/frame-gap x1/);assert.match(text,/state-gap x1 \(worst 900 ms/);
  assert.match(text,/server-tick-gap x1 \(worst 650 ms/);
  assert.match(text,/link-drop x1/);assert.match(text,/growth x1/);assert.match(text,/churn x1/);
  assert.match(text,/growth nodes 1000 -> 1500 in port:outfitter/);assert.match(text,/churn port-desk:market \[account\]/);
  assert.match(text,/Error 1: boom A \(x2\)/);
  assert.match(text,/Worst server tick: 180 ms at 10:06:00; worst checkpoint: 75 ms/);
});
test('invites and host keys are redacted',()=>{
  const text=summarize(parseLines(JSON.stringify(fixture[2]))).join('\n');
  assert.ok(!text.includes('abcdefgh12345678'));assert.match(text,/\[redacted\]/);
  assert.equal(redact('join with ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ab now'),'join with [redacted] now');
});
test('async commits: slow confirmations, retries and fatal ones get one line',()=>{
  const records=[...fixture,
    {time:'2026-11-29T10:09:00.000Z',kind:'commit-retry',path:'commit',generation:40,commits:1,attempts:2,ms:1010},
    {time:'2026-11-29T10:09:02.000Z',kind:'commit-confirmed',path:'commit',generation:41,commits:2,attempts:2,ms:2240},
    {time:'2026-11-29T10:09:30.000Z',kind:'commit-confirmed',path:'behind',generation:60,commits:1,attempts:1,ms:140},
  ];
  const lines=summarize(parseLines(records.map(r=>JSON.stringify(r)).join('\n')));
  assert.ok(lines.length<=15,'at most 15 lines, got '+lines.length);
  assert.match(lines.join('\n'),/Commits: slow confirmations x2 \(worst 2240 ms, 2 sends, at 10:09:02\), retries x1, fatal x0/);
  assert.ok(!summarize(parseLines(JSON.stringify(fixture[0]))).some(line=>line.startsWith('Commits')),'no line without commit records');
});
test('an empty log gives one line',()=>{assert.deepEqual(summarize([]),['No diagnostic records in this range.']);});

test('named logs scan rotated then current, while explicit files stay single-file',()=>{
  const dir=mkdtempSync(join(tmpdir(),'b5-diag-summary-'));
  try{
    const file=join(dir,'campaign.jsonl');
    writeFileSync(file+'.1',fixture.slice(0,2).map(JSON.stringify).join('\n')+'\n');
    writeFileSync(file,fixture.slice(2,4).map(JSON.stringify).join('\n')+'\n');
    const records=readRecords(file,true);
    assert.deepEqual(records,fixture.slice(0,4));
    assert.deepEqual(readRecords(file),fixture.slice(2,4));
    assert.deepEqual(records.filter(record=>Date.parse(record.time)>Date.parse(fixture[1].time)),fixture.slice(2,4));
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('CLI since last crosses rotation and advances its cursor; explicit file reads only that file',()=>{
  const dir=mkdtempSync(join(tmpdir(),'b5-diag-cli-'));
  try{
    const reports=join(dir,'tools','reports'),logs=join(dir,'logs'),scratch=join(dir,'.tmp');
    mkdirSync(reports,{recursive:true});mkdirSync(logs);mkdirSync(scratch);
    const script=join(reports,'diag-summary.mjs'),file=join(logs,'campaign.jsonl');
    copyFileSync(fileURLToPath(new URL('./diag-summary.mjs',import.meta.url)),script);
    writeFileSync(file+'.1',fixture.slice(0,3).map(JSON.stringify).join('\n')+'\n');
    writeFileSync(file,fixture.slice(3,4).map(JSON.stringify).join('\n')+'\n');
    writeFileSync(join(scratch,'diag-summary-last.json'),JSON.stringify({campaign:fixture[0].time}));
    const run=args=>execFileSync(process.execPath,[script,...args],{env:{...process.env,B5_DIAG_DIR:logs},encoding:'utf8'});
    assert.match(run(['--save','campaign','--since','last']),/\(3 records\)/);
    assert.equal(JSON.parse(readFileSync(join(scratch,'diag-summary-last.json'),'utf8')).campaign,fixture[3].time);
    assert.match(run(['--save','campaign','--since','last']),/No diagnostic records/);
    assert.match(run(['--file',file]),/\(1 records\)/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
