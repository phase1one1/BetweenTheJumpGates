// Scenery a mission switches: lights on a port, fire that falls, a battle far away, and a page the Journal keeps. Through the real mission system.
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {missionOrder,missionSystemView} from './mission-system.mjs';
import {regionalState} from './regional.mjs';
import {keepPage,keptPagesOf,keptPagesView,KEEP_CHARS,KEEP_PAGES} from './kept-pages.mjs';
import {FALL_HIT,MAX_FALLING} from './scenery-rules.mjs';
import {at,definition,rig} from './fleet-battle-fixture.mjs';

const step=(rigged,seconds,each)=>{for(let i=0;i<30*seconds;i++){each?.(i/30);rigged.driver.step(rigged.all.map(pilot=>[pilot,{}]));}};
const node=extra=>({title:'Watch',text:'Watch.',objective:{type:'wait',seconds:300},onSuccess:'success',onFailure:'failure',...extra});
const mission=nodes=>({...definition(),start:Object.keys(nodes)[0],nodes});
const refuses=(extra,text)=>assert.throws(()=>validateMissionDefinitions([mission({a:node(extra)})]),text);
const lights=(extra={})=>({type:'stationLights',systemId:'epsilon',portId:'station',row:'outer-lock-windows',state:'on',...extra});
const lamp=extra=>lights({row:'outer-lock-lamp',...extra});
const timed=(id,after,effects)=>({id,after,trigger:{kind:'elapsed'},effects});
// The rig flies its pilots into Sol; the lights are at Babylon 5.
const toEpsilon=rigged=>{const {region,all}=rigged,home=region.get('epsilon');for(const pilot of all){region.get('sol').pilots.delete(pilot.id);home.pilots.set(pilot.id,pilot);Object.assign(pilot,{x:900,y:0,z:-2000});}};
const view=(rigged,pilot=rigged.p)=>regionalState(rigged.region,pilot.id);

test('stationLights: the crew sees the rows as they are switched, a sweep ends dark and a flash goes back to what was there',()=>{
  const def=mission({watch:node({enter:[lights({color:'warm'}),lamp({color:'amber'})],
    events:[timed('go',2,[lights({state:'sweep',seconds:3}),lamp({color:'red'})]),timed('call',8,[lamp({state:'flash',times:3,seconds:.5})])]})});
  validateMissionDefinitions([def]);
  const rigged=rig(3,def,{pilots:2});toEpsilon(rigged);
  const rows=()=>Object.fromEntries((view(rigged).stationLights??[]).map(row=>[row.key.split('/')[1],row]));
  step(rigged,1);
  assert.deepEqual(rows()['outer-lock-windows'],{key:'station/outer-lock-windows',lit:true,color:'warm'});
  assert.equal(rows()['outer-lock-lamp'].color,'amber');
  step(rigged,2);
  assert.equal(rows()['outer-lock-windows'].play.kind,'sweep');assert.equal(rows()['outer-lock-windows'].play.from,true);
  assert.equal(rows()['outer-lock-lamp'].color,'red');
  step(rigged,4.5);
  assert.deepEqual(rows()['outer-lock-windows'],{key:'station/outer-lock-windows',lit:false,color:'warm'},'black when the flash has passed');
  step(rigged,1);
  assert.deepEqual([rows()['outer-lock-lamp'].play.kind,rows()['outer-lock-lamp'].play.times],['flash',3]);
  step(rigged,2);
  assert.deepEqual(rows()['outer-lock-lamp'],{key:'station/outer-lock-lamp',lit:true,color:'red'});
  assert.ok(Buffer.byteLength(JSON.stringify(view(rigged).stationLights))<400);
  assert.ok(view(rigged,rigged.all[1]).stationLights,'a wingmate of the run sees them');
  rigged.run.members=rigged.run.members.filter(member=>member.id!==rigged.all[1].legalId);
  assert.equal(view(rigged,rigged.all[1]).stationLights,undefined,'nobody else does');
});
test('stationLights: a retried step forgets what it switched, and wrong rows and states are refused',()=>{
  const def=mission({first:node({objective:{type:'wait',seconds:1},enter:[lamp({color:'amber'})],onSuccess:'watch'}),
    watch:node({enter:[lights()],timeout:2,onFailure:'lost'}),lost:node({})});
  validateMissionDefinitions([def]);
  const rigged=rig(4,def),{region,p}=rigged;step(rigged,5);
  assert.equal(rigged.run.node,'lost');assert.equal(rigged.run.stationLights.length,2);
  assert.ok(missionOrder(region,p,{action:'retryStep',runId:rigged.run.id},[def]),region.missionGraph.notice);
  const again=region.missionGraph.runs.at(-1);
  assert.deepEqual(again.stationLights.map(light=>light.node).sort(),['first','watch'],'switched again, once');
  refuses({enter:[lights({row:'nowhere'})]},/no row/);
  refuses({enter:[lights({systemId:'sol'})]},/no row/);
  refuses({enter:[lamp({state:'sweep'})]},/state/);
  refuses({enter:[lamp({state:'flash'})]},/times/);
  refuses({enter:[lights({state:'off',color:'red'})]},/color/);
});

