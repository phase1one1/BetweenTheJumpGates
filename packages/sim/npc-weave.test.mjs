// Crew tier scales how much an NPC fighter weaves sideways on its break-off (npc-captains.json `weave`, npc-strafe.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {strafeStep} from './npc-strafe.mjs';
import {captainTiers} from './npc-captains.mjs';
import {npcLimits} from './npc-performance.mjs';

const weaveOf=tier=>captainTiers[tier].weave??1;
// The sideways (off the line of sight) share of the heading on the first break-off from a head-on pass at the target.
function breakOffSideways(tier){
  const craft={id:'f1',hullId:'sentri',x:0,y:0,z:-200,vx:0,vy:0,vz:60,yaw:0,pitch:0,wingSide:1};
  const target={x:0,y:0,z:0},limits=npcLimits(craft);
  let widest=0,broke=false;
  for(let i=0;i<30*12;i++){
    const phase=strafeStep(craft,target,1/30,{speed:90,turnRate:limits.yaw,accel:limits.accel,maxSpeed:limits.speedLimit,weave:weaveOf(tier)});
    if(phase==='away')broke=true;else if(broke)break;// the first break-off only
    if(phase==='away')widest=Math.hypot(craft.vx,craft.vy)/Math.max(1,craft.speed);// the share carried at the end of the break-off
  }
  return widest;
}

test('green crews weave less than veterans, standard no more than veteran, and every weave is a valid fraction',()=>{
  assert.ok(weaveOf('green')<weaveOf('standard'),'green weaves less than standard');
  assert.ok(weaveOf('standard')<=weaveOf('veteran'));
  assert.equal(weaveOf('veteran'),1);assert.equal(weaveOf('champion'),1);
  for(const tier of Object.keys(captainTiers))assert.ok(weaveOf(tier)>0&&weaveOf(tier)<=1,tier);
});

test('a green fighter swings out less to the side on its break-off than a veteran',()=>{
  assert.ok(breakOffSideways('green')<breakOffSideways('veteran')*.8,'green '+breakOffSideways('green').toFixed(0)+' vs veteran '+breakOffSideways('veteran').toFixed(0));
});
