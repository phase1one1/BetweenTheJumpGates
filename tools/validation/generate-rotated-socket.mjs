// Original technical fixture, not a ship model or production asset.
import {writeFile} from 'node:fs/promises';
const points=[[0,0,-2],[1,0,1],[-0.5,0,1],[0,1,1]];
const indices=[0,2,1,0,1,3,1,2,3,2,0,3];
const binary=Buffer.alloc(72);
points.flat().forEach((v,i)=>binary.writeFloatLE(v,i*4));
indices.forEach((v,i)=>binary.writeUInt16LE(v,48+i*2));
const q=Math.SQRT1_2;
const gltf={
  asset:{version:'2.0',generator:'rotated socket technical fixture'},scene:0,scenes:[{nodes:[0]}],
  nodes:[
    {name:'ship_root',children:[1,2]},
    {name:'asymmetric_marker',mesh:0},
    {name:'mount_weapon_01',translation:[2,1,-3],rotation:[0,q,0,q],children:[3]},
    {name:'outfit_adapter',translation:[0,0,-0.5],rotation:[0,-q,0,q],children:[4]},
    {name:'muzzle_01',translation:[0,0,-1]}
  ],
  meshes:[{name:'original_marker',primitives:[{attributes:{POSITION:0},indices:1,material:0}]}],
  materials:[{name:'neutral',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[0.5,0.6,0.7,1],metallicFactor:0,roughnessFactor:1}}],
  buffers:[{byteLength:binary.length}],
  bufferViews:[{buffer:0,byteOffset:0,byteLength:48,target:34962},{buffer:0,byteOffset:48,byteLength:24,target:34963}],
  accessors:[{bufferView:0,componentType:5126,count:4,type:'VEC3',min:[-0.5,0,-2],max:[1,1,1]},{bufferView:1,componentType:5123,count:12,type:'SCALAR'}]
};
const raw=Buffer.from(JSON.stringify(gltf)), json=Buffer.alloc(Math.ceil(raw.length/4)*4,0x20);raw.copy(json);
const h=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);
h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+json.length+8+binary.length,8);
jh.writeUInt32LE(json.length);jh.write('JSON',4);bh.writeUInt32LE(binary.length);bh.write('BIN\0',4);
await writeFile(new URL('../../assets/fixtures/rotated_socket_fixture.glb',import.meta.url),Buffer.concat([h,jh,json,bh,binary]));
