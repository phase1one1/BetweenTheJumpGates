import test from 'node:test';
import assert from 'node:assert/strict';
import {SCREAM_PEAK,SCREAM_SECONDS,closestPass,createShadowScream,renderShadowScream} from './shadow-scream.mjs';

const rate=24000;
const rms=(data,a,b)=>{let sum=0;for(let i=Math.round(a*rate);i<Math.round(b*rate);i++)sum+=data[i]**2;return Math.sqrt(sum/((b-a)*rate));};
// Crossings of zero in a second: a rough measure of how high the sound is.
const pitchOf=(data,a,b)=>{let n=0;for(let i=Math.round(a*rate)+1;i<Math.round(b*rate);i++)if(data[i]>0!==data[i-1]>0)n++;return n/2/(b-a);};

test('the scream is there almost at once, is loudest as the ship is overhead, holds its pitch, and starts and ends clean',()=>{
  const wave=renderShadowScream(rate);
  assert.equal(wave.length,Math.round(rate*SCREAM_SECONDS));
  assert.ok(wave.every(v=>Number.isFinite(v) && Math.abs(v)<1));assert.deepEqual(wave,renderShadowScream(rate));
  assert.ok(Math.abs(wave[0])<1e-3 && Math.abs(wave.at(-1))<1e-3);
  const over=rms(wave,SCREAM_PEAK-.15,SCREAM_PEAK+.25);
  const early=rms(wave,.2,.4);
  assert.ok(early>over*.15 && over>early*2 && over>rms(wave,2.4,2.9)*2);
  const high=pitchOf(wave,.9,1.3);
  assert.ok(high>1000,'high: '+Math.round(high));
  // Not a siren: it does not swoop.
  const before=pitchOf(wave,.3,.6);assert.ok(before>high*.7 && before<high*1.3,Math.round(before)+' then '+Math.round(high));
});

const ship=(tick,extra={})=>({id:'s',hullId:'shadow-vessel',x:0,y:150,z:5000-600*tick/30,hull:100,maxHull:100,...extra});
const pilot={x:0,y:0,z:0,vx:0,vy:0,vz:0};
function fly({row=ship,until=400,from=0}={}) {
  const cries=[],scream=createShadowScream((id,options)=>{cries.push({tick:now,...options});return true;});let now=0;
  for(now=from;now<until;now++){const s=row(now);scream.update({tick:now,traffic:s?[s]:[]},pilot,now/30);}
  return cries;
}

test('it is timed so that the loudest moment is the closest one, once for a pass',()=>{
  const cries=fly();
  assert.equal(cries.length,1);
  assert.ok(Math.abs(cries[0].tick/30+SCREAM_PEAK-5000/600)<.1);
  assert.ok(cries[0].gainDb>-3);
});

test('no scream from a far pass, from another hull or from one that hangs still; a scout’s is higher',()=>{
  assert.equal(fly({row:t=>ship(t,{x:4000})}).length,0);
  assert.equal(fly({row:t=>ship(t,{hullId:'omega'})}).length,0);
  assert.equal(fly({row:t=>ship(t,{z:300})}).length,0);
  assert.ok(fly({row:t=>ship(t,{hullId:'shadow-scout'})})[0].pitch>1);
});

test('a beaten one that is gone from the sky died screaming, lower; a whole one that leaves did not',()=>{
  const cry=fly({row:t=>t<60?ship(t,{z:900,hull:10}):null});
  assert.equal(cry.length,1);assert.ok(cry[0].pitch<1);
  assert.equal(fly({row:t=>t<60?ship(t,{z:900}):null}).length,0);
});

test('one that is crippled screams once, however long it drifts there and whatever happens to it then',()=>{
  const cry=fly({row:t=>t<30?ship(t,{z:900}):t<1500?ship(t,{z:900,hull:15,disabled:true}):null,until:1600});
  assert.equal(cry.length,1);assert.ok(cry[0].pitch<1);
});

test('a beaten one left behind on another trip did not die',()=>{
  let cries=0;const scream=createShadowScream(()=>{cries++;return true;});
  for(let t=0;t<60;t++)scream.update({tick:t,hyper:{instance:'a'},traffic:t<30?[ship(t,{z:900,hull:10})]:[],...(t>=30 && {hyper:null,systemId:'gorash'})},pilot,t/30);
  assert.equal(cries,0);
});

test('the closest pass of two moving ships',()=>{
  const pass=closestPass({x:0,y:0,z:0,vx:0,vy:0,vz:100},{x:0,y:100,z:1000,vx:0,vy:0,vz:-100});
  assert.equal(pass.seconds,5);assert.equal(pass.distance,100);assert.equal(pass.speed,200);
});
