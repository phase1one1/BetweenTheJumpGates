import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {fleetFits,fleetWeapons} from '../../packages/sim/faction-fleet.mjs';

export function createFleetBatteryFactory(scene){
  const alloy=new StandardMaterial('battery sleeve alloy',scene);
  alloy.diffuseColor=Color3.FromHexString('#46515b');alloy.specularColor=Color3.FromHexString('#75828a');
  const lenses=new Map();
  return (root,hullId)=>{
    const fit=fleetFits[hullId];
    if(!fit?.battery.length)return;
    const weapon=fleetWeapons[fit.weapon],color=weapon.color;
    if(!lenses.has(color)){
      const lens=new StandardMaterial('battery aperture '+color,scene);
      lens.emissiveColor=Color3.FromHexString(color).scale(.65);lens.disableLighting=true;lenses.set(color,lens);
    }
    const caliber=fit.hull>=400 ? 1.6 : fit.hull>=250 ? 1.0 : .38;
    const sleeves=[],apertures=[];
    for(const {offset:[x,y,z]} of fit.battery){
      const tube=MeshBuilder.CreateCylinder('battery sleeve',{diameter:caliber,height:caliber*1.9,tessellation:10},scene);
      tube.rotation.x=Math.PI/2;tube.position.set(x,y,z-caliber*.95);sleeves.push(tube);
      const cap=MeshBuilder.CreateDisc('battery aperture',{radius:caliber*.34,tessellation:10,sideOrientation:Mesh.DOUBLESIDE},scene);
      cap.position.set(x,y,z+.018);apertures.push(cap);
    }
    for(const [parts,material] of [[sleeves,alloy],[apertures,lenses.get(color)]]){
      const mesh=Mesh.MergeMeshes(parts,true);mesh.parent=root;mesh.material=material;mesh.isPickable=false;
    }
  };
}
