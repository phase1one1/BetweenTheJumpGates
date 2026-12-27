import assert from 'node:assert/strict';
import {test} from 'node:test';
import {enlist,place,order,definitions} from './calls-flight-support.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {groupShipNames} from './mission-objective-lines.mjs';
import {park} from './cover-pilot.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {flightInTheWay} from './mission-step-rules.mjs';
import {deltaGate} from '../../content/missions/no-answer.mjs';

// The two season 5 "calls" missions, flown by the marker with the real controls (calls-flight-support.mjs).
const gate='selari_crossing',{points}=deltaGate;
function atTheGate({watch=false,...options}={}){
  const s=enlist('ch5-no-answer',options);s.choose('go');
  s.pilots.forEach((pilot,index)=>place(s.region,pilot,gate,{position:points.middle.map((v,i)=>v+(i===0?index*80:0))}));
  s.wanted=['stone','fighters'];
  const each=()=>s.fly();
  assert.ok(s.until(()=>s.run.node==='trader',200,each)!==null,'the freighter is scanned, at '+s.run.node);
  assert.ok(s.until(()=>s.run.node!=='trader',100,watch?()=>s.send(s.pilot,{brake:true}):each)!==null,'the trader is through, or shot');
  s.trader=s.run.node;
  assert.ok(s.until(()=>s.run.node==='between',60,each)!==null,'the convoy arrives, at '+s.run.node);
  return s;
}
const longestSilence=(s,node)=>{const at=s.said.filter(row=>row.node===node).map(row=>row.at);return Math.max(...at.slice(1).map((t,i)=>t-at[i]));};

