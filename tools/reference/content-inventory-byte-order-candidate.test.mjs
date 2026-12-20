// Bounded ordering illustration, not a filesystem policy or pack-hash implementation.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const ordered=keys=>{
  const result=keys.map(bytes=>Buffer.from(bytes)).sort(Buffer.compare);
  for(let i=1;i<result.length;i++) if(Buffer.compare(result[i-1],result[i])===0) throw Error('DUPLICATE_KEY');
  return result.map(b=>b.toString('hex'));
};
test('unsigned bytewise order is independent of input order, with proper prefixes first',()=>{
  const keys=[[255],[97,0],[97],[65],[128],[97,1]];
  const expected=['41','61','6100','6101','80','ff'];
  assert.deepEqual(ordered(keys),expected);
  assert.deepEqual(ordered([...keys].reverse()),expected);
  assert.deepEqual(ordered([keys[3],keys[1],keys[5],keys[0],keys[2],keys[4]]),expected);
});
test('duplicate key bytes fail even if independently allocated',()=>{
  assert.throws(()=>ordered([[97],[98],[97]]),/DUPLICATE_KEY/);
});
