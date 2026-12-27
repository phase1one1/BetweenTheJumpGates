// The pilot's own mistakes as they are noticed in flight (mistakes.mjs), whose fault a lost flight was (verdict.mjs), and which flights a review reads.
import assert from 'node:assert/strict';
import test from 'node:test';
import {mistakeLog,mistakeSeconds,tooLate} from './mistakes.mjs';
import {verdictOf} from './verdict.mjs';
import {atOnce,chosen,headline,linesOf,linesOfFlights} from '../review/flights.mjs';

// ---- In flight ----
const STILL={keys:[],turn:0,fires:false},PUSH={keys:['KeyW'],turn:0,fires:false},TURN={keys:['KeyB'],turn:1,fires:false};
/** One stretch of flight, five looks a second. `row(time)`: what differs from a pilot who flies to a marker 2 km away. */
function fly(seconds,row){
  const log=mistakeLog();
  for(let time=0;time<seconds;time+=.2){
    const {km=2,mark=true,lines={},ships=[],target,...more}=row(time);
    log.look({time,here:'step',systemId:'epsilon',goalSystem:'epsilon',speed:100,fighting:false,idle:false,hands:PUSH,following:true,...more,
      screen:{view:'flight',marks:{...(mark&&{mission:{label:'Mission · Yard · '+km+' km'}}),...(target&&{target:{label:target}})},ships,buttons:[],line:id=>lines[id]??''}});
  }
  return log;
}
const kinds=log=>log.rows.map(row=>row.what),only=(...args)=>kinds(fly(...args));