test('No Answer: a pilot who stands in front of the guns gets every freighter through; the war starts anyway',()=>{
  const s=atTheGate({flags:{'ch5.flask':'told'}});
  assert.equal(s.trader,'call','standing in front of Red Knife gets the trader through');assert.ok(s.group('fair').every(ship=>ship.missionDeparted));
  assert.ok(longestSilence(s,'trader')<=20&&longestSilence(s,'call')<=20,'nobody waits in silence for the call');assert.ok(s.heard('running')&&!s.heard('ringing'));assert.ok(s.heard('away'),'the trader says that she got away');
  s.step();const marker=s.view(),to=missionNavigationObjective(marker);
  assert.equal(to?.systemId,gate,'the marker is here, not back at Babylon 5');assert.ok(marker.position&&to.siteId?.startsWith('operation-'),'and it is the place in front of the ship that calls');
  assert.equal(marker.placeName,'In front of Drazi warship Red Knife','and the marker says so');
  assert.match(marker.alert,/peace runs out/,'the step says how it is lost');
  assert.ok(s.until(()=>s.run.node!=='between',230,()=>s.fly())!==null);
  assert.equal(s.run.node,'through','once the third is away nobody has to be blocked any more');s.step();assert.match(s.view().instruction,/All three freighters are through/);assert.ok(!s.view().standoff);
  assert.ok(s.until(()=>s.run.node!=='through',14,()=>s.fly())!==null);
  assert.equal(s.run.node,'crossfire');s.step();assert.ok(['winter','valerian','stone'].every(group=>s.group(group).every(ship=>ship.missionHold)),'no gun opens before the container has burst');
  s.until(()=>false,5.2,()=>s.fly());assert.ok(s.group('container').every(ship=>ship.destroyed),'and nobody saw who fired');s.until(()=>s.group('stone').every(ship=>!ship.missionHold),1,()=>s.fly());assert.ok(s.group('stone').every(ship=>!ship.missionHold));assert.equal(s.view().clockLabel,'White Star Five can hold');assert.ok(s.view().timeLeft<=190);assert.equal(s.graph.flags['ch5.gate'],'held');
  assert.ok(s.until(()=>s.run.node!=='crossfire',245,()=>s.fly())!==null);
  assert.ok(s.heard('twelve'),'the second White Star comes for a captain who told');
  assert.ok(['pods','ninelost'].includes(s.run.node));const won=s.run.node==='pods',stars=['nine','twelve'].flatMap(group=>s.group(group));
  // The pods wait where they are until the pilot is there, and then both are aboard and no longer outside.
  const out=group=>findMissionEntities(s.region,s.run,group).find(ship=>!ship.missionDeparted),spot=out('centauripod'),berth=[spot.x,spot.y,spot.z];
  s.until(()=>false,3,()=>s.send(s.pilot,{brake:true}));const waits=out('centauripod');assert.ok(waits&&Math.hypot(waits.x-berth[0],waits.y-berth[1],waits.z-berth[2])<20,'they wait');
  s.until(()=>false,25,()=>s.send(s.pilot,{brake:true}));assert.ok(stars.every(ship=>ship.missionDeparted||ship.destroyed),'the White Stars go home too: '+won+JSON.stringify(stars.map(ship=>[ship.name,ship.disabled,ship.status])));
  assert.ok(s.until(()=>s.run.node==='whose',200,()=>s.fly())!==null,'both pods, at '+s.run.node);assert.ok(!out('drazipod')&&!out('centauripod'),'and nothing is left outside');
  const before={...s.pilot.account.missionStanding};
  s.choose('medlab');place(s.region,s.pilot,'epsilon',{portId:'station'});s.step();assert.equal(s.run.node,'report');s.choose('tell');
  assert.equal(s.run.stage,'success');
  assert.ok((s.pilot.account.missionStanding?.drazi??0)>(before.drazi??0)&&(s.pilot.account.missionStanding?.civilian??0)>(before.civilian??0));
});
test('No Answer: a pilot who only watches loses the peace early, the freighters burn, and White Star Five dies',()=>{
  const s=atTheGate({watch:true,flags:{'ch5.flask':'kept'}});assert.equal(s.trader,'traderLost','nobody stood in front of Red Knife');assert.ok(s.heard('wool')&&s.group('fair').every(ship=>!ship.missionDeparted));
  assert.ok(s.heard('ringing')&&!s.heard('running'));
  const idle=()=>s.send(s.pilot,{brake:true});
  const lasted=s.until(()=>s.run.node!=='between',230,idle);
  assert.ok(lasted!==null&&lasted<110,'it breaks early: '+lasted);assert.equal(s.run.node,'crossfireEarly');assert.equal(s.graph.flags['ch5.gate'],undefined);
  // The warships that have won their fight do not hang there while Stone Hand and the fighters go on: they circle.
  const winners=['winter','knife','memory'],over=()=>['valerian','cassian'].every(group=>s.group(group).every(ship=>ship.destroyed||ship.disabled||ship.hull<=0));
  assert.ok(s.until(over,120,idle)!==null&&s.run.node==='crossfireEarly');s.until(()=>false,8,idle);
  const from=winners.map(group=>{const [ship]=s.group(group);return [ship.x,ship.y,ship.z];});s.until(()=>false,6,idle);
  // Nor does the fight carry White Star Five away from the pilot who has to save her.
  // Her hull falls in steps, so the bar warns the pilot before her engines go.
  const [five]=s.group('nine'),shares=new Set();s.until(()=>s.heard('engines')||s.run.node!=='crossfireEarly',160,()=>{shares.add(Math.floor(five.hull/five.maxHull*10));idle();});
  assert.ok([...shares].some(share=>share>=7&&share<9)&&[...shares].some(share=>share>=4&&share<7),'she suffers in sight: '+[...shares]);
  s.until(()=>false,2,idle);if(s.run.node==='crossfireEarly'){const [star]=s.group('nine');assert.ok(Math.hypot(star.x-points.middle[0],star.y-points.middle[1],star.z-points.middle[2])<6000,'the fight stays at the gate');}
  winners.forEach((group,i)=>{const [ship]=s.group(group);assert.ok(Math.hypot(ship.x-from[i][0],ship.y-from[i][1],ship.z-from[i][2])>100,group+' keeps moving');});
  assert.ok(s.until(()=>s.run.node!=='crossfireEarly',245,idle)!==null);
  assert.ok(s.heard('third-burns'));assert.ok(s.heard('nobody')&&!s.heard('twelve'));
  assert.equal(s.run.node,'ninelost','an escort whose pilot never fires is lost');
});
test('No Answer: a wingman can hold the line while the leader leaves, and nobody is stranded',()=>{
  const s=atTheGate({extra:['w'],flags:{'ch5.flask':'told'}}),[lead,wing]=s.pilots;
  assert.ok(order(s.region,lead,{action:'leave'},s.run),s.graph.notice);
  s.until(()=>false,40,()=>s.fly(wing));
  assert.ok(s.run.standoff.meter<100&&s.run.stage==='active','one pilot holds it: '+s.run.standoff.meter);
  assert.equal(missionSystemView(s.region,lead,definitions).active?.objectives?.some(row=>row.objectiveType==='standoff')??false,false,'the marker is for those who fly it');
});
test('No Answer is offered after 5.3 until 5.5 is over',()=>{
  const s=enlist('ch5-no-answer');
  const offered=()=>{const view=missionSystemView(s.region,s.pilot,definitions);return (view.offers??view.available??[]).find(row=>row.id==='ch5-no-answer');};
  s.graph.runs.length=0;assert.ok(offered()?.eligible,'open after 5.3');
  s.graph.resolved.push('ch5-movements');assert.ok(!offered()?.eligible,'closed once 5.5 is over');
  for(const definition of definitions)assert.ok(![...definition.requirements?.resolved??[],...definition.requirements?.completed??[]].includes('side-tuesday'),definition.id+': nothing waits for the side flight');
});

