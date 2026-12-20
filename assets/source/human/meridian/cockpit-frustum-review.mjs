// WIP offline geometric review: samples a finite pinhole ray grid against
// conservative mesh AABBs. Not a renderer, collision system or full-frustum proof.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

export function readIdentityMeshBounds(glb) {
  if (!Buffer.isBuffer(glb) || glb.length < 28 || glb.toString('ascii',0,4)!=='glTF' || glb.readUInt32LE(4)!==2 || glb.readUInt32LE(8)!==glb.length) throw new Error('Invalid GLB header');
  const jsonLength=glb.readUInt32LE(12), at=20+jsonLength;
  if (jsonLength%4 || glb.toString('ascii',16,20)!=='JSON' || at+8>glb.length || glb.toString('ascii',at+4,at+8)!=='BIN\0' || at+8+glb.readUInt32LE(at)!==glb.length) throw new Error('Invalid GLB chunks');
  const doc=JSON.parse(glb.toString('utf8',20,at)), bin=glb.subarray(at+8);
  const root=doc.nodes[doc.scenes[doc.scene].nodes[0]];
  for(const key of ['matrix','translation','rotation','scale']) if(root[key]!==undefined) throw new Error('Transformed root unsupported');
  const boxes=[];
  for(const index of root.children) {
    const node=doc.nodes[index]; if(node.mesh===undefined) continue;
    for(const key of ['matrix','translation','rotation','scale']) if(node[key]!==undefined) throw new Error(`Transformed mesh unsupported: ${node.name}`);
    const primitives=doc.meshes[node.mesh].primitives;
    if(primitives.length!==1) throw new Error('Expected one primitive per box');
    const accessor=doc.accessors[primitives[0].attributes.POSITION], view=doc.bufferViews[accessor.bufferView];
    if(accessor.type!=='VEC3' || accessor.componentType!==5126 || accessor.count!==8 || view.buffer!==0 || view.byteStride!==undefined) throw new Error('Unsupported geometry');
    const start=(view.byteOffset??0)+(accessor.byteOffset??0), end=start+8*12;
    if(end>(view.byteOffset??0)+view.byteLength || end>bin.length) throw new Error('Position buffer out of range');
    const points=Array.from({length:8},(_,i)=>[0,1,2].map(j=>bin.readFloatLE(start+i*12+j*4)));
    if(!points.flat().every(Number.isFinite)) throw new Error('Nonfinite geometry');
    const min=[0,1,2].map(j=>Math.min(...points.map(p=>p[j]))), max=[0,1,2].map(j=>Math.max(...points.map(p=>p[j])));
    if(min.some((n,i)=>max[i]-n<1e-6)) throw new Error('Degenerate box');
    const corners=new Set(points.map(p=>p.map((n,j)=>Math.abs(n-min[j])<1e-5?'0':Math.abs(n-max[j])<1e-5?'1':'?').join('')));
    if(corners.size!==8 || [...corners].some(v=>v.includes('?'))) throw new Error('Mesh is not an axis-aligned box');
    boxes.push({name:node.name,min,max});
  }
  if(!boxes.length) throw new Error('No mesh bounds');
  return boxes;
}

function intersects(origin,direction,box) {
  let near=0,far=Infinity;
  for(let axis=0;axis<3;axis++) {
    if(Math.abs(direction[axis])<1e-12) {
      if(origin[axis]<box.min[axis] || origin[axis]>box.max[axis]) return false;
    } else {
      const a=(box.min[axis]-origin[axis])/direction[axis], b=(box.max[axis]-origin[axis])/direction[axis];
      near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
      if(far<near) return false;
    }
  }
  return far>0;
}

// Coordinates assume identity ship root, camera local -Z, +Y up; no near clip.
export function sampleBoxFrustum(boxes,{origin=[0,2,-14],verticalFovRad=0.8,aspect=16/9,grid=9}={}) {
  if(!Array.isArray(boxes)||!Array.isArray(origin)||origin.length!==3||!origin.every(Number.isFinite)||!Number.isFinite(verticalFovRad)||verticalFovRad<=0||verticalFovRad>=Math.PI||!Number.isFinite(aspect)||aspect<=0||aspect>4||!Number.isInteger(grid)||grid<3||grid>31||grid%2===0) throw new Error('Invalid sampling settings');
  const tan=Math.tan(verticalFovRad/2), samples=[];
  for(let row=0;row<grid;row++) for(let column=0;column<grid;column++) {
    const u=2*column/(grid-1)-1, v=1-2*row/(grid-1);
    const direction=[u*tan*aspect,v*tan,-1];
    samples.push({row,column,hits:boxes.filter(box=>intersects(origin,direction,box)).map(box=>box.name)});
  }
  return {grid,blocked:samples.filter(s=>s.hits.length>0).length,samples};
}

if(process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1]) {
  for(const revision of ['v002','v003','v004','v005']) {
    const boxes=readIdentityMeshBounds(await readFile(new URL(`../../../runtime/human/meridian_light_freighter.blockout.${revision}.glb`,import.meta.url)));
    for(const fov of [0.8,Math.PI/2]) {
      const result=sampleBoxFrustum(boxes,{verticalFovRad:fov});
      console.log(`${revision} verticalFov=${fov.toFixed(4)} aspect=16:9: ${result.blocked}/${result.samples.length} geometric samples intersect AABBs`);
    }
  }
}
