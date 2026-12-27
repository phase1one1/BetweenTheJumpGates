import assert from 'node:assert/strict';
import test from 'node:test';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {heard} from './rules.mjs';
import {createWorldWatch} from '../playtest/world-watch.mjs';
import {instructionIn,panelText,contraryIn} from '../playtest/instruction.mjs';
import {exitOf,mechanicsOf,paceOf,reachOf,signatureOf} from '../playtest/mechanics.mjs';
import {neighboursBefore,openTo,ordersOf} from './orders.mjs';
import {ownerFlights} from './owner-log.mjs';
import {edgesOf} from '../playtest/mission-routes.mjs';
import {applyRules} from './ledger.mjs';
import {beyond,budgets,handsOff,instruction,repeats,world} from './rules.mjs';
import {sheetScale,sheetsOf,stretches,tokensOfImage,transcript} from './packet-text.mjs';
import {viewsOf} from './place-views.mjs';
import {paceFor,pilotsOwn,slower} from './pace.mjs';
import {plotInOptional,sheetOf,stepLines} from './sheet.mjs';
import limits from './limits.json' with {type:'json'};
import waivers from './waivers.json' with {type:'json'};

// A mission of three steps: fly there, wait for a clock, go home. Small worlds, one fault at a time.
const mission=(middle,more={})=>({id:'test-mission',title:'Test',version:2,start:'out',nodes:{
  out:{title:'Out',objective:{type:'travel',systemId:'epsilon',position:[0,0,0],radius:200},onSuccess:'middle'},
  middle:{title:'Middle',onSuccess:'home',...middle},home:{title:'Home',objective:{type:'dock',systemId:'epsilon',portId:'station'},onSuccess:'success'},...more}});
const flight=(steps,hands,extra={})=>({player:'fighter',status:'success',seconds:steps.at(-1).to,steps:steps.map(row=>({status:'active',ended:'done',...row})),hands,watch:{shots:[],still:[],detectors:{},reached:{}},...extra});
const three=(seconds,hands,extra)=>flight([{at:0,node:'out'},{at:20,node:'middle'},{at:20+seconds,node:'home',to:40+seconds}],[{at:0,what:'flies to',of:'',seconds:20},...hands,{at:20+seconds,what:'flies to',of:'',seconds:20}],extra);
const saw=row=>row.blocks.map(block=>block.saw).join('\n');

