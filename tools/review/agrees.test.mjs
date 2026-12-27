// What the game says and marks against what is there, and the test pilot's own mistakes (tools/playtest/scene-watch.mjs, mistakes.mjs).
import assert from 'node:assert/strict';
import test from 'node:test';
import {createSceneWatch} from '../playtest/scene-watch.mjs';
import {mistakeLog} from '../playtest/mistakes.mjs';
import {agrees,beyond,budgets} from './rules.mjs';
import limits from './limits.json' with {type:'json'};

const place={type:'wait',seconds:5,systemId:'epsilon',position:[0,0,0],radius:350};
const definition={id:'test',title:'Test',start:'beside',nodes:{
  beside:{title:'One jump',instruction:'Stop beside the Narn transport.',objective:place,onSuccess:'turn'},
  turn:{title:'They turn',instruction:'Watch the column.',objective:{type:'wait',seconds:20},events:[{id:'turns',hail:{speaker:'Na’Toth',text:'Look at them. They all turned.'},effects:[{type:'maneuver',group:'column',destination:[0,0,9000],speed:90}]}],onSuccess:'success'}}};
/** A flight through a little world. `ship` is added to a frigate two kilometres ahead of the pilot; `of(time)` changes what a look sees. */
function watched(step,{ship={},me={},mark='',radio='',run={},seconds=12,of=()=>({})}={}){
  const frigate={id:'s1',name:'Narn transport',hullId:'gquan',missionRun:'r1',missionEntity:true,hull:10,x:0,y:0,z:2000,...ship},watch=createSceneWatch(definition);
  const mission={id:'r1',groups:{column:{systemId:'epsilon',ids:['s1']}},eventTimes:{},...run};
  for(let time=0;time<=seconds;time+=.2){const now=of(time,mission,frigate)??{};
    watch.look({time,step,run:mission,screen:{view:'flight',marks:{mission:{label:mark}},ships:[],line:area=>area==='flightRadio'?now.radio??radio:''},
      truth:{pilotId:'p',state:{systemId:'epsilon',pilots:[{id:'p',x:0,y:0,z:0,yaw:0,pitch:0,speed:20,...me}]},region:new Map([['epsilon',{id:'epsilon',systemId:'epsilon',traffic:[frigate],targets:[],pilots:new Map()}]])}});}
  return {player:'fighter',status:'success',seconds,steps:[{at:0,node:step,status:'active',ended:'done'}],hands:[],watch:{shots:[],still:[],detectors:{},reached:{}},scenes:watch.data};
}
const rule=(...runs)=>agrees({definition,runs,limits}),saw=row=>row.blocks.map(block=>block.saw).join('\n');

