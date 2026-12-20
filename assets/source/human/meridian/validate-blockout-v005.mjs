import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

export function isForwardRayClear(bounds,origin,upSlope=0) {
  const direction=[0,upSlope,-1];
  return Object.values(bounds).every(([min,max]) => {
    let near=0, far=Infinity;
    for (let axis=0;axis<3;axis++) {
      if (direction[axis] === 0) {
        if (origin[axis] < min[axis] || origin[axis] > max[axis]) return true;
      } else {
        const a=(min[axis]-origin[axis])/direction[axis], b=(max[axis]-origin[axis])/direction[axis];
        near=Math.max(near,Math.min(a,b)); far=Math.min(far,Math.max(a,b));
        if (far < near) return true;
      }
    }
    return far <= 0;
  });
}

export function validateBlockout(glb) {
  assert.ok(Buffer.isBuffer(glb) && glb.length >= 28);
  assert.equal(glb.toString('ascii',0,4),'glTF'); assert.equal(glb.readUInt32LE(4),2); assert.equal(glb.readUInt32LE(8),glb.length);
  const jsonLength=glb.readUInt32LE(12); assert.equal(jsonLength%4,0); assert.equal(glb.toString('ascii',16,20),'JSON');
  const doc=JSON.parse(glb.toString('utf8',20,20+jsonLength)); const pos=20+jsonLength;
  assert.equal(glb.toString('ascii',pos+4,pos+8),'BIN\0'); const length=glb.readUInt32LE(pos);
  assert.equal(pos+8+length,glb.length); assert.equal(doc.buffers[0].byteLength,length); assert.equal(doc.asset.version,'2.0');
  const bin=glb.subarray(pos+8), root=doc.nodes[doc.scenes[doc.scene].nodes[0]];
  assert.equal(root.name,'meridian_root');
  for(const key of ['matrix','translation','rotation','scale']) assert.equal(root[key],undefined);
  const nodes=root.children.map(i=>doc.nodes[i]); assert.equal(new Set(nodes.map(n=>n.name)).size,nodes.length);
  const sockets={mount_nose_a:[0,-1,-15],mount_rack_a:[4.5,-1,-4],cockpit_view:[0,2,-14],engine_01:[-3.2,0,14],engine_02:[3.2,0,14]};
  for(const [name,translation] of Object.entries(sockets)) {
    const matches=nodes.filter(n=>n.name===name); assert.equal(matches.length,1);
    assert.deepEqual(matches[0].translation,translation);
    for(const key of ['matrix','rotation','scale','mesh']) assert.equal(matches[0][key],undefined);
  }
  const expected={central_hull:[[-3,-2,-11],[3,2,10]],cockpit_floor:[[-2,0,-15.5],[2,0.25,-10]],cockpit_port_frame:[[-2,0.25,-15.2],[-1.7,2.4,-10]],cockpit_starboard_frame:[[1.7,0.25,-15.2],[2,2.4,-10]],cockpit_roof:[[-1.7,2.2,-13.75],[1.7,2.4,-10]],cockpit_aft_bulkhead:[[-1.7,0.25,-10.4],[1.7,2.2,-10]],cargo_port:[[-6,-1.8,-5],[-3,1.8,7]],cargo_starboard:[[3,-1.8,-4],[6,1.8,7]],cargo_rail_port_forward:[[-6,-2.4,-3],[-2.6,-1.7,-2.5]],cargo_rail_port_aft:[[-6,-2.4,4],[-2.6,-1.7,4.5]],cargo_rail_starboard_forward:[[2.6,-2.4,-3],[6,-1.7,-2.5]],cargo_rail_starboard_aft:[[2.6,-2.4,4],[6,-1.7,4.5]],drive_port:[[-4.3,-1.4,8],[-2.1,1.4,14]],drive_starboard:[[2.1,-1.4,8],[4.3,1.4,14]]};
  let triangles=0;
  for(const [name,[min,max]] of Object.entries(expected)) {
    const matches=nodes.filter(n=>n.name===name); assert.equal(matches.length,1);
    const node=matches[0]; for(const key of ['matrix','translation','rotation','scale']) assert.equal(node[key],undefined);
    const prim=doc.meshes[node.mesh].primitives[0], acc=doc.accessors[prim.attributes.POSITION], index=doc.accessors[prim.indices];
    assert.equal(acc.type,'VEC3');assert.equal(acc.componentType,5126);assert.equal(acc.count,8);assert.equal(index.type,'SCALAR');assert.equal(index.componentType,5123);assert.equal(index.count,36);
    const pv=doc.bufferViews[acc.bufferView], iv=doc.bufferViews[index.bufferView];
    assert.equal(pv.buffer,0); assert.equal(iv.buffer,0);
    assert.ok((pv.byteOffset??0)+pv.byteLength<=bin.length && (iv.byteOffset??0)+iv.byteLength<=bin.length);
    const po=(pv.byteOffset??0)+(acc.byteOffset??0), io=(iv.byteOffset??0)+(index.byteOffset??0);
    assert.ok(po+acc.count*12<=(pv.byteOffset??0)+pv.byteLength && io+index.count*2<=(iv.byteOffset??0)+iv.byteLength);
    const points=Array.from({length:8},(_,i)=>[0,1,2].map(j=>bin.readFloatLE(po+i*12+j*4)));
    assert.ok(points.flat().every(Number.isFinite));
    for(let axis=0;axis<3;axis++) {
      assert.ok(Math.abs(Math.min(...points.map(p=>p[axis]))-min[axis])<1e-5);
      assert.ok(Math.abs(Math.max(...points.map(p=>p[axis]))-max[axis])<1e-5);
      assert.equal(acc.min[axis],min[axis]); assert.equal(acc.max[axis],max[axis]);
    }
    const ids=Array.from({length:36},(_,i)=>bin.readUInt16LE(io+i*2)); assert.ok(ids.every(n=>n<8));
    for(let i=0;i<ids.length;i+=3) {
      const [a,b,c]=ids.slice(i,i+3).map(n=>points[n]); const u=b.map((v,j)=>v-a[j]),v=c.map((v,j)=>v-a[j]);
      assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-6);
      triangles++;
    }
  }
  // Sample central vertical ray fan through 90° full vertical FOV; not a
  // complete frustum, renderer, head-box, side-visibility or near-plane test.
  for (const slope of [0,0.25,0.5,0.75,1]) assert.equal(isForwardRayClear(expected,sockets.cockpit_view,slope),true,`Camera fan ray ${slope} blocked`);
  assert.equal(nodes.length,19);return {triangles};
}

if(process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1]) {
  const glb=await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v005.glb',import.meta.url));
  console.log(`Meridian WIP blockout: ${validateBlockout(glb).triangles} nondegenerate triangles, five expected sockets.`);
}
