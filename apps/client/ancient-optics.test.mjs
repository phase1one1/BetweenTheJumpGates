import test from 'node:test';
import assert from 'node:assert/strict';
import {ancientBeamFrame,cloakStrength} from './ancient-optics.mjs';

test('the origin shimmers before the ancient shot and clears while it fires',()=>{
  const shot={ancient:true,progress:0};
  assert.equal(cloakStrength({...shot,ancient:false}),0);
  assert.equal(cloakStrength({...shot,preparing:true,windupProgress:0}),0);
  const near=cloakStrength({...shot,preparing:true,windupProgress:.5});
  assert.ok(near>0 && near<1);
  assert.equal(cloakStrength({...shot,preparing:true,windupProgress:1}),cloakStrength(shot));
  assert.equal(cloakStrength({...shot,progress:.5}),1);
  const fading=cloakStrength({...shot,progress:.85});
  assert.ok(fading>0 && fading<1);
  assert.equal(cloakStrength({...shot,impact:true}),0);
});

test('the contact only flares when the beam reaches the surface',()=>{
  const start=ancientBeamFrame(0,2),travel=ancientBeamFrame(.12,2);
  const contact=ancientBeamFrame(.26,2),hold=ancientBeamFrame(.92,2);
  assert.deepEqual(start,{reach:0,light:0,contact:0});
  assert.ok(travel.reach>0 && travel.reach<1);
  assert.equal(travel.contact,0);
  assert.equal(contact.reach,1);
  assert.equal(hold.reach,1);
  assert.ok(contact.contact>hold.contact && hold.contact>0);
});
