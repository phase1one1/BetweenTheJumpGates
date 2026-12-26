import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEarlierLines,createMissionHailQueue,MAX_LINES} from './mission-hail-queue.mjs';

const hail=(id,expiresAt=1e9,extra={})=>({id,speaker:'S-'+id,text:'Text '+id,expiresAt,...extra});
const ids=result=>result.message?.lines.map(line=>line.id);

test('an exchange suspends live hails and only sounds new, unexpired lines on return',()=>{
  let wall=100;const q=createMissionHailQueue({wallNow:()=>wall});
  const first=hail('first'),second=hail('second');
  q.update([first]);
  assert.deepEqual(q.update([first,second,hail('stale',200)],true,true),{message:undefined,started:false});
  wall=300;
  q.update([second],true,true);
  const resume=q.update([]);
  assert.deepEqual(ids(resume),['first','second']);
  assert.equal(resume.started,true);
  q.update([first],true,true);
  assert.equal(q.update([first,second]).started,false);
});
test('an unseen hail survives reload during a subtitle, with normal session deduplication after delivery',()=>{
  const records=new Map(),storage={getItem:key=>records.get(key),setItem:(key,v)=>records.set(key,v)};
  const connect=()=>{const q=createMissionHailQueue({storage,wallNow:()=>100});q.setIdentity({worldId:'w',pilotId:'p'});return q;};
  const events=[hail('pilot')];
  connect().update(events,true,true);
  assert.deepEqual(ids(connect().update(events)),['pilot']);
  assert.equal(connect().update(events).message,undefined);
});

// Owner 2026-12-05: the hail queue is driven by events, not time (2.3's battle lines played a minute late from a timed queue).
test('a hail shows when its event arrives; the box keeps the three most recent, and a fourth pushes the oldest out at once',()=>{
  let wall=100;const q=createMissionHailQueue({wallNow:()=>wall});
  const a=hail('a'),b=hail('b');
  assert.deepEqual(q.update([a]),{message:{id:'a',speaker:'S-a',text:'Text a',lines:[{id:'a',speaker:'S-a',text:'Text a'}]},started:true});
  wall=200;const repeat=q.update([a]);assert.equal(repeat.started,false,'a snapshot repeat never replays it');assert.deepEqual(ids(repeat),['a'],'it stays while its event is live');
  assert.deepEqual([ids(q.update([a,b])),q.update([a,b]).started],[['a','b'],false],'a line a second later joins it, so neither is missed');
  assert.deepEqual(ids(q.update([a,b,hail('c')])),['a','b','c']);
  assert.deepEqual(ids(q.update([a,b,hail('c'),hail('d')])),['b','c','d'],'a fourth pushes the oldest out');
});
test('a line the server ends early leaves the box at once, and the next one still shows',()=>{
  const q=createMissionHailQueue({wallNow:()=>100}),a=hail('a');
  assert.deepEqual(ids(q.update([a])),['a']);
  assert.equal(q.update([hail('a',0)]).message,undefined);
  assert.deepEqual(ids(q.update([hail('a',0),hail('b')])),['b']);
  // Heard while the box could not show it, and ended before it could.
  q.update([hail('b',0),hail('c')],false);
  assert.equal(q.update([hail('c',0)]).message,undefined);
});
test('each line leaves when its own event expires',()=>{
  let wall=100;const q=createMissionHailQueue({wallNow:()=>wall});
  q.update([hail('a',300)]);assert.deepEqual(ids(q.update([hail('b',600)])),['a','b']);
  wall=300;assert.deepEqual(ids(q.update([])),['b']);wall=600;assert.equal(q.update([]).message,undefined);
});

