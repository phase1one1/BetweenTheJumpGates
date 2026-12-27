import assert from 'node:assert/strict';
import test from 'node:test';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ORDER,SKILLS,skillOf} from '../playtest/skill.mjs';
import {healthOf,wardsOf} from '../playtest/vitals.mjs';
import {createMissionPlayer} from '../playtest/mission-player.mjs';
import {missionById} from '../playtest/mission-start.mjs';
import {inOrder,judge,marginOf,plan,verdictOf} from './hard.mjs';
import {numbersOf} from './numbers.mjs';
import {root} from './places.mjs';
import limits from './limits.json' with {type:'json'};

const hard=limits.hard,definition={id:'small',start:'talk',nodes:{
  talk:{title:'Talk',objective:{type:'choice'},choices:[{next:'cover'}]},
  cover:{title:'Cover her',objective:{type:'escort',group:'her'},timeout:100,onSuccess:'land',onFailure:'failure'},
  land:{title:'Land',objective:{type:'dock'},onSuccess:'success'}}};
const small=(more={})=>({mission:'small',version:3,player:'fighter',skill:'weak',ship:'Frazi',status:'success',seconds:70,deaths:1,job:{kind:'skill'},
  steps:[{at:0,node:'talk',title:'Talk',status:'active',ended:'done'},{at:10,node:'cover',title:'Cover her',status:'active',ended:'done'},{at:60,node:'land',title:'Land',status:'active',ended:'done'},{at:70,title:'Small',status:'success'}],
  hands:[{at:10,what:'fights',of:'x',seconds:30},{at:40,what:'watches',of:'',seconds:20},{at:60,what:'flies to',of:'port',seconds:10}],
  mistakes:[{what:'stood',step:'cover',at:42,until:50}],diedIn:[{at:30,step:'Cover her'}],
  vitals:[{at:9,step:'talk',health:1,ward:null},{at:11,step:'cover',health:.8,ward:.9,holds:.95,clock:.99},{at:12,step:'cover',health:.9,ward:.1,holds:.7,clock:.98},{at:30,step:'cover',health:0,ward:.1,holds:.6,clock:.8},{at:59,step:'cover',health:1,ward:.1,holds:.6,clock:.5},{at:61,step:'land',health:1,ward:null}],...more});