test('stuck: the throttle is held and nothing moves, or a hull is in the way, in a fight as well',()=>{
  const [row]=fly(20,()=>({speed:1,km:.5})).rows;
  assert.equal(row.what,'stuck');assert.equal(row.step,'step');assert.ok(row.at<1&&row.until>19);assert.match(row.saw,/throttle/);
  assert.deepEqual(only(20,()=>({speed:30,fighting:true,lines:{combatNotice:'Hull contact · Babylon 5',combatWarning:'Combat alert'}})),['stuck']);
  assert.deepEqual(only(6,()=>({speed:1,km:.5})),[],'a moment of it is nothing');
  assert.deepEqual(only(20,()=>({speed:1,km:.08,hands:{...PUSH,keys:['KeyG','KeyW']}})),[],'the approach key keeps him alongside');
});
test('hovering: nothing done although the screen offers what the job asks for',()=>{
  const still={hands:STILL,speed:0,km:.4,following:false};
  assert.deepEqual(only(40,()=>({...still,lines:{dock:'Request docking at Babylon 5 · X',dispatch:'Dock at Babylon 5 to rearm.'}})),['hovering']);
  const foe={role:'target',label:'Objective: Destroy · Green · Raider · 900 m'};
  assert.deepEqual(only(40,()=>({...still,ships:[foe]})),['hovering']);
  assert.deepEqual(only(40,()=>({...still,ships:[foe],holdsFire:true})),[],'a pilot who never shoots is not blamed for a target');
  assert.deepEqual(only(40,time=>({...still,ships:[foe],hands:{...STILL,fires:time%10<1}})),[],'he shoots now and then');
});
test('a pilot who asks for what is offered and is refused is not blamed: the mission is',()=>{
  const dock={dock:'Request docking at Babylon 5 · X',dispatch:'Dock at Babylon 5 to rearm.'},still={speed:0,km:.4,following:false},asks=time=>({...STILL,asked:time-time%2});
  const log=fly(60,time=>({...still,lines:dock,hands:asks(time)}));assert.deepEqual(kinds(log),[]);assert.match(log.untold[0].saw,/offered “Request docking.*kept asking/);
  const lost={mission:'m',version:1,player:'fighter',seed:1,status:'unfinished',done:'no progress',seconds:60,mistakes:log.rows,untold:log.untold,steps:[{node:'step',title:'Step',objective:'dock',at:0,status:'active',ended:'open'}]},verdict=verdictOf(lost);
  assert.equal(verdict.fault,'mission');assert.equal(verdict.usable,true);
  assert.deepEqual(only(60,time=>({...still,lines:dock,hands:{...STILL,asked:0}})),['hovering'],'he asked once and then sat there');
  assert.deepEqual(only(60,time=>({...still,ships:[{role:'target',label:'Objective: Destroy · Green · Raider · 900 m'}],hands:asks(time)})),['hovering'],'pressing buttons is not shooting');
});
test('a pilot who waits because the mission makes him wait is not blamed',()=>{
  const still={hands:STILL,speed:0,following:false};
  assert.deepEqual(only(300,()=>({...still,km:.4,lines:{dispatch:'Hold position until the convoy is through.'}})),[]);
  // Another berth than the job's is no offer, and a job that says to wait needs no marker.
  assert.deepEqual(only(300,()=>({...still,km:.4,lines:{dock:'Request docking at Babylon 5 · X',dispatch:'Wait for the White Star.'}})),[]);
  const waits=fly(300,()=>({...still,mark:false,lines:{dispatch:'Wait for the White Star.'}}));assert.deepEqual([waits.rows,waits.untold],[[],[]]);
  assert.deepEqual(only(300,()=>({...still,km:3,idle:true})),[],'he was told to do nothing');
  assert.deepEqual(only(300,()=>({...still,km:3,lines:{routeStripText:'Next: Zagros'}})),[],'the autopilot flies');
});
test('nothing marked and nothing said is the mission’s, and stands on a list of its own',()=>{
  const log=fly(60,()=>({mark:false,hands:STILL,speed:0,following:false,lines:{dispatch:'The yard is quiet.'}}));
  assert.deepEqual(log.rows,[]);assert.equal(log.untold.length,1);assert.match(log.untold[0].saw,/marked nothing.*The yard is quiet/);
});
test('lost: flies on without heading for the marker',()=>{assert.deepEqual(only(30,()=>({following:false})),['lost']);assert.deepEqual(only(30,()=>({})),[]);});
test('circling: turns and turns and comes no nearer; a turn that ends in a shot, or gets him there, is flying',()=>{
  assert.deepEqual(only(40,()=>({hands:TURN,km:1.2})),['circling']);
  assert.deepEqual(only(40,()=>({hands:TURN,fighting:true,target:'Target · Raider · 900 m'})),['circling']);
  assert.deepEqual(only(40,time=>({hands:{...TURN,fires:time%8<.5},fighting:true,target:'Target · Raider · 900 m'})),[]);
  assert.deepEqual(only(40,time=>({hands:TURN,km:5-time*.1})),[]);
  // Right beside the enemy: half a minute of turning is a fight, more than a minute without a shot is not.
  const beside=seconds=>only(seconds,()=>({hands:TURN,fighting:true,target:'Objective: Destroy · Craft · 205 m · Behind'}));
  assert.deepEqual(beside(40),[]);assert.deepEqual(beside(80),['circling']);
});
test('trailing: an enemy far ahead who never comes nearer; not while he is being hit',()=>{
  const after=(more,lines)=>only(60,time=>({fighting:true,speed:290,target:'Target · Standard · Alien scout · 3.5 km',lines:lines?.(time)??{},...more}));
  assert.deepEqual(after({}),['trailing']);assert.deepEqual(after({},time=>({targetDefenses:`Shield ${100-Math.floor(time/5)}% Armor 100% Hull 100%`})),[]);
  assert.deepEqual(only(60,time=>({fighting:true,target:`Target · Alien scout · ${(5-time*.05).toFixed(1)} km`})),[]);
});
test('wasting: shoots for long and hits something else; an enemy who can’t be hurt is not the pilot’s mistake',()=>{
  const at=notice=>only(60,()=>({fighting:true,hands:{...STILL,fires:true},target:'Target · Standard · Boarding craft · 241 m',lines:{targetDefenses:'Shield 100%',combatNotice:notice}}));
  assert.deepEqual(at('Hit · Babylon 5 · Civilian arrivals · structure'),['wasting']);assert.deepEqual(at('Hit · Boarding craft · shield'),[]);
});
test('two mistakes at once are two rows, and their seconds count once',()=>{
  const log=fly(40,()=>({hands:STILL,speed:0,following:false,km:3}));assert.deepEqual(kinds(log),['stood']);
  const both=fly(60,time=>({hands:STILL,speed:0,following:false,km:time<1?1.1:3}));assert.deepEqual(kinds(both).sort(),['stood','strayed']);
  assert.ok(Math.abs(mistakeSeconds({mistakes:both.rows})-60)<1);assert.equal(mistakeSeconds({mistakes:both.rows},10,20),10);
});

