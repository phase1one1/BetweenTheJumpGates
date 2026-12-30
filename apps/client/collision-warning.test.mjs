import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {addPilot,createWorld,snapshot} from '../../packages/sim/flight.mjs';
import {createCollisionWarning,warningText,HOLD,QUIET} from './collision-warning.mjs';

// A real world's snapshot, as the client holds it (sites, tick, ships); the pilot flies at the real Babylon 5 hull.
function scene({z=-3600,vz=300,hullId='meridian'}={}) {
  const world=createWorld();world.targets.length=0;
  addPilot(world,'p','Pilot');
  const state={...snapshot(world),systemId:world.systemId,systemProfile:world.profile};
  const pilot=state.pilots[0];
  Object.assign(pilot,{hullId,x:0,y:0,z,vx:0,vy:0,vz,speed:Math.abs(vz),yaw:0,pitch:0,roll:0});
  return {world,state,pilot};
}
// Advance the scene 0.1 s: the pilot coasts, the snapshot tick moves on.
const step=(state,pilot,dt=.1)=>{pilot.x+=pilot.vx*dt;pilot.y+=pilot.vy*dt;pilot.z+=pilot.vz*dt;state.tick+=Math.round(dt*30);};

function approach(options={}) {
  const tones=[],{state,pilot}=scene(options);
  const update=createCollisionWarning({tone:kind=>tones.push(kind)});
  const log=[];
  for (let at=0;at<15 && pilot.z<-2660;at+=.1) {
    log.push({at,pilot:{...pilot},show:update(state,pilot,at)});
    step(state,pilot);
  }
  return {log,tones,update,state,pilot};
}

test('a fast approach to the station shows amber with seconds and side, then red in the last 1.5 s, with the real brake key',()=>{
  const {log}=approach();
  const shown=log.filter(entry=>entry.show.visible);
  assert.ok(shown.length>5,'the warning showed');
  assert.match(shown[0].show.line,/^COLLISION · \d\.\d s · ahead$/);
  assert.equal(shown[0].show.hint,'Brake · B');
  assert.equal(shown[0].show.level,'amber');
  const red=shown.filter(entry=>entry.show.level==='red');
  assert.ok(red.length>=2,'turns red');
  for (const entry of red) assert.ok(Number(/(\d\.\d) s/.exec(entry.show.line)[1])<=1.6,'red only in the last 1.5 s: '+entry.show.line);
  // amber always comes before red, and the level never goes back once red (no flicker on the way in)
  const levels=shown.map(entry=>entry.show.level).join('').replace(/amber/g,'a').replace(/red/g,'r');
  assert.match(levels,/^a+r+$/);
  assert.ok(log.slice(0,log.indexOf(shown[0])).every(entry=>!entry.show.visible),'silent while far away');
});

test('the tone sounds once when the warning first shows and once when it turns red',()=>{
  const {tones}=approach();
  assert.deepEqual(tones,['first','red']);
});

test('hysteresis: a warning is held through a brief dip, ends after the hold, and the tone does not repeat on a flicker',()=>{
  const tones=[],{state,pilot}=scene({z:-3300,vz:300});
  const update=createCollisionWarning({tone:kind=>tones.push(kind)});
  let at=0;
  assert.ok(update(state,pilot,at).visible,'warning up');
  // the pilot brakes to a stop: the contact is gone, the line stays for the hold and then goes
  Object.assign(pilot,{vz:0,speed:0});
  at+=.2;assert.ok(update(state,pilot,at).visible,'held for a moment');
  at+=HOLD+.3;assert.equal(update(state,pilot,at).visible,false,'gone after the hold');
  // thrust again at once: it comes back without a second first-tone
  Object.assign(pilot,{vz:300,speed:300});
  at+=.2;assert.ok(update(state,pilot,at).visible);
  assert.deepEqual(tones,['first'],'no repeated tone within '+QUIET+' s');
});

test('hidden while docked, jumping or recovering, and silent while opening',()=>{
  const {state,pilot}=scene({z:-3100,vz:300});
  const update=createCollisionWarning();
  assert.ok(update(state,pilot,0).visible);
  pilot.docked=true;assert.equal(update(state,pilot,.2).visible,false);pilot.docked=false;
  pilot.jump={remaining:2};assert.equal(update(state,pilot,.4).visible,false);pilot.jump=null;
  pilot.trainingRecoverySeconds=5;assert.equal(update(state,pilot,.6).visible,false);pilot.trainingRecoverySeconds=0;
  Object.assign(pilot,{vz:-300});
  const result=update(state,pilot,2);
  assert.ok(!result.visible || false,'opening from the station: silent');
});

