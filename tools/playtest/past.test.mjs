import assert from 'node:assert/strict';
import test from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {clock} from './browser.mjs';
import {openRoom} from './room.mjs';
import {activityLog,doing,fatesOf,minutes,totals} from './activity.mjs';
import {contradictions,review} from './agency.mjs';
import {changes,page} from './compare.mjs';
import {linesOfFlights} from '../review/flights.mjs';
import {CHARACTERS,berth,casesOf,compactOf,offersFor,preferOf,sayCase,walkTo} from './past.mjs';
import {deadKeys,payoffSites,promisesOf,tally} from './promises.mjs';
import {missionById} from './mission-start.mjs';
import {worthOf} from './worth.mjs';

const pilotOf=(room,id)=>[...room.region.values()].map(world=>world.pilots.get(id)).find(Boolean);
async function after(character,mission,save=true){
  const room=await openRoom({seed:1,clock,save}),link=room.connect({name:'Newcomer',loadoutId:'meridian-courier'},()=>{});
  return {room,id:link.sessionId,story:mission?walkTo(room.region,link.sessionId,character,mission):[],leave(){link.leave();return room.saved();}};
}
test('a character has the past it would have made, and it survives the save',async()=>{
  const order=await after('order','ch3-severed-dreams'),{region}=order.room,pilot=pilotOf(order.room,order.id);
  assert.ok(order.story.length>10&&order.story.every(row=>row.status==='success'));
  // The marks come from the answers: nobody set them.
  assert.equal(pilot.account.patrons.compact,'vorlon');assert.equal(region.missionGraph.year,2260);assert.equal(region.missionGraph.flags['ch1.ruskHidden'],true);assert.ok(pilot.account.missionResults.length>5);
  const again=await after('order',null,order.leave()),back=pilotOf(again.room,again.id);
  assert.equal(back.account.patrons.compact,'vorlon');assert.deepEqual(again.room.region.missionGraph.flags,region.missionGraph.flags);assert.ok(offersFor(again.room.region,again.id).some(row=>row.id==='ch3-severed-dreams'&&row.eligible));
  const set=berth(again.room.region,again.id,missionById('ch3-severed-dreams'));assert.equal(set.newShip,true);assert.equal(back.docked,true);assert.equal(back.account.patrons.compact,'vorlon');
  // The ship it was given survives the save too, whatever is bolted to it: every chapter's ship, one after another.
  let one=again;for(const mission of ['ch2-geometry','ch3-shadow-dancing','ch4-long-night','ch5-tragedy']){berth(one.room.region,one.id,missionById(mission));const {loadoutId}=pilotOf(one.room,one.id);one=await after('order',null,one.leave());assert.equal(pilotOf(one.room,one.id).loadoutId,loadoutId,mission);}
  one.leave();
});
test('the characters part: one signs with each patron, and one does only the story',async()=>{
  const dark=await after('ambition','ch3-severed-dreams'),plain=await after('mixed','ch3-severed-dreams');
  assert.equal(pilotOf(dark.room,dark.id).account.patrons.compact,'shadow');
  // The story says which compact it ends with. Whoever goes back on his, or never signed, has none.
  assert.deepEqual([dark,plain].map(({story})=>compactOf(story)),[[{compact:'shadow'}],[]]);assert.deepEqual(compactOf([]),[]);
  assert.ok(plain.story.every(({mission})=>['campaign','compact'].includes(missionById(mission).kind)));
  for(const row of missionDefinitions.filter(row=>!row.retired))for(const character of Object.keys(CHARACTERS))assert.ok(preferOf(character,row).every(label=>typeof label==='string'));
  dark.leave();plain.leave();
});
test('a mission behind a gossip case: its pilot has solved the case, and a review says that nobody played it',async()=>{
  const behind=missionDefinitions.filter(row=>!row.retired&&casesOf(row).length);assert.ok(behind.length);
  for(const wanted of behind){
    const room=await after('order',wanted.id),{story}=room;assert.ok(offersFor(room.room.region,room.id).some(row=>row.id===wanted.id&&row.eligible),wanted.id);
    assert.ok(!story.some(row=>row.mission===wanted.id));for(const {id} of casesOf(wanted))assert.equal(pilotOf(room.room,room.id).account.word.cases[id].solved,'right');
    room.leave();
  }
  assert.match(linesOfFlights({judged:[{run:{name:'order',player:'fighter',start:{solved:casesOf(behind[0]).map(sayCase)}},verdict:{usable:true}}],thrown:[],resting:[]}).join('\n'),/Set before the flights: the gossip case “.*” is solved beforehand, not played/);
});
test('payoffs: a line nothing can turn on is dead, and a shown line is counted for the pilot who saw it',()=>{
  const definition=(id,nodes)=>({id,title:id,nodes}),choose=(...choices)=>({title:'Q',objective:{type:'choice'},choices});
  const mark=(id,value,consequence)=>({id,label:id,consequence,next:'success',effects:[{type:'flag',key:'x',value}]});
  const early=definition('early',{q:choose(mark('a',1,'It will remember.'),mark('b',2,'Somebody might pay for it one day.'))});
  const late=definition('late',{s:{title:'S',objective:{type:'choice'},voices:[1,3].map(equals=>({speaker:'Mara',text:'A line for the pilot who did number '+equals,when:{flag:'x',equals}}))}});
  const all=[early,late],sites=payoffSites(all),rows=promisesOf(all,sites);
  assert.deepEqual([...deadKeys(all,sites)],['flag:x=3']);assert.equal(rows.find(row=>row.id==='a').sites.length,1);assert.equal(rows.find(row=>row.id==='b').sites.length,0);assert.ok(rows.find(row=>row.id==='b').says);
  const seen=tally(sites,[{name:'order',missions:[{mission:'late',nodes:new Set(['s']),words:'alineforthepilotwhodidnumber1',offered:new Set(),groups:new Set(),flags:{x:1}}]}]);
  assert.deepEqual(sites.map(site=>seen.get(site.id).shown),[1,0]);assert.deepEqual(sites.map(site=>seen.get(site.id).passed),[1,1]);assert.deepEqual(sites.map(site=>seen.get(site.id).held),[1,0]);
});
const step=(at,title,objective,status='active',more={})=>({at,title,objective,status,system:'sol',panel:'',scene:'',...more});
const run=more=>({mission:'m',player:'fighter',name:'main',seed:1,version:1,title:'M',status:'success',done:'result screen',seconds:200,steps:[],choices:[],hands:[],said:[],sent:[],ships:[],diedIn:[],quiet:[],worth:[],deaths:0,threatSeconds:0,firstContact:null,...more});
const found=(id,...runs)=>review(runs).find(row=>row.id===id).findings.length;
test('agency: each rule speaks on its fault and is silent beside it',()=>{
  const steps=[step(0,'Out','travel'),step(50,'Guard','escort'),step(150,'Home','choice'),step(190,'Over','complete','success')];
  assert.equal(found('idle-wins',run({player:'idle',idleFrom:60,steps})),1);assert.equal(found('idle-wins',run({player:'idle',idleFrom:60,steps,status:'failure'})),0);
  assert.equal(found('not-needed',run({player:'idle',idleFrom:60,steps})),1);
  // A pilot who does nothing and is caught has not done the step.
  const caught=[step(0,'Out','travel'),step(50,'Hide','smuggle','active',{ended:'failed'}),step(150,'Caught','travel')];assert.equal(found('not-needed',run({player:'idle',idleFrom:55,steps:caught})),0);
  const tried=ended=>run({steps:[step(0,'Hide','smuggle','active',{node:'hide',ended}),step(90,'Caught','travel','active',{node:'caught',ended:'done'})]});
  assert.equal(found('beyond',tried('failed'),tried('failed')),1);assert.equal(found('beyond',tried('failed'),tried('done')),0);assert.equal(found('beyond',{...tried('failed'),player:'idle'}),0,'a pilot told to do nothing proves nothing');
  const quiet=wards=>run({player:'follower',steps,wards});assert.equal(found('silent-escort',quiet({Barge:60})),1);assert.equal(found('silent-escort',quiet({Barge:0})),0);
  const press=(count,offered=['Go on'])=>Array.from({length:count},(_,i)=>({at:155+i*5,label:offered[0],offered}));
  assert.equal(found('one-button',run({steps,choices:press(4)})),1);assert.equal(found('one-button',run({steps,choices:press(3)})),0);assert.equal(found('one-button',run({steps,choices:press(6,['A','B'])})),0);
  const died=at=>run({steps:[step(0,'Chase','travel'),step(100,'There','dock')],diedIn:[{at,step:'Chase',objective:'travel',since:0}]});
  assert.equal(found('done-by-dying',died(98)),1);assert.equal(found('done-by-dying',died(40)),0);
  const ended=(fate,epilogue)=>run({steps,ships:[{name:'Centauri courier',fate}],result:{epilogue}});
  assert.equal(found('false-ending',ended('destroyed','The courier got away.')),1);assert.equal(found('false-ending',ended('left','The courier got away.')),0);assert.equal(found('false-ending',ended('alive','The courier was destroyed.')),1);
  const line={at:1,step:'Home',speaker:'Mara',text:'You hid a man for me once, and I have not forgotten it.'};
  assert.equal(found('line-lost',run({sent:[line]})),1);assert.equal(found('line-lost',run({sent:[line],said:[{at:2,area:'missionDock',text:'Home. '+line.text}]})),0);
});
test('a story that undoes itself is found, and one that only moves on is not',()=>{
  const says=(mission,scene)=>run({mission,steps:[step(0,'S','choice','active',{scene})]});
  assert.equal(contradictions([says('a','Narn is free.'),says('b','You sneak past the occupation patrols.')]).found.length,1);
  assert.equal(contradictions([says('a','You sneak past the occupation patrols.'),says('b','Narn is free.')]).found.length,0);
  const wronged=run({mission:'a',choices:[{label:'Sell them',at:1,forks:2,offered:['x','y'],shown:'Delenn will remember'}],result:{remembers:[{name:'Delenn',remember:'-'}]}}),kind=run({mission:'b',sent:[{at:1,step:'S',speaker:'Delenn',text:'Thank you. You kept faith.'}]});
  assert.equal(contradictions([wronged,kind]).found.length,1);assert.equal(contradictions([kind,wronged]).found.length,0);
  // Somebody an answer leans on, whom this pilot has never been told about. Her own message beside the question introduces nobody.
  const asks=scene=>run({mission:'c',steps:[step(0,'S','choice','active',{scene,words:'Nella Orr, by message: “It is my only proof.”'})],sent:[{at:1,step:'S',speaker:'Nella Orr, by message',text:'It is my only proof.'}],choices:[{node:'s',label:'Hand it over',at:3,forks:2,offered:['x','y'],shown:''}],worth:[{node:'s',answers:[{label:'Hand it over',says:'Nella loses her only proof.'},{label:'Keep it',says:''}]}]});
  assert.equal(contradictions([asks('Roke wants the list.')]).found[0]?.check,'stranger');assert.equal(contradictions([asks('Roke wants the list. Nella Orr, who looks for the missing, gave it to you.')]).found.length,0);
});
test('hands: what the pilot does is named, a flicker is not, and two versions are set side by side',()=>{
  const screen=(more={})=>({view:'flight',ships:[],line:id=>more[id]??'',marks:more.marks??{}}),at=(label,x=640)=>({x,y:360,label});
  assert.equal(doing(screen({marks:{mission:at('Protect · Barge · 400 m')}}),{following:{}},'escort').what,'escorts');assert.equal(doing(screen({marks:{mission:at('Protect · Barge · 3 km')}}),{following:{}},'escort').what,'flies to');assert.equal(doing(screen({marks:{target:at('Target · Raider · 3 km')}}),{engaged:true},'down').what,'chases');
  assert.equal(doing(screen({marks:{mission:at('Mission · Gate · 9 km')}}),{following:{}},'travel').what,'flies to');assert.equal(doing(screen(),{},'wait').what,'watches');
  const log=activityLog();for(let time=0;time<130;time+=.2)log.look(time,{what:time<60?'escorts':time<60.6?'watches':time<61?'escorts':'chases',of:''});
  assert.deepEqual(log.rows.map(row=>row.what),['escorts','chases']);assert.equal(minutes(log.rows,130).length,3);assert.ok(totals(log.rows)[0].seconds>=60);
  const fates=new Map();fatesOf(fates,{traffic:[{id:1,name:'Barge',missionRole:'protect',missionRun:'r',hull:0}],targets:[{id:2,name:'Passer-by',hull:5}]});assert.deepEqual([...fates.values()],[{name:'Barge',side:'ward',fate:'destroyed'}]);
  const before=run({hands:[{at:0,what:'escorts',of:'Barge',seconds:180}],worth:worthOf(missionById('ch1-chrysalis'))}),now=run({version:2,hands:[{at:0,what:'chases',of:'Raider',seconds:90},{at:90,what:'watches',of:'',seconds:60}],worth:worthOf(missionById('ch1-chrysalis'))});
  assert.match(changes(before,now)[0],/before: escorts\. .*now: chases/);assert.match(page(before,now,['old','new']),/90 cr, civilian -3|90 cr, earth \+8/);
});
