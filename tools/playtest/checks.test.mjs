import assert from 'node:assert/strict';
import test from 'node:test';
import {battleSeen,clocksTrue,markStays,noErrors,offerHolds,plainWords,stepClear,wayBack} from './checks.mjs';

// Each check meets the defect it is for, and the same scene without it. A look is what a session hands to the checks.
const screenOf=({view='flight',lines={},marks={}}={})=>({view,marks,text:new Map(Object.entries(lines)),line:id=>lines[id]??'',all:Object.values(lines).join('\n')});
const look=(time,{lines,marks,view,state={},player={},changes=[],recent=[],seat}={})=>({time,changes,player:{following:null,strays:[],...player},seat:seat??{errors:[],room:{errors:[]}},
  screen:screenOf({view,lines,marks}),recent:()=>recent,truth:{pilotId:'me',region:new Map([['here',{clash:{phase:'live'}}]]),state:{systemId:'here',pilots:[{id:'me',x:0,y:0,z:0}],traffic:[],targets:[],...state}}});
function play(make,looks){const check=make();for(const row of looks)check.look(row);return check;}
/** The defect is found and its healthy twin is not, and both were real chances. */
function speaks(make,broken,healthy,says){
  const bad=play(make,broken),good=play(make,healthy);
  assert.equal(bad.findings.length,1);assert.match(bad.findings[0].saw,says);
  assert.equal(good.findings.length,0);assert.ok(good.chances>0&&bad.chances>0);
}
const cue={battleCue:{id:'b',x:15000,y:0,z:0},traffic:[{x:15100,y:0,z:0,hull:1}]},far={battle:{label:'Battle · 15 km'}},following={following:{mark:'battle'}};
const run={missionSystem:{active:{runId:'r',nodeTitle:'Fill the order',title:'The reserve',definitionId:'m',objectiveType:'supply',systemId:'here',siteId:'station',timeLeft:900,objectives:[{line:'Deliver 2 units of sensor glass'}]}}};
const panel={dispatch:'Deliver 2 units of sensor glass',missionClock:'Time left 15:00'},job={mission:{label:'Mission · Babylon 5 · 2 km'}};

test('a mark that goes away while it is followed',()=>speaks(markStays,
  [look(1,{marks:far,state:cue,player:following}),look(2,{state:cue}),look(4,{state:cue})],
  [look(1,{marks:far,state:cue,player:following}),look(2,{marks:far,state:cue,player:following}),look(4,{marks:far,state:cue,player:following})],/marker went away 15 km/));
test('a marked battle with nobody in it',()=>speaks(battleSeen,
  [look(1,{marks:far,state:{...cue,traffic:[]},player:following}),look(2,{marks:{battle:{label:'Battle · 5 km'}},state:{...cue,traffic:[]},player:following})],
  [look(1,{marks:far,state:cue,player:following})],/not one ship/));
test('a clock that jumps',()=>speaks(clocksTrue,
  [0,1,2].map(at=>look(at,{lines:{missionClock:'Time left '+['10:00','9:59','9:30'][at]}})),
  [0,1,2].map(at=>look(at,{lines:{missionClock:'Time left '+['10:00','9:59','9:58'][at]}})),/moved 29 s/));
test('a step without its deadline or its goods',()=>speaks(stepClear,
  [1,3,7].map(at=>look(at,{state:run,marks:job,lines:{dispatch:'Go and see to the order'}})),
  [1,3,7].map(at=>look(at,{state:run,marks:job,lines:panel})),/deadline that is running, the goods it needs \(sensor glass\)/));
test('a step that shows its title and a place, and nothing to do',()=>speaks(stepClear,
  [1,3,7].map(at=>look(at,{state:run,marks:job,lines:{...panel,dispatch:'Fill the order · Babylon 5 · 2 units of sensor glass'}})),
  [1,3,7].map(at=>look(at,{state:run,marks:job,lines:panel})),/what to do/));
test('a wrong turn with no way back',()=>{
  const strays=[{at:1,kind:'other system'}],times=Array.from({length:600},(_,at)=>1+at*.2);
  speaks(wayBack,times.map(at=>look(at,{state:run,player:{strays}})),times.map(at=>look(at,{state:run,player:{strays},marks:job})),/wrong turn \(other system\)/);
});
test('a raw id on the screen',()=>speaks(plainWords,[look(1,{changes:[{area:'dispatch',now:'Go to new_harbor'}]})],[look(1,{changes:[{area:'dispatch',now:'Go to New Harbor'}]})],/new_harbor/));
test('an error in the client',()=>speaks(noErrors,[look(1,{seat:{errors:[{error:Error('boom')}],room:{errors:[]}}})],[look(1)],/boom/));
test('a button that is refused',()=>{
  const check=offerHolds();check.pressed('Buy',1);
  check.look(look(1.2,{changes:[{area:'receipt',was:'',now:'Not enough credits.'}]}));
  assert.match(check.findings[0].saw,/“Buy” could be pressed and was refused/);
});
