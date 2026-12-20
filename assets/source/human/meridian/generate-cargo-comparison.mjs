// Topology review aid only: orthographic x/z bounding boxes from actual GLBs.
import {readFile,writeFile} from 'node:fs/promises';
const versions=['v003','v004'];
const names=['central_hull','cargo_port','cargo_starboard','cargo_rail_port_forward','cargo_rail_port_aft','cargo_rail_starboard_forward','cargo_rail_starboard_aft'];
const panels=[];
for (let i=0;i<versions.length;i++) {
  const file=new URL(`../../../runtime/human/meridian_light_freighter.blockout.${versions[i]}.glb`,import.meta.url);
  const glb=await readFile(file), length=glb.readUInt32LE(12), doc=JSON.parse(glb.toString('utf8',20,20+length));
  const shapes=[];
  for(const name of names) {
    const node=doc.nodes.find(n=>n.name===name); if(!node) continue;
    const primitive=doc.meshes[node.mesh].primitives[0], accessor=doc.accessors[primitive.attributes.POSITION];
    const [xmin,,zmin]=accessor.min,[xmax,,zmax]=accessor.max;
    const color=name.startsWith('cargo_rail')?'#edc973':name.startsWith('cargo_')?'#946e4d':'#56616e';
    shapes.push(`<rect x="${(xmin+8)*22}" y="${(zmin+18)*11}" width="${(xmax-xmin)*22}" height="${(zmax-zmin)*11}" fill="${color}" stroke="#eef3f8" stroke-width="1" opacity="0.9"/>`);
  }
  panels.push(`<g transform="translate(${20+i*375},0)"><text x="0" y="22" fill="#ffffff" font-size="18">${versions[i]} — ${i?'four cargo rails':'baseline'}</text><g transform="translate(0,38)">${shapes.join('')}</g></g>`);
}
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="750" height="440" viewBox="0 0 750 440"><rect width="750" height="440" fill="#151b22"/><g font-family="sans-serif">${panels.join('')}<text x="20" y="425" fill="#d5e2ee" font-size="13">Schematic x/z bounding-box projection; forward (−Z) is up. Gold: proposed underside cargo rails. Not a rendered view.</text></g></svg>`;
await writeFile(new URL('./v004-cargo-comparison.svg',import.meta.url),svg);