// ---- Whose fault ----
const step=(at,node,ended,objective='wait')=>({at,node,title:node.toUpperCase(),status:'active',ended,objective});
const lostAt=(more={})=>({mission:'m',version:1,past:'order',name:'order',player:'fighter',seed:1,status:'failure',done:'result screen',seconds:200,steps:[step(0,'way','done','travel'),step(50,'fight','failed'),step(150,'end','failed','choice')],...more});
const won=(more={})=>lostAt({status:'success',steps:[step(0,'way','done','travel'),step(50,'fight','done'),step(150,'end','done','choice')],...more});
const slip=(at,until,what='stuck')=>({what,step:'fight',at,until,saw:'lay against a hull'});
test('a flight that is won has no fault, unless a third of it was the pilot’s mistakes',()=>{
  assert.deepEqual(verdictOf(won()),{usable:true,why:null,fault:null,reason:null,step:null});
  const spoilt=verdictOf(won({mistakes:[slip(20,120)]}));assert.equal(spoilt.usable,false);assert.equal(spoilt.fault,null);
});
test('lost within or right after his own mistake: the pilot’s, and the flight is not usable',()=>{
  const row=verdictOf(lostAt({mistakes:[slip(100,130)]}));assert.deepEqual([row.usable,row.fault,row.step],[false,'pilot','fight']);assert.match(row.reason,/“FIGHT”.*lay against a hull.*stuck, 100 to 130 s/);
  assert.equal(verdictOf(lostAt({mistakes:[slip(60,90)]})).fault,'pilot','it filled a quarter of the step');
  assert.equal(verdictOf(lostAt({mistakes:[slip(60,70)]})).fault,'not known','long over, and short');
  assert.equal(verdictOf(lostAt({mistakes:[slip(10,18)]})).fault,'not known','in another step');
});
test('a place that was out of reach before he stopped is not lost by stopping',()=>{
  const stops=(km,left)=>fly(30,time=>({km,hands:STILL,speed:time<1?300:0,lines:{missionClock:`Time left ${Math.floor((left-time)/60)}:${String(Math.floor((left-time)%60)).padStart(2,'0')}`}})).rows.find(row=>row.what==='stood');
  assert.equal(tooLate(stops(60,50)),true);assert.equal(tooLate(stops(5,50)),false,'he had the time');
  assert.equal(tooLate(slip(100,130)),false,'an old flight that does not say');
  const hopeless=lostAt({mistakes:[{...slip(100,150),left:6e4,speed:300,remains:50}]});assert.equal(verdictOf(hopeless).usable,true);assert.equal(verdictOf(hopeless).fault,'not known');
});
test('lost as he was told to: his fault by order, and the flight is what it was flown for',()=>{
  for(const more of [{player:'idle',idleFrom:60},{player:'pauser',pauses:[{at:50,to:110}]},{player:'follower'},{job:{letFail:['fight']}}]){const row=verdictOf(lostAt(more));assert.deepEqual([row.usable,row.fault,row.ordered],[true,'pilot',true],JSON.stringify(more));}
  assert.ok(!verdictOf(lostAt({player:'pauser',pauses:[{at:0,to:49}]})).ordered);
});
test('two other seeds lose it as well: the mission’s. Others get it done: the pilot’s, and he is not thrown out for being beaten',()=>{
  const me=lostAt(),others=(...rows)=>rows.map((row,i)=>({...row,seed:11+i}));
  const shared=verdictOf(me,others(lostAt(),lostAt()));assert.deepEqual([shared.fault,shared.shared],['mission',true]);assert.match(shared.reason,/the mission, or something none of the pilots can do/);
  const beaten=verdictOf(me,others(won(),won()));assert.deepEqual([beaten.fault,beaten.usable],['pilot',true]);
  assert.equal(verdictOf(me,others(won(),lostAt(),lostAt())).fault,'not known');assert.equal(verdictOf(me,others(lostAt())).fault,'not known');
  // Flights that say nothing about the step: another version, his own mistake, an order.
  assert.equal(verdictOf(me,others(lostAt({version:2}),lostAt({mistakes:[slip(100,130)]}),lostAt({player:'idle',idleFrom:1}))).fault,'not known');
});
test('left hanging: his when others got on from there; the mission’s when the screen said nothing',()=>{
  const hung=lostAt({status:'unfinished',done:'gave up: nothing changed for ten minutes',seconds:800,steps:[step(0,'way','done','travel'),step(50,'fight','open')]});
  const row=verdictOf(hung,[won()]);assert.deepEqual([row.usable,row.fault],[false,'pilot']);
  assert.equal(verdictOf({...hung,untold:[{what:'untold',step:'fight',at:60,until:800,saw:'the screen marked nothing'}]},[]).fault,'mission');
  assert.equal(verdictOf(hung,[]).fault,'not known');assert.equal(verdictOf({...hung,stopped:'Error'}).usable,false);
});

