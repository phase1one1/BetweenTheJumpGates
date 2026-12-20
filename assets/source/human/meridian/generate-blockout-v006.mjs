// Original procedural technical blockout; not a reference-backed final ship.
import {mkdir, writeFile} from 'node:fs/promises';

// Coordinates in meters: right-handed, +X right, +Y up, -Z forward.
// Separate box volumes make cargo, drive and cockpit independently editable.
const parts = [
  {name:'central_hull',min:[-3,-2,-11],max:[3,2,10],color:[0.40,0.43,0.46,1]},
  // A framed, open-front cockpit: no opaque geometry in front of cockpit_view.
  {name:'cockpit_floor',min:[-2,0,-15.5],max:[2,0.25,-10],color:[0.23,0.35,0.43,1]},
  {name:'cockpit_port_frame',min:[-2,0.25,-15.2],max:[-1.7,2.4,-10],color:[0.23,0.35,0.43,1]},
  {name:'cockpit_starboard_frame',min:[1.7,0.25,-15.2],max:[2,2.4,-10],color:[0.23,0.35,0.43,1]},
  {name:'cockpit_roof',min:[-1.7,2.2,-13.75],max:[1.7,2.4,-10],color:[0.23,0.35,0.43,1]},
  {name:'cockpit_aft_bulkhead',min:[-1.7,0.25,-10.4],max:[1.7,2.2,-10],color:[0.23,0.35,0.43,1]},
  {name:'cargo_port',min:[-6,-1.8,-5],max:[-3,1.8,7],color:[0.52,0.38,0.25,1]},
  {name:'cargo_starboard',min:[3,-1.8,-4],max:[6,1.8,7],color:[0.52,0.38,0.25,1]},
  // WIP exterior improvement: four visible under-mounted cargo retaining rails.
  {name:'cargo_rail_port_forward',min:[-6,-2.4,-3],max:[-2.6,-1.7,-2.5],color:[0.29,0.31,0.33,1]},
  {name:'cargo_rail_port_aft',min:[-6,-2.4,4],max:[-2.6,-1.7,4.5],color:[0.29,0.31,0.33,1]},
  {name:'cargo_rail_starboard_forward',min:[2.6,-2.4,-3],max:[6,-1.7,-2.5],color:[0.29,0.31,0.33,1]},
  {name:'cargo_rail_starboard_aft',min:[2.6,-2.4,4],max:[6,-1.7,4.5],color:[0.29,0.31,0.33,1]},
  {name:'drive_port',min:[-4.3,-1.4,8],max:[-2.1,1.4,14],color:[0.25,0.27,0.30,1]},
  {name:'drive_starboard',min:[2.1,-1.4,8],max:[4.3,1.4,14],color:[0.25,0.27,0.30,1]},
  // WIP contrasting outlet plates, placed on each aft drive face; not effects.
  {name:'outlet_port',min:[-3.85,-0.8,14],max:[-2.55,0.8,14.12],color:[0.08,0.25,0.35,1]},
  {name:'outlet_starboard',min:[2.55,-0.8,14],max:[3.85,0.8,14.12],color:[0.08,0.25,0.35,1]}
];
const sockets = [
  {name:'mount_nose_a',translation:[0,-1,-15]},
  {name:'mount_rack_a',translation:[4.5,-1,-4]},
  {name:'cockpit_view',translation:[0,2,-14]},
  {name:'engine_01',translation:[-3.2,0,14]},
  {name:'engine_02',translation:[3.2,0,14]}
];
const faces=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
const bytes=Buffer.alloc(parts.length*96+faces.length*2);
const views=[],accessors=[],meshes=[],nodes=[{name:'meridian_root',children:[]}];
parts.forEach((part,i)=>{
  const [x0,y0,z0]=part.min, [x1,y1,z1]=part.max;
  const vertices=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
  vertices.flat().forEach((v,j)=>bytes.writeFloatLE(v,i*96+j*4));
  views.push({buffer:0,byteOffset:i*96,byteLength:96,target:34962});
  accessors.push({bufferView:i,componentType:5126,count:8,type:'VEC3',min:part.min,max:part.max});
  nodes[0].children.push(nodes.length); nodes.push({name:part.name,mesh:i});
  meshes.push({name:part.name,primitives:[{attributes:{POSITION:i},indices:parts.length,material:i}]});
});
faces.forEach((value,i)=>bytes.writeUInt16LE(value,parts.length*96+i*2));
views.push({buffer:0,byteOffset:parts.length*96,byteLength:faces.length*2,target:34963});
accessors.push({bufferView:parts.length,componentType:5123,count:faces.length,type:'SCALAR'});
for (const socket of sockets) {nodes[0].children.push(nodes.length);nodes.push(socket);}
const gltf={asset:{version:'2.0',generator:'Meridian procedural blockout v1'},scene:0,scenes:[{nodes:[0]}],nodes,meshes,
  materials:parts.map(p=>({name:p.name,pbrMetallicRoughness:{baseColorFactor:p.color,metallicFactor:0,roughnessFactor:1},doubleSided:true})),
  buffers:[{byteLength:bytes.length}],bufferViews:views,accessors};
const raw=Buffer.from(JSON.stringify(gltf)), json=Buffer.alloc(Math.ceil(raw.length/4)*4,0x20); raw.copy(json);
const header=Buffer.alloc(12), jhead=Buffer.alloc(8), bhead=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+json.length+8+bytes.length,8);
jhead.writeUInt32LE(json.length);jhead.write('JSON',4);bhead.writeUInt32LE(bytes.length);bhead.write('BIN\0',4);
const output=new URL('../../../runtime/human/meridian_light_freighter.blockout.v006.glb',import.meta.url);
await mkdir(new URL('../../../runtime/human/',import.meta.url),{recursive:true});
await writeFile(output,Buffer.concat([header,jhead,json,bhead,bytes]));
