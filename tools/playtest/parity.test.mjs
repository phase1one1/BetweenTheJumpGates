// The parts of the parity work that need no flight: what the pilot notices, what it takes as an order, how far two sets of fights are apart,
// and what counts as a change between two versions of a mission.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSenses} from './senses.mjs';
import {createListener,ordersIn} from './orders.mjs';
import {area,distance} from './parity/distance.mjs';
import {loggedFights} from './parity/fights.mjs';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {differences} from './changes.mjs';
import {judge,judgeDifficulty,trust} from './trust.mjs';
import {randomFrom} from './session.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const view=({shield=100,armor=100,hull=100,radar=[],collision=''}={})=>({own:{shield,armor,hull},radar,line:id=>id==="collisionWarning"?collision:""});
test('a badly hurt pilot breaks off, comes back with its shield, and does not break off untouched',()=>{
  const me=createSenses(randomFrom(1)),radar=[{type:'hostile',ahead:true,range:900}];
  me.see(view({radar}),0);assert.equal(me.breaksOff(view(),0),false);
  me.see(view({shield:0,armor:20,hull:30,radar}),1);assert.equal(me.breaksOff(view(),1),true,'hit, and little left');
  me.see(view({shield:40,armor:20,hull:30,radar}),5);assert.equal(me.breaksOff(view(),5),true,'the shield is not back yet');
  me.see(view({shield:70,armor:20,hull:30,radar}),8);assert.equal(me.breaksOff(view(),8),false,'goes back into the fight');
  // Out of their reach is far enough: it does not run for the edge of the system.
  const far=createSenses(randomFrom(1));far.see(view({radar}),0);far.see(view({shield:0,armor:20,hull:30,radar}),1);assert.equal(far.breaksOff(view(),1),true);
  far.see(view({shield:20,armor:20,hull:30,radar:[{type:'hostile',ahead:false,range:3200}]}),6);assert.equal(far.breaksOff(view(),6),false);
  const quiet=createSenses(randomFrom(1));quiet.see(view({shield:0,armor:10,hull:20}),0);quiet.see(view({shield:0,armor:10,hull:20}),5);
  assert.equal(quiet.breaksOff(view(),5),false,'nobody has hit it');
  const without=createSenses(randomFrom(1),new Set());without.see(view(),0);without.see(view({shield:0,armor:0,hull:20}),1);assert.equal(without.breaksOff(view(),1),false);
});
test('a pilot weaves when a missile is nearly there, not while it is far, and only one who can',()=>{
  const marked=(range,x=700)=>({...view(),marks:{missile:{label:`Incoming missile · ${range} m`,x,y:300,edge:false}}});
  const fly=able=>{const me=createSenses(randomFrom(1),able),when=[];for(let i=0;i<16;i++){const time=i*.2,screen=marked(3000-900*time);me.see(screen,time);if(me.weaves(time))when.push([time,me.keys(['KeyW'],time,true)]);}return when;};
  const when=fly(new Set(['missile']));assert.ok(when[0][0]>1.4,'not from the first sight of it');assert.equal(when[0][1].length,3,'sideways and up or down, with the thrust as it was');assert.ok(new Set(when.map(row=>row[1][1])).size>1,'to both sides');
  assert.deepEqual(fly(new Set()),[]);
});
test('a pilot under steady fire weaves out of the line, and then flies steadily for a while',()=>{
  const me=createSenses(randomFrom(1),new Set(['beam'])),turns=[];
  for(let i=0;i<30;i++){const screen={...view({shield:100-i*3}),marks:{target:{label:'Target · 900 m',x:600,y:360,edge:false}}};me.see(screen,i*.2);turns.push(!!me.weaves(i*.2));}
  assert.equal(turns[1],false,'one hit is no reason');assert.ok(turns.includes(true));assert.ok(turns.slice(turns.indexOf(true)).includes(false),'goes back to it');
});
test('a pilot slows down near the enemy, and more to turn when it is out of view',()=>{
  const at=speed=>{const me=createSenses(randomFrom(3),new Set(['pace','range']));me.see({...view(),line:id=>id==='speed'?speed+' m/s':id==='speedLimit'?'690 m/s':''},0);return me;};
  const fastest=(range,unseen)=>{for(let speed=0;speed<690;speed+=10)if(at(speed).throttle(range,unseen).includes('KeyB'))return speed;};
  assert.ok(fastest(800)<fastest(4000),'near: slower');assert.ok(fastest(2000,true)<fastest(4000),'out of view: slower');
  assert.equal(createSenses(randomFrom(3),new Set()).throttle(800),null);
});
test('the collision line is answered a moment late, away from the side it names',()=>{
  const me=createSenses(randomFrom(1)),warned=view({collision:'COLLISION · 2.1 s · left'});
  me.see(warned,10);assert.deepEqual(me.keys(['KeyW'],10.1,false),['KeyW']);
  me.see(warned,10.6);assert.deepEqual(me.keys(['KeyW'],10.6,false),['KeyB','KeyD']);
  me.see(view(),11);assert.deepEqual(me.keys(['KeyW'],11,false),['KeyW']);
});
test('somebody behind matters only once the ship is hit',()=>{
  const me=createSenses(randomFrom(1)),behind=[{type:'hostile',ahead:false,range:600}];
  me.see(view({radar:behind}),0);assert.equal(!!me.stalked,false);
  me.see(view({radar:behind,shield:60}),3);assert.equal(!!me.stalked,true);
});
test('orders to this pilot are understood, and orders to others are left to them',()=>{
  const kinds=text=>ordersIn(text).map(row=>row.kind);
  assert.deepEqual(kinds('Hold your fire, Captain.'),['hold fire']);
  assert.deepEqual(kinds('Shoot out his turrets, and the station will do the rest.'),['parts']);
  assert.deepEqual(ordersIn('Shoot out a siege destroyer’s turrets to turn the grid on it.').map(({kind,about,part})=>[kind,about,part]),[['parts','a siege destroyer','turrets']]);
  assert.deepEqual(kinds('Captain, stay with the ferry!'),['stay with']);
  assert.deepEqual(kinds('Alpha Wing, stay with the cruiser.'),[]);
  assert.deepEqual(kinds('Take your time.'),[]);
  assert.deepEqual(kinds('Alpha Leader, C&C. Jumpgate active. Clear the lane.'),[]);
  assert.deepEqual(kinds('Keep the gate approach clear for the Narn.'),[]);
  assert.deepEqual(kinds('Furies is holding her fire. Give her plenty of room.'),[]);
  assert.deepEqual(kinds('The Neshara is breaking up. Get clear of her.'),['get clear']);
  assert.equal(ordersIn('Disable the small dark one. Do not destroy it.')[0].about,'the small dark one');
});
test('most orders in the hails of the game are read',()=>{
  let read=0;const visit=(value,path)=>{if(!value||typeof value!=='object')return;if(typeof value.text==='string'&&typeof value.speaker==='string'&&/hail/i.test(path))read+=ordersIn(value.text).length;for(const [key,row] of Object.entries(value))visit(row,path+'/'+key);};
  for(const mission of missionDefinitions)visit(mission.nodes,'');
  assert.ok(read>60,`${read} orders read`);
});
test('people are no further from themselves than the floor, and another crowd is',()=>{
  const random=randomFrom(3),crowd=(middle,size)=>Array.from({length:size},()=>({x:middle+random()*10,y:random()<.3?1:0}));
  const measures={x:row=>row.x,y:row=>row.y},people=crowd(20,60),alike=distance(people,crowd(20,90),measures),other=distance(people,crowd(40,90),measures);
  assert.ok(alike.total<=alike.floor*1.3,`${alike.total} against ${alike.floor}`);assert.ok(other.total>other.floor*3);
  assert.equal(area([1,2,3],[1,2,3]),0);
});
const run=(more={})=>({status:'success',done:'result screen',seconds:300,deaths:0,threatSeconds:60,quietLongest:20,steps:[{title:'Undock',status:'active',met:['Protect: Ferry · 1.2 km']},{title:'Home',status:'success',met:[]}],
  choices:[{offered:['Accept','Not now']}],sent:[{speaker:'Ferry',text:'Stay close.'}],said:[],errors:[],result:{credits:900,items:[]},...more});