// ---- What a review reads ----
test('the rules read the usable flights; the bad ones are listed, and read only where there is no other',()=>{
  const bad=lostAt({mistakes:[slip(100,130)],job:{group:'order.fighter'}}),again=won({seed:11,name:'order seed 11',job:{group:'order.fighter'}}),pauser=lostAt({player:'pauser',mistakes:[slip(100,130)],job:{group:'order.pauser'}});
  const choice=chosen([bad,again,pauser]);assert.deepEqual(choice.used,[again,pauser]);assert.deepEqual(choice.thrown.map(row=>row.run),[bad]);assert.deepEqual(choice.resting.map(row=>row.run),[pauser]);
  const text=linesOfFlights(choice,[{id:'x',title:'The road',why:'shot down on the way'}]).join('\n');
  assert.match(text,/Thrown out.*order fighter/);assert.match(text,/No usable flight of this kind.*order pauser/);assert.match(text,/Not reached, no verdict: “The road” \(x\): shot down on the way/);
});
test('with a step nobody reached no rule says plain “clear”',()=>{
  const rules=[{title:'A rule',blocks:[],notes:[],chances:3}];assert.match(linesOf(rules,[])[0],/: clear \(3/);assert.match(linesOf(rules,[],1)[0],/clear in the steps that were reached, no verdict on 1/);
  // A finding that may not block is still a finding: neither the first line nor the rule's own says that all is well.
  const noted=[{title:'A rule',blocks:[],doubted:[{},{}],notes:['a','b'],chances:3},rules[0]];assert.doesNotMatch(linesOf(noted,[])[0],/clear/);assert.match(linesOf(noted,[])[0],/nothing blocked, and something to read/);
  assert.equal(headline(noted,[]),'nothing blocks it. 2 findings, from rules that are not trusted to block (tools/review/ledger)');assert.equal(headline(rules,[]),'nothing blocks it');assert.match(headline(rules,['x'],1),/^1 BLOCK$/);
});
test('--jobs is taken as it is, up to eight',()=>assert.deepEqual([1,4,8,20,undefined,NaN,-1].map(atOnce),[1,4,8,8,2,2,1]));
test('the job says that an enemy is getting away; an escort that has to get somewhere is no such job',async()=>{
  const {againstTime}=await import('./senses.mjs'),says=text=>againstTime({line:area=>area==='dispatch'?text:''});
  assert.ok(says('Stop both alien ships before the jumpgate. Take the scout first: it is faster.'));
  assert.ok(!says('Protect the ferry Quiet Ash until it reaches the marked jump lane, then jump with it.'));
  assert.ok(!says('Fly to the gate and jump to Zagros before the Drazi close it.'));
});
test('the same flight under other names is not two more pilots',()=>{
  const flight=seed=>({player:'fighter',past:'order',seed,version:1,status:'failure',seconds:200,mistakes:[],untold:[],steps:[{node:'fight',title:'Fight',at:10,objective:'destroy',ended:'failed'},{node:'over',at:150,objective:'land',ended:'open'}]});
  assert.equal(verdictOf(flight(1),[flight(1),flight(1),flight(11),flight(11)]).fault,'not known');
  assert.equal(verdictOf(flight(1),[flight(11),flight(21)]).fault,'mission');
});
