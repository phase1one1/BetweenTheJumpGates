// Original WIP cockpit interior, aligned to the Meridian hull root; not gameplay.
import {mkdir,writeFile} from 'node:fs/promises';

// Meters, right-handed +X right, +Y up, -Z forward. These parts sit below the
// cockpit_view eye (0,2,-14), leaving central forward direction unobstructed.
const parts=[
  {name:'console_body',min:[-1.15,0.86,-15.1],max:[1.15,1.08,-14.7],color:[0.20,0.23,0.25,1]},
  {name:'console_port_support',min:[-1.05,0.25,-14.98],max:[-0.85,0.86,-14.78],color:[0.24,0.26,0.28,1]},
  {name:'console_starboard_support',min:[0.85,0.25,-14.98],max:[1.05,0.86,-14.78],color:[0.24,0.26,0.28,1]},
  {name:'console_display_marker',min:[-0.35,1.081,-15.01],max:[0.35,1.09,-14.80],color:[0.05,0.30,0.32,1],emissive:[0,0.45,0.45]}
];
const faces=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
const binary=Buffer.alloc(parts.length*96+faces.length*2), nodes=[{name:'cockpit_interior_root',children:[]}], meshes=[],views=[],accessors=[];
parts.forEach((p,i)=>{
  const [x0,y0,z0]=p.min,[x1,y1,z1]=p.max;
  const vertices=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
  vertices.flat().forEach((value,j)=>binary.writeFloatLE(value,i*96+j*4));
  views.push({buffer:0,byteOffset:i*96,byteLength:96,target:34962});
  accessors.push({bufferView:i,componentType:5126,count:8,type:'VEC3',min:p.min,max:p.max});
  nodes[0].children.push(nodes.length);nodes.push({name:p.name,mesh:i});
  meshes.push({name:p.name,primitives:[{attributes:{POSITION:i},indices:parts.length,material:i}]});
});
faces.forEach((value,i)=>binary.writeUInt16LE(value,parts.length*96+i*2));
views.push({buffer:0,byteOffset:parts.length*96,byteLength:faces.length*2,target:34963});
accessors.push({bufferView:parts.length,componentType:5123,count:faces.length,type:'SCALAR'});
const doc={asset:{version:'2.0',generator:'Meridian WIP interior fixture'},scene:0,scenes:[{nodes:[0]}],nodes,meshes,
  materials:parts.map(p=>({name:p.name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor:p.color,metallicFactor:0,roughnessFactor:1},...(p.emissive?{emissiveFactor:p.emissive}:{})})),
  buffers:[{byteLength:binary.length}],bufferViews:views,accessors};
const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.alloc(Math.ceil(raw.length/4)*4,0x20);raw.copy(json);
const h=Buffer.alloc(12),j=Buffer.alloc(8),b=Buffer.alloc(8);
h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+json.length+8+binary.length,8);
j.writeUInt32LE(json.length);j.write('JSON',4);b.writeUInt32LE(binary.length);b.write('BIN\0',4);
await mkdir(new URL('../../../../runtime/human/',import.meta.url),{recursive:true});
await writeFile(new URL('../../../../runtime/human/meridian_cockpit_interior.wip.v001.glb',import.meta.url),Buffer.concat([h,j,json,b,binary]));