const tuesday=flags=>{const s=enlist('side-tuesday',{flags:{'canon.londoEmperor':true,...flags}});s.choose('beside');s.choose('fly');return s;};
const launch=s=>{for(const interact of [true,false]){s.send(s.pilot,{interact});s.step();}assert.equal(s.pilot.docked,false);};
for(const [name,flags,node,fly,flag] of [
  ['the telepaths trust the captain: the quiet ships come',{'ch5.sera':'hidden'},'besideFriends',true,'clear'],
  ['the captain served the Corps, and flies alone',{'ch5.sera':'corps','ch1.ionaRegistered':false},'besideAlone',true,'clear'],
  ['the captain took no side and stayed at the dock: the Corps reads her engines, and they leave all the same',{},'besideAlone',false,'read']])
  test('He Left on Tuesday: '+name,()=>{
    const s=tuesday(flags);assert.equal(s.run.node,node);
    s.until(()=>false,20);assert.equal(s.group('survey').length,0,'they wait for a captain who is still docked');launch(s);
    assert.ok(s.until(()=>s.run.node!==node,240,()=>fly?s.fly():s.send(s.pilot,{brake:true}))!==null,'they go through the gate');
    assert.equal(s.graph.flags['side.tuesday'],flag,'meter '+s.run.standoff?.meter);
    assert.equal(s.heard('aside'),node==='besideFriends','the Corps ship leaves only the silent ones');
    assert.ok(s.heard('argument'),'they are not gone before the farewell');
    assert.ok(longestSilence(s,node)<=40);
    place(s.region,s.pilot,'epsilon',{portId:'station'});s.step();assert.equal(s.run.node,'crates');s.choose('tell');assert.equal(s.run.stage,'success');
  });
