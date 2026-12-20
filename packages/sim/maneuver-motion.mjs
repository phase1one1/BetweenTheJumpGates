export const idleManeuver = Object.freeze([0, 0, 0, 0, 0]);

export const shortestTurn = (from, to) => Math.atan2(Math.sin(to-from), Math.cos(to-from));

// The playable hulls face +Z. Positive roll banks the right wing down.
export function lateralMotion(x, y, z, yaw, pitch, roll) {
  const across=x*Math.cos(yaw)-z*Math.sin(yaw);
  const vertical=y*Math.cos(pitch)-(x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(pitch);
  const bankX=Math.cos(roll), bankY=Math.sin(roll);
  return [across*bankX-vertical*bankY, across*bankY+vertical*bankX];
}

export function turnMotion(before, after, dt) {
  const pitch=((before.pitch ?? 0)+(after.pitch ?? 0))/2;
  const rollBefore=before.roll ?? 0;
  const rollDelta=shortestTurn(rollBefore,after.roll ?? 0);
  const roll=rollBefore+rollDelta/2;
  const yawRate=shortestTurn(before.yaw ?? 0,after.yaw ?? 0)/dt;
  const pitchRate=((after.pitch ?? 0)-(before.pitch ?? 0))/dt;
  // Express the Euler change as local X, Y and Z angular rates.
  return [
    -pitchRate*Math.cos(roll)-yawRate*Math.cos(pitch)*Math.sin(roll),
    -pitchRate*Math.sin(roll)+yawRate*Math.cos(pitch)*Math.cos(roll),
    yawRate*Math.sin(pitch)-rollDelta/dt,
  ];
}
