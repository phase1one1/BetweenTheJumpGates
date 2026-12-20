import test from 'node:test';
import assert from 'node:assert/strict';
import {refusalFrom} from './bonded-refusal.mjs';

test('refusal is reported only for the pending order and only when ok is false',()=>{
 const pending={seq:3,itemIds:['glass']};
 assert.deepEqual(refusalFrom({ok:false,requestSeq:3,receipt:'The ship locker is full.'},pending),{itemIds:['glass'],text:'The ship locker is full.'});
 assert.equal(refusalFrom({ok:true,requestSeq:3,receipt:'Sold.'},pending),undefined);
 assert.equal(refusalFrom({ok:false,requestSeq:2,receipt:'old'},pending),undefined);
 assert.equal(refusalFrom({requestSeq:3},pending),undefined);
 assert.equal(refusalFrom({ok:false,requestSeq:3,receipt:''},pending).text,'The order was refused.');
 assert.equal(refusalFrom({ok:false,requestSeq:3,receipt:'x'},undefined),undefined);
});
