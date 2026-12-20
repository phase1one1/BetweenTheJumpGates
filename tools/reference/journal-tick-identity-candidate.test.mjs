// Abstract tuple identity only, not a journal, codec or retry protocol.
import test from 'node:test';
import assert from 'node:assert/strict';
function same(a,b){return a.campaign===b.campaign&&a.room===b.room&&a.generation===b.generation&&a.tick===b.tick;}
function insert(rows,record){if(rows.some(row=>same(row.key,record.key)))return {ok:false,code:'DUPLICATE_KEY'};return {ok:true,rows:[...rows,record]};}
const key={campaign:'c1',room:'r1',generation:1,tick:10},record={key,payload:'a'};
test('one committed record per exact four-part identity, even for identical bytes',()=>{
  for(const payload of ['a','different'])assert.deepEqual(insert([record],{key:{...key},payload}),{ok:false,code:'DUPLICATE_KEY'});
});
test('each identity dimension matters and payload is not identity',()=>{
  for(const [field,value] of [['campaign','c2'],['room','r2'],['generation',2],['tick',11]]){
    const result=insert([record],{key:{...key,[field]:value},payload:'a'});assert.equal(result.ok,true,field);assert.equal(result.rows.length,2);
  }
});
test('ambiguous delimiter encoding can conflate distinct tuples',()=>{
  const a={campaign:'c|r',room:'x',generation:1,tick:2},b={campaign:'c',room:'r|x',generation:1,tick:2};
  const naive=k=>[k.campaign,k.room,k.generation,k.tick].join('|');
  assert.equal(same(a,b),false);assert.equal(naive(a),naive(b));
});
