// The search lights of scanners that fly a pass along a ship that hides the pilot (packages/sim/mission-sweep.mjs): each shines a wide cone
// ahead of itself along that ship's hull, above the sheltered space, and turns it on a pilot who is out of cover. Reads `detection.cover.sweep.by`, the ships that
// search now. The cones only show where the light falls: being found is the server's own test.
export const BEAM_LENGTH=430,BEAM_RADIUS=62;
const PALE='#dfe9ff',FOUND='#ff8a5c',LENGTH=BEAM_LENGTH,LAYERS=[[BEAM_RADIUS,.13],[38,.2],[15,.34]],TURN=3.5;// metres long; radius at the far end and strength of each nested cone; how fast the aim follows
export function createSearchLights(B,scene,{resolve,pilot}){
  let spec,material,last=0;
  const lamps=new Map();// ship id -> {root, aim}
  const drop=id=>{lamps.get(id)?.root.dispose();lamps.delete(id);};
  function cone(radius,strength,root){
    const mesh=B.MeshBuilder.CreateCylinder('search light',{height:LENGTH,diameterTop:2*radius,diameterBottom:3,tessellation:28,subdivisions:6,cap:B.Mesh.NO_CAP},scene);
    // The narrow end is at the lamp, and the cone points along +z.
    mesh.bakeTransformIntoVertices(B.Matrix.Translation(0,LENGTH/2,0).multiply(B.Matrix.RotationX(Math.PI/2)));
    const at=mesh.getVerticesData('position'),colors=[];
    for(let i=2;i<at.length;i+=3)colors.push(1,1,1,strength*(1-at[i]/LENGTH)**1.4);
    mesh.setVerticesData('color',colors);mesh.hasVertexAlpha=true;mesh.material=material;mesh.isPickable=false;mesh.parent=root;
  }
  function lamp(id){
    if(!material||material.isDisposed?.()){
      material=new B.StandardMaterial('search light',scene);
      material.disableLighting=true;material.diffuseColor=B.Color3.Black();material.specularColor=B.Color3.Black();material.backFaceCulling=false;material.disableDepthWrite=true;material.alphaMode=B.Engine.ALPHA_ADD;
    }
    const root=new B.TransformNode('search light',scene);root.rotationQuaternion=B.Quaternion.Identity();
    for(const [radius,strength] of LAYERS)cone(radius,strength,root);
    const made={root,aim:null};lamps.set(id,made);return made;
  }
  function clear(){for(const id of [...lamps.keys()])drop(id);material?.dispose();material=null;}
  return {
    set(next){spec=next||undefined;},
    update(elapsed){
      const dt=Math.max(0,Math.min(.1,elapsed-last));last=elapsed;
      const by=spec?.sweep?.by??[],shelter=by.length?resolve(spec.entityId):null;
      if(!shelter){if(lamps.size)clear();return;}
      for(const id of [...lamps.keys()])if(!by.includes(id))drop(id);
      const own=spec.covered?null:pilot(),inverse=B.Matrix.Invert(shelter.computeWorldMatrix(true));
      for(const id of by){
        const ship=resolve(id);if(!ship||!ship.isEnabled()){lamps.get(id)?.root.setEnabled(false);continue;}
        const light=lamps.get(id)??lamp(id),from=ship.getAbsolutePosition();
        // Ahead along the hull and a little in toward it, swinging, so a pilot beneath the ship sees the light go past overhead.
        const local=B.Vector3.TransformCoordinates(from,inverse),side=local.x<0?-1:1;
        const goal=own?own.getAbsolutePosition().subtract(from):B.Vector3.TransformNormal(new B.Vector3(-side*(95+Math.sin(elapsed*1.9+side)*60),14+Math.sin(elapsed*1.3)*22,LENGTH),shelter.getWorldMatrix());
        goal.normalize();light.aim=light.aim?B.Vector3.Lerp(light.aim,goal,Math.min(1,dt*TURN)).normalize():goal;
        light.root.setEnabled(true);light.root.position.copyFrom(from);
        B.Quaternion.FromUnitVectorsToRef(new B.Vector3(0,0,1),light.aim,light.root.rotationQuaternion);
      }
      material&&(material.emissiveColor=B.Color3.FromHexString(own?FOUND:PALE));
    },
    // Where the light falls now, for what it falls on (cover-view.js).
    beams(){return [...lamps.values()].filter(light=>light.aim&&light.root.isEnabled()).map(light=>({from:light.root.position,aim:light.aim}));},
    dispose:clear
  };
}
