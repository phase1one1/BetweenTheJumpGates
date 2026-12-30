// 4.1 Falling Toward Apotheosis step by step, through the real mission and the real tick: who is told and what it costs, and whom the two sides leave
// alone. The lane after that is in chapter4-apotheosis-lane.test.mjs; chapter4-apotheosis-flown.test.mjs flies whole lanes by the controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {atTheScale,answers,mission,NIGHT,BOATS,RAIDERS,nodes,ring,beside,fly,over,toWarn,tell,allIn,noFight,compact,until} from './chapter4-apotheosis-support.mjs';
import {place,prepare} from './mission-autoplay-support.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';

test('the answer at the dock decides whether the pilot may still choose: only a Vorlon captain who kept silent is asked to hold, and still can warn',()=>{
  for(const answer of answers){const c=toWarn(atTheScale(answer));assert.equal(c.run.node,answer==='silent'?'warnSilent':'warn',answer);
    assert.equal(c.view().radio?.dead,true);assert.ok(c.line(/Turn round and come to the g…$/));}
});
test('the three ships: the panel names each, each answers in her own voice close by and turns for the gate, and the last answer is not lost with the step',()=>{
  const c=toWarn(atTheScale('listed'));
  const rows=c.view().objectives.map(row=>JSON.stringify(row)).join();
  for(const name of ['Steady Hand','Deep Nine','Small Lamp'])assert.ok(rows.includes(name),name+' is on the list: '+rows.slice(0,400));
  for(const group of BOATS){tell(c,group);assert.ok(c.heard[0].has(c.said.find(row=>row.id.endsWith('told-'+group)).text),group+' is heard');}
  fly(c,()=>c.run.node!=='warn',2);
  assert.equal(c.run.node,'eclipse','nobody left to tell: the step is over');
  for(const group of BOATS){const ship=c.ship(group);assert.ok(!ship||ship.missionDeparted||ship.missionRoute.gateDeparture,group+' makes for the gate');}
});
test('told ships are through the gate at the count; one nobody told is lost, and Kel’Rosh says so by name',()=>{
  for(const told of [[],['clinic'],['barge','school'],BOATS]){
    const c=toWarn(atTheScale('listed'));for(const group of told)tell(c,group);
    until(c,'shot',()=>{noFight(c);over(c)();});
    until(c,'tally',()=>{noFight(c);beside(c.pilot,c.ship(NIGHT));});
    fly(c,()=>c.run.node==='home',45,()=>beside(c.pilot,{x:2700,y:0,z:1900}));
    for(const group of BOATS)assert.equal(!!c.said.find(row=>row.text===({clinic:'The clinic boat isn’t on the plot. Thirty-four.',barge:'The barge isn’t on the plot. Sixty-one.',school:'The school boat isn’t on the plot. Forty.'})[group]),!told.includes(group),told+' '+group);
    assert.equal(!!c.line(/I counted them twice/),told.length===3);assert.equal(!!c.line(/keep the line open/),told.length<3);assert.equal(c.flags['ch4.coopSurvivors'],told.length<3?'half':'full','whether everybody got away');
  }
});
/** The next mission on the same region: where the fleet's orders for this pilot come from. */
function orderInFour2(c){
  const next=missionDefinitions.find(row=>row.id==='ch4-into-the-fire'),meeting=next.nodes.lift.objective,definitions=[c.def,next],state=c.state,held=compact(c.pilot);
  prepare(c.region,next,c.pilot);assert.equal(compact(c.pilot),held,'the set-up leaves the compact as 4.1 left it');
  place(c.region,c.pilot,next.offer.systemId,{portId:next.offer.portId});advanceMissionSystem(c.region,.5,definitions);
  assert.ok(missionOrder(c.region,c.pilot,{action:'accept',missionId:next.id,offerRevision:state.worldRevision},definitions),state.notice);
  const run=state.runs.at(-1);
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},definitions),state.notice);
  place(c.region,c.pilot,meeting.systemId,{position:meeting.position});
  for(let i=0;i<6&&run.node==='lift';i++)advanceMissionSystem(c.region,.5,definitions);
  return run.node;
}
test('a Vorlon captain: silence and the drill keep the compact, a warning at the dock or in flight ends it at the next dock and not before; then Ivanova has a place for him in 4.2, where Quill has one for the captain who kept his',()=>{
  for(const [answer,inFlight,ends] of [['silent',false,false],['drillV',false,false],['silent',true,true],['warned',false,true]]){
    const c=toWarn(atTheScale(answer));
    if(inFlight)tell(c,'clinic');else if(answer!=='silent')tell(c,'clinic');
    assert.equal(compact(c.pilot),'vorlon','still his in the air: '+answer);
    assert.equal(!!c.flags['ch4.warnedInFlight'],inFlight);
    until(c,'eclipse');fly(c,()=>c.driver.seconds>c.began('eclipse')+26,40,over(c));
    const hostile=group=>c.ships(group).some(ship=>ship.missionHostile);
    assert.equal(c.ships('raid-b')[0].hullId,ends?'vorlon-fighter':'shadow-fighter',answer+' '+inFlight);
    assert.equal(hostile('vorlon-wing'),false);assert.equal(c.ships('vorlon-wing').length>0,!ends,'the Vorlons fly beside the captain they still trust');
    // He leaves the lane and docks at Babylon 5.
    until(c,'home',()=>{noFight(c);beside(c.pilot,c.ship(NIGHT));},200);
    place(c.region,c.pilot,'epsilon',{portId:'station'});fly(c,()=>c.run.node==='count',5);
    c.choose('count');c.choose('report');fly(c,()=>false,.3);
    assert.equal(c.run.stage,'success');assert.equal(compact(c.pilot)==='vorlon',!ends,answer+': '+compact(c.pilot));
    assert.equal(orderInFour2(c),ends?'lastOrderN':'lastOrderV',answer);
  }
});
test('each answer pays what its card says, on top of the fee',()=>{
  for(const [answer,extra] of [['silent',240],['paying',300],['jammed',250]]){
    const c=allIn(toWarn(atTheScale(answer))),before=c.pilot.account.credits;
    until(c,'home',()=>{noFight(c);beside(c.pilot,c.ship(NIGHT));},260);
    place(c.region,c.pilot,'epsilon',{portId:'station'});fly(c,()=>c.run.node==='count',5);
    c.choose('count');c.choose('report');fly(c,()=>false,.3);collectSharedRewards(c.region,c.run,c.pilot);
    assert.equal(c.pilot.account.credits-before,720+extra,answer);
  }
});
test('the captain who kept silent is shown the three ships by name and distance while he can still warn them',()=>{
  const c=toWarn(atTheScale('silent')),{guard,instruction}=c.view();
  assert.equal(c.run.node,'warnSilent');assert.deepEqual([...guard.tags].sort(),BOATS.map(group=>c.ship(group).id).sort());assert.match(instruction,/within 400 m/);
});
test('leaving the mission after a warning keeps the compact',()=>{
  const c=toWarn(atTheScale('silent',{pilots:2}));tell(c,'clinic');
  c.run.members=c.run.members.filter(member=>member.id!==c.pilot.legalId);
  place(c.region,c.pilot,'epsilon',{portId:'station'});c.all.shift();
  until(c,'home',()=>{noFight(c);beside(c.all[0],c.ship(NIGHT));},300);
  assert.equal(compact(c.pilot),'vorlon');
});
test('two pilots, both sworn to the Vorlons: only the one whose lights warned a ship loses the compact',()=>{
  const c=toWarn(atTheScale('silent',{pilots:2,compacts:['vorlon','vorlon']})),[one,two]=c.all;
  tell(c,'clinic',two);
  until(c,'home',()=>{noFight(c);beside(one,c.ship(NIGHT));beside(two,c.ship(NIGHT),400);},260);
  for(const pilot of c.all)place(c.region,pilot,'epsilon',{portId:'station'});
  fly(c,()=>c.run.node==='count',5);c.choose('count');c.choose('report');fly(c,()=>false,.3);
  assert.equal(compact(one),'vorlon');assert.notEqual(compact(two),'vorlon');
});
test('the same number of fighters comes for the transports whoever flies, and only the side of a standing compact spares the pilot',()=>{
  const counts=new Set();
  for(const [answer,mine,theirs] of [['listed'],['silent','vorlon','shadow'],['drillV','vorlon','shadow'],['jammed','shadow','vorlon'],['warned']]){
    const c=toWarn(atTheScale(answer));until(c,'eclipse');
    fly(c,()=>c.driver.seconds>c.began('eclipse')+37,45,over(c));
    const raiders=RAIDERS.flatMap(c.ships),all=[...raiders,...['duel-vorlon','duel-shadow','vorlon-wing','shadow-wing'].flatMap(c.ships)];
    counts.add(raiders.length+'/'+all.length);
    assert.ok(raiders.every(ship=>ship.missionHostile));
    const sides=side=>new Set(all.filter(ship=>ship.hullId===side+'-fighter').map(ship=>!!ship.missionHostile));
    if(mine){assert.deepEqual([...sides(mine)],[false],answer);assert.deepEqual([...sides(theirs)],[true],answer);}
    else for(const side of ['vorlon','shadow'])assert.deepEqual([...sides(side)],[true],answer);
    // Nobody appears on top of the pilot or a transport.
    for(const spawn of nodes.eclipse.events.flatMap(event=>event.effects).filter(effect=>effect.type==='spawn'&&effect.hostile))assert.ok(Math.hypot(...spawn.position.map((v,i)=>v-ring[i]))>3000);
  }
  assert.equal(counts.size,1,[...counts].join());
});
