// Original procedural diagnostic blockout. No canonical weapon or gameplay behavior.
import {mkdir,writeFile} from 'node:fs/promises';

// Metres; +X right, +Y up, -Z forward. Weapon root is the attachment origin.
const parts=[
  {name:'cannon_body',min:[-0.35,-0.30,-2],max:[0.35,0.30,0.4],color:[0.30,0.32,0.34,1]},
  {name:'barrel',min:[-0.16,-0.16,-3.4],max:[0.16,0.16,-1.4],color:[0.17,0.19,0.21,1]},
  {name:'muzzle_collar',min:[-0.25,-0.25,-3.6],max:[0.25,0.25,-3.3],color:[0.41,0.43,0.45,1]},
  {name:'mount_bracket',min:[-0.24,-0.55,-0.4],max:[0.24,-0.30,0.2],color:[0.24,0.25,0.26,1]}
];
const faces=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
const binary=Buffer.alloc(parts.length*96+faces.length*2),nodes=[{name:'weapon_root',children:[]}],meshes=[],views=[],accessors=[];
parts.forEach((p,i)=>{
  const [x0,y0,z0]=p.min,[x1,y1,z1]=p.max;
  const vertices=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
  vertices.flat().forEach((v,j)=>binary.writeFloatLE(v,i*96+j*4));
  views.push({buffer:0,byteOffset:i*96,byteLength:96,target:34962});
  accessors.push({bufferView:i,componentType:5126,count:8,type:'VEC3',min:p.min,max:p.max});
  nodes[0].children.push(nodes.length);nodes.push({name:p.name,mesh:i});
  meshes.push({name:p.name,primitives:[{attributes:{POSITION:i},indices:parts.length,material:i}]});
});
faces.forEach((v,i)=>binary.writeUInt16LE(v,parts.length*96+i*2));
views.push({buffer:0,byteOffset:parts.length*96,byteLength:faces.length*2,target:34963});
accessors.push({bufferView:parts.length,componentType:5123,count:faces.length,type:'SCALAR'});
for(const socket of [{name:'mount_interface',translation:[0,0,0]},{name:'muzzle_01',translation:[0,0,-3.6]}]){nodes[0].children.push(nodes.length);nodes.push(socket);}
const doc={asset:{version:'2.0',generator:'Original light pulse WIP blockout'},scene:0,scenes:[{nodes:[0]}],nodes,meshes,
  materials:parts.map(p=>({name:p.name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor:p.color,metallicFactor:0,roughnessFactor:1}})),
  buffers:[{byteLength:binary.length}],bufferViews:views,accessors};
const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.alloc(Math.ceil(raw.length/4)*4,0x20);raw.copy(json);
const h=Buffer.alloc(12),j=Buffer.alloc(8),b=Buffer.alloc(8);
h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+json.length+8+binary.length,8);
j.writeUInt32LE(json.length);j.write('JSON',4);b.writeUInt32LE(binary.length);b.write('BIN\0',4);
await mkdir(new URL('../../../runtime/human/',import.meta.url),{recursive:true});
await writeFile(new URL('../../../runtime/human/light_pulse_cannon.blockout.v001.glb',import.meta.url),Buffer.concat([h,j,json,b,binary]));
