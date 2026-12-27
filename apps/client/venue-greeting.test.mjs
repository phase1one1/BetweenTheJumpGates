import test from 'node:test';
import assert from 'node:assert/strict';
import {createVenueGreetings} from './venue-greeting.mjs';

const old={id:'old',text:'Old news.'},taken={id:'taken',text:'It is crated.'},name='Edda Pell';

test('the line for a job just taken is said at once, to the pilot who is still with her',()=>{
  const greetings=createVenueGreetings();
  assert.equal(greetings.look(name,undefined,{opened:true}),undefined,'she has only her usual greeting');
  assert.equal(greetings.text(name),undefined);
  assert.equal(greetings.look(name,taken),taken);assert.equal(greetings.text(name),taken.text);
  assert.equal(greetings.look(name,taken),undefined,'said once, however often the room is drawn');
  assert.equal(greetings.look(name,undefined),undefined);assert.equal(greetings.text(name),taken.text,'and it stays for the visit');
});

test('an older reaction that comes up behind the one just heard does not take its place',()=>{
  const greetings=createVenueGreetings();
  greetings.look(name,taken,{opened:true});
  assert.equal(greetings.look(name,old),undefined);assert.equal(greetings.text(name),taken.text);
  assert.equal(greetings.look(name,old,{opened:true}),undefined,'nor when he comes back to her');
});

test('a new reaction takes the place of the greeting she had, also with an older one waiting',()=>{
  const greetings=createVenueGreetings();
  greetings.look(name,{id:'first',text:'Hello again.'},{opened:true});greetings.look(name,old);
  assert.equal(greetings.look(name,taken),taken);
  assert.equal(greetings.look(name,old),undefined);assert.equal(greetings.text(name),taken.text);
});

test('an answer the pilot has asked for is not cut short: the reaction is there when he comes back',()=>{
  const greetings=createVenueGreetings();
  greetings.look(name,undefined,{opened:true});
  assert.equal(greetings.look(name,taken,{answering:true}),undefined);assert.equal(greetings.text(name),undefined);
  assert.equal(greetings.look(name,taken),undefined);
  assert.equal(greetings.look(name,taken,{opened:true}),taken);
});