const fire=(extra={})=>({systemId:'sol',position:at(0,0,0),radius:600,rate:4,warnSeconds:1,damage:.3,...extra});
test('fallingFire: a line shows first, a pilot who stays under it loses shield and never hull, and a pilot elsewhere loses nothing',()=>{
  const def=mission({run:node({fallingFire:fire(),objective:{type:'wait',seconds:40},onSuccess:'after'}),after:node({})});
  validateMissionDefinitions([def]);
  const rigged=rig(5,def,{pilots:2}),[p,other]=rigged.all;
  let most=0,warned=true,hits=0,shield=3000;const seen=new Map();
  step(rigged,30,()=>{
    Object.assign(p,{x:at(0,0,0)[0],y:at(0,0,0)[1],z:at(0,0,0)[2],vx:0,vy:0,vz:0,speed:0});
    Object.assign(other,{x:at(4000,0,0)[0],y:at(0,0,0)[1],z:at(0,0,0)[2],vx:0,vy:0,vz:0,speed:0});
    const row=view(rigged).fallingFire;most=Math.max(most,row?.shots.length??0);
    for(const [id,,,left] of row?.shots??[]){if(!seen.has(id))seen.set(id,left);if(left<0&&seen.get(id)<.9)warned=false;}
    if(p.shield<shield-200)hits++;shield=p.shield;
  });
  assert.ok(rigged.run.fallingFire.shots.every(shot=>Number.isFinite(shot.x)&&Number.isFinite(shot.z)));
  assert.ok(warned,'every shot was on the list for its warning');
  assert.ok(hits>=2,'hits '+hits);assert.equal(p.hull,9000);
  assert.equal(other.shield,3000);assert.equal(other.hull,9000);
  assert.ok(most>2&&most<=MAX_FALLING);
  assert.ok(JSON.stringify(rigged.run.fallingFire).length<3000&&!JSON.stringify(rigged.run.fallingFire).includes('null'));
  step(rigged,12);
  assert.equal(rigged.run.node,'after');assert.equal(rigged.run.fallingFire,undefined);assert.equal(view(rigged).fallingFire,undefined);
});
test('fallingFire: the same seed falls in the same places, somebody who moves off a line is missed, and it waits while nobody flies there',()=>{
  const spots=()=>{const rigged=rig(6,mission({run:node({fallingFire:fire()})}));step(rigged,6);return rigged.run.fallingFire.shots.map(shot=>[shot.x,shot.z]);};
  assert.deepEqual(spots(),spots());
  const rigged=rig(7,mission({run:node({fallingFire:fire({rate:1,damage:.5})})})),{p}=rigged;
  let near=0;
  step(rigged,30,()=>{
    const [x,y,z]=at(0,0,0),shots=(rigged.run.fallingFire?.shots??[]).filter(shot=>!shot.down);
    // Choose the free place out of nine that is furthest from every line.
    const places=[-300,0,300].flatMap(dx=>[-300,0,300].map(dz=>[x+dx,z+dz])),room=([a,b])=>Math.min(9999,...shots.map(shot=>Math.hypot(shot.x-a,shot.z-b)));
    const [px,pz]=places.sort((a,b)=>room(b)-room(a))[0];Object.assign(p,{x:px,y,z:pz,vx:0,vy:0,vz:0,speed:0});
    if(room([px,pz])<=FALL_HIT)near++;
  });
  assert.equal(near,0);assert.equal(p.shield,3000,'a pilot who reads the lines is never hit');
  p.docked=true;p.portId='station';step(rigged,1);assert.deepEqual(rigged.run.fallingFire.shots,[]);
  refuses({fallingFire:fire({rate:6,warnSeconds:5})},/in the air/);
  refuses({fallingFire:fire({damage:2})},/damage/);
  refuses({fallingFire:fire({systemId:'nowhere'})},/unknown system/);
});

