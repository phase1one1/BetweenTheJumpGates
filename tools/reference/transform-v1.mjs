// Prototype numeric oracle only: not a production simulation, serializer or
// approved general transform convention. Inputs use meters and unit glTF-style
// (x,y,z,w) quaternions; no scale/shear is accepted. Local forward is -Z.
function transformMatrix(transform) {
  if (!transform || !Array.isArray(transform.translationM) || transform.translationM.length !== 3 ||
      !Array.isArray(transform.rotationXyzw) || transform.rotationXyzw.length !== 4 ||
      ![...transform.translationM,...transform.rotationXyzw].every(Number.isFinite)) throw new TypeError('Expected finite translation and quaternion');
  const [x,y,z,w]=transform.rotationXyzw, norm=Math.hypot(x,y,z,w);
  if (Math.abs(norm-1)>1e-9) throw new RangeError('Quaternion must be unit length');
  if (Object.keys(transform).some(k=>k!=='translationM' && k!=='rotationXyzw')) throw new TypeError('Scale and other transform fields are not supported');
  const [tx,ty,tz]=transform.translationM;
  // Column-major matrix: rotation, then translation, applied to column vectors.
  return [
    1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,
    2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,
    2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,
    tx,ty,tz,1
  ];
}
function multiply(a,b) {
  const out=new Array(16).fill(0);
  for(let c=0;c<4;c++) for(let r=0;r<4;r++) for(let k=0;k<4;k++) out[c*4+r]+=a[k*4+r]*b[c*4+k];
  return out;
}
export function muzzleReference(shipWorld,shipSocket,outfitAdapter,weaponMuzzle) {
  const matrices=[shipWorld,shipSocket,outfitAdapter,weaponMuzzle].map(transformMatrix);
  const matrix=matrices.slice(1).reduce(multiply,matrices[0]);
  if (!matrix.every(Number.isFinite)) throw new RangeError('Nonfinite composed transform');
  const raw=[-matrix[8],-matrix[9],-matrix[10]], length=Math.hypot(...raw);
  return {positionM:[matrix[12],matrix[13],matrix[14]],direction:raw.map(n=>n/length)};
}