test('waiting for a clock is measured from when the pilot is ready, and fighting is not waiting',()=>{
  const definition=mission({objective:{type:'wait',seconds:50}}),run=what=>budgets({definition,runs:[three(50,[{at:20,what,of:'',seconds:50}])],limits});
  assert.match(saw(run('watches')),/waited 50 s for a clock/);assert.equal(run('fights').blocks.length,0);
});
test('a clock is no wait when letting go of the controls loses the step',()=>{
  const definition=mission({objective:{type:'wait',seconds:28},onFailure:'lost'},{lost:{title:'Lost',objective:{type:'dock',portId:'station'},onSuccess:'failure'}});
  const flown=three(28,[{at:20,what:'watches',of:'',seconds:28}]),off=ended=>{const row=three(28,[],{player:'pauser',pauses:[{at:20,to:80}]});row.steps[1].ended=ended;return row;};
  // Seen in this step, and caught a few seconds into the next one.
  const late=three(28,[],{player:'pauser',pauses:[{at:20,to:80}]});late.steps.push({...late.steps[2]});late.steps[2]={...late.steps[1],at:48,ended:'failed'};late.steps[3].at=60;
  const middle=runs=>budgets({definition,runs,limits}).blocks.filter(row=>row.step==='middle').length;
  assert.equal(middle([flown]),1);assert.equal(middle([flown,off('failed')]),0);assert.equal(middle([flown,off('done')]),1);assert.equal(middle([flown,late]),0);assert.equal(handsOff({definition,runs:[late],limits}).blocks.length,0);
});
test('holding still for a scan has its own, shorter limit',()=>{
  const definition=mission({objective:{type:'scan',group:'wreck',radius:200,duration:18,maxSpeed:25}});
  const run=reached=>budgets({definition,runs:[three(30,[{at:20,what:'flies to',of:'',seconds:30-reached},{at:50-reached,what:'scans',of:'',seconds:reached}],{watch:{shots:[],still:[],detectors:{},reached:{middle:50-reached}}})],limits});
  assert.match(saw(run(18)),/stay still or stay put for 18 s/);assert.equal(run(12).blocks.length,0);
});
test('the owner’s own flight counts when it is the slower one',()=>{
  const definition=mission({objective:{type:'wait',seconds:5}}),runs=[three(5,[{at:20,what:'watches',of:'',seconds:5}])],log=seconds=>[{nodes:[{nodeId:'middle',seconds}]}];
  assert.match(saw(budgets({definition,runs,limits,log:log(45)})),/the owner waited 45 s/);assert.equal(budgets({definition,runs,limits,log:log(6)}).blocks.length,0);
});
test('a flown step that nobody flew blocks, and a scene does not',()=>{
  const definition=mission({objective:{type:'wait',seconds:5},onFailure:'lost'},{lost:{title:'Lost',objective:{type:'dock',portId:'station'},onSuccess:'failure'}});
  const found=budgets({definition,runs:[three(5,[])],limits});assert.equal(found.blocks.length,1);assert.match(saw(found),/“Lost”: nobody has flown it/);
});
test('only words from the owner waive a limit',()=>{
  const definition=mission({objective:{type:'wait',seconds:50}}),runs=[three(50,[{at:20,what:'watches',of:'',seconds:50}])],given=words=>budgets({definition,runs,limits,waivers:[{mission:'test-mission',step:'middle',words}]});
  assert.equal(given('').blocks.length,1);assert.equal(given('It should be still.').blocks.length,0);assert.equal(given('It should be still.').waived.length,1);
});
test('a step that ends well for a pilot who touches nothing',()=>{
  const definition=mission({objective:{type:'wait',seconds:30},onFailure:'lost'},{lost:{title:'Lost',objective:{type:'dock',portId:'station'},onSuccess:'failure'}});
  const run=(ended,at=20)=>{const row=three(30,[],{player:'pauser',pauses:[{at,to:at+60}]});row.steps[1].ended=ended;return handsOff({definition,runs:[row],limits});};
  assert.match(saw(run('done')),/ended well after 30 s for a pilot who touched nothing/);assert.equal(run('failed').blocks.length,0);
  assert.equal(run('done',40).blocks.length,0,'he did his part first, then let go');
  const same=mission({objective:{type:'wait',seconds:30},failWhen:{flag:'dark',equals:true},onSuccess:'after',onFailure:'after'},{after:{title:'After',objective:{type:'dock',portId:'station'},onSuccess:'success'}});
  const row=three(30,[],{player:'pauser',pauses:[{at:20,to:80}]});row.steps[1].ended='done';
  const both=handsOff({definition:same,runs:[row],limits});assert.equal(both.blocks.length,0,'lost and won lead on alike');assert.equal(both.notes.length,1);
});
test('a step that a clock ends and that cannot go wrong',()=>{
  const given=(seconds,more)=>handsOff({definition:mission({objective:{type:'wait',seconds},...more},{lost:{title:'Lost',objective:{type:'dock',portId:'station'},onSuccess:'failure'}}),runs:[three(seconds,[])],limits});
  assert.match(saw(given(31)),/whatever the player does/);assert.equal(given(8).blocks.length,0,'a short pause');assert.equal(given(31,{onFailure:'lost'}).blocks.length,0,'it can go wrong');
});
test('a step that every pilot who tries fails',()=>{
  const definition=mission({objective:{type:'smuggle',cargo:'x',detectorGroup:'guards'}}),run=(ended,seed,more={})=>{const row=three(30,[],{seed,...more});row.steps[1].ended=ended;return row;},found=(...runs)=>beyond({definition,runs}).blocks.length;
  assert.match(saw(beyond({definition,runs:[run('failed',1),run('failed',2)]})),/nobody finished it\. Of 2 test pilots who tried, 2 lost it and 0 were left hanging/);assert.equal(found(run('failed',1),run('done',2)),0);
  assert.equal(found(run('failed',1),run('failed',1)),0,'one flight under two names');assert.equal(found(run('failed',1),run('failed',2,{job:{letFail:['middle']}})),0,'told to let it go wrong');
});
test('a step in which every pilot who tries is left hanging blocks, whatever the ledger says',()=>{
  const definition=mission({objective:{type:'wait',seconds:5}}),stuck=(seed,more={})=>flight([{at:0,node:'out'},{at:20,node:'middle',ended:'open',to:900}],[{at:20,what:'flies to',of:'',seconds:880}],{seed,status:'unfinished',...more});
  const rules=runs=>applyRules({definition,definitions:[definition],runs,log:[],limits,waivers:[],cardOf:()=>null},[]).flatMap(rule=>rule.blocks.map(row=>row.kind+' '+row.step));
  assert.deepEqual(rules([stuck(1),stuck(2),stuck(3)]),['not flown home','nobody finished middle']);
  assert.ok(!rules([stuck(1),stuck(2,{stopped:'it crashed'})]).some(row=>/finished/.test(row)),'a flight that broke off says nothing');
  assert.match(saw(budgets({definition,runs:[stuck(1)],limits})),/“Middle”: nobody has flown it to its end/);
});
test('a ward that is crippled leads on, and the step it leads to is one of the mission',()=>{
  const lead={title:'Lead',objective:{type:'dock',portId:'station'},onSuccess:'success'},definition=mission({objective:{type:'escort',group:'a'},onDisabled:'lead'},{lead});
  assert.equal(exitOf(definition,'middle',['lead']),'failed');assert.ok([...reachOf(definition).all].includes('lead'));assert.ok(edgesOf(definition,'middle').some(edge=>edge.to==='lead'));
  assert.ok([...reachOf(missionDefinitions.find(row=>row.id==='ch3-shadow-dancing')).all].includes('recoverSorelCase'));
});

