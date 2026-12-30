import assert from 'node:assert/strict';
import test from 'node:test';
import {BRAKE,EMBERS,FIRES,SLABS,SLAB_REST,VENTS,blastVents,layoutEmbers,layoutFires,layoutRays,layoutSlabs,slabFacets,thrownFar} from './shatter-blast.mjs';
import {BREAK,DRIFT,cutCrust,drifted,flashAt,pieceCourses,pieceSites,shatterAt,settled,unit} from './shatter-plan.mjs';

const wound=unit([.05,.423,-.905]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],long=v=>Math.hypot(...v);
const cut=(()=>{const steps=cutCrust(wound);let r;do r=steps.next();while(!r.done);return r.value;})();
test('the partings are given once each, on the globe, and every crack has its share',()=>{
  assert.ok(cut.seams.length>500);
  for(const [m,n] of cut.seams)for(const p of [m,n])assert.ok(Math.abs(long(p.slice(0,3))-1)<1e-6);
  const keys=new Set(cut.seams.map(([m,n])=>[m,n].map(p=>p.slice(0,3).map(v=>v.toFixed(6)).join()).sort().join('|')));
  assert.ok(keys.size>cut.seams.length*.97,'no parting twice');
});
test('the blast leaves the wound hardest, its far side next, and the cracks all round',()=>{
  const vents=blastVents(cut.seams,wound),mean=kind=>{const own=vents.filter(v=>v.kind===kind);return own.reduce((n,v)=>n+v.power,0)/own.length;};
  assert.equal(vents.length,VENTS);assert.ok(mean('wound')>mean('far')&&mean('far')>mean('seam'));
  for(const v of vents){assert.ok(dot(v.from,v.way)>.2,'outward');assert.ok(Math.abs(long(v.way)-1)<1e-6);}
  assert.ok(vents.filter(v=>v.kind==='seam').some(v=>Math.abs(dot(v.from,wound))<.4));
  assert.deepEqual(blastVents(cut.seams,wound),vents,'every pilot sees the same');
  const embers=layoutEmbers(vents),fires=layoutFires(vents);
  assert.equal(embers.length,VENTS*EMBERS);assert.equal(fires.length,VENTS*FIRES);
  for(const item of [...embers,...fires])for(const v of [...item.from,...item.way,item.speed,item.size,item.delay,item.life])assert.ok(Number.isFinite(v));
  assert.ok(Math.max(...embers.map(e=>e.size))<Math.min(...fires.map(f=>f.size))*2);
});
test('rays of light stand on every parting, narrow and nearly upright',()=>{
  const rays=layoutRays(cut.seams);assert.equal(rays.length,2*cut.seams.length);
  for(const r of rays){assert.ok(dot(r.from,r.way)>.9);assert.ok(r.wide<r.long/3&&r.wide>0&&Number.isFinite(r.seed));}
});
test('what is thrown leaves fast and slows down',()=>{
  const first=thrownFar(1,1),later=thrownFar(1,6)-thrownFar(1,5);
  assert.ok(first>8*later);assert.equal(thrownFar(1,-1),0);assert.ok(thrownFar(1,99)<=1/BRAKE+1e-9);
});
test('slabs run from about a kilometre down, tumble, and rest clear of the lane',()=>{
  const slabs=layoutSlabs(cut.seams,wound),R=3800;
  assert.equal(slabs.length,SLABS);
  assert.ok(slabs[0].size*2*R>800&&slabs.at(-1).size*2*R<120);
  for(const s of slabs){
    assert.ok(1+s.far+s.size<=SLAB_REST+1e-9);assert.ok(Math.abs(s.turn)>1);
    for(const {corners,normal} of slabFacets(s,1)){assert.ok(corners.flat().every(Number.isFinite));assert.ok(Math.abs(long(normal)-1)<1e-6);for(const c of corners)assert.ok(long(c)<=s.size*1.25);}
  }
});
test('the light bursts out as the crust parts and falls fast; with reduced motion it stays low, and the field has none',()=>{
  assert.equal(flashAt(-1),0);assert.equal(flashAt(.2),1);assert.ok(flashAt(1)<.3&&flashAt(2)<.05&&flashAt(5)===0);
  assert.ok(shatterAt(10+BREAK+.2,10,{still:true}).flash<.35);assert.equal(settled().flash,0);
});
test('the pieces are kicked apart: half their way in two seconds, the rest without a jerk',()=>{
  const at=t=>drifted(t/DRIFT);
  assert.equal(at(0),0);assert.ok(Math.abs(at(DRIFT)-1)<1e-9);assert.ok(at(2)>.5&&at(2)<.75);
  for(let t=0;t<DRIFT;t+=.25)assert.ok(at(t+.25)>at(t));
  assert.ok(at(.5)-at(0)>5*(at(6.5)-at(6)));assert.ok(at(DRIFT)-at(DRIFT-.5)<.01);
  const turns=pieceCourses(pieceSites(wound),wound).map(c=>c.turn);assert.ok(turns.some(t=>t>0)&&turns.some(t=>t<0));
});
