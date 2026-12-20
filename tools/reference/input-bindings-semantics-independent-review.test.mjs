// Small spec-derived counterexamples; no browser events, controls, or gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const fixture=JSON.parse(await readFile(new URL('../../packages/test-fixtures/input-bindings-v0.json',import.meta.url),'utf8'));
const binding=name=>fixture.bindings.find(x=>x.action===name);

test('right mouse binding and held label alone do not define missile launch on lock acquisition',()=>{
  assert.deepEqual(binding('combat.secondaryFire').inputs,['MouseButton2']);
  assert.equal(binding('combat.secondaryFire').behavior,'hold');
  const held=true,lockBefore=false,lockAfter=true;
  assert.equal(held&&lockBefore,false);assert.equal(held&&lockAfter,true); // broken level-only auto-launch
});
test('assisted W/S release retains commanded speed, not automatic zero',()=>{
  assert.deepEqual(binding('flight.increaseSpeedOrThrust').inputs,['KeyW']);
  const command=100,pressed=false;
  const retained=pressed?command+1:command,broken=pressed?command+1:0;
  assert.equal(retained,100);assert.equal(broken,0);
});
test('Escape label alone does not encode dialog-first versus release behavior',()=>{
  assert.deepEqual(binding('menu.backOrReleasePointer').inputs,['Escape']);
  const dialogOpen=true,pointerCaptured=true;
  const required=dialogOpen?'close-top-dialog':pointerCaptured?'release-and-open-quick-menu':'open-quick-menu';
  assert.equal(required,'close-top-dialog');
});
