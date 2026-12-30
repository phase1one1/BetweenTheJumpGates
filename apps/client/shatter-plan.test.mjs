import assert from 'node:assert/strict';
import test from 'node:test';
import {SHATTER_SECONDS} from '../../packages/sim/body-strike.mjs';
import {finish} from './steps.mjs';
import {BREAK,COLUMN,PIECES,cutCrust,pieceCourses,pieceOf,piecePose,pieceSites,settled,shatterAt,turnBy,unit} from './shatter-plan.mjs';

const wound=[.05,.423,-.905],R=3800;
const cut=finish(cutCrust(wound));
const areaOf=(p,i)=>{const v=k=>[p[3*k],p[3*k+1],p[3*k+2]],[a,b,c]=[v(i[0]),v(i[1]),v(i[2])],u=b.map((x,k)=>x-a[k]),w=c.map((x,k)=>x-a[k]);
  return Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])/2;};

test('the charge climbs, stands still, and nothing burns before the shot',()=>{
  let last=-1;
  for(let age=0;age<10;age+=.1){const s=shatterAt(age,10);assert.ok(s.charge>=last-1e-9);last=s.charge;assert.equal(s.beam,0);assert.equal(s.pieces,null);}
  assert.equal(shatterAt(9.2,10).charge,shatterAt(9.9,10).charge,'a moment of stillness');
  assert.ok(shatterAt(9.5,10).still);
});
test('the beam is a thin line first and a column within half a second',()=>{
  assert.ok(shatterAt(10.12,10).beamRadius<40);
  assert.ok(shatterAt(10+COLUMN,10).beamRadius>=280);
});
test('the break starts where the globe was, and ends as the field that stays',()=>{
  const start=shatterAt(10+BREAK,10),end=shatterAt(10+SHATTER_SECONDS,10),field=settled(),courses=pieceCourses(pieceSites(wound),wound);
  assert.equal(start.pieces,0);
  for(const key of ['pieces','heat','bulge','beam','shock'])assert.ok(Math.abs((end[key]??0)-(field[key]??0))<1e-9,key);
  for(const course of courses){const p=piecePose(course,start).p;assert.ok(Math.hypot(...p)*R<60,'only the bulge is left at the break');}
});
test('an older row, with a longer charge, runs through the same stages',()=>{
  assert.ok(shatterAt(14+1,14).beam>.8);assert.equal(shatterAt(14+BREAK-.01,14).pieces,null);assert.ok(shatterAt(14+16,14).pieces>.5);
});
test('the pieces share out the whole surface, each with thickness, on finite places',()=>{
  assert.equal(cut.outer.length,PIECES);
  let whole=0;const shares=cut.outer.map(o=>{let a=0;for(let i=0;i<o.indices.length;i+=3)a+=areaOf(o.positions,o.indices.slice(i,i+3));whole+=a;return a;});
  assert.ok(Math.abs(whole-4*Math.PI)<.03,'no hole and no overlap: '+whole);
  for(const share of shares)assert.ok(share/whole>.02&&share/whole<.16,'a huge piece, not a splinter: '+share/whole);
  for(const list of [cut.crust.positions,cut.crust.normals,...cut.outer.map(o=>o.positions)])assert.ok(list.every(Number.isFinite));
  let least=9;for(let i=0;i<cut.crust.positions.length;i+=3)least=Math.min(least,Math.hypot(...cut.crust.positions.slice(i,i+3)));
  assert.ok(least<.8&&least>.6,'thick crust: '+least);
});
test('faces look outward, so the planet\'s own material lights them',()=>{
  for(const o of cut.outer)for(let i=0;i<o.indices.length;i+=33){
    const [a,b,c]=[0,1,2].map(k=>o.positions.slice(3*o.indices[i+k],3*o.indices[i+k]+3)),u=b.map((x,k)=>x-a[k]),w=c.map((x,k)=>x-a[k]);
    const n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
    if(Math.hypot(...n)>1e-7)assert.ok(n[0]*a[0]+n[1]*a[1]+n[2]*a[2]<0,'wound like the globe (Babylon is left-handed)');
  }
});
test('no piece reaches the jumpgate or the transport lane',()=>{
  const courses=pieceCourses(cut.sites,wound),gate=Math.hypot(2752+2312,1709,988-6868)/R;
  for(const [k,course] of courses.entries()){
    const {p,q}=piecePose(course,settled());let far=0;
    for(let i=0;i<cut.outer[k].positions.length;i+=3)far=Math.max(far,Math.hypot(...turnBy(q,cut.outer[k].positions.slice(i,i+3)).map((v,n)=>v+p[n])));
    assert.ok(far<gate-.25,'piece '+k+' ends within '+far+' radii, the gate is at '+gate);
  }
});
test('the wound lies where several pieces meet, so the first cracks run out from it',()=>{
  const around=new Set();for(let i=0;i<40;i++)around.add(pieceOf(cut.sites,unit(wound.map((v,k)=>v+.34*Math.sin(i*.157+k*2.1)))));
  assert.ok(around.size>=3,'pieces round the wound: '+around.size);
});
