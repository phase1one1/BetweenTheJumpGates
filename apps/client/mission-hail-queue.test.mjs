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

test('a line that stood small under another one until its time was up still gets four seconds on top; an urgent one does not wait for it',()=>{
  const earlier=createEarlierLines(),line=(id,words,extra)=>hail(id,1e9,{text:Array(words).fill('word').join(' '),...extra});
  const long=line('long',30),short=line('short',8),next=line('next',20),alarm=line('alarm',8,{urgent:true});
  assert.equal(earlier.lead([long],0).id,'long');assert.equal(earlier.lead([long,short],500).id,'long');
  assert.equal(earlier.lead([long,short],6100).id,'short');
  assert.equal(earlier.lead([long,short,next],6300).id,'short','it has only just come up');assert.equal(earlier.lead([short,next],10200).id,'next');
  assert.equal(earlier.lead([next,alarm],10400).id,'alarm');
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
  const sent=[mission,hail(battle+'-open'),other,hail(battle+'-ack'),closed];
  q.update(sent,true,true);
  q.update(sent,false);
  const result=q.update(sent);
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
  wall=500;const out=q.update([hail('a',1000)],true);assert.deepEqual([ids(out),out.started],[['a'],true]);
  q.update([hail('b',600)],false);wall=700;assert.equal(q.update([hail('b',600)],true).message,undefined,'expired while hidden: never plays');
});
test('a jump, a dock or a lost ship ends the calls that were on the screen, and one the pilot has left behind never shows',()=>{
  const q=createMissionHailQueue({wallNow:()=>100}),lane=hail('lane');
  assert.deepEqual(ids(q.update([lane])),['lane']);
  assert.equal(q.update([],false).message,undefined);
  assert.equal(q.update([]).message,undefined,'not back in hyperspace');
  assert.equal(q.update([lane]).message,undefined,'nor when the server still sends it');
  q.update([hail('late')],false);assert.equal(q.update([]).message,undefined,'it came during the jump, from the system behind the ship');
  assert.deepEqual(ids(q.update([hail('here')])),['here']);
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

test('a line the engine writes by itself stands under a story line until that has been read, and never waits unseen',()=>{
  const earlier=createEarlierLines(),line=(id,words,extra)=>hail(id,1e9,{text:Array(words).fill('word').join(' '),...extra});
  const news=line('news',25),order=line('order',8,{automatic:true}),story=line('story',6),names=rows=>rows.map(row=>row.id);
  assert.equal(earlier.lead([news],0).id,'news');
  assert.equal(earlier.lead([news,order],2000).id,'news','the news keeps its place');
  assert.deepEqual(names(earlier([news,order],news,2000)),['order'],'and the other line is on the screen at once');
  assert.equal(earlier.lead([news,order],10500).id,'order','once there has been time to read the news');
  assert.equal(earlier.lead([news,order,story],10600).id,'story','a story line goes over it at once');
  const next=createEarlierLines();next.lead([news],0);
  assert.equal(next.lead([news,order,story],3000).id,'news');
  assert.equal(next.lead([news,order,story],4000).id,'story','and before it, when both wait');
  const last=createEarlierLines();last.lead([news],0);
  assert.equal(last.lead([news,{...order,urgent:true}],3000).id,'order','urgent goes first');
});
test('two story lines in the same instant take turns, a few seconds each, and the second is on the screen meanwhile',()=>{
  const earlier=createEarlierLines(),line=(id,words,extra)=>hail(id,1e9,{text:Array(words).fill('word').join(' '),...extra});
  const a=line('a',30),b=line('b',30),c=line('c',30),lead=(lines,now)=>earlier.lead(lines,now)?.id;
  assert.equal(lead([a,b],0),'a','the one that came first');
  assert.deepEqual(earlier([a,b],a,0).map(row=>row.id),['b']);
  assert.equal(lead([a,b],5900),'a');
  assert.equal(lead([a,b],6000),'b','a long line gives way after six seconds and stays under it');
  assert.deepEqual(earlier([a,b],b,6000).map(row=>row.id),['a']);
  assert.equal(lead([a,b],19000),'b','it never comes back over the newer one');
  const three=createEarlierLines(),order=[];
  for(let t=0;t<=12000;t+=500){const id=three.lead([a,b,c],t).id;if(order.at(-1)?.id!==id)order.push({id,t});}
  assert.deepEqual(order,[{id:'a',t:0},{id:'b',t:4000},{id:'c',t:10000}],'with two waiting the turns are shorter');
});
test('an urgent line goes over an ordinary one at once, once, and two urgent ones do not bury each other',()=>{
  const earlier=createEarlierLines(),lead=(lines,now)=>earlier.lead(lines,now)?.id;
  const calm=hail('calm'),grid=hail('grid',1e9,{urgent:true}),hit=hail('hit',1e9,{urgent:true}),news=hail('news');
  lead([calm],0);assert.equal(lead([calm,grid],200),'grid');
  assert.equal(lead([calm,grid,hit],300),'grid');assert.equal(lead([calm,grid,hit],4200),'hit');
  assert.equal(lead([grid,hit,news],8200),'news','an urgent line that has been read does not hold the box for as long as it is live');
});
test('a line that a shot took off the screen comes back only while it has not been read, and never over a newer one',()=>{
  const earlier=createEarlierLines(),lead=(lines,now)=>earlier.lead(lines,now)?.id,people=hail('people'),points=hail('points');
  lead([people],0);lead([],1000);
  assert.equal(lead([people,points],3000),'points','the new line first');
  const again=createEarlierLines();again.lead([people],0);again.lead([],1000);
  assert.equal(again.lead([people],3000).id,'people');
  again.lead([],3500);assert.equal(again.lead([people],5000),undefined,'there was time to read it');
});
test('the queue passes on which lines are automatic',()=>{
  const q=createMissionHailQueue({wallNow:()=>0});
  assert.deepEqual(q.update([hail('a'),hail('b',1e9,{automatic:true})]).message.lines.map(line=>!!line.automatic),[false,true]);
});
