// Integer-joule reference for one draft single-beam fixture, not production tick logic.
import test from 'node:test';
import assert from 'node:assert/strict';

// Direct weapon energy 250 J; eligible capacitor discharge 50 J; beam demand 100 J.
function proposed({jumpCost=300,eligible=true}) {
  let direct=250,cap=50; const before=direct+cap;
  const affordable=eligible && jumpCost <= direct+cap;
  let jumpDirect=0,jumpCap=0,beam=0;
  if (affordable) {jumpDirect=Math.min(jumpCost,direct); jumpCap=jumpCost-jumpDirect; direct-=jumpDirect;cap-=jumpCap;}
  else {beam=100;direct-=beam;}
  return {admitted:affordable,jumpDirect,jumpCap,beam,direct,cap,before};
}
// Deliberately wrong: spending beam energy before testing a competing jump.
function beamFirst() {
  let direct=250,cap=50;direct-=100;
  return {beam:100,jumpAdmitted:300<=direct+cap};
}
test('fully affordable jump is preflighted before beam and suppresses its entire draw',()=>{
  const r=proposed({});
  assert.deepEqual(r,{admitted:true,jumpDirect:250,jumpCap:50,beam:0,direct:0,cap:0,before:300});
  assert.equal(r.jumpDirect+r.jumpCap+r.beam+r.direct+r.cap,r.before);
  assert.deepEqual(beamFirst(),{beam:100,jumpAdmitted:false});
});
test('insufficient new jump changes no jump resources and eligible beam gets its turn',()=>{
  const r=proposed({jumpCost:301});
  assert.deepEqual(r,{admitted:false,jumpDirect:0,jumpCap:0,beam:100,direct:150,cap:50,before:300});
  assert.equal(r.jumpDirect+r.jumpCap+r.beam+r.direct+r.cap,r.before);
});
test('failed non-energy predicate also suppresses no beam and debits no jump energy',()=>{
  const r=proposed({eligible:false});assert.equal(r.admitted,false);
  assert.equal(r.jumpDirect+r.jumpCap,0);assert.equal(r.beam,100);
});