test('numbersOf: the shape of the plan, repairs not taken off, unknown is null',()=>{
  const row=numbersOf(small(),definition),[cover,land]=row.steps;
  assert.deepEqual(Object.keys(row),['mission','version','who','ship','status','seconds','deaths','least','usable','why','steps']);
  assert.deepEqual(Object.keys(cover),['step','title','kind','seconds','lost','least','deaths','ward','clock','waits','stuck']);
  assert.equal(row.steps.length,2);assert.equal(row.who,'fighter weak');assert.equal(row.least,0);assert.equal(row.usable,true);
  // 1 to .8, then up to .9 and down to 0: 1.1 lost. The charge that decides the step comes before a wingman.
  assert.deepEqual({...cover,title:undefined},{step:'cover',title:undefined,kind:'escort',seconds:50,lost:1.1,least:0,deaths:1,ward:.6,clock:.5,waits:20,stuck:8});
  assert.equal(land.ward,null);assert.equal(land.clock,null);
  const old=numbersOf(small({vitals:undefined,mistakes:undefined,usable:false,why:'stuck on a hull'}),definition);
  assert.equal(old.least,null);assert.equal(old.steps[0].lost,null);assert.equal(old.steps[0].stuck,null);assert.equal(old.usable,false);assert.equal(old.why,'stuck on a hull');
});
test('vitals: health is shield, armour and hull; what loses the step is told from a wingman',()=>{
  assert.equal(healthOf({hull:50,maxHull:100,armor:0,maxArmor:50,shield:50,maxShield:50}),.5);assert.equal(healthOf({hull:0,maxHull:10,shield:5,maxShield:5}),0);assert.equal(healthOf({}),null);
  const ship=(id,hull,more)=>({id,name:id,hull,maxHull:100,missionRun:'r',...more}),group=(...ids)=>({ids,config:{hostile:false},outcomes:{}});
  const run={id:'r',node:'n',groups:{convoy:group('a','b','c')},defenseDamage:{foes:{gridLoss:25}}},ships=[ship('a',10),ship('b',40),ship('c',90),ship('wing',5,{missionRole:'protect',missionGroup:'wing'})];
  const decides=node=>wardsOf({node,run,ships}).filter(row=>row.decides).map(row=>row.value);
  assert.deepEqual(decides({objective:{type:'escort',group:'convoy'}}),[.1]);
  assert.deepEqual(decides({objective:{type:'escort',group:'convoy',minSurvivors:1}}),[.9]);
  assert.deepEqual(decides({objective:{type:'defend',groups:['foes'],grid:{capacity:100,label:'Grid'}}}),[.75]);
  assert.deepEqual(decides({objective:{type:'wait'},failWhen:{any:[{groupDestroyed:'convoy'}]}}),[.9]);
  // The ship to be stopped alive is no charge. The wingman is one, and decides nothing.
  assert.deepEqual(wardsOf({node:{objective:{type:'disable',group:'convoy'},failWhen:{groupDestroyed:'convoy'}},run,ships}),[{of:'wing',value:.05,decides:false}]);
  // Two boats are dead and the last one leaves: until the game has noted that, it counts with the health it left with.
  const gone={...run,groups:{...run.groups,convoy:{...run.groups.convoy,outcomes:{a:{destroyed:true},b:{destroyed:true}}}}},last=new Map(),least=ships=>wardsOf({node:{objective:{type:'escort',group:'convoy',minSurvivors:1}},run:gone,ships,last})[0].value;
  assert.equal(least(ships),.9);assert.equal(least([]),.9);
  run.groups.convoy.outcomes.a={destroyed:true};assert.deepEqual(decides({objective:{type:'escort',group:'convoy'}}),[0]);
});
const flights=(...margins)=>margins.map(margin=>({won:margin>0,margin}));
test('the verdict: each word by its limit, and “not known” rather than a guess',()=>{
  const say=(weak,average,strong,nothing=[])=>verdictOf({weak:flights(...weak),average:flights(...average),strong:flights(...strong)},nothing,hard).word;
  assert.equal(say([.9,.8,.7],[.9,.9,.9],[1,1,1]),'too easy for the test pilots');
  assert.equal(say([.9,.8,.5],[.9,.9,.9],[1,1,1]),'in range for the test pilots'); // once below the limit
  assert.equal(say([0,0,0],[0,0,0],[0,0,0]),'too hard for the test pilots');assert.equal(say([0,0,0],[0,.2,0],[0,0,.1]),'too hard for the test pilots');
  assert.equal(say([0,0,0],[.3,.2,0],[0,0,.1]),'not known'); // stronger hands do worse: the hands do not decide it
  assert.equal(say([0,0,.1],[0,.2,.3],[.4,.5,.6]),'in range for the test pilots');
  assert.equal(say([0,.5,.1],[0,.2,.3],[.4,.5,.6]),'not known');
  assert.equal(say([0],[0,.2,.3],[.4,.5,.6]),'not known');
  assert.equal(say([0,0,0],[0,0,0],[.4,.5,.6],[{who:'a pilot who does nothing',won:true}]),'wide open');
  assert.equal(say([0,0,0],[0,0,0],[.4,.5,.6],[{who:'a pilot who does nothing',won:false}]),'in range for the test pilots');
  assert.deepEqual(inOrder({weak:flights(0,.2),average:flights(.3,.4),strong:flights(.3,.2)}),{wins:true,margins:false});
});
test('a lost step has no margin, a clock to hold out against is none, and an unusable flight is left out',()=>{
  const nodes={race:{timeout:60,objective:{type:'travel'}},hold:{timeout:60,objective:{type:'defend'}}};
  assert.equal(marginOf({step:'race',ended:'done',least:.9,ward:null,clock:.1},{nodes}),.1);assert.equal(marginOf({step:'hold',ended:'done',least:.9,ward:.4,clock:0},{nodes}),.4);
  assert.equal(marginOf({step:'race',ended:'failed',least:.9,ward:null,clock:null},{nodes}),0);
  const found=judge([small(),small({skill:'strong'}),small({usable:false,why:'stuck'}),small({skill:undefined,job:{kind:'follower'}})],definition);
  assert.deepEqual(found.steps.map(row=>row.step),['cover']);assert.equal(found.steps[0].by.weak.length,1);assert.equal(found.flights[2].unusable,'stuck');
  assert.equal(found.steps[0].verdict.word,'wide open'); // an escort won without a shot
  // Shot down again and again until he gave up is a loss; a flight that ran out of time is neither.
  const open=small().steps.map((step,i)=>i===1?{...step,ended:'open'}:step).slice(0,2),of=done=>judge([small({status:'unfinished',done,steps:open})],definition).whole.by.weak;
  // A step that goes on the same way when it is lost has no verdict.
  const same={...definition,nodes:{...definition.nodes,cover:{...definition.nodes.cover,onFailure:'land'}}};assert.equal(judge([small(),small()],same).steps[0].verdict.word,'not decided here');
  // Nothing measured is not a margin of a whole.
  const blind=ORDER.flatMap(skill=>[1,2,3].map(seed=>small({skill,seed,vitals:undefined}))),bare={...definition,nodes:{...definition.nodes,cover:{...definition.nodes.cover,timeout:undefined}}},whole=judge(blind,bare).whole;
  assert.deepEqual(whole.by.weak.map(row=>row.margin),[null,null,null]);assert.deepEqual(whole.verdict,{word:'not known',why:'no margin was measured'});
  assert.deepEqual(of('gave up: shot down eight times').map(row=>[row.won,row.margin]),[[false,0]]);assert.deepEqual(of('time limit'),[]);
});
test('the plan flies every hand, one who does nothing, and one who never fires where there is an escort',()=>{
  const names=plan(missionById('ch2-twilight'),{seeds:2,steps:['sanctuaryBattle']}).map(row=>row.name);
  assert.deepEqual(names,['weak-1','average-1','strong-1','weak-2','average-2','strong-2','idle','follower','nothing-sanctuaryBattle']);
  assert.ok(!plan(missionById('ch3-severed-dreams'),{seeds:1}).some(row=>row.name==='follower'));
});
test('average hands are today’s fighter, and no other pilot is changed by the skills',()=>{
  assert.deepEqual(SKILLS.average,{});assert.throws(()=>skillOf('perfect'));assert.equal(skillOf(),null);
  const skills=name=>createMissionPlayer('fighter',()=>.5,{title:'',skill:skillOf(name)}).skills;
  assert.deepEqual(skills('average'),skills());assert.ok(!skills('weak').includes('sidestep'));
});
const duel=(skill,seeds,folder)=>new Promise((done,fail)=>{const out=join(folder,skill+'.json');
  spawn(process.execPath,['tools/playtest/duel.mjs',JSON.stringify({skill,chapter:3,enemies:[{hullId:'sentri',count:3}],seeds,out})],{cwd:root,stdio:'inherit'}).on('exit',code=>code?fail(Error('the duel ended with '+code)):done(JSON.parse(readFileSync(out,'utf8'))));});
test('three fighters, a dozen times: strong hands beat average ones, and those beat weak ones',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'duel-'));
  try{
    const seeds=Array.from({length:12},(_,i)=>i+1),mean=(rows,key)=>rows.reduce((n,row)=>n+row[key],0)/rows.length;
    const rows=await Promise.all(ORDER.map(name=>duel(name,seeds,folder))),kills=rows.map(row=>mean(row,'kills')),least=rows.map(row=>mean(row,'least'));
    assert.ok(kills[0]<kills[1]&&kills[1]<kills[2],'kills '+kills);assert.ok(least[0]<=least[1]&&least[1]<least[2],'least health '+least);
  }finally{rmSync(folder,{recursive:true,force:true});}
});
