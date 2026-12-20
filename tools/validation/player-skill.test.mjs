import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkillController,profiles} from './player-skill.mjs';
const pilot={x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,pitch:0},weapon={primitive:'projectile',speed:300,range:10000};
const sample=(t, speed=0,fire=true)=>({pilot,target:{id:'t',x:300+speed*t/1000,y:0,z:1000,vx:speed,vy:0,vz:0},weapon,wantFire:fire});
function run(seed,speed=0){let c=createSkillController(profiles.stress,seed),out=[];for(let t=0;t<=5000;t+=50)out.push(c.step(t,sample(t,speed)));return out;}
test('observation and acquisition delay prevent immediate response',()=>{const c=createSkillController(profiles.stress,7);assert.equal(c.step(0,sample(0)).ready,false);assert.equal(c.step(400,sample(400)).ready,false);assert.equal(c.step(1000,sample(1000)).ready,false);assert.equal(c.step(1200,sample(1200)).ready,true);});
test('seed reproducibility, bounded tracking and correlated persistent error',()=>{const a=run(21),b=run(21),c=run(22);assert.deepEqual(a,b);assert.notDeepEqual(a,c);const updates=a.filter(x=>x.ready&&x.updated);for(let i=1;i<updates.length;i++){assert.ok(Math.abs(updates[i].yaw-updates[i-1].yaw)<=.200001);assert.ok(Math.abs(updates[i].error[0])<=.08);assert.ok(Math.abs(updates[i].error[0]-.88*updates[i-1].error[0])<=.018001);}});
test('moving targets change aim trajectory and firing stop is delayed',()=>{assert.notDeepEqual(run(5,0),run(5,90));let c=createSkillController(profiles.stress,5),r;for(let t=0;t<=2000;t+=200)r=c.step(t,sample(t,0,t<1200));assert.equal(r.fire,false);});


test('release lags a sampled stop and acquisition does not leak into intermediate updates',()=>{
 const p={...profiles.stress,delay:0,acquire:200,interval:100,release:220},c=createSkillController(p,3);
 assert.equal(c.step(0,sample(0)).ready,false);assert.equal(c.step(50,sample(50)).ready,false);
 assert.equal(c.step(200,sample(200)).fire,true);
 assert.equal(c.step(300,sample(300,0,false)).fire,true);
 assert.equal(c.step(500,sample(500,0,false)).fire,true);
 assert.equal(c.step(600,sample(600,0,false)).fire,false);
});
test('a delayed position change affects moving target pointing after the delay',()=>{
 const p={...profiles.stress,delay:200,acquire:0,interval:100,innovation:0},c=createSkillController(p,1);
 let r;for(let t=0;t<=500;t+=100)r=c.step(t,sample(t,t>=300?500:0));
 const before=r.yaw;r=c.step(600,sample(600,500));assert.notEqual(r.yaw,before);assert.equal(r.observedAt,400);
});
test('target changes are invisible until a delayed sample is eligible',()=>{
 const p={...profiles.reference,interval:100,delay:200,tracking:100},a=createSkillController(p,1),b=createSkillController(p,1);
 for(let t=0;t<=300;t+=100){const x=a.step(t,sample(t,0)),y=b.step(t,sample(t,t>=300?500:0));assert.equal(x.yaw,y.yaw);}
 assert.notEqual(a.step(500,sample(500,0)).yaw,b.step(500,sample(500,500)).yaw);
});
test('invalid configuration, timestamps and observations fail closed',()=>{
 assert.throws(()=>createSkillController({...profiles.stress,interval:0},1));
 const c=createSkillController(profiles.stress,1);
 assert.throws(()=>c.step(NaN,sample(0)));assert.throws(()=>c.step(0,{}));
});

test('browser adapter accepts a named profile with explicit parameter overrides',async()=>{
 const {createSkillAdapter}=await import('./player-skill-adapter.mjs');
 assert.throws(()=>createSkillAdapter('missing',1));
 const a=createSkillAdapter('reference',1,{acquire:1000});
 const page={keyboard:{up:async()=>{},down:async()=>{}}};
 assert.equal((await a.step(page,0,sample(0))).ready,false);
});
