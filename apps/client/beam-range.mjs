// Style is a per-sheath uniform. Graded fits inherit their family's geometry
// while retaining their own palette. The dark ship carries a scout cutter.
export function beamStyle(weaponId,weapon){
  const family=weapon?.baseWeaponId??weaponId??'';
  if(family.startsWith('shadow')||family==='darkShipBeam')return -1;
  if(family==='omegaLaser'||family==='b5GridLaser'||family==='b5GridHeavyLaser')return 2;
  if(family==='gquanLaser'||family==='thentusLaser')return 3;
  if(family==='octurionLaser')return 4;
  return family.startsWith('vorlon')?1:0;
}

// The outer gas has room for the moving veins even on a narrow fighter
// bore. The solid core and body keep their original dimensions.
export function sheathWidth(style,diameter){
  return style<0?Math.min(25,diameter*2+9):style>0?Math.min(27,diameter*2+11):diameter*2.65;
}

// A world-space floor for distant shots. Use the nearer end's view depth:
// a long shot from the cockpit must retain its authored width at the muzzle.
// At 720p / .88 radians one pixel spans ~2.6 m at 2 km, ~7.8 m at 6 km and
// ~18 m at 14 km, where the ships of a battle first come into sight.
// Cap the world width too, so low resolutions and deep space stay bounded.
export function distantPixel(scene,start,end=start){
  const camera=scene.activeCamera;
  if(!camera)return 0;
  // The flight camera just moved and scene.render() has not run yet. Read
  // Babylon's cached camera matrix instead of the previous scene matrix.
  const m=camera.getViewMatrix().m;
  let depth=start.x*m[2]+start.y*m[6]+start.z*m[10]+m[14];
  if(end!==start)depth=Math.min(depth,end.x*m[2]+end.y*m[6]+end.z*m[10]+m[14]);
  if(!(depth>650))return 0;
  const t=Math.min(1,(depth-650)/950);
  const height=scene.getEngine().getRenderHeight(true);
  return height>0?t*t*(3-2*t)*Math.min(8,2*Math.tan(camera.fov*.5)*Math.min(6000,depth)/height)*Math.max(1,Math.min(14000,depth)/6000):0;
}

// The world size of one pixel of a 720-line screen at a point in view, at any range: distant drive plumes
// keep the same size against the sky on every screen. 0 behind the camera.
export function viewPixel(scene,at){
  const camera=scene.activeCamera;
  if(!camera)return 0;
  const m=camera.getViewMatrix().m,depth=at.x*m[2]+at.y*m[6]+at.z*m[10]+m[14];
  return depth>0?2*Math.tan(camera.fov*.5)*depth/720:0;
}

// Cache each layer's scale per metre/pixel once when the pool builds a mesh.
// Widths scale independently to avoid inflating a large native halo along
// with a subpixel core. The scene animates the parent and the held envelope.
export function beamLayers(core,body,sheath,coreWidth,bodyWidth,sheathWidth,held,heavy){
  return {core,body,sheath,bodyScale:1,sheathScale:1,
    coreFloor:(heavy?1.45:1.15)/coreWidth,
    bodyFloor:body?(held?2.35:2)/bodyWidth:0,
    sheathFloor:(held?6.5:heavy?3.3:2.1)/sheathWidth};
}

export function sizeBeam(layers,pixel){
  const {core,body,sheath}=layers;
  core.scaling.x=core.scaling.y=Math.max(1,pixel*layers.coreFloor);
  if(body)body.scaling.x=body.scaling.y=layers.bodyScale=Math.max(1,pixel*layers.bodyFloor);
  sheath.scaling.x=sheath.scaling.y=layers.sheathScale=Math.max(1,pixel*layers.sheathFloor);
}

// Pulse bolts can be narrower than a pixel in both dimensions. Scale only the
// existing bolt, retaining its authored shape in close views and its flight path.
export function sizePulse(mesh,pixel){
  const {diameter,length}=mesh.metadata.pulse;
  const width=Math.max(1,1.6*pixel/diameter);
  mesh.scaling.set(width,width,Math.max(1,3.2*pixel/length));
}
