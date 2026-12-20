// The first buffered sample can already be several ticks downrange. Start a
// fresh shot at the visible ship's socket and join the network track smoothly.
export function projectileLaunchOffset(muzzle, speed, sample, now) {
  if (!speed) return;
  const x=muzzle.x-sample.x,y=muzzle.y-sample.y,z=muzzle.z-sample.z;
  if (Math.hypot(x,y,z)>speed*.18+18) return; // already in flight on reconnect
  return {x,y,z,time:now};
}

export function projectileLaunchWeight(offset, now) {
  if (!offset) return 0;
  const remaining=Math.max(0,1-(now-offset.time)/120);
  return remaining*remaining;
}
