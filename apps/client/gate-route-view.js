import {gateApproachDistance} from '../../packages/sim/jump-timing.mjs';
import {gateClipZ} from '../../packages/sim/jump-timing.mjs';
import {gateLocal,gatePoint,gateYawOf} from '../../packages/sim/gate-frame.mjs';

// The label keeps roughly this many pixels of height at any camera distance (its text is ~20 px tall).
export const gateLabelPixels=44;
// Inside this distance of the gate mouth the label is hidden, so it never fills the view.
export const gateLabelHideDistance=150;
const labelBaseHeight=52.5;

// Uniform scale for the label plane so it spans gateLabelPixels on screen at `distance`, clamped to a sane range.
export function gateLabelScale(distance,fov,viewportHeight) {
  const worldPerPixel=2*distance*Math.tan(fov/2)/viewportHeight;
  return Math.min(20,Math.max(.05,gateLabelPixels*worldPerPixel/labelBaseHeight));
}

// Route furniture at a gate: a name label above the ring, a highlighted approach lane in front of it for
// the pilot whose route uses the gate, and the flash at the vortex mouth when a ship enters or emerges.
// Visual only. `B` is the scene's Babylon namespace object (see scene.js).
export function createGateRouteView(B,scene) {
  const ink=new B.Color3(.45,.92,.98);
  let label,labelTexture,labelText='',labelWanted=false,labelAnchor=null,gateAt=null,lane,ring,flash,laneMaterial,flashMaterial,shown=false,reduced=false;
  const flashes=new Map();
  const flashBlue=new B.Color3(.85,.97,1),flashOrange=new B.Color3(1,.72,.34);

  function build() {
    if(label)return;
    labelTexture=new B.DynamicTexture('gate route label',{width:1024,height:128},scene,false);
    labelTexture.hasAlpha=true;
    const labelMaterial=new B.StandardMaterial('gate route label',scene);
    labelMaterial.diffuseTexture=labelTexture;labelMaterial.emissiveColor=new B.Color3(1,1,1);
    labelMaterial.opacityTexture=labelTexture;labelMaterial.disableLighting=true;labelMaterial.backFaceCulling=false;
    label=B.MeshBuilder.CreatePlane('gate route label',{width:420,height:52.5},scene);
    label.material=labelMaterial;label.billboardMode=B.Mesh.BILLBOARDMODE_ALL;label.isPickable=false;
    laneMaterial=new B.StandardMaterial('gate route lane',scene);
    laneMaterial.emissiveColor=ink;laneMaterial.disableLighting=true;laneMaterial.alpha=.3;laneMaterial.backFaceCulling=false;
    lane=B.MeshBuilder.CreateBox('gate approach lane',{width:10,height:1.2,depth:gateApproachDistance-40},scene);
    lane.material=laneMaterial;lane.isPickable=false;
    ring=B.MeshBuilder.CreateTorus('gate staging ring',{diameter:240,thickness:3,tessellation:64},scene);
    ring.rotation.x=Math.PI/2;ring.material=laneMaterial;ring.isPickable=false;
    label.setEnabled(false);lane.setEnabled(false);ring.setEnabled(false);
  }

  // Keep the label at a bounded on-screen size: scale it with camera distance, and pin it inside the viewport
  // along its own view ray when the gate sits above or beside the screen edge.
  function placeLabel() {
    const camera=scene.activeCamera;
    if(!camera || !labelAnchor || !labelWanted){label.setEnabled(false);return;}
    const engine=scene.getEngine();
    const width=engine.getRenderWidth(),height=engine.getRenderHeight();
    const eye=camera.position;
    if(B.Vector3.Distance(eye,gateAt)<gateLabelHideDistance){label.setEnabled(false);return;}
    const projected=B.Vector3.Project(labelAnchor,B.Matrix.Identity(),scene.getTransformMatrix(),camera.viewport.toGlobal(width,height));
    if(!(projected.z>0 && projected.z<1)){label.setEnabled(false);return;}
    const distance=B.Vector3.Distance(eye,labelAnchor);
    const half=gateLabelPixels/2+10;
    // Off screen or under the top HUD band: hide rather than pin over the header (seen at ~200 m from the gate).
    if(projected.x<half||projected.x>width-half||projected.y<height*.14||projected.y>height-half){label.setEnabled(false);return;}
    // Stay at the world anchor above the ring. (A screen-to-ray round trip misplaced the label on high-DPI
    // displays, where render pixels and picking coordinates differ by the hardware scaling level.)
    label.position.copyFrom(labelAnchor);
    label.scaling.setAll(gateLabelScale(distance,camera.fov,height));
    label.setEnabled(true);
  }

  function paint(text) {
    if(text===labelText)return;
    labelText=text;
    const ctx=labelTexture.getContext();
    ctx.clearRect(0,0,1024,128);
    ctx.fillStyle='rgba(5,19,29,.72)';ctx.fillRect(0,0,1024,128);
    ctx.strokeStyle='#73e6f2';ctx.lineWidth=4;ctx.strokeRect(2,2,1020,124);
    ctx.fillStyle='#e9fbff';ctx.font='600 58px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,512,66,980);
    labelTexture.update();
  }

  function flashMesh(id) {
    let mesh=flashes.get(id);
    if(mesh)return mesh;
    flashMaterial??=(()=>{
      const material=new B.StandardMaterial('gate transit flash',scene);
      material.emissiveColor=new B.Color3(.85,.97,1);material.disableLighting=true;material.alpha=.8;material.backFaceCulling=false;
      return material;
    })();
    mesh=B.MeshBuilder.CreateSphere('gate transit flash',{diameter:1,segments:10},scene);
    mesh.material=flashMaterial.clone('gate transit flash '+id);mesh.isPickable=false;mesh.setEnabled(false);
    flashes.set(id,mesh);
    return mesh;
  }

  return {
    // label: text or ''; lane: whether to light the approach lane; gate: the gate site; reducedMotion: no pulsing.
    sync(gate,text,laneOn,reducedMotion) {
      reduced=!!reducedMotion;
      if(!gate || (!text && !laneOn)){if(shown){label.setEnabled(false);lane.setEnabled(false);ring.setEnabled(false);shown=false;}labelWanted=false;return;}
      build();
      shown=true;
      paint(text || '');
      labelWanted=!!text;
      gateAt=new B.Vector3(gate.x,gate.y,gate.z);
      const anchor=gatePoint(gate,0,190,gateClipZ),laneAt=gatePoint(gate,0,0,-gateApproachDistance/2-20),ringAt=gatePoint(gate,0,0,-gateApproachDistance);
      labelAnchor=new B.Vector3(anchor.x,anchor.y,anchor.z);
      placeLabel();
      lane.setEnabled(!!laneOn);ring.setEnabled(!!laneOn);
      lane.position.set(laneAt.x,laneAt.y,laneAt.z);lane.rotation.y=ring.rotation.y=gateYawOf(gate);
      ring.position.set(ringAt.x,ringAt.y,ringAt.z);
    },
    frame(elapsed) {
      if(!shown || !laneMaterial)return;
      placeLabel();
      laneMaterial.alpha=reduced?.34:.24+.14*Math.sin(elapsed*3);
    },
    // Flash at the vortex mouth in the ship's lane. amount is 0..1; 0 hides it.
    // x, y (and z when the gate is turned): where the ship is; the flash sits in its lane across the mouth.
    flash(id,x,y,gate,amount,kind,z=gate.z) {
      if(!(amount>0)){flashes.get(id)?.setEnabled(false);return;}
      const mesh=flashMesh(id);
      mesh.setEnabled(true);
      if(gateYawOf(gate)){const lane=gateLocal(gate,{x,y,z}),spot=gatePoint(gate,lane.x,lane.y,gateClipZ);mesh.position.set(spot.x,spot.y,spot.z);}
      else mesh.position.set(x,y,gate.z+gateClipZ);
      mesh.scaling.setAll(18+70*amount);
      mesh.material.alpha=.15+.7*amount;
      // Entry flares yellow-orange, exit blue-white (canon colours, see the canon imagery note).
      mesh.material.emissiveColor=kind==='exit'?flashBlue:flashOrange;
    },
    prune(liveIds) {
      for(const [id,mesh] of flashes)if(!liveIds.has(id)){mesh.material.dispose();mesh.dispose();flashes.delete(id);}
    },
  };
}
