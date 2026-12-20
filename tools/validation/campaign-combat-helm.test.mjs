import test from 'node:test';
import assert from 'node:assert/strict';
import {pointCombatHelm} from './campaign-combat-helm.mjs';

// Driver geometry only: this does not stage any gameplay progress or hits.
const pilot={x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,pitch:0,roll:0,yawLimit:1,pitchLimit:1};
function fakePage(){
 const actions=[];
 return {actions,locator:()=>({boundingBox:async()=>({x:0,y:0,width:1024,height:720})}),mouse:{move:async(x,y)=>actions.push({x,y})},keyboard:{press:async key=>actions.push({key})}};
}
test('an exactly rearward target commands a deterministic real turn instead of a zero cross product',async()=>{
 const page=fakePage(),result=await pointCombatHelm(page,pilot,{x:0,y:0,z:-100},{primitive:'beam',offset:[0,0,0]});
 assert.equal(result.angle,Math.PI);assert.equal(result.turn,1);assert.equal(Math.abs(result.look),0);
 assert.ok(page.actions.at(-1).x>512);assert.ok(page.actions.some(a=>a.key==='l'));
});
test('a beam aims at the current target and preserves finite steering with a banked ship',async()=>{
 const page=fakePage(),target={x:100,y:20,z:100,vx:90,vy:0,vz:30};
 const result=await pointCombatHelm(page,{...pilot,roll:Math.PI/2},target,{primitive:'beam',offset:[0,0,0]});
 assert.deepEqual(result.aim,{x:100,y:20,z:100});assert.ok(Number.isFinite(result.turn)&&Number.isFinite(result.look));
});