test('a slow approach to a disabled wreck says too close with the gap in metres',()=>{
  const {state,pilot}=scene({z:-1000,vz:18});
  Object.assign(pilot,{x:9000});
  state.traffic=[{id:'wreck-1',name:'Wreck',kind:'raider',hullId:'frazi',x:9000,y:0,z:-970,yaw:0,pitch:0,disabled:true,hull:12,maxHull:100}];
  const update=createCollisionWarning({brakeKey:'B'});
  const show=update(state,pilot,0);
  assert.ok(show.visible);
  assert.match(show.line,/^TOO CLOSE · \d+ m$/);
  assert.equal(show.hint,'Brake · B');
  assert.equal(warningText({disabled:true,closing:18,gap:21.4,seconds:1.2,side:'ahead'}).line,'TOO CLOSE · 21 m');
  assert.equal(warningText({disabled:false,closing:300,gap:200,seconds:1.84,side:'left'}).line,'COLLISION · 1.8 s · left');
  assert.equal(warningText({name:'Quiet Return',disabled:false,closing:30,gap:20,seconds:.5,side:'left'},{still:true}).hint,'Quiet Return is moving at you · fly clear');
});

test('a clear pass shows nothing, and the screen reader gets one message per warning, not the counting seconds',()=>{
  const clear=scene({z:-3600,vz:300});clear.pilot.x=2600;
  const quiet=createCollisionWarning();
  for (let at=0;at<8;at+=.1){step(clear.state,clear.pilot);assert.equal(quiet(clear.state,clear.pilot,at).visible,false);}
  const {log}=approach();
  const spoken=new Set(log.filter(entry=>entry.show.visible).map(entry=>entry.show.key+'|'+entry.show.spoken));
  assert.equal(spoken.size,2,'amber once, red once');
});

test('the screen has its line under the crosshair and a live region, and main.js only calls the view',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.ok(/<span id="reticle"|<div id="reticle"/.test(html) && /id="collisionWarning" hidden><span class="cw-line"><\/span><span class="cw-hint"><\/span><\/span>/.test(html));
  assert.ok(html.includes('id="collisionWarningLive" class="sr-only" role="status"'));
  assert.ok(html.indexOf('id="collisionWarning"')>html.indexOf('id="reticle"'));
});

test('a ship flying ahead at the same speed never reads as parked: not on first sight, and not when the server sends no new state',()=>{
  const tones=[],{state,pilot}=scene({z:-1000,vz:300});
  Object.assign(pilot,{x:9000});
  const lead={id:'lead',name:'Lead freighter',kind:'traffic',hullId:'cargo',x:9000,y:0,z:-600,yaw:0,pitch:0,hull:100,maxHull:100};
  state.traffic=[lead];
  const update=createCollisionWarning({tone:kind=>tones.push(kind)});
  for(let i=0;i<60;i++){
    assert.equal(update(state,pilot,i*.1).visible,false,'silent at '+i);
    if(i%3){step(state,pilot);lead.z+=30;}// every third time the same snapshot is read again
  }
  assert.deepEqual(tones,[]);
  // It stops dead: now it is in the way.
  let seen=false;
  for(let i=60;i<90 && !seen;i++){step(state,pilot);seen=update(state,pilot,i*.1).visible;}
  assert.ok(seen,'a ship that stops ahead warns');
});

test('the ship on his tow line warns only when braking now would just miss her; any other ship warns in good time',()=>{
  const far=(towedBy,z,vz)=>{
    const {state,pilot}=scene({z,vz}),update=createCollisionWarning({});Object.assign(pilot,{x:9000,ratedAcceleration:200});
    state.traffic=[{id:'night',name:'Night Scale',kind:'traffic',hullId:'cargo',x:9000,y:0,z:0,yaw:0,pitch:0,hull:100,maxHull:100,disabled:!towedBy,...(towedBy&&{towedBy})}];
    let out;for(let i=0;i<3;i++){out=update(state,pilot,i*.1);step(state,pilot);}return out;
  };
  assert.equal(far(undefined,-400,150).visible,true,'a stranger');
  assert.equal(far('p',-400,150).visible,false,'the ship beside him');
  const close=far('p',-230,150);assert.equal(close.visible,true);assert.match(close.line,/TOO CLOSE · Night Scale/);
});
test('the ship that comes at a pilot who hardly moves is named',()=>{
  const {state,pilot}=scene({z:0,vz:0}),update=createCollisionWarning({});Object.assign(pilot,{x:9000,vz:-10});
  const comer={id:'comer',name:'Long Tare',kind:'traffic',hullId:'cargo',x:9000,y:0,z:700,yaw:0,pitch:0,hull:100,maxHull:100};state.traffic=[comer];
  let out;for(let i=0;i<5;i++){out=update(state,pilot,i*.1);state.tick+=3;comer.z-=30;}
  assert.equal(out.visible,true);assert.match(out.hint,/Long Tare is moving at you/);
});

test('the ship on tow, or the hull the pilot hides under, asks for steering and never for the brake',()=>{
  const text=warningText({name:'Night Scale',disabled:true,closing:18,gap:21.4,seconds:1.2,side:'left'},{alongside:true});
  assert.equal(text.line,'TOO CLOSE · Night Scale · left');assert.doesNotMatch(text.hint,/Brake/);
});
