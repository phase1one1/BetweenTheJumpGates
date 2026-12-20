// Independent candidate review only; no runtime asset or collision approval.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const get=async p=>readFile(new URL(p,root));
const bundle=JSON.parse(await get('content/fixtures/g1-candidates/records.draft.json'));
const lookup=new Map(bundle.records.map(x=>[x.id,x]));

function fixtureVertices(glb) {
  const size=glb.readUInt32LE(12),doc=JSON.parse(glb.toString('utf8',20,20+size));
  const bin=glb.subarray(20+size+8),points=[];
  for(const mesh of doc.meshes) for(const primitive of mesh.primitives) {
    const acc=doc.accessors[primitive.attributes.POSITION], view=doc.bufferViews[acc.bufferView];
    assert.equal(acc.componentType,5126);assert.equal(acc.type,'VEC3');
    const start=(view.byteOffset??0)+(acc.byteOffset??0),stride=view.byteStride??12;
    for(let i=0;i<acc.count;i++)points.push([0,1,2].map(j=>bin.readFloatLE(start+i*stride+j*4)));
  }
  return points;
}
test('the candidate envelope is not conservative for v005 static geometry',async()=>{
  const c={centerM:[0,0.2,-1],halfExtentsM:[6,2.2,15]}; // historical v003 proposal, no longer a candidate record
  const minY=c.centerM[1]-c.halfExtentsM[1];
  const points=fixtureVertices(await get('assets/runtime/human/meridian_light_freighter.blockout.v005.glb'));
  assert.ok(Math.min(...points.map(p=>p[1]))<minY);
});
test('v003 nominal upper face is narrowly inside actual float positions rather than outward-rounded',async()=>{
  const c={centerM:[0,0.2,-1],halfExtentsM:[6,2.2,15]};
  const maxY=c.centerM[1]+c.halfExtentsM[1];
  const points=fixtureVertices(await get('assets/runtime/human/meridian_light_freighter.blockout.v003.glb'));
  assert.ok(Math.max(...points.map(p=>p[1]))>maxY);
});
test('candidate closure requires more than eight direct ID strings',()=>{
  const ids=new Set(bundle.records.map(x=>x.id));
  for(const [id,field] of [['outfit.human.cargo_scanner','assetId'],['outfit.human.light_pulse_cannon','assetId'],['outfit.human.light_pulse_cannon','weaponId']])
    assert.equal(ids.has(lookup.get(id)[field]),false);
  assert.equal(lookup.get('collision.ship.human.meridian').physicalProxy,'unresolved');
  assert.equal(lookup.get('collision.ship.human.meridian').broadPhase,'unresolved');
});
