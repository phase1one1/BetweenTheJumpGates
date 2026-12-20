import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createFlightMotion} from './flight-motion.mjs';

// A close fast NPC drawn from a late snapshot stream must not freeze and then jump (owner report 2026-12-02: a ship near the pilot
// "moves between two positions a few feet apart"). Traffic rows carry no velocity, so the client measures it from the last two snapshots.
const tickMs=1000/30,speed=250; // m/s
const pilot={id:'p',x:0,y:0,z:0,docked:true,allocation:{}};
const row=(kind,tick)=>({id:'n',kind,x:speed*tick*tickMs/1000,y:0,z:0,yaw:0,pitch:0,hull:10});

function flown(kind,lateBy) {
  const motion=createFlightMotion(),arrivals=[];
  for(let tick=0;tick<=60;tick+=2)arrivals.push({tick,at:40+tick*tickMs+(tick===30?lateBy:0)});
  let next=0;const xs=[];
  for(let now=0;now<2200;now+=1000/60) {
    while(next<arrivals.length && arrivals[next].at<=now) {
      const {tick}=arrivals[next++];
      motion.ingest({tick,pilots:[pilot],traffic:[row(kind,tick)],targets:[],shots:[]},'p',now);
    }
    const pose=motion.frame(now).remote('traffic','n');
    if(pose && now>900)xs.push(pose.x);
  }
  const steps=xs.slice(1).map((x,i)=>x-xs[i]);
  return {steps,normal:speed/60};
}

test('a late snapshot does not freeze a traffic ship and then jump it',()=>{
  for(const kind of ['patrol','trader']) {
    const {steps,normal}=flown(kind,90);
    assert.ok(Math.min(...steps)>=0,'never steps backwards');
    assert.ok(Math.max(...steps)<normal*2.2,`largest frame step ${Math.max(...steps).toFixed(2)} m against ${normal.toFixed(2)} m`);
    assert.ok(steps.filter(step=>step<normal*.1).length<=1,'does not stand still across the gap');
  }
});

test('an on-time stream moves a traffic ship at an even pace',()=>{
  const {steps,normal}=flown('patrol',0);
  assert.ok(steps.every(step=>Math.abs(step-normal)<normal*.15));
});
