import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,setInput,snapshot,tick} from './flight.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {POWER_SURGE} from './power-surge.mjs';
import {poweredShieldRecharge} from './outfit-performance.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';

const dt=1/30;
function flight(){
  const world=seedSimRandom(createWorld('epsilon'),4);
  addPilot(world,'p','Pilot','kestrel-interceptor');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:false,x:12000,y:1000,z:12000,vx:0,vy:0,vz:0});
  return {world,pilot,send:input=>setInput(world,'p',{seq:pilot.seq+1,...input})};
}
/** Fly for some seconds, sending `press(second,index)` each tick; returns channel output totals. */
function fly(seconds,press=()=>({})){
  const game=flight(),{world,pilot}=game,fit=resolvePilotLoadout(pilot),sum={charge:0,shield:0,distance:0,surges:0};
  let was=0;
  for(let i=0;i<seconds*30;i++){
    pilot.capacitor=20;
    game.send({thrust:1,...press(i*dt,i)});
    const from=pilot.z;
    tick(world,dt);
    sum.charge+=pilot.capacitor-20;sum.shield+=poweredShieldRecharge(fit,pilot)*dt;sum.distance+=Math.abs(pilot.z-from);
    const cooldown=pilot.powerSurge?.cooldown??0;
    if(cooldown>was)sum.surges++;
    was=cooldown;
  }
  return {...sum,pilot};
}

test('favouring a channel surges only that channel, for a few seconds',()=>{
  const {world,pilot,send}=flight();
  send({power:'weapons'});
  assert.equal(pilot.powerSurge.channel,'weapons');
  tick(world,dt);
  assert.ok(snapshot(world).pilots[0].powerSurge.remaining>0,'the pilot can see it');
  for(let i=0;i<POWER_SURGE.seconds*30+2;i++){send({});tick(world,dt);}
  assert.equal(pilot.powerSurge.remaining,0);
  assert.ok(pilot.powerSurge.cooldown>0);
  send({power:'engines'});
  assert.equal(pilot.powerSurge.channel,'weapons','no new surge until the cooldown ends');
  for(let i=0;i<POWER_SURGE.cooldown*30;i++){send({});tick(world,dt);}
  assert.equal(pilot.powerSurge,undefined);
  send({powerStep:'defenses'});
  assert.equal(pilot.powerSurge.channel,'defenses','a manual step favours a channel too');
});

test('neutral presets, a preset already held and a docked ship start nothing',()=>{
  const {pilot,send}=flight();
  send({power:'equal'});send({power:'balanced'});
  assert.equal(pilot.powerSurge,undefined);
  pilot.power='engines';send({power:'engines'});
  assert.equal(pilot.powerSurge,undefined);
  pilot.docked=true;send({power:'weapons'});
  assert.equal(pilot.powerSurge,undefined);
});

test('an engine surge moves the ship faster than the preset alone',()=>{
  const surge=fly(3,t=>t===0?{power:'engines'}:{});
  const plain=fly(3,t=>t===0?{power:'engines'}:{});
  assert.equal(surge.distance,plain.distance,'deterministic');
  const {world,pilot,send}=flight();
  send({thrust:1,power:'engines'});pilot.powerSurge=undefined;
  let distance=0;
  for(let i=0;i<90;i++){const from=pilot.z;tick(world,dt);distance+=Math.abs(pilot.z-from);send({thrust:1});}
  assert.ok(surge.distance>distance*1.1);
});

test('mashing the keys cannot stack or stretch a surge',()=>{
  const seconds=60,mash=fly(seconds,(t,i)=>({power:i%2?'weapons':'balanced'})),once=Math.ceil(seconds/POWER_SURGE.cooldown);
  assert.ok(mash.surges<=once,mash.surges+' surges');
});

test('holding the default stays viable: the best surge rhythm adds a small edge in one channel and costs the others',t=>{
  const period=POWER_SURGE.cooldown*30+3,held=fly(60);
  assert.equal(held.surges,0);
  // Tap Weapons whenever a surge is ready, then straight back to Balanced.
  const tapped=fly(60,(_,i)=>i%period===0?{power:'weapons'}:i%period===1?{power:'balanced'}:{});
  assert.ok(tapped.surges>=4);
  t.diagnostic('charge over a minute, against holding Balanced: '+(tapped.charge/held.charge).toFixed(3));
  assert.ok(tapped.charge>held.charge,'timing is worth something');
  assert.ok(tapped.charge<held.charge*1.1,'but under a tenth over a minute: '+tapped.charge/held.charge);
  // Leaning on one channel through the surge gives up more elsewhere than the surge returns there.
  const leaning=fly(60,(_,i)=>i%period===0?{power:'weapons'}:i%period===90?{power:'balanced'}:{});
  assert.ok(leaning.charge>tapped.charge);
  assert.ok(leaning.distance<held.distance&&leaning.shield<held.shield);
});