test('a marker with the title of the step, though the panel names a ship that is there',()=>{
  assert.match(saw(rule(watched('beside',{mark:'Mission · One jump · 2.0 km'}))),/sends the player to Narn transport, and the marker says “One jump”/);
  assert.equal(rule(watched('beside',{mark:'Mission · Narn transport · 2.0 km'})).blocks.length,0);
  assert.match(saw(rule(watched('beside',{mark:'Mission · One jump · 2.0 km',ship:{name:'Heavy Narn transport'}}))),/Heavy Narn transport/,'the panel uses the end of its name');
  assert.equal(rule(watched('beside',{mark:'Mission · One jump · 2.0 km',ship:{hull:0}})).blocks.length,0,'no such ship yet: the place is all there is');
});
test('a ship that the panel sends the player to, far from the marked place',()=>{
  const told=text=>({...definition,nodes:{...definition.nodes,beside:{...definition.nodes.beside,instruction:text}}}),look=(text,ship)=>{
    const was=definition.nodes.beside.instruction;definition.nodes.beside.instruction=text;try{return agrees({definition:told(text),runs:[watched('beside',{mark:'Mission · Narn transport · 2.0 km',ship})],limits});}finally{definition.nodes.beside.instruction=was;}};
  assert.match(saw(look('Reach the Narn transport.',{z:9000})),/sends the player to Narn transport, and that ship is 9 km from the marked place/);
  assert.match(saw(look('Reach the Narn transport.',{z:9000,name:'Narn transport Kha’Mak'})),/sends the player to Narn transport Kha’Mak/);
  assert.equal(look('Reach the Narn transport.',{z:2000}).blocks.length,0,'beside its marker');
  assert.equal(look('Hold at the marker while the Narn transport leaves.',{z:9000}).blocks.length,0,'named, and he is not sent there');
});
test('a hold that counts while the pilot flies past',()=>{
  const counts=(time,run)=>{run.holdSeconds=Math.min(5,time);};
  assert.match(saw(rule(watched('beside',{me:{speed:166},of:counts}))),/5 s of the hold were counted at up to 166 m\/s/);
  assert.equal(rule(watched('beside',{me:{speed:30},of:counts})).blocks.length,0);
});
test('a ship that hides with its lights out and talks like any passing ship',()=>{
  const radio='Open channel Narn transport: Watch where you are going!';
  assert.match(saw(rule(watched('turn',{ship:{unlit:true},radio}))),/hides with its lights out, and says “Watch where/);
  assert.equal(rule(watched('turn',{radio})).blocks.length,0,'with its lights on it may');
  assert.equal(rule(watched('turn',{ship:{unlit:true},radio:'Open channel Narn transport: Look at them. They all turned.'})).blocks.length,0,'what the mission wrote is meant');
});
test('words about ships that nobody had in the picture are a note, and one pilot who saw them is enough',()=>{
  const turns=(time,run)=>{if(time>=4)run.eventTimes['turn:turns']??=time;},behind=watched('turn',{me:{yaw:Math.PI},of:turns}),ahead=watched('turn',{of:turns});
  assert.match(rule(behind).notes.join(),/Na’Toth says “Look at them.*not in the picture/);assert.equal(rule(ahead).notes.length,0);assert.equal(rule(behind,ahead).notes.length,0);
});
test('the pilot’s own mistakes are written down, and the mission is not blamed for them',()=>{
  const fly=(rows,more={})=>{const log=mistakeLog();for(const [time,row] of rows)log.look({time,here:'beside',systemId:'epsilon',goalSystem:'epsilon',speed:100,fighting:false,idle:false,...more,...row,screen:{view:'flight',marks:{mission:{label:'Narn transport · '+(row.km??2)+' km'}},line:()=>''}});return log.rows;};
  const time=(from,to,row)=>Array.from({length:(to-from)*5},(_,i)=>[from+i/5,typeof row==='function'?row(from+i/5):row]);
  assert.deepEqual(fly([...time(0,3,{}),...time(3,8,{systemId:'coriana'})]).map(row=>row.what),['jumped']);
  assert.deepEqual(fly(time(0,40,at=>({km:1+at*.3}))).map(row=>row.what),['strayed']);assert.deepEqual(fly(time(0,30,{speed:0})).map(row=>row.what),['stood']);
  assert.equal(fly(time(0,30,{speed:0}),{idle:true}).length,0,'told to do nothing');assert.equal(fly(time(0,30,{speed:0}),{fighting:true}).length,0);
  // In the rules: a clean flight speaks for the step; without one the line says where to look first.
  const flight=(waited,mistakes=[])=>({player:'fighter',status:'success',seconds:waited+10,steps:[{at:0,node:'turn',status:'active',ended:'done'}],hands:[{at:0,what:'watches',of:'',seconds:waited+10}],watch:{shots:[],still:[],detectors:{},reached:{}},mistakes});
  const slip={step:'turn',what:'stood',at:5,until:60,saw:'stood still 3 km from its marker'},only=runs=>saw({blocks:budgets({definition,runs,limits}).blocks.filter(row=>row.step==='turn')});
  assert.match(only([flight(60,[slip])]),/test pilot itself went wrong here \(it stood still/);assert.equal(only([flight(60,[slip]),flight(5)]),'');
  const lost={...flight(60,[slip]),status:'failure'};lost.steps[0].ended='failed';assert.equal(beyond({definition,runs:[lost]}).blocks.length,0);
});