// ---- the world, recorded ----
const place=(id,x,more={})=>({id,name:id,x,y:0,z:0,yaw:0,hull:100,maxHull:100,hullId:'omega',missionEntity:true,missionRun:'r',...more});
function watched(ships,each,node={objective:{type:'wait',seconds:60}}){
  const watch=createWorldWatch(),me={id:'me',x:0,y:0,z:0,yaw:Math.PI/2,hull:100},room={traffic:ships,shots:[],pilots:new Map([['me',me]]),targets:[]};
  const run={id:'r',groups:{fleet:{ids:ships.map(ship=>ship.id),systemId:'here'}}},screen={view:'flight',marks:{},ships:[],line:()=>''};
  for(let i=0;i<300;i++){const time=i*.2,state={systemId:'here',pilots:[me],traffic:ships};each?.({time,i,world:room,run,state});watch.look({time,screen,step:'middle',run,node,truth:{state,pilotId:'me',region:new Map([['here',room]])}});}
  return world({definition:mission({objective:{type:'wait',seconds:60}}),runs:[{steps:[{node:'middle'}],watch:watch.data}],limits});
}
const shoots=(owner,x=500)=>({i,world:room})=>{if(i%10===0)room.shots=[{id:i+1,ownerId:owner,x,y:0,z:0,weaponId:'pulse'}];};
test('an armed ship that hangs still in a battle, and the ones that may',()=>{
  const gunner=place('gunner',900),idle=place('idle',1500),fires=shoots('gunner');
  assert.match(saw(watched([gunner,idle],fires)),/1 armed ship in the battle neither moved nor fired .*\(idle\)/);
  assert.equal(watched([gunner,place('mover',1500)],row=>{fires(row);row.world.traffic[1].x+=2;}).blocks.length,0,'a ship under way');
  const cutting={objective:{type:'wait',seconds:60},events:[{trigger:{kind:'posted',group:'boarders',seconds:60}}]},craft=more=>[gunner,place('craft',1500,{missionGroup:'boarders',...more})];
  assert.equal(watched(craft({missionAnchored:true}),fires,cutting).blocks.length,0,'a craft that cuts through the hull at its post');
  assert.equal(watched(craft({}),fires,cutting).blocks.length,1,'one that never got there');
  for(const [name,more] of Object.entries({wreck:{disabled:true},'laid up':{unlit:true},freighter:{armed:false}}))assert.equal(watched([gunner,place(name,1500,more)],fires).blocks.length,0,name);
  assert.equal(watched([place('a',900),place('b',1500)]).blocks.length,0,'no battle');
});
test('a shot from nobody, from too far away to see, and from a ship in view',()=>{
  assert.match(saw(watched([],shoots('ghost'))),/shots came from nobody/);
  assert.match(saw(watched([place('sniper',400000,{armed:false})],row=>{shoots('sniper')(row);row.world.impacts=[{id:row.i+1,ownerId:'sniper',targetId:'me',layer:'hull'}];})),/came from the sniper, 400 km away.*hit the player/);
  assert.equal(watched([place('sniper',400000,{armed:false})],shoots('sniper')).blocks.length,0,'a fight between others, far away');
  const comes=place('sniper',400000,{armed:false});
  assert.equal(watched([comes],row=>{shoots('sniper')(row);if(row.i>5){comes.x=0;comes.y=0;comes.z=600;row.world.impacts=[{id:row.i+1,ownerId:'sniper',targetId:'me',layer:'hull'}];}}).blocks.length,0,'it fired at others from afar and hits the player when it is close');
  assert.equal(watched([],row=>{row.world.sites=[{id:'port'}];shoots('station:port:gun-1')(row);}).blocks.length,0,'the guns of a station');
  assert.match(saw(watched([],shoots('station:elsewhere:gun-1'))),/came from nobody/);
  assert.equal(watched([place('gunner',900)],shoots('gunner')).blocks.length,0);
});
test('ships that the mission holds back may hang still, but not in a bombardment',()=>{
  const fires=shoots('gunner'),fleet=()=>[place('gunner',900),place('held',1500,{missionHold:true})],calm=watched(fleet(),fires);assert.equal(calm.blocks.length,0);assert.match(calm.notes.join(),/holds back/);
  assert.match(saw(watched(fleet(),row=>{fires(row);row.run.fallingFire={node:'middle',shots:[{id:1+Math.floor(row.i/10)}]};},{objective:{type:'wait',seconds:60},fallingFire:{systemId:'here'}})),/\(held\)/);
  // Fired by a ship in view: nothing is wrong with the shots, and the others hang there all the same.
  const seen=until=>watched([place('gunner',900,{missionGroup:'guns'}),place('held',1500,{missionHold:true})],row=>{row.run.groups.guns={ids:['gunner'],systemId:'here',config:{ships:[{}]}};fires(row);if(row.time<until)row.run.fallingFire={node:'middle',shots:[{id:1+Math.floor(row.i/10)}]};},{objective:{type:'wait',seconds:60},fallingFire:{systemId:'here',by:'guns'}});
  assert.match(saw(seen(60)),/^“[^”]*”: 1 armed ship .*\(held\)\.$/);
});
test('a line on the radio that another pushes off before it can be read',()=>{
  const words=Array(30).fill('word').join(' '),goodbye='Na’Toth Open channel '+words+' ×',by=(text,radio)=>heard({definition:mission({objective:{type:'wait',seconds:60},hails:[{speaker:'Na’Toth',text}]}),runs:[{player:'fighter',seconds:60,steps:[{at:0,node:'middle'}],radio}],limits}),given=(...radio)=>by(words,radio);
  assert.match(saw(given({at:5,text:goodbye,until:5.6},{at:5.6,text:'Na’Kesh Open channel Come. ×',until:9})),/Na’Toth.*0\.6 s and needs 10 s\. Na’Kesh came over it/);
  assert.equal(given({at:5,text:goodbye,until:16},{at:16,text:'Na’Kesh Open channel Come.',until:20}).blocks.length,0,'long enough');
  const under=speaker=>given({at:5,text:goodbye,until:5.6,under:10},{at:5.6,text:speaker+' Open channel Come.',until:20}).blocks.map(row=>row.kind);assert.deepEqual([under('Na’Kesh'),under('Na’Toth')],[['talked over'],[]],'it stood under the next one: another kind, and none when she goes on herself');
  assert.equal(by('Reading your hold now. Hold still.',[{at:5,text:'Na’Toth Open channel Reading your hold now. Hold still. ×',until:5.3,under:5},{at:5.3,text:'Na’Kesh Open channel Come.',until:20}]).blocks.length,0,'a few words are read under the next line');
  assert.equal(by('Another line.',[{at:5,text:goodbye,until:5.6},{at:5.6,text:'Na’Kesh Open channel Come.',until:20}]).notes.length,1,'a passing ship said it, not the mission');
  assert.equal(given({at:5,text:goodbye,until:5.6},{at:5.6,text:'Na’Kesh Open channel Come.',until:9},{at:9,text:goodbye,until:30}).blocks.length,0,'it came back');
});
test('fire from above and a strike on a planet need a ship that does it',()=>{
  const falls=({i,run})=>{run.fallingFire={node:'middle',shots:[{id:1+Math.floor(i/10)}]};},node=by=>({objective:{type:'wait',seconds:60},fallingFire:{systemId:'here',...(by&&{by})}});
  assert.match(saw(watched([],falls,node())),/fire that falls from above came from nobody/);
  assert.equal(watched([place('bomber',900)],falls,node('fleet')).blocks.length,0);
  const strikes=from=>({run,state})=>{run.bodyStrikes=[{id:'s',by:'fleet'}];state.bodyStrikes=[{id:'s',kind:'bombard',...(from&&{from:[900,0,0]})}];};
  assert.match(saw(watched([],strikes(false))),/a strike on the planet came from nobody/);assert.equal(watched([place('bomber',900)],strikes(true)).blocks.length,0);
});
test('a detector that never notices anybody',()=>{
  const row=(most,noticed)=>world({definition:mission({objective:{type:'smuggle',detectorGroup:'guards'}}),runs:[{steps:[{node:'middle'}],watch:{shots:[],still:[],reached:{},detectors:{middle:{name:'patrol',most,noticed,closest:900,seconds:30}}}}],limits});
  assert.match(saw(row(0,false)),/the patrol never noticed anybody/);assert.equal(row(.2,true).blocks.length,0);
});

