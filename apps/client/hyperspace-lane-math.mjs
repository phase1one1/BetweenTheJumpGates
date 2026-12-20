// Pure lane maths for the hyperspace scene (no Babylon), so it can be unit tested.
// The sim lays a lane unit out as 4000 m (view.metresPerLu) and offsets in true metres. The scene now draws the lane at true scale
// behind the ordinary flight camera (the ship is flown like in normal space); this fraction is only the old private-camera scale.
export const laneScale = .3;
export const defaultMetresPerLu = 4000;
// The fastest the drawn ship slides sideways (scene metres per second), whatever the sim's lateral speed.
export const maxSlew = 150;

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const ease = t => t * t * (3 - 2 * t);
export const lerp = (a, b, k) => a + (b - a) * k;
// Smoothed lane position and speed from the server's ~10 Hz snapshots. Pure, so it can be tested.
export function createLaneClock() {
  let shown = 0, rate = 0, lastLu = null, lastAt = 0, instance;
  return {
    reset(lu = 0) { shown = lu; rate = 0; lastLu = null; },
    // lu: lane units from the snapshot; at: seconds (any monotonic clock); dt: frame seconds.
    step(view, at, dt) {
      // The flight snapshot can reverse, and a stopped ship publishes zero
      // longitudinal velocity. The display progress stays bounded for the HUD.
      if (Number.isFinite(view.lu) && Number.isFinite(view.vel?.z) && view.metresPerLu > 0) {
        const newInstance = instance !== view.instance || lastLu === null;
        if (newInstance || view.lu !== lastLu || view.vel.z / view.metresPerLu !== rate) {
          lastLu = view.lu;
          lastAt = at;
        }
        instance = view.instance;
        rate = view.vel.z / view.metresPerLu;
        const target = lastLu + rate * clamp(at - lastAt, 0, .25);
        if (newInstance || Math.abs(shown - target) > 1.2) shown = target;
        else if (rate === 0) shown = lastLu;
        else shown += (target - shown) * (1 - Math.exp(-12 * dt));
        return {lu: shown, rate};
      }
      const lu = (view.progressMilli ?? 0) / 1000;
      if (instance !== view.instance) { instance = view.instance; shown = lu; rate = 0; lastLu = null; }
      if (lastLu === null) { lastLu = lu; lastAt = at; }
      else if (lu !== lastLu) {
        const span = at - lastAt;
        if (span > .04) { const measured = (lu - lastLu) / span; rate = rate ? lerp(rate, measured, .5) : measured; }
        lastLu = lu; lastAt = at;
      }
      const target = lu + Math.max(0, rate) * clamp(at - lastAt, 0, .5);
      shown += Math.max(0, rate) * dt;
      shown += (target - shown) * (1 - Math.exp(-3 * dt));
      if (Math.abs(shown - lu) > 1.2) shown = lu;
      return {lu: shown, rate: Math.max(0, rate)};
    },
  };
}

// Which waypoint orbs are drawn: the route systems between the origin and the exit (indices 1 .. exitIndex-1) that lie from
// `behindLu` behind to `aheadLu` ahead of the ship. nodesLu are the route nodes in lane units (view.nodesLu).
export function orbWindow(nodesLu, lu, exitIndex, behindLu = .12, aheadLu = 1.5) {
  const out = [];
  for (let i = 1; i < Math.min(exitIndex, nodesLu.length); i++) {
    const at = nodesLu[i];
    if (at >= lu - behindLu && at <= lu + aheadLu) out.push(i);
  }
  return out;
}
// How big an orb is drawn at `distance` metres: a true size close up, growing with distance so it stays a clear mark from far off.
export function orbRadius(distance, base = 60) {
  return Math.max(base, Math.abs(distance) * .03);
}

// Transit is rendered around world zero using the predicted signed route position.
// Combat uses local metres from the fixed handoff point for all ships and effects.
export function laneRenderPosition(view, smoothedLu, metresPerLaneUnit, travelZ, backdrop) {
  const combat = backdrop && !!view.combat?.active;
  const originZ = combat && Number.isFinite(view.combat.originLu) ? view.combat.originLu * metresPerLaneUnit : 0;
  const laneZ = smoothedLu * metresPerLaneUnit;
  if (!backdrop || !view.controlMode || !Number.isFinite(travelZ)) {
    return {laneZ, worldZ: 0, shiftZ: combat ? -originZ : -laneZ};
  }
  return combat ? {laneZ: travelZ + originZ, worldZ: travelZ, shiftZ: -originZ} :
    {laneZ: travelZ, worldZ: 0, shiftZ: -travelZ};
}

