import test from 'node:test';
import assert from 'node:assert/strict';
import {beginVortexArrival,beginJumpOut,stepMissionVortex,vortexView} from '../../packages/sim/jump-fx.mjs';
import {createVortexPlayback} from './vortex-playback.mjs';

const pilot={id:'captain',x:0,y:0,z:0,yaw:0,pitch:0};
const mouth=(id,options={})=>({id,vortex:{kind:'arrive',age:0,x:5,y:0,z:0,radius:30,...options}});
function rig(){
  const context={currentTime:0,state:'running'},plays=[];
  const stage={play(buffer,options){
    const voice={id:buffer.id,options,changes:[],stops:[]};
    plays.push(voice);
    return {set:change=>voice.changes.push(change),stop:fade=>voice.stops.push(fade)};
  }};
  const engine={bufferFor:id=>({id,duration:4})};
  const player=createVortexPlayback(context,stage,engine);
  const update=(traffic,listener=pilot,location={})=>player.update({systemId:'epsilon',traffic,...location},listener);
  return {plays,context,update,engine,player};
}

test('one shared point plays once even as the opener leaves the snapshot',()=>{
  const {plays,update}=rig();
  update(['lead','a','b'].map(id=>mouth(id,{shared:'lead'})));
  update([mouth('b',{age:.2,shared:'lead'})]);
  assert.equal(plays.length,1);
  assert.equal(plays[0].stops.length,0);
});

test('a Sharlin arrival joins in progress and follows the bearing of its fixed mouth at six kilometres',()=>{
  const {plays,update,context}=rig();
  const ship={id:'minbari',hullId:'sharlin',x:6000,y:0,z:0,yaw:0,pitch:0};
  beginVortexArrival(ship);stepMissionVortex(ship,1.25);
  const packet=()=>[{...ship,vortex:vortexView(ship)}];
  update(packet());
  const [{id,options,changes}]=plays;
  assert.equal(id,'vortex.arrive');assert.equal(options.category,'gate');
  assert.equal(options.offset,1.25);
  assert.ok(options.gain>.1 && options.gain<1 && options.pan>0);
  context.currentTime+=.2;stepMissionVortex(ship,.2);
  update(packet(),{...pilot,x:5900,yaw:Math.PI});
  assert.equal(plays.length,1);
  assert.ok(changes[0].pan<0 && changes[0].gain>options.gain && changes[0].cutoff>options.cutoff);
});

test('a departure keeps its last second after despawn, including pan, then releases its slot',()=>{
  const {context,plays,update}=rig();
  const ship={id:'ally',hullId:'white-star',x:100,y:0,z:50,yaw:0,pitch:0};
  beginJumpOut(ship);stepMissionVortex(ship,2.5);
  update([{...ship,vortex:vortexView(ship)}]);
  assert.equal(plays[0].id,'vortex.depart');
  stepMissionVortex(ship,.5);assert.ok(ship.despawned);
  context.currentTime=.9;update([],{...pilot,yaw:Math.PI});
  assert.equal(plays[0].stops.length,0);
  assert.ok(plays[0].changes.at(-1).pan<0);
  context.currentTime=1.6;update([]);
  assert.equal(plays[0].changes.length,1);
});

test('a repeated or briefly missing packet never replays an opening, even after the sound ends',()=>{
  const {context,plays,update}=rig();
  const row=mouth('ship');
  update([row,row]);context.currentTime=.3;update([]);update([row]);
  context.currentTime=4.1;update([row]);update([row]);
  assert.equal(plays.length,1);
  update([mouth('ship',{kind:'depart'})]);
  assert.equal(plays.length,2);
});

test('synchronized openings prioritize nearby ships and cannot sum above one full-level voice',()=>{
  const {plays,update}=rig();
  const fleet=Array.from({length:20},(_,i)=>mouth(i,{x:i<10?-1000:10}));
  update(fleet);
  assert.ok(plays.length>1 && plays.length<=4);
  assert.ok(plays.every(voice=>voice.options.pan>0));
  assert.ok(plays.reduce((sum,voice)=>sum+voice.options.gain,0)<=1.00001);
  const count=plays.length;update(fleet.reverse());
  assert.equal(plays.length,count);
});

test('seats, worlds, docking, suspended playback and disposal stop old voices',()=>{
  const {context,update,plays,player}=rig();
  const rows=[mouth('ship')];
  update(rows);update(rows,{...pilot,id:'wing'});
  update(rows,pilot);update(rows,pilot,{systemId:'sol'});
  update(rows,pilot,{systemId:'sol',hyper:{instance:'h3'}});
  update(rows,{...pilot,docked:true});
  assert.equal(plays.length,5);assert.ok(plays.every(v=>v.stops.length===1));
  update(rows);context.state='suspended';update(rows);
  assert.equal(plays.at(-1).stops.length,1);
  update(rows);assert.equal(plays.length,6);
  context.state='running';update([mouth('ship',{age:2.1})]);
  assert.equal(plays.at(-1).options.offset,2.1);
  player.dispose();player.dispose();update(rows);
  assert.equal(plays.length,7);assert.equal(plays.at(-1).stops.length,1);
});

test('invalid, stale and distant mouths stay silent, with late entry when a buffer becomes available',()=>{
  const {engine,plays,update}=rig();
  update([null,{id:'gate',phase:'arriving'},mouth(1,{x:NaN}),mouth(2,{kind:'other'}),mouth(3,{age:-1}),
    mouth(4,{age:4}),mouth(5,{kind:'depart',age:3.1}),mouth(6,{x:10000})]);
  assert.equal(plays.length,0);
  const bufferFor=engine.bufferFor;engine.bufferFor=()=>undefined;
  update([mouth(6,{age:1})]);assert.equal(plays.length,0);
  engine.bufferFor=bufferFor;update([mouth(6,{age:1.5})]);
  assert.equal(plays[0].options.offset,1.5);
});
