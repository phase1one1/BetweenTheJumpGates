import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const fixture=JSON.parse(await readFile(new URL('../../packages/test-fixtures/loot-odds-v0.json',import.meta.url)));

// Static arithmetic review of §27.3/§31.4(A), not random reward generation.
function validateTails(data){
  assert.deepEqual(data.rarities,['common','uncommon','rare','epic','relic']);
  assert.equal(data.rowsPercent.length,5);
  for(const row of data.rowsPercent){assert.equal(row.length,5);assert.ok(row.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100),'Exact integer percentage rows required');assert.equal(row.reduce((a,b)=>a+b,0),100);}
  function tails(d,s){
    // All legal integer-index scores have denominator three. Keep every
    // probability scaled by three so comparisons use exact integer arithmetic.
    const numerator=2*d+s,low=Math.floor(numerator/3),high=Math.min(4,low+1),remainder=numerator%3;
    const p=data.rowsPercent[low].map((n,i)=>n*(3-remainder)+data.rowsPercent[high][i]*remainder);
    return [p[2]+p[3]+p[4],p[3]+p[4],p[4]];
  }
  for(let d=0;d<=4;d++)for(let s=0;s<=4;s++)for(const [nextD,nextS] of [[d+1,s],[d,s+1]]){
    if(nextD>4||nextS>4)continue;
    const before=tails(d,s),after=tails(nextD,nextS);
    assert.ok(after[0]>before[0],`Rare+ must increase at ${d},${s}`);
    for(let i=1;i<3;i++)assert.ok(after[i]>=before[i],`tail ${i} must not decrease at ${d},${s}`);
  }
}
test('all valid index steps strictly improve Rare+ and do not decrease Epic+ or Relic',()=>validateTails(fixture));
test('detects a degraded Epic+ tail even when row sums and Rare+ totals stay unchanged',()=>{
  const changed=structuredClone(fixture);
  changed.rowsPercent[2]=[25,36,37,2,0];
  assert.equal(changed.rowsPercent[2].reduce((a,b)=>a+b,0),100);
  assert.equal(changed.rowsPercent[2].slice(2).reduce((a,b)=>a+b,0),39);
  assert.throws(()=>validateTails(changed),/tail/);
});
test('rejects fractional rows outside this exact integer fixture policy',()=>{
  const changed=structuredClone(fixture);
  changed.rowsPercent[0][0]-=1e-10;
  changed.rowsPercent[0][4]+=1e-10;
  assert.equal(changed.rowsPercent[0].reduce((a,b)=>a+b,0),100);
  // This very small decline used to slip through the floating tolerance.
  assert.ok(changed.rowsPercent[0][4] > changed.rowsPercent[0][4]*2/3);
  assert.throws(()=>validateTails(changed),/Exact integer percentage rows required/);
});
test('rejects a flat Rare+ tail even when both rows sum to 100',()=>{
  const changed=structuredClone(fixture);
  changed.rowsPercent[1]=[...changed.rowsPercent[0]];
  assert.throws(()=>validateTails(changed),/Rare\+ must increase/);
});
