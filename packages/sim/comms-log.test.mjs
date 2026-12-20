import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommsLog,commsLogLimit} from './comms-log.mjs';
import {formatVoice,formatVoices,voiceLabel} from './node-voices.mjs';

test('the comms log keeps the last 40 entries per pilot, oldest dropped first, with rising sequence numbers',()=>{
  let clock=1000;const log=createCommsLog({now:()=>clock++});
  for(let i=1;i<=45;i++)log.record('a',{id:'h'+i,systemId:'epsilon',speaker:'Patrol',text:'Line '+i});
  log.record('b',{id:'h1',systemId:'epsilon',speaker:'Other',text:'Not yours'});
  const view=log.view('a');
  assert.equal(commsLogLimit,40);assert.equal(view.entries.length,40);assert.equal(view.seq,45);
  assert.deepEqual([view.entries[0].text,view.entries.at(-1).text,view.entries[0].n],['Line 6','Line 45',6]);
  assert.deepEqual(Object.keys(view.entries[0]).sort(),['id','kind','n','speaker','systemId','t','text']);
  assert.equal(view.entries[0].t<view.entries.at(-1).t,true,'each entry has a time');
  assert.equal(log.view('b').entries.length,1,'logs are per pilot');
  assert.deepEqual(log.view('nobody'),{seq:0,entries:[]});
});

test('an entry id is recorded once; control characters and empty lines are not stored; text is bounded',()=>{
  const log=createCommsLog();
  assert.ok(log.record('a',{id:'x',systemId:'epsilon',speaker:'Dock\u0007 control',text:'Hold\nposition '+'z'.repeat(400)}));
  assert.equal(log.record('a',{id:'x',systemId:'epsilon',speaker:'Dock control',text:'again'}),null,'same id is not logged twice');
  assert.equal(log.record('a',{id:'y',speaker:'',text:'no speaker'}),null);
  assert.equal(log.record('a',{id:'z',speaker:'Someone',text:'  '}),null);
  const [entry]=log.view('a').entries;
  assert.equal(log.seq('a'),1);assert.ok(!/\p{Cc}/u.test(entry.speaker+entry.text));assert.ok(entry.text.length<=300);
  // Forgetting a pilot removes only that pilot's log.
  log.record('b',{speaker:'S',text:'T'});log.forget('a');assert.equal(log.seq('a'),0);assert.equal(log.seq('b'),1);
});

test('the voice formatter splits the canon label from the header and ignores malformed rows',()=>{
  assert.equal(voiceLabel,'Original adaptation');
  // An old header with the retired suffix (owner 2026-11-29) parses to the bare name, with no label.
  assert.deepEqual(formatVoice({speaker:'Zack Allan, security · Original adaptation',text:'Fly safe.'}),{name:'Zack Allan, security',label:null,text:'Fly safe.',header:'Zack Allan, security'});
  assert.deepEqual(formatVoice({speaker:'Dock clerk',text:'Next.'}).label,null);
  assert.equal(formatVoice({speaker:'x'}),null);assert.equal(formatVoice(null),null);
  assert.equal(formatVoices([{speaker:'A',text:'1'},{speaker:'B',text:'2'},{speaker:'C',text:'3'},{speaker:'D',text:'4'}]).length,3,'at most three are shown');
  assert.deepEqual(formatVoices(undefined),[]);
});
