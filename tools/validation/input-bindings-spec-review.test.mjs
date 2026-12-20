import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Independent §36.2 default-key transcription; browser code names remain draft.
const expected={
  'flight.steer':'MouseMove','flight.increaseSpeedOrThrust':'KeyW','flight.decreaseSpeedOrReverse':'KeyS',
  'flight.strafeLeft':'KeyA','flight.strafeRight':'KeyD','flight.strafeUp':'KeyR','flight.strafeDown':'KeyF',
  'flight.rollLeft':'KeyQ','flight.rollRight':'KeyE','flight.brake':'KeyB','flight.boost':'ShiftLeft',
  'combat.primaryFire':['MouseButton0','Space'],'combat.secondaryFire':['MouseButton2','ControlLeft','ControlRight','MetaLeft','MetaRight'],'target.nextHostile':'Tab',
  'target.selectUnderReticle':'KeyT','target.currentThreat':'KeyG','target.partyPing':'KeyY',
  'flight.interact':'KeyX','combat.countermeasure':'KeyU','view.freelook':'KeyV','view.cycleCamera':'KeyC',
  'flight.toggleAssist':'KeyZ','flight.jump':'KeyJ','power.increaseEngines':'Digit1','power.increaseDefenses':'Digit2',
  'power.increaseWeapons':'Digit3','combat.selectGroup4':'Digit4','power.balanced':'Digit5','power.engines':'Digit6',
  'power.defenses':'Shift+Digit7','power.weapons':'Shift+Digit8','menu.map':'KeyM','menu.missions':'KeyN',
  'menu.inventory':'KeyI','menu.engineering':'KeyO','menu.party':'KeyP','menu.hail':'KeyH',
  'menu.controls':'Slash','menu.backOrReleasePointer':'Escape',
};
const data=JSON.parse(await readFile(new URL('../../packages/test-fixtures/input-bindings-v0.json',import.meta.url)));
function check(fixture){
  assert.equal(fixture.status,'draft-not-approved');
  assert.equal(fixture.bindings.length,Object.keys(expected).length);
  const byAction=new Map();
  for(const entry of fixture.bindings){assert.ok(Object.hasOwn(expected,entry.action));assert.ok(!byAction.has(entry.action));byAction.set(entry.action,entry);}
  for(const [action,input] of Object.entries(expected)){assert.ok(byAction.has(action));assert.deepEqual(byAction.get(action).inputs,Array.isArray(input)?input:[input],action);}
  for(const action of ['flight.brake','flight.boost','view.freelook']) assert.equal(byAction.get(action).behavior,'hold');
}
test('draft defaults match §36.2 action-to-key assignments',()=>check(data));
test('rejects collision-free swapped or replaced defaults and changed hold semantics',()=>{
  let copy=structuredClone(data),up=copy.bindings.find(x=>x.action==='flight.strafeUp'),down=copy.bindings.find(x=>x.action==='flight.strafeDown');
  [up.inputs,down.inputs]=[down.inputs,up.inputs];assert.throws(()=>check(copy));
  copy=structuredClone(data);copy.bindings.find(x=>x.action==='flight.jump').inputs=['KeyK'];assert.throws(()=>check(copy));
  copy=structuredClone(data);copy.bindings.find(x=>x.action==='flight.brake').behavior='press';assert.throws(()=>check(copy));
});
test('transcription check alone does not validate focus contexts or most behaviors',()=>{
  const copy=structuredClone(data);
  copy.bindings.find(x=>x.action==='target.nextHostile').context='global_except_system';
  copy.bindings.find(x=>x.action==='flight.jump').behavior='hold';
  // Observed scope limit, not approval of these deliberately altered values.
  assert.doesNotThrow(()=>check(copy));
});