test('the 15-second Quadrant 14 settlement replaces the opening and acknowledgement without crowding out other hails',()=>{
  let wall=1200;
  const q=createMissionHailQueue({wallNow:()=>wall});
  const battle='battle-gthar_approach-evacuation-flight-0';
  const open=hail(battle+'-open',21200),ack=hail(battle+'-ack',34900),thanks=hail(battle+'-thanks',35000);
  const mission=hail('run:escort:open'),other=hail('battle-gthar_approach-evacuation-flight-1-open');
  assert.deepEqual(ids(q.update([open,mission,other])),[open.id,mission.id,other.id]);
  wall=14900;
  assert.deepEqual(ids(q.update([ack])),[mission.id,other.id,ack.id]);
  wall=15000;
  const result=q.update([thanks]);
  assert.deepEqual(ids(result),[mission.id,other.id,thanks.id]);
  assert.equal(result.started,true);
  assert.deepEqual(ids(q.update([open,ack,thanks])),[mission.id,other.id,thanks.id]);
});

test('opening and support hails hidden during a dialogue yield to the closing phase',()=>{
  const q=createMissionHailQueue({wallNow:()=>100});
  const battle='battle-proxima-commerce-raid-2';
  const mission=hail('run:patrol:ack'),other=hail('battle-proxima-commerce-raid-3-open');
  const closed=hail(battle+'-closed');
  q.update([mission,hail(battle+'-open'),other,hail(battle+'-ack'),closed],true,true);
  q.update([],false);
  const result=q.update([]);
  assert.deepEqual(ids(result),[mission.id,other.id,closed.id]);
  assert.equal(result.started,true);
});