test('the scripted pilot arrives at full speed and still stops at a place beside it',()=>{
  const s=enlist('ch5-no-answer'),pilot=s.pilot,spot={x:pilot.x+900,y:pilot.y,z:pilot.z+300};
  place(s.region,pilot,gate,{position:[0,4000,0]});Object.assign(spot,{x:900,y:4000,z:300});Object.assign(pilot,{yaw:0,pitch:0,vz:500,speed:500});
  const there=()=>Math.hypot(pilot.x-spot.x,pilot.y-spot.y,pilot.z-spot.z)<360&&pilot.speed<80;
  assert.ok(s.until(there,40,()=>s.send(pilot,park(pilot,spot)))!==null,'it slows to turn in and does not circle');
});
test('He Left on Tuesday can be flown while 5.4 is still open, once Londo is Emperor',()=>{
  const fall=enlist('ch5-fall'),row=()=>{const view=missionSystemView(fall.region,fall.pilot,definitions);return (view.offers??view.available??[]).find(offer=>offer.id==='side-tuesday');};
  assert.ok(!row()?.eligible,'not before the battle');
  Object.assign(fall.graph.flags,{'canon.londoEmperor':true,'canon.centauriWithdrawn':true});
  assert.ok(missionOrder(fall.region,fall.pilot,{action:'accept',missionId:'side-tuesday',offerRevision:fall.graph.worldRevision},definitions),fall.graph.notice);
  assert.equal(fall.graph.runs.filter(run=>run.stage==='active').length,2);
});
test('a ship that alternative steps can spawn is one ship in the orders, and a joining wing adds to its group',()=>{
  assert.equal(groupShipNames(definitions.find(row=>row.id==='side-tuesday'),'survey'),'Survey ship Open Question');
  const wing=(join)=>({enter:[{type:'spawn',group:'wing',join,ships:[{name:'Frazi',count:2}]}]});
  assert.equal(groupShipNames({nodes:{a:wing(),b:wing(),c:wing(true)}},'wing'),'Frazi ×4');
});

test('He Left on Tuesday does not begin during the farewell flight of 5.6, and begins at the next launch after it',()=>{
  const s=tuesday({'ch5.sera':'hidden'}),fall=definitions.find(row=>row.id==='ch5-fall');
  // The other flight, as 5.6 leaves it once the pilot has said yes to Delenn.
  s.graph.runs.push({id:'other',definitionId:fall.id,title:fall.title,stage:'active',node:'escort',members:structuredClone(s.run.members),definitionSnapshot:structuredClone(fall),groups:{},cargo:{},history:[{node:'escort',at:0}],elapsed:0,flightElapsed:0,eventTimes:{},receipts:[],revision:1,policyVersion:2});
  const other=s.graph.runs.at(-1),panel=()=>missionSystemView(s.region,s.pilot,definitions,{run:s.run,raw:true}).active;
  assert.equal(flightInTheWay(s.graph,s.run,s.run.definitionSnapshot.nodes[s.run.node]),other);assert.match(panel().instruction,/Finish that flight first/);assert.equal(panel().standBy,true);
  other.stage='success';assert.equal(flightInTheWay(s.graph,s.run,s.run.definitionSnapshot.nodes[s.run.node]),undefined);
  assert.match(panel().instruction,/Stay between/);launch(s);assert.ok(s.until(()=>s.group('survey').length>0,5)!==null);
});
test('He Left on Tuesday: the silent ships ask for no protection, and the result tells what happened to the engines',()=>{
  const {nodes}=definitions.find(row=>row.id==='side-tuesday'),spawns=nodes.besideFriends.events.flatMap(event=>event.effects??[]).filter(effect=>effect.type==='spawn');
  assert.equal(spawns.length,4);assert.ok(spawns.every(effect=>effect.ships.every(ship=>ship.role==='set-piece')));
  const s=tuesday({'ch5.sera':'hidden'});launch(s);s.until(()=>s.run.node==='back',240,()=>s.send(s.pilot,{brake:true}));assert.equal(s.graph.flags['side.tuesday'],'read');
  place(s.region,s.pilot,'epsilon',{portId:'station'});s.step();s.choose('tell');assert.match(s.run.epilogue,/knows her engines/);
});
