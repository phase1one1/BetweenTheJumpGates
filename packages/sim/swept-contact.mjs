// Relative linear motion of two spheres. The result is a fraction of this step.
export function sweptContact(a0, a1, b0, b1, radius) {
  const x=a0.x-b0.x, y=a0.y-b0.y, z=a0.z-b0.z;
  const dx=a1.x-b1.x-x, dy=a1.y-b1.y-y, dz=a1.z-b1.z-z;
  const c=x*x+y*y+z*z-radius*radius;
  if (c<=0) return 0;
  const closing=-(x*dx+y*dy+z*dz);
  if (closing<=0) return Infinity;
  const discriminant=closing*closing-(dx*dx+dy*dy+dz*dz)*c;
  if (discriminant<0) return Infinity;
  const fraction=c/(closing+Math.sqrt(discriminant));
  return fraction<=1 ? fraction : Infinity;
}