test('an out-of-order opening or support hail cannot replace a live settlement or sound the cue',()=>{
  const q=createMissionHailQueue({wallNow:()=>100});
  const battle='battle-proxima-commerce-raid-2',thanks=hail(battle+'-thanks');
  q.update([thanks]);
  const result=q.update([hail(battle+'-open'),hail(battle+'-ack')]);
  assert.deepEqual(ids(result),[thanks.id]);
  assert.equal(result.started,false);
});
test('ambient chatter can follow an opener and yields to newer chatter and personal feedback',()=>{
  const q=createMissionHailQueue({wallNow:()=>100});
  const battle='battle-proxima-commerce-raid-0';
  const [open,first,second,help,ack,thanks]=['open','chatter-1','chatter-2','help','ack','thanks'].map(stage=>hail(battle+'-'+stage));
  assert.deepEqual(ids(q.update([open])),[open.id]);
  assert.deepEqual(ids(q.update([first])),[first.id]);
  assert.deepEqual(ids(q.update([second])),[second.id]);
  assert.deepEqual(ids(q.update([help])),[help.id]);
  assert.deepEqual(ids(q.update([ack])),[ack.id]);
  assert.deepEqual(ids(q.update([thanks])),[thanks.id]);
});
test('reduced chatter retains an opening and major events even when routine chatter arrives in the same packet',()=>{
  const q=createMissionHailQueue({wallNow:()=>100});
  const battle='battle-proxima-commerce-raid-0';
  const open=hail(battle+'-open'),routine=hail(battle+'-chatter-1');
  assert.deepEqual(ids(q.update([open,routine],true,false,'reduced')),[open.id]);
  const loss=hail(battle+'-chatter-2',1e9,{channel:'battle',faction:'earth',event:'loss'});
  assert.deepEqual(q.update([loss],true,false,'reduced').message.lines,[{
    id:loss.id,speaker:loss.speaker,text:loss.text,channel:'battle',faction:'earth',event:'loss',
  }]);
  const closed=hail(battle+'-closed',1e9,{channel:'battle',event:'victory'});
  assert.deepEqual(ids(q.update([closed],true,false,'reduced')),[closed.id]);
  const reply=hail(battle+'-ack',1e9,{channel:'direct'});
  assert.deepEqual(ids(q.update([reply],true,false,'reduced')),[closed.id,reply.id]);
  assert.deepEqual(ids(q.update([reply],true,false,'off')),[reply.id]);
});
test('chatter never crowds a flight transmission out of the three-line radio',()=>{
  const q=createMissionHailQueue({wallNow:()=>100});
  const chatter=hail('battle-proxima-commerce-raid-0-chatter-1');
  const hails=[hail('request'),hail('warning'),hail('orders')];
  q.update(hails);
  const result=q.update([chatter]);
  assert.deepEqual(ids(result),hails.map(row=>row.id));
  assert.equal(result.started,false);
});
test('lines that arrive together show together, urgent and newest kept past the limit',()=>{
  const q=createMissionHailQueue({wallNow:()=>100});
  assert.deepEqual(ids(q.update([hail('a'),hail('b')])),['a','b']);
  const burst=[hail('c',1e9,{urgent:true}),...Array.from({length:MAX_LINES+1},(_,i)=>hail('d'+i))];
  const shown=ids(q.update(burst));
  assert.equal(shown.length,MAX_LINES);assert.equal(shown[0],'c','the urgent line is kept');assert.equal(shown.at(-1),'d'+MAX_LINES,'the newest line is kept');
});
test('the hail closes when its event expires on the server, not on a client timer',()=>{
  let wall=100;const q=createMissionHailQueue({wallNow:()=>wall});
  assert.deepEqual(ids(q.update([hail('a',500)])),['a']);
  wall=499;assert.deepEqual(ids(q.update([])),['a']);
  wall=500;assert.equal(q.update([]).message,undefined);
});
test('a dismissed hail closes at once and is not replayed; the next event shows as it arrives',()=>{
  const q=createMissionHailQueue({wallNow:()=>100});
  assert.deepEqual(ids(q.update([hail('a')])),['a']);q.dismiss();
  assert.equal(q.update([hail('a')]).message,undefined,'dismissed lines are never replayed');
  assert.deepEqual(ids(q.update([hail('a'),hail('b')])),['b'],'after closing, only new lines show');
});
test('events heard while docked show on leaving if still live; expired ones never play',()=>{
  let wall=100;const q=createMissionHailQueue({wallNow:()=>wall});
  assert.equal(q.update([hail('a',1000)],false).message,undefined);
  wall=500;const out=q.update([],true);assert.deepEqual([ids(out),out.started],[['a'],true]);
  q.update([hail('b',600)],false);wall=700;assert.equal(q.update([],true).message,undefined,'expired while hidden: never plays');
});
test('expired or malformed events never play; reset clears the box',()=>{
  const q=createMissionHailQueue({wallNow:()=>100});
  assert.equal(q.update([{id:'x',speaker:'S',text:'Late',expiresAt:100},{id:'y',text:'bad',expiresAt:300}]).message,undefined);
  assert.deepEqual(ids(q.update([hail('z')])),['z']);q.reset();assert.equal(q.update([]).message,undefined);
});
test('refresh and reconnection do not replay a seen event; pilot and world histories are isolated',()=>{
  const records=new Map(),storage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)},event={id:'run:node:customs',speaker:'Patrol',text:'Prepare for inspection.',expiresAt:500};
  const make=()=>createMissionHailQueue({storage,wallNow:()=>100});const q=make();q.setIdentity({worldId:'main',pilotId:'pilot-a'});assert.equal(q.update([event]).started,true);
  const reloaded=make();reloaded.setIdentity({worldId:'main',pilotId:'pilot-a'});assert.equal(reloaded.update([event]).message,undefined);
  reloaded.setIdentity({worldId:'test',pilotId:'pilot-a'});assert.equal(reloaded.update([event]).started,true);
});
test('a line that another one comes over stays under it until there has been time to read it',()=>{
  const earlier=createEarlierLines(),line=(id,words,extra)=>hail(id,1e9,{text:Array(words).fill('word').join(' '),...extra});
  const long=line('long',25),short=line('short',3),chatter=line('battle-x-chatter-1',5),names=rows=>rows.map(row=>row.id);
  assert.deepEqual(names(earlier([long],long,0)),[]);
  assert.deepEqual(names(earlier([long,short],short,3000)),['long'],'cut off after 3 s: it stays');
  assert.deepEqual(names(earlier([long,short,chatter],short,9000)),['long'],'battle chatter never stands there');
  assert.deepEqual(names(earlier([long,short],short,10500)),[],'read by now');
  const last=line('last',2);assert.deepEqual(names(earlier([short,last],last,4000)),['short'],'even a short line gets a few seconds');
});
