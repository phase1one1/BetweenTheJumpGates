// Procedural, original geometry for importer testing; no external asset sources.
import { writeFile } from 'node:fs/promises';

// Four separate tetrahedra form a deliberately asymmetric local-axis marker.
// Forward extends -Z, right +X and up +Y. Coordinates are meters.
const shapes = [
  { name: 'hull', color: [0.65,0.65,0.65,1], points: [[-0.3,-0.15,0.35],[0.45,-0.15,0.35],[0,0.25,0.25],[0,0,-0.8]] },
  { name: 'forward_minus_z', color: [0.15,0.35,1,1], points: [[-0.09,-0.06,-0.7],[0.09,-0.06,-0.7],[0,0.1,-0.7],[0,0,-1.4]] },
  { name: 'right_plus_x', color: [1,0.15,0.15,1], points: [[0.25,-0.07,0.1],[0.25,0.07,0.1],[0.25,0,0.22],[0.85,0,0.1]] },
  { name: 'up_plus_y', color: [0.15,0.85,0.15,1], points: [[-0.07,0.15,0.1],[0.07,0.15,0.1],[0,0.15,0.22],[0,0.65,0.1]] }
];
const triangleIndices = [0,2,1, 0,1,3, 1,2,3, 2,0,3];
const binary = Buffer.alloc(shapes.length * 4 * 3 * 4);
const meshes = [], accessors = [], bufferViews = [], nodes = [];
for (let i = 0; i < shapes.length; i++) {
  const { name, points } = shapes[i];
  points.flat().forEach((v,j) => binary.writeFloatLE(v, i*48+j*4));
  bufferViews.push({ buffer:0, byteOffset:i*48, byteLength:48, target:34962 });
  accessors.push({ bufferView:i, componentType:5126, count:4, type:'VEC3', min:[0,1,2].map(j => Math.min(...points.map(p => p[j]))), max:[0,1,2].map(j => Math.max(...points.map(p => p[j]))) });
  nodes.push({ name, mesh:i });
}
// Indices are shared by all four meshes.
const indices = Buffer.alloc(24);
triangleIndices.forEach((value,i) => indices.writeUInt16LE(value,i*2));
bufferViews.push({buffer:0,byteOffset:binary.length,byteLength:indices.length,target:34963});
accessors.push({bufferView:4,componentType:5123,count:12,type:'SCALAR'});
shapes.forEach((s,i) => meshes.push({name:s.name,primitives:[{attributes:{POSITION:i},indices:4,material:i}]}));
nodes.push({name:'mount_weapon_01',translation:[0.3,0,-0.2]});
nodes.push({name:'engine_01',translation:[0,0,0.35]});
nodes.push({name:'cockpit_view',translation:[0,0.2,-0.15]});
nodes.unshift({name:'fixture_root',children:[1,2,3,4,5,6,7]});
const bytes = Buffer.concat([binary, indices]);
const gltf = {asset:{version:'2.0',generator:'free-captain orientation fixture generator'},scene:0,scenes:[{nodes:[0]}],nodes,meshes,materials:shapes.map(s=>({name:s.name,pbrMetallicRoughness:{baseColorFactor:s.color,metallicFactor:0,roughnessFactor:1},doubleSided:true})),buffers:[{byteLength:bytes.length}],bufferViews,accessors};
const rawJson = Buffer.from(JSON.stringify(gltf));
const json = Buffer.alloc(Math.ceil(rawJson.length/4)*4, 0x20); rawJson.copy(json);
const header = Buffer.alloc(12); header.write('glTF'); header.writeUInt32LE(2,4); header.writeUInt32LE(12+8+json.length+8+bytes.length,8);
const jsonHeader = Buffer.alloc(8); jsonHeader.writeUInt32LE(json.length); jsonHeader.write('JSON',4);
const binHeader = Buffer.alloc(8); binHeader.writeUInt32LE(bytes.length); binHeader.write('BIN\0',4);
await writeFile(new URL('./orientation_fixture.glb', import.meta.url), Buffer.concat([header,jsonHeader,json,binHeader,bytes]));
