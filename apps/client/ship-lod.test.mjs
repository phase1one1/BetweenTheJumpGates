import test from 'node:test';
import assert from 'node:assert/strict';
import {LOD,screenCoverage,distanceForCoverage,nextLevel,partsOf,keepParts,averageColour,isGlowMaterial} from './ship-lod-math.mjs';

const tan=Math.tan(.88/2);
// A box as 12 triangles with its own vertices (the way the hull builders emit them).
function box(cx,cy,cz,s){
  const positions=[],indices=[];
  const faces=[[0,0,1],[0,0,-1],[0,1,0],[0,-1,0],[1,0,0],[-1,0,0]];
  for(const [nx,ny,nz] of faces){
    const u=nx?[0,1,0]:[1,0,0],v=nx?[0,0,1]:ny?[0,0,1]:[0,1,0],base=positions.length/3;
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])positions.push(cx+(nx+u[0]*a+v[0]*b)*s/2,cy+(ny+u[1]*a+v[1]*b)*s/2,cz+(nz+u[2]*a+v[2]*b)*s/2);
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  return {positions,indices};
}
const combine=(...boxes)=>{
  const positions=[],indices=[];
  for(const b of boxes){const base=positions.length/3;positions.push(...b.positions);indices.push(...b.indices.map(i=>i+base));}
  return {positions,indices};
};

test('a capital switches to the middle model much further out than a fighter',()=>{
  const fighter=8,capital=250;
  const at=radius=>distanceForCoverage(radius,LOD.midEnter,tan);
  assert.ok(at(capital)>at(fighter)*10);
  // same distance: the capital is still near while the fighter has already switched
  const d=1500;
  assert.equal(nextLevel('near',screenCoverage(capital,d,tan)),'near');
  assert.equal(nextLevel('near',screenCoverage(fighter,d,tan)),'mid');
});

test('hysteresis: no flip-flop at the switch distance',()=>{
  const radius=20,edge=distanceForCoverage(radius,LOD.midEnter,tan);
  let level='near';
  const trail=[];
  for(const scale of [.99,1.01,.99,1.01,1.02,1.03,.98,1.01]){level=nextLevel(level,screenCoverage(radius,edge*scale,tan));trail.push(level);}
  const flips=trail.filter((l,i)=>i&&l!==trail[i-1]).length;
  assert.ok(flips<=1,trail.join());
  // coming back needs more than the entry margin
  assert.equal(nextLevel('mid',LOD.midEnter*1.01),'mid');
  assert.equal(nextLevel('mid',LOD.midExit*1.05),'near');
});

test('far draws nothing; exempt ships stay full; mission entities are never far',()=>{
  const tiny=LOD.farEnter*.5;
  assert.equal(nextLevel('mid',tiny),'far');
  assert.equal(nextLevel('far',LOD.farExit*.9),'far');
  assert.equal(nextLevel('far',LOD.farExit*1.1),'mid');
  assert.equal(nextLevel('mid',tiny,{exempt:true}),'near');
  assert.equal(nextLevel('far',tiny,{exempt:true}),'near');
  assert.equal(nextLevel('mid',tiny,{keepDrawn:true,distance:90000}),'mid');
  assert.equal(nextLevel('near',.5,{distance:LOD.hardCeiling+1}),'far');
});

test('dense fleets simplify distant hulls without hiding contacts or reducing close and focused detail',()=>{
  const fleet={fleetSize:49,distance:1500},coverage=.1;
  assert.equal(nextLevel('near',coverage,{distance:1500,fleetSize:8}),'near');
  assert.equal(nextLevel('near',coverage,fleet),'mid');
  assert.equal(nextLevel('mid',coverage,{...fleet,distance:400}),'near');
  assert.equal(nextLevel('mid',coverage,{...fleet,exempt:true}),'near');
  assert.equal(nextLevel('far',0,{...fleet,keepDrawn:true}),'mid');
  assert.equal(nextLevel('near',LOD.farEnter*1.1,fleet),'mid');
  assert.equal(nextLevel('mid',LOD.farEnter*.9,fleet),'far');
});

test('fleet changes retain hysteresis and never simplify a prominent hull',()=>{
  const fleet={fleetSize:49,distance:2000};
  assert.equal(nextLevel('near',.10,{...fleet,fleetSize:20}),'near');
  assert.equal(nextLevel('near',.10,{...fleet,fleetSize:35}),'mid');
  assert.equal(nextLevel('mid',.10,{...fleet,fleetSize:34}),'mid');
  assert.equal(nextLevel('mid',.13,fleet),'mid');
  assert.equal(nextLevel('near',.13,fleet),'near');
  assert.equal(nextLevel('mid',.2,{...fleet,fleetSize:100}),'near');
});

test('coverage falls with distance and rises with size',()=>{
  assert.ok(screenCoverage(10,100,tan)>screenCoverage(10,200,tan));
  assert.ok(screenCoverage(20,100,tan)>screenCoverage(10,100,tan));
  assert.equal(screenCoverage(0,100,tan),0);
});

test('parts: separate boxes are separate parts, and small ones are dropped',()=>{
  const hull=combine(box(0,0,0,10),box(8,0,0,6),box(0,0,6,.2),box(3,3,3,.15));
  const parts=partsOf(new Float32Array(hull.positions),hull.indices);
  assert.equal(parts.length,4);
  const kept=keepParts(parts,20);
  assert.equal(kept.length,2);
  assert.ok(kept.every(p=>p.diagonal>=20*LOD.partFraction));
  const before=parts.reduce((n,p)=>n+p.triangles.length,0),after=kept.reduce((n,p)=>n+p.triangles.length,0);
  assert.ok(after<before);
});

test('parts: the triangle budget drops the smallest parts first and always keeps one',()=>{
  const boxes=Array.from({length:30},(_,i)=>box(i*3,0,0,1+i*.1));
  const hull=combine(...boxes),parts=partsOf(new Float32Array(hull.positions),hull.indices);
  const kept=keepParts(parts,60,{fraction:0,budget:100});
  const total=kept.reduce((n,p)=>n+p.triangles.length,0);
  assert.ok(total<=100*3 && total<parts.length*12*3);
  const smallestKept=Math.min(...kept.map(p=>p.diagonal)),dropped=parts.filter(p=>!kept.includes(p));
  assert.ok(dropped.every(p=>p.diagonal<=smallestKept));
  assert.equal(keepParts(parts,60,{fraction:0,budget:0}).length,1);
});

test('average colour and glow classification',()=>{
  const px=new Uint8Array([200,100,0,255, 0,100,200,255, 0,0,0,0]);
  const [r,g,b]=averageColour(px);
  assert.ok(Math.abs(r-100/255)<.01 && Math.abs(g-100/255)<.01 && Math.abs(b-100/255)<.01);
  assert.ok(isGlowMaterial({emissive:[1,.8,.4],diffuse:[0,0,0],name:'window light'}));
  assert.ok(!isGlowMaterial({emissive:[0,0,0],diffuse:[.6,.6,.6],name:'hull plating'}));
});