test('a line that tells the player what to do begins with a verb and names something',()=>{
  for(const text of ['Hide beneath the battleship.','Land at Centauri Prime','Destroy the fighters (0 / 3)','Don’t let the patrol finish a scan','Centauri Prime · Fly to the marker']) assert.ok(instructionIn(text),text);
  assert.equal(instructionIn('Wait 31 s'),'Wait 31 s','an order in its own right');
  for(const text of ['Priority line · Zagros','The gate lane','Centauri Prime','Approach to Narn','Move away','Catch it, don’t kill it','','Stand by'])assert.equal(instructionIn(text),null,text);
  const screen={line:area=>({dispatch:'The gate lane · Narn',assignment:'Hold the line · Dock at Narn'}[area])};
  assert.equal(panelText(screen,['The gate lane','Hold the line']),'Narn\nDock at Narn');
  assert.equal(panelText({line:area=>({assignment:'5.3 · Find the ship · Narn'}[area])},['5.3 · Find the ship']),'Narn','a title in two parts');
  const definition=mission({objective:{type:'wait',seconds:5}}),run=told=>({steps:[{node:'middle',told}]});
  assert.equal(instruction({definition,runs:[run('Priority line')]}).blocks.length,1);assert.equal(instruction({definition,runs:[run('Priority line'),run('Follow the lead ship')]}).blocks.length,0);
});
test('what a step is, from its definition',()=>{
  assert.equal(paceOf({objective:{type:'wait',until:{eventFired:'turns'}},events:[{id:'turns',trigger:{kind:'elapsed',after:90}}]}),'clock');
  assert.equal(paceOf({objective:{type:'wait',until:{groupDown:'raiders'}}}),'pilot');assert.equal(paceOf({objective:{type:'wait',seconds:20,position:[0,0,0],radius:300}}),'hold');
  assert.deepEqual(mechanicsOf({objective:{type:'smuggle',cover:{group:'a'}}}),['hide against a ship']);
  assert.equal(signatureOf({objective:{type:'destroy',group:'a'}}),'');
  const definition=mission({objective:{type:'wait',seconds:5},onFailure:'home'});assert.equal(exitOf(definition,'middle',['home']),'done','a step that goes on the same way did not go wrong');
});