const three=more=>[1,2,3].map(()=>run(more)),broken=rows=>rows.filter(row=>row.broken).length;
test('the pilot is trusted only for a kind of fight in which it was held against people, and only when everything holds',()=>{
  const row={part:'held',seeds:3,fights:32,distance:.3,floor:.35,measures:[{measure:'hit share',distance:.5,floor:.4}]};
  assert.equal(judge(row).verdict,'flies like people');
  for(const worse of [{distance:.4},{seeds:1},{measures:[{measure:'hit share',distance:.7,floor:.4}]}])assert.equal(judge({...row,...worse}).verdict,'does not fly like people',JSON.stringify(worse));
  assert.equal(judge({...row,fights:9}).verdict,'not enough data');
  const hard={fights:25,total:.3,floor:.35,rows:[{measure:'health lost',distance:.3,floor:.4}],lost:{people:.1,pilot:.1}};
  assert.equal(judgeDifficulty({...row,difficulty:{...hard,fights:9}}).verdict,'not enough data','neither a pass nor a fail');
  assert.equal(judgeDifficulty({...row,difficulty:hard}).verdict,'matches people');
  assert.equal(judgeDifficulty({...row,distance:.5,difficulty:hard}).verdict,'does not match people','as hard by luck only');
  assert.equal(judgeDifficulty({...row,difficulty:{...hard,lost:{people:0,pilot:.1}}}).verdict,'does not match people');
  assert.equal(judge(undefined).verdict,'not measured yet');
  const all=trust({rows:[{...row,part:'fit'},row]});assert.deepEqual(all.filter(one=>one.verdict==='flies like people').map(one=>one.kind),['dogfight']);
});
test('two equal versions differ in nothing',()=>assert.deepEqual(differences(three(),three()),[]));
test('what a player loses is broken; what is only different is told',()=>{
  assert.ok(broken(differences(three(),three({status:'unfinished',done:'gave up: nothing changed for ten minutes'}))));
  assert.ok(broken(differences(three(),three({choices:[{offered:['Accept']}]}))),'a button lost');
  assert.ok(broken(differences(three(),three({steps:[{title:'Undock',status:'active',met:[]},{title:'Home',status:'success',met:[]}]}))),'a mark lost');
  assert.ok(broken(differences(three(),three({said:[{area:'dock',text:'Docking refused: no permit'}]}))),'a new refusal');
  assert.ok(broken(differences(three(),three({errors:['TypeError: x']}))));
  const other=differences(three(),three({sent:[{speaker:'Ferry',text:'Stay close to me.'}],result:{credits:400,items:[]},seconds:500}));
  assert.equal(broken(other),0);assert.equal(other.length,4,JSON.stringify(other));
});
test('a time inside the spread of the seeds is no change',()=>{
  const spread=[280,320,400].map(seconds=>run({seconds})),later=[300,390,410].map(seconds=>run({seconds}));assert.deepEqual(differences(spread,later),[]);
});
test('the count of other pilots decides where a line has it, and a line without it is not taken for alone',()=>{
  const line=(minute,ship,others)=>JSON.stringify({kind:'combat',time:new Date(Date.UTC(2027,0,1,0,minute)).toISOString(),ship,seconds:60,kills:1,enemies:[{hull:'thentus',tier:'champion',count:1,killed:1}],allies:{count:0},...(others!==undefined&&{others:{count:others}})});
  const dir=mkdtempSync(join(tmpdir(),'fights-')),file=join(dir,'log.jsonl');
  try{
    writeFileSync(file,[line(1,'a'),line(1,'b'),line(20,'a',0),line(20,'b'),line(40,'a',1),line(60,'a')].join('\n'));
    const rows=loggedFights(file);
    assert.equal(rows[0].why,'somebody else fought at the same time','no count: the times say so');
    assert.equal(rows[2].why,null,'counted, and nobody was there');assert.equal(rows[2].doubt,null);
    assert.equal(rows[4].why,'another pilot was in flight');
    assert.equal(rows[5].why,null);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('rebuilt mission fights: runs apart, a loss leaves no health, company from what the row says',async()=>{
  const {company,flightsOf,match,summary}=await import('./parity/matched.mjs');
  const row=(minute,more={})=>({kind:'combat',time:`2026-12-24T20:${String(minute).padStart(2,'0')}:00.000Z`,mission:{id:'m',node:'n',version:1},attempt:1,seconds:10,kills:1,died:false,healthStart:100,healthEnd:50,weapons:{gun:{damage:60}},taken:{total:50},enemies:[{hull:'raider',count:2,killed:2}],allies:{count:0},...more});
  assert.equal(flightsOf([row(1),row(2),row(30),row(31,{attempt:2})]).length,3);
  assert.equal(company([row(1)]),null,'an older row does not say who else flew');assert.equal(company([row(1,{others:{count:0}})]),'solo');assert.equal(company([row(1,{allies:{count:2}})]),'group');
  const [step]=match([row(1),row(2)],[[row(1)],[row(1),row(2,{died:true})]]);
  assert.equal(step.values['health left'].person,.5);assert.deepEqual(step.values['health left'].pilot,[.5,0]);assert.equal(step.values['share of the kills'].person,.5);assert.equal(step.values['damage dealt a minute'].person,360);
  assert.equal(summary([step],'damage taken').within,1);
});

test('a pilot who is being hunted does not stop because the hunter asks',()=>{
  const said='Lieutenant Drusil, Palace Guard Open channel Captain, please. Cut your engines and give me one name.';
  const free=createListener();free.hear(said,1);assert.ok(free.order('hold still',5));
  const hunted=createListener();hunted.hear(said,1,[],['Avoid · Palace Guard cutter · 900 m']);assert.equal(hunted.order('hold still',5),null);
});
