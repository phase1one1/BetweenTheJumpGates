// Put a spawn-validation pilot at the edge of a staged report. Flight pacing
// has separate tests that steer a starter to its cue from the real gate.
export function placeAtClashContact(world,pilot){
  const center=world.clash?.phase==='abstract'&&world.clash.center;
  if(!center)return;
  const distance=Math.hypot(pilot.x-center.x,pilot.y-center.y,pilot.z-center.z);
  if(distance>3900)for(const axis of ['x','y','z'])pilot[axis]=center[axis]+(pilot[axis]-center[axis])*3900/distance;
}