// ---- real missions ----
const real=id=>missionDefinitions.find(row=>row.id===id);
test('every mission’s steps have a pace and a line, and every chapter an order',()=>{
  for(const row of missionDefinitions.filter(row=>['campaign','arc'].includes(row.kind)))for(const id of reachOf(row).all)assert.ok(['clock','hold','pilot'].includes(paceOf(row.nodes[id])),row.id+'/'+id);
  for(const chapter of [1,2,3,4,5]){const {main,orders}=ordersOf(chapter,missionDefinitions);assert.ok(orders.length>0);for(const {order,left} of orders)assert.deepEqual([...order,...left].sort(),[...main].sort());}
});
test('an order never plays a mission before what it needs',()=>{
  for(const {order} of ordersOf(5,missionDefinitions).orders)for(const [at,id] of order.entries())assert.ok(openTo(real(id),{resolved:new Set(order.slice(0,at)),year:2262,known:new Set(order)}),id);
  assert.ok(neighboursBefore('ch5-fall',missionDefinitions).includes('ch5-movements'));
});
test('a repeat of the mission before is found, and a written reason lifts it',()=>{
  const hide={title:'Hide',objective:{type:'smuggle',cargo:'x',cover:{group:'a'},detectorGroup:'b'},onSuccess:'success'},make=(id,requirements)=>({id,title:id,kind:'campaign',chapter:1,requirements,start:'hide',nodes:{hide}});
  const definitions=[make('one',{}),make('two',{resolved:['one']}),make('three',{resolved:['two']})],of=(definition,repeats1)=>repeats({definition,definitions,cardOf:()=>repeats1&&{repeats:repeats1}});
  assert.match(saw(of(definitions[1])),/as “Hide” in one does/);assert.equal(of(definitions[0]).blocks.length,0);assert.equal(of(definitions[1],{hide:'This time the ship moves.'}).blocks.length,0);
});
test('the chapter sheet holds every step and every line of the story',()=>{
  const text=sheetOf(1);for(const row of missionDefinitions.filter(row=>row.chapter===1))for(const id of reachOf(row).all){const node=row.nodes[id];assert.ok(text.includes(node.title??id),row.id+'/'+id);if(node.text)assert.ok(text.includes(node.text.replace(/\s*\n+\s*/g,' ').trim().slice(0,60)),row.id+'/'+id);}
  assert.ok(Array.isArray(plotInOptional(5,missionDefinitions).rows));
});
test('only the owner’s flights of the same version count',()=>{
  const definition={id:'m',version:3},rows=[{missionId:'m',version:3,nodes:[]},{missionId:'m',version:2,nodes:[]},{missionId:'n',version:3,nodes:[]}];
  assert.deepEqual(ownerFlights(definition,rows),{rows:[rows[0]],others:1});
});
test('the waiver list holds the owner’s words',()=>{for(const row of waivers){assert.ok(real(row.mission)?.nodes[row.step]);assert.ok(row.words?.trim());}});

