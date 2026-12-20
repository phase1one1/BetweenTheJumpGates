import test from 'node:test';
import assert from 'node:assert/strict';
import {chamferRect,crescentOutline,mmul,rotZ,rotY,UPRIGHT,alongBasis,makeStationBuilder,seeded} from './station-kit.js';

const close=(a,b,eps=1e-9)=>Math.abs(a-b)<eps;

test('chamferRect is an octagon inside its rectangle', () => {
  const p=chamferRect(60,46,11);
  assert.equal(p.length,8);
  for(const [x,y] of p){assert.ok(Math.abs(x)<=30+1e-9&&Math.abs(y)<=23+1e-9);}
});

test('crescentOutline reaches its span and rise at the horn tip', () => {
  const n=14,p=crescentOutline(120,150,30,n),tipOuter=p[n],tipInner=p[n+1];
  const tip=[(tipOuter[0]+tipInner[0])/2,(tipOuter[1]+tipInner[1])/2];
  assert.ok(close(tip[0],120,1e-6)&&close(tip[1],150,1e-6));
  assert.ok(p.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)));
});

test('rotations compose and the bases are orthonormal', () => {
  const I=mmul(rotZ(.7),rotZ(-.7));for(let i=0;i<9;i++)assert.ok(close(I[i],i%4===0?1:0));
  for(const M of [UPRIGHT,alongBasis([1,2,3]),rotY(1.1)]){
    const col=c=>[M[c],M[3+c],M[6+c]];
    for(let a=0;a<3;a++)for(let b=0;b<3;b++){const d=col(a).reduce((s,v,i)=>s+v*col(b)[i],0);assert.ok(close(d,a===b?1:0,1e-9));}
  }
  // UPRIGHT turns local Z (the lathe axis) to world +Y.
  assert.deepEqual([UPRIGHT[2],UPRIGHT[5],UPRIGHT[8]],[0,1,0]);
});

test('builder merges per frame and material and counts triangles', () => {
  const B=makeStationBuilder(null),frame={},mat={name:'m'},mat2={name:'n'};
  B.box(frame,mat,[0,0,0],[2,2,2]);
  B.at(rotZ(.5),[10,0,0],2,()=>B.box(frame,mat,[0,0,0],[1,1,1]));
  B.lathe(frame,mat2,[[0,1],[4,1]],12);
  assert.deepEqual(B.stats(),{tris:12+12+24,groups:2});
});

test('every design kit has a painter and nearby port seeds give different compositions', async () => {
  const {KITS}=await import('./station-kit-paint.js');
  const {KIT_IDS}=await import('../../packages/sim/station-designs.mjs');
  const {seededPort}=await import('./station-roles.js');
  for(const id of KIT_IDS)assert.ok(KITS[id],'no station kit '+id);
  const a=seededPort(1321)(),b=seededPort(1327)();assert.ok(Math.abs(a-b)>.01);
  const c=seededPort(1321),d=seededPort(1321);for(let i=0;i<5;i++)assert.equal(c(),d());
});

test('icosphere is closed and the triangle soup counts its faces', async () => {
  const {icosphere}=await import('./station-kit.js');
  const {pts,faces}=icosphere(2);assert.equal(faces.length,320);assert.equal(pts.length,162);
  const B=makeStationBuilder(null),frame={},mat={name:'rock'};B.tris(frame,mat,pts,faces);
  assert.deepEqual(B.stats(),{tris:320,groups:1});
});

test('seeded is deterministic', () => {
  const a=seeded(42),b=seeded(42);for(let i=0;i<5;i++)assert.equal(a(),b());
});

test('B3 kit parts: tubes, faceted blades and radiators build closed, finite geometry', async () => {
  const {tube,facetBlade,radiatorFin}=await import('./station-kit.js');
  const B=makeStationBuilder(null),frame={},m={hull:{name:'h'},glow:{name:'g'},dark:{name:'d'},trim:{name:'t'},accent:{name:'a'},collector:{name:'c'}},K={B,m};
  tube(K,frame,m.hull,[[0,0,0],[0,10,5],[0,20,0]],[3,2,.1],{seg:8});
  assert.equal(B.stats().tris,2*8*2+8); // two segments of 8 quads, a cap at the thick end only
  const secs=facetBlade(K,frame,[[0,0,0],[0,0,10],[0,0,20]],[8,6,2],[2,2,1],[0,1,0]);
  assert.equal(secs.length,3);assert.ok(secs.flat(2).every(Number.isFinite));
  radiatorFin(K,frame,0,[10,40],[-8,8]);
  assert.ok(B.stats().groups>=4);
});

test('every hero builder id in the port table has a client recipe', async () => {
  const {readFileSync}=await import('node:fs');
  const {STATION_DESIGNS}=await import('../../packages/sim/station-designs.mjs');
  const src=readFileSync(new URL('./station-archetypes.js',import.meta.url),'utf8'),block=src.slice(src.indexOf('export const HERO_BUILDERS'),src.indexOf('};',src.indexOf('export const HERO_BUILDERS')));
  const ids=Object.values(STATION_DESIGNS).map(d=>d.heroBuilder).filter(id=>id&&id!=='babylon5');
  assert.equal(ids.length,9);
  for(const id of ids)assert.match(block,new RegExp('(^|[^a-z_])'+id+':'),'no hero recipe for '+id);
});
