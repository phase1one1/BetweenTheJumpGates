import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lootOddsPercent} from './loot-odds-v1.mjs';

const fixture=JSON.parse(await readFile(new URL('../../packages/test-fixtures/loot-odds-v0.json',import.meta.url),'utf8'));
test('five integral-score cases agree with versioned table',()=>{
  for (let d=0;d<=4;d++) for (let s=0;s<=4;s++) {
    const n=2*d+s;
    if(n%3===0) assert.deepEqual(lootOddsPercent(d,s),fixture.rowsPercent[n/3]);
  }
});
test('interpolates exact neighboring row weights and conserves total',()=>{
  for(let d=0;d<=4;d++) for(let s=0;s<=4;s++) {
    const score=4*(d+0.5*s)/6, low=Math.floor(score), fraction=score-low;
    const high=Math.min(4,low+1), values=lootOddsPercent(d,s);
    values.forEach((value,i)=>assert.ok(Math.abs(value-(fixture.rowsPercent[low][i]*(1-fraction)+fixture.rowsPercent[high][i]*fraction))<1e-12));
    assert.ok(Math.abs(values.reduce((a,b)=>a+b,0)-100)<1e-12);
  }
});
test('rejects invalid index types, fractions, infinities and ranges',()=>{
  for(const value of [-1,5,0.5,NaN,Infinity,'1',null,undefined]) {
    assert.throws(()=>lootOddsPercent(value,0),RangeError);
    assert.throws(()=>lootOddsPercent(0,value),RangeError);
  }
});