// ---- the packet ----
const grey=value=>Array(20).fill(value),film=(count,small)=>Array.from({length:count},(_,i)=>({at:5*(i+1),data:String(i),more:i%2?['a','b']:[],small:grey(small(i))}));
test('the sheets keep every picture and stay within what a reader should pay',()=>{
  const moments=film(240,i=>i%2*90),scale=sheetScale(moments,3,70000),sheets=sheetsOf(moments,scale,String);
  assert.ok(sheets.reduce((sum,sheet)=>sum+tokensOfImage(sheet.width,sheet.height),0)<=70000);assert.equal(sheets.flatMap(sheet=>sheet.frames).length,240+240);
});
test('a stretch in which nothing happens is shown as one, with every moment of it and its length',()=>{
  const moments=film(20,i=>i<4?i*50:200),rows=stretches(moments);assert.equal(rows.length,5);assert.equal(rows[4].still.length,15);
  const sheets=sheetsOf(moments,.5,at=>at+' s');assert.match(sheets.flatMap(sheet=>sheet.titles).map(row=>row.text).join(),/25 s to 100 s: the picture hardly changes for 75 seconds/);
  assert.equal(sheets.flatMap(sheet=>sheet.frames).filter(frame=>/ s$/.test(frame.label)&&+frame.data>=0).length,20,'none is left out');
  assert.ok(stretches(film(40,i=>i*2)).filter(row=>row.still).every(row=>row.still.length<=3),'a slow drift is a change');
});
test('the words keep every line once, and say when nothing is new',()=>{
  const row=(at,radio,job='The lane')=>({at,view:'flight',marks:['Gate · '+at+' km'],parts:[['dispatch',job],['flightRadio',radio],['speed',at+' m/s']]});
  const text=transcript([row(1,'Vir Open channel Hello.'),row(2,'Vir Open channel Goodbye.'),row(5,''),row(10,''),row(15,''),row(20,'','The gate')],20);
  assert.match(text,/0:01 {2}Radio: Vir: Hello\./);assert.match(text,/0:02 {2}Radio: Vir: Goodbye\./);assert.equal(text.split('Job: The lane').length,2);assert.match(text,/0:10 to 0:15 {2}nothing new to read/);assert.match(text,/0:20\n {2}Job: The gate/);assert.doesNotMatch(text,/dispatch|flightRadio/);
  assert.match(transcript([row(1,'','a'),row(5,'','a')],5,[{at:2.1,text:'Vir Open channel Short. ×'},{at:2.6,text:'Lyta Open channel Longer.'}]),/0:02 {2}Radio: Vir: Short\.\n0:02 {2}Radio: Lyta: Longer\./);
});
test('the judge is told what was the pilot’s own doing',()=>{
  const told=pilotsOwn({job:{pace:{a:{look:40}}},hands:[{at:70,what:'watches',of:'',seconds:12},{at:90,what:'fights',of:'Raider',seconds:30}],log:[{at:5,what:'turns back to the gate'},{at:20,what:'turns to look at Unknown ship'}]},[{step:'a',title:'The gate',from:0,seconds:60,owner:100}]).join('\n');
  assert.match(told,/0:00 .*under 90 m\/s for up to 40 s/);assert.match(told,/the owner took 100 s/);assert.match(told,/0:05 .*turns back/);assert.match(told,/0:20 .*turns to look at Unknown ship/);assert.match(told,/1:10 .*12 s it gave no orders/);assert.doesNotMatch(told,/1:30/);
});
test('the reader’s pilot takes the owner’s time',()=>{
  const definition={nodes:{a:{objective:{type:'travel'}},b:{objective:{type:'choice'}},c:{objective:{type:'travel'}}}},run={seconds:100,steps:[{node:'a',at:0,objective:'travel'},{node:'b',at:40,objective:'choice'},{node:'c',at:45,objective:'travel'}]};
  const pace=paceFor(run,{a:80,b:30,c:40},definition);assert.ok(pace.a.berth>0&&pace.a.share<1);assert.equal(pace.b.read,29);assert.equal(pace.c,undefined,'he was slower than the owner already');
  assert.ok(slower({a:{share:.8}},{seconds:50,steps:[{node:'a',at:0,ended:'done',objective:'travel'}]},{a:100}).a.look>=45);
});
test('a place is seen from six sides, all looking at it, and never from under the ground',()=>{
  const at={x:100,y:50,z:0},up=[.6,.8,0],from={x:at.x+900,y:at.y+1200,z:300};
  for(const surface of [false,true]){
    const views=viewsOf({at,from,state:{sites:[{kind:'port',surface,...at,departure:up}]}});assert.equal(views.length,6);
    for(const view of views){const d=[at.x-view.at.x,at.y-view.at.y,at.z-view.at.z],nose=[Math.sin(view.at.yaw)*Math.cos(view.at.pitch),Math.sin(view.at.pitch),Math.cos(view.at.yaw)*Math.cos(view.at.pitch)];
      assert.ok(Math.abs(d[0]*nose[0]+d[1]*nose[1]+d[2]*nose[2]-view.metres)<1,view.name+' looks at it');if(surface)assert.ok(-(d[0]*up[0]+d[1]*up[1]+d[2]*up[2])>0,view.name+' is above the ground');}
    const [left,right,behind]=views.slice(3).map(view=>[view.at.x-at.x,view.at.y-at.y,view.at.z-at.z]);assert.ok(Math.hypot(left[0]-right[0],left[1]-right[1],left[2]-right[2])>1000&&Math.hypot(left[0]-behind[0],left[1]-behind[1],left[2]-behind[2])>800,'from different sides');
  }
});
test('a ship that hangs still behind the pilot is a note',()=>{
  const row=watched([place('gunner',900),place('behind',-1500)],shoots('gunner'));
  assert.equal(row.blocks.length,0);assert.match(row.notes.join(),/did not look: .*behind/);
});
test('a screen that says to fly on to a pilot who has to keep still',()=>{
  const screen=lines=>({line:area=>({approachHint:'+ W to approach',resumeObjective:'Navigate to Writ of Ash',...lines})[area]});
  assert.equal(contraryIn(screen({scanReadout:'Scanning Writ of Ash · 9 s left'})),'Navigate to Writ of Ash + W to approach');
  assert.equal(contraryIn(screen({scanReadout:'Scanning Writ of Ash · hold still · 9 s left'})),null);assert.equal(contraryIn(screen({approachHint:''})),null);
  const definition=mission({objective:{type:'scan',seconds:20}}),run={steps:[{node:'middle',at:0,told:'Scan the wreck',contrary:'Navigate to it + W to approach'}]};
  assert.match(saw(instruction({definition,runs:[run]})),/has to keep still, and the screen never says so/);
});
test('the chapter sheet gives a reader what the player gets: radio in flight, what happens on screen, endings, and no retired mission',()=>{
  const definition={id:'t',nodes:{a:{title:'A',text:'x',enter:[{type:'spawn',group:'liner',ships:[{name:'Liner'}]}],alert:'Mind the gap.',timeout:60,
    hails:[{speaker:'Control',text:'Come in.',systemId:'sol',trigger:{kind:'presence'},when:{flag:'f',equals:'v'}}],
    events:[{id:'loss',after:12,trigger:{kind:'elapsed'},effects:[{type:'scriptedStrike',group:'liner',kind:'internal'}],hail:{speaker:'Escort',text:'She’s gone.'}}],
    choices:[{id:'c',label:'Go',next:'success',epilogue:'It ended.'}]}}};
  const text=stepLines(definition,'a').join('\n');
  for(const part of ['Appears: Liner','Mind the gap.','Time limit: 60 s','Control (only if f is v): Come in.','Liner blows up from inside [12 s in]','Escort: She’s gone.','Ending: It ended.'])assert.ok(text.includes(part),part);
  for(const row of missionDefinitions.filter(row=>row.retired))assert.ok(!sheetOf(row.chapter).includes('('+row.id+')'),row.id);
});
