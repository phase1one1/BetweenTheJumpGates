// Original inspired equipment inspection blockout; no gameplay behavior.
import {mkdir,writeFile} from 'node:fs/promises';

// Meters, +X right, +Y up, -Z forward. Identity equipment root is a candidate
// internal slot origin; +Z marks the visual aft/outlet direction only.
const parts=[
  {name:'drive_housing',min:[-0.8,-0.6,-1.6],max:[0.8,0.6,0.9],color:[0.28,0.31,0.33,1]},
  {name:'outlet_housing',min:[-0.55,-0.45,0.7],max:[0.55,0.45,1.6],color:[0.16,0.18,0.20,1]},
  {name:'port_cooling_rail',min:[-1.0,-0.35,-1.1],max:[-0.8,0.35,0.6],color:[0.42,0.34,0.23,1]},
  {name:'starboard_cooling_rail',min:[0.8,-0.35,-1.1],max:[1.0,0.35,0.6],color:[0.42,0.34,0.23,1]}
];
const faces=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
const binary=Buffer.alloc(parts.length*96+faces.length*2),nodes=[{name:'drive_root',children:[]}],meshes=[],views=[],accessors=[];
parts.forEach((p,i)=>{
  const [x0,y0,z0]=p.min,[x1,y1,z1]=p.max;
  const vertices=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
  vertices.flat().forEach((v,j)=>binary.writeFloatLE(v,i*96+j*4));views.push({buffer:0,byteOffset:i*96,byteLength:96,target:34962});
  accessors.push({bufferView:i,componentType:5126,count:8,type:'VEC3',min:p.min,max:p.max});
  nodes[0].children.push(nodes.length);nodes.push({name:p.name,mesh:i});meshes.push({name:p.name,primitives:[{attributes:{POSITION:i},indices:parts.length,material:i}]});
});
faces.forEach((v,i)=>binary.writeUInt16LE(v,parts.length*96+i*2));
views.push({buffer:0,byteOffset:parts.length*96,byteLength:faces.length*2,target:34963});accessors.push({bufferView:parts.length,componentType:5123,count:faces.length,type:'SCALAR'});
for(const anchor of [{name:'install_origin',translation:[0,0,0]},{name:'engine_01',translation:[0,0,1.6]}]){nodes[0].children.push(nodes.length);nodes.push(anchor);}
const doc={asset:{version:'2.0',generator:'Original WIP drive equipment blockout'},scene:0,scenes:[{nodes:[0]}],nodes,meshes,
  materials:parts.map(p=>({name:p.name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor:p.color,metallicFactor:0,roughnessFactor:1}})),
  buffers:[{byteLength:binary.length}],bufferViews:views,accessors};
const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.alloc(Math.ceil(raw.length/4)*4,0x20);raw.copy(json);
const h=Buffer.alloc(12),j=Buffer.alloc(8),b=Buffer.alloc(8);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+json.length+8+binary.length,8);
j.writeUInt32LE(json.length);j.write('JSON',4);b.writeUInt32LE(binary.length);b.write('BIN\0',4);
await mkdir(new URL('../../../runtime/human/',import.meta.url),{recursive:true});
await writeFile(new URL('../../../runtime/human/drive_mk1.blockout.v001.glb',import.meta.url),Buffer.concat([h,j,json,b,binary]));
