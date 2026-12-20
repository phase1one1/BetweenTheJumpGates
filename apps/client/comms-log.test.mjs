import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptCommsLog,unreadCount,latestEntry,formatCommsEntry,formatCommsLog,isBattleOpening} from './comms-log.mjs';
import {renderNodeVoices} from './node-voices-ui.mjs';

const entry=(n,extra={})=>({n,id:'e'+n,t:Date.UTC(2026,10,25,9,5),systemId:'epsilon',speaker:'Patrol',text:'Line '+n,kind:'hail',...extra});

test('the client keeps the last log it received and counts only newer entries as unread',()=>{
  let log=acceptCommsLog(undefined,undefined);assert.deepEqual(log,{seq:0,entries:[]});
  log=acceptCommsLog(log,{seq:3,entries:[entry(1),entry(2),entry(3)]});
  assert.equal(unreadCount(log,0),3);assert.equal(unreadCount(log,2),1);assert.equal(unreadCount(log,latestEntry(log)),0);
  assert.deepEqual(acceptCommsLog(log,undefined),log,'a packet without the field keeps the last log');
  assert.equal(acceptCommsLog(log,{seq:'x',entries:[]}),log,'a malformed log is ignored');
  assert.equal(acceptCommsLog(log,{seq:4,entries:[entry(4),{n:5},null]}).entries.length,1,'malformed rows are dropped');
  const many=acceptCommsLog(log,{seq:60,entries:Array.from({length:60},(_,i)=>entry(i+1))});assert.equal(many.entries.length,40);
});

test('rows list newest first with the time, system name, speaker and the canon label split out',()=>{
  const rows=formatCommsLog({seq:2,entries:[entry(1),entry(2,{speaker:'Michael Garibaldi, security · Original adaptation',kind:'voice'})]},{epsilon:'Epsilon'});
  assert.deepEqual(rows.map(row=>row.n),[2,1]);
  assert.deepEqual([rows[0].time,rows[0].place,rows[0].speaker,rows[0].label,rows[0].kind],['09:05','Epsilon','Michael Garibaldi, security',null,'voice']);
  assert.equal(rows[1].label,null);
  assert.equal(formatCommsEntry(entry(1,{systemId:'unknown'}),{}).place,'unknown');
});

test('the opening hail keeps its wire ID for locating only the live battle',()=>{
  const battle={id:'battle-proxima-raid'};
  const open=formatCommsEntry(entry(1,{id:'hail:battle-proxima-raid-open'}));
  const ack=formatCommsEntry(entry(2,{id:'hail:battle-proxima-raid-ack'}));
  assert.equal(isBattleOpening(open,battle),true);
  assert.equal(isBattleOpening(ack,battle),false);
  assert.equal(isBattleOpening(open,{id:'battle-proxima-other-raid'}),false);
  assert.equal(isBattleOpening(open,undefined),false);
});

// A minimal DOM so the renderer runs without a browser.
const doc={createElement:tag=>{const node={tag,children:[],className:'',textContent:'',attrs:{},append(...items){node.children.push(...items);},setAttribute(k,v){node.attrs[k]=v;}};return node;}};
test('voices render as attributed lines, the canon label like a hail, and nothing when there are none',()=>{
  const root=doc.createElement('div');
  assert.equal(renderNodeVoices(root,undefined,doc),null);assert.equal(renderNodeVoices(root,[],doc),null);assert.equal(root.children.length,0);
  renderNodeVoices(root,[{speaker:'Dock clerk',text:'Next, please.'},{speaker:'Zack Allan, security · Original adaptation',text:'Fly safe.'}],doc);
  const [section]=root.children,[first,second]=section.children;
  assert.equal(section.className,'mission-voices');
  assert.deepEqual([first.children[0].textContent,first.children[0].children.length,first.children[1].textContent],['Dock clerk',0,'Next, please.']);
  // The retired " · Original adaptation" suffix (owner 2026-11-29) is dropped: no label child is rendered.
  assert.deepEqual([second.children[0].textContent,second.children[0].children.length,second.children[1].textContent],['Zack Allan, security',0,'Fly safe.']);
  assert.equal(first.children[0].className,'mission-speaker');
});
