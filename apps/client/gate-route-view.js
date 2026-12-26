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

// Where the label goes so it never covers the reticle block (reticle, weapon labels, collision warning). Screen
// pixels, y down; `label` is centred on x,y. A label centred above `pivotY` is lifted over the block, one below it
// is pushed under. The move eases in from the sides, and the label is faded out while it changes over, so nothing
// jumps as the pilot steers. Near `topLimit` (the HUD band) a lifted label fades away.
export function gateLabelClear({x,y,width,height},block,pivotY,topLimit) {
  const gap=6,sideRamp=60,fade=24,unit=value=>Math.min(1,Math.max(0,value));
  if(!block)return {y,alpha:1};
  const side=unit(1-Math.max(0,block.left-(x+width/2),x-width/2-block.right)/sideRamp);
  const up=y<=pivotY;
  const need=up?y+height/2-(block.top-gap):block.bottom+gap-(y-height/2);
  if(!(side>0 && need>0))return {y,alpha:1};
  const away=Math.abs(y-pivotY)/fade,move=need*side*unit(2*away),moved=up?y-move:y+move;
  const alpha=1-side*(1-unit(2*away-1));
  return {y:moved,alpha:up?alpha*unit((moved-topLimit)/fade):alpha};
}

// The reticle block in CSS pixels, from the flight HUD's own elements. Its size is read ten times a second (a layout
// read); its place follows the reticle's translate every frame.
function reticleBlockReader() {
  let box=null,readAt=-Infinity;
  return ()=>{
    const reticle=globalThis.document?.getElementById('reticle');
    if(!reticle || reticle.hidden)return null;
    const [x,y]=String(reticle.style.translate).split(' ').map(parseFloat);
    if(!Number.isFinite(x) || !Number.isFinite(y))return null;
    const now=performance.now();
    if(now-readAt>100) {
      readAt=now;
      const own=reticle.getBoundingClientRect(),cx=own.left+own.width/2,cy=own.top+own.height/2;
      const rects=[own,...[...reticle.children].map(child=>child.getBoundingClientRect()).filter(r=>r.width>0 && r.height>0)];
      box={left:Math.min(...rects.map(r=>r.left))-cx,right:Math.max(...rects.map(r=>r.right))-cx,
        top:Math.min(...rects.map(r=>r.top))-cy,bottom:Math.max(...rects.map(r=>r.bottom))-cy};
    }
    return box && {left:x+box.left,right:x+box.right,top:y+box.top,bottom:y+box.bottom,centreY:y};
  };
}

// Route furniture at a gate: a name label above the gate and the flash at the vortex mouth when a ship enters or emerges.
// Visual only. `B` is the scene's Babylon namespace object (see scene.js).
export function createGateRouteView(B,scene) {
  let label,labelTexture,labelText='',labelWanted=false,labelAnchor=null,gateAt=null,flashMaterial,shown=false;
  const flashes=new Map();
  const reticleBlock=reticleBlockReader();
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
    label.setEnabled(false);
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
    // Stay at the world anchor above the gate, moved only along the camera's up to clear the reticle. (A screen-to-ray
    // round trip misplaced the label on high-DPI displays, where render pixels and picking coordinates differ by the
    // hardware scaling level.)
    const scale=gateLabelScale(distance,camera.fov,height);
    const depth=B.Vector3.Dot(labelAnchor.subtract(eye),camera.getDirection(new B.Vector3(0,0,1)));
    const worldPerPixel=2*depth*Math.tan(camera.fov/2)/height;
    const tall=labelBaseHeight*scale/worldPerPixel,pixel=1/engine.getHardwareScalingLevel();
    const css=reticleBlock();
    const block=css && {left:css.left*pixel,right:css.right*pixel,top:css.top*pixel,bottom:css.bottom*pixel};
    const clear=gateLabelClear({x:projected.x,y:projected.y,width:tall*8,height:tall},block,
      ((css?.centreY??0)+20)*pixel,height*.14);
    label.position.copyFrom(labelAnchor.add(camera.getDirection(new B.Vector3(0,1,0)).scale((projected.y-clear.y)*worldPerPixel)));
    label.scaling.setAll(scale);
    label.visibility=clear.alpha;
    label.setEnabled(clear.alpha>0);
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
    // gate: the gate site; text: the label, or ''.
    sync(gate,text) {
      if(!gate || !text){if(shown){label.setEnabled(false);shown=false;}labelWanted=false;return;}
      build();
      shown=true;
      paint(text);
      labelWanted=true;
      gateAt=new B.Vector3(gate.x,gate.y,gate.z);
      const anchor=gatePoint(gate,0,190,gateClipZ);
      labelAnchor=new B.Vector3(anchor.x,anchor.y,anchor.z);
      placeLabel();
    },
    frame() {
      if(shown)placeLabel();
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
