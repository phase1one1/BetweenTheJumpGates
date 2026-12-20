// Independent source and rational checks; no RNG or loot implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const fixture=JSON.parse(await readFile(new URL('packages/test-fixtures/loot-odds-v0.json',root),'utf8'));
const spec=await readFile(new URL('Babylon5_Free_Captain_Design_Spec.md',root),'utf8');
const table=spec.slice(spec.indexOf('### 27.3'),spec.indexOf('### 27.4'));
const expected=table.split(/\r?\n/).filter(l=>/^\| [0-4] \|/.test(l)).map(l=>l.split('|').slice(2,7).map(x=>Number(x.trim().replace('%',''))));

test('fixture independently matches each §27.3 row, not just its monotone tails',()=>{
  assert.equal(expected.length,5);assert.deepEqual(fixture.rowsPercent,expected);
});
test('all 25 score numerators and exact interpolated probability totals are bounded',()=>{
  for(let d=0;d<=4;d++)for(let s=0;s<=4;s++){
    const q=BigInt(2*d+s),lo=Number(q/3n),rem=q%3n,hi=Math.min(4,lo+1);
    const weights=fixture.rowsPercent[lo].map((x,i)=>BigInt(x)*(3n-rem)+BigInt(fixture.rowsPercent[hi][i])*rem);
    assert.equal(weights.reduce((a,b)=>a+b,0n),300n);
    assert.ok(weights.every(x=>x>=0n&&x<=300n));
  }
});
test('tail monotonicity cannot detect a common/uncommon transcription swap',()=>{
  const altered=structuredClone(fixture.rowsPercent);altered[0][0]--;altered[0][1]++;
  assert.equal(altered[0].reduce((a,b)=>a+b,0),100);
  assert.deepEqual(altered.map(r=>r.slice(2)),fixture.rowsPercent.map(r=>r.slice(2)));
  assert.notDeepEqual(altered,expected);
});
test('array iteration skips holes in an artificial non-JSON row',()=>{
  const row=structuredClone(fixture.rowsPercent[0]);delete row[0];row[1]=95;
  assert.equal(row.length,5);assert.equal(row.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100),true);
  assert.equal(row.reduce((a,b)=>a+b,0),100);assert.deepEqual(row.slice(2),fixture.rowsPercent[0].slice(2));
});
