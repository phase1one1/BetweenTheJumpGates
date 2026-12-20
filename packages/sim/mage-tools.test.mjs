import test from 'node:test';import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';import {activateMageTool,activeMageTool,mageToolView} from './mage-tools.mjs';
import {advanceShots,trainingResponse} from './flight-combat.mjs';
function pilotFor(kind){const w=createWorld();addPilot(w,'a','A');const p=w.pilots.get('a');p.loadoutId='mage-'+kind;p.account.patrons={haven:true};return [w,p];}
test('tool ownership, cooldown, finite charges and serialized state',()=>{
 const [w,p]=pilotFor('repair');p.hull=20;p.account.patrons={};assert.equal(activateMageTool(p,1000),false);
 p.account.patrons={haven:true};assert.equal(activateMageTool(p,1000),true);assert.equal(p.hull,35);
 assert.equal(activateMageTool(p,1001),false);p.account=JSON.parse(JSON.stringify(p.account));
 assert.equal(mageToolView(p,1001).remaining,2);assert.equal(activateMageTool(p,31000),true);assert.equal(activateMageTool(p,61000),true);assert.equal(activateMageTool(p,91000),false);
 p.hull=0;assert.equal(activateMageTool(p,121000),false);
});
test('the probe tool activates and the veil suppresses trainer response',()=>{
 const [w,p]=pilotFor('probe');Object.assign(p,{x:310,y:60,z:700,speed:0});
 assert.equal(activateMageTool(p),true);assert.equal(activeMageTool(p,'probe'),true);
 p.loadoutId='mage-veil';assert.equal(activateMageTool(p),true);assert.equal(activeMageTool(p,'veil'),true);
 const drone=w.targets[0];Object.assign(drone,{aggressor:p.id,responseDelay:0,x:p.x,y:p.y,z:p.z+20});const before=p.shield;
 trainingResponse(w,1);assert.equal(p.shield,before);
});
test('mirage turns eligible hostile guided ordnance away from the pilot',()=>{
 const [w,p]=pilotFor('mirage');assert.equal(activateMageTool(p),true);Object.assign(p,{x:0,y:0,z:100});
 w.shots.push({id:99,ownerId:'hostile',weaponId:'seeker',primitive:'guided_projectile',kind:'missile',x:0,y:0,z:0,direction:{x:0,y:0,z:1},speed:10,range:1000,traveled:0,lockId:p.id});
 advanceShots(w,.1);assert.ok(w.shots[0].direction.x>0);
});