const page=(extra={})=>({id:'slate',title:'Delenn’s slate',header:'In a small, careful hand.',entries:[{id:'vir',text:'Vir Cotto. Emperor.'},{id:'told',text:'You told her.',when:{flag:'test.told',equals:true}},{id:'silent',text:'You said nothing.',when:{not:{flag:'test.told',equals:true}}}],...extra});
const read=extra=>node({page:page(extra),objective:{type:'choice'},choices:[{id:'on',label:'Close it',consequence:'You keep it.',next:'success'}],onSuccess:undefined,onFailure:undefined});
test('page: every member keeps the entries that are true for them, it stays when the mission is over, and the wire carries it apart from the account',()=>{
  const def=mission({slate:JSON.parse(JSON.stringify(read()))});
  validateMissionDefinitions([def]);
  const rigged=rig(8,def,{pilots:2}),{region,run,state,p}=rigged;
  assert.deepEqual(keptPagesOf(p.account),[],'an account without the field has none');
  step(rigged,1);
  const wanted=[{id:'slate',title:'Delenn’s slate',header:'In a small, careful hand.',entries:['Vir Cotto. Emperor.','You said nothing.']}];
  for(const pilot of rigged.all)assert.deepEqual(keptPagesView(pilot.account),wanted);
  assert.equal(missionSystemView(region,p,[def]).active.page,'slate');
  state.flags['test.told']=true;step(rigged,1);
  assert.deepEqual(keptPagesView(p.account),wanted,'what was read stays as it was read');
  assert.equal(view(rigged).pilots.find(ship=>ship.id===p.id).account.keptPages,undefined);
  run.stage='success';step(rigged,1);
  assert.deepEqual(keptPagesView(JSON.parse(JSON.stringify(p.account))),wanted);
});
test('page: the list has a hard limit in pages and characters, and a page that cannot always fit is refused',()=>{
  const account={},graph={flags:{}},long='x'.repeat(700);
  for(let i=0;i<9;i++)keepPage(graph,{id:'run'+i},{page:{id:'p'+i,title:'Page '+i,entries:Array.from({length:10},(_,n)=>({id:'e'+n,text:long}))}},[{account}]);
  assert.ok(account.keptPages.length<=KEEP_PAGES);assert.equal(account.keptPages.at(-1).id,'p8');
  assert.ok(JSON.stringify(account.keptPages).length<KEEP_CHARS+2000);
  refuses({page:page({entries:[{id:'a',text:'A.',when:{flag:'x',equals:true}}]})},/without a condition/);
  refuses({page:page({entries:Array.from({length:20},(_,n)=>({id:'e'+n,text:long}))})},/at most 8000/);
  refuses({page:page({entries:[{id:'a',text:'A.'},{id:'a',text:'B.'}]})},/different ids/);
});
test('distantBattle: the field reaches the crew in that system with its defaults, and wrong ones are refused',()=>{
  const def=mission({fight:node({distantBattle:{systemId:'sol',position:at(0,0,90000)}})});
  validateMissionDefinitions([def]);
  const rigged=rig(9,def);step(rigged,1);
  assert.deepEqual(view(rigged).distantBattle,{id:rigged.run.id+':fight',position:at(0,0,90000),spread:40,busy:1,sides:['minbari','shadow']});
  refuses({distantBattle:{systemId:'sol',position:[0,0]}},/position/);
  refuses({distantBattle:{systemId:'sol',position:[0,0,1],sides:['shadow','nobody']}},/sides/);
});
