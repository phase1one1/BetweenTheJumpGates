// Illustrative candidate boundaries; not an energy ledger or input implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
const eligible=({direct,reactor,cap,jump,held,tick,next})=>
  Boolean(held&&!jump&&tick>=next&&direct>=20000&&reactor>=20000); // capacitor deliberately excluded

test('direct-only candidate rejects despite a charged capacitor',()=>{
  assert.equal(eligible({direct:19999,reactor:100000,cap:100000,jump:false,held:true,tick:15,next:15}),false);
  assert.equal(eligible({direct:20000,reactor:19999,cap:100000,jump:false,held:true,tick:15,next:15}),false);
});
test('active jump suppresses shot and held state is required at cooldown boundary',()=>{
  const x={direct:20000,reactor:20000,cap:0,jump:false,held:true,tick:115,next:115};
  assert.equal(eligible({...x,jump:true}),false);assert.equal(eligible({...x,held:false}),false);
  assert.equal(eligible({...x,tick:114}),false);assert.equal(eligible(x),true);
});
test('shared direct budget cannot pay two simultaneous 20k shots from 30k',()=>{
  const requests=[{group:2,id:'b'},{group:1,id:'a'}];let remaining=30000;const accepted=[];
  for(const r of requests.toSorted((a,b)=>a.group-b.group)) if(remaining>=20000){accepted.push(r.id);remaining-=20000;}
  assert.deepEqual(accepted,['a']);assert.equal(remaining,10000);
  const broken=requests.filter(()=>30000>=20000);assert.equal(broken.length,2); // duplicate budget snapshot
});
