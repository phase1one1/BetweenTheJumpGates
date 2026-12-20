// Pure maths for the ship distance LOD (ship-lod.js). No Babylon imports, so it runs in Node tests.
// The switch is by screen coverage: the fraction of the screen height a ship's bounding sphere covers.
// A capital therefore keeps its full model much further out than a fighter.

export const LOD = Object.freeze({
  midEnter: .06,     // near -> middle below this coverage (sphere diameter / screen height)
  midExit: .075,     // middle -> near above this (hysteresis against popping)
  farEnter: .004,    // middle -> not drawn below this (about 3 px at 720p)
  farExit: .005,
  hardCeiling: 45000, // metres; the camera far plane is 50000
  partFraction: .03, // middle model drops parts whose bounding diagonal is below this fraction of the hull diagonal
  triangleBudget: 2400,
});

/** Fraction of the screen height covered by a sphere of `radius` metres at `distance`; halfFovTan = tan(fov / 2). */
export function screenCoverage(radius, distance, halfFovTan) {
  if (!(radius > 0) || !(halfFovTan > 0)) return 0;
  return radius / (Math.max(distance, 1e-3) * halfFovTan);
}

/** Distance at which a sphere reaches `coverage`. */
export const distanceForCoverage = (radius, coverage, halfFovTan) => radius / (coverage * halfFovTan);

/**
 * Next LOD level for a ship: 'near' | 'mid' | 'far'. `exempt` keeps the full model (selected target, wrecks).
 * Hysteresis: leaving a level needs a larger margin than entering it.
 */
export function nextLevel(previous, coverage, {exempt = false, keepDrawn = false, distance = 0, fleetSize = 0, midCoverage = LOD.midEnter} = {}) {
  if (exempt) return 'near';
  if (!keepDrawn && distance > LOD.hardCeiling) return 'far';
  // Ramp the middle model in gradually as the fleet grows. At 40 contacts
  // a distant hull can switch at 12% coverage. Keep close passes unchanged
  // and never move the far cutoff, so small ships remain visible as long.
  const density = Math.max(0, Math.min(1, (fleetSize - 12) / 28));
  const scale = (midCoverage / LOD.midEnter) * (1 + density * Math.max(0, Math.min(1, (distance - 450) / 450)));
  const level = previous ?? 'near';
  if (level === 'far') {
    if (coverage >= LOD.farExit || keepDrawn) return coverage >= LOD.midExit * scale ? 'near' : 'mid';
    return 'far';
  }
  if (!keepDrawn && coverage < LOD.farEnter) return 'far';
  if (level === 'near') return coverage < LOD.midEnter * scale ? 'mid' : 'near';
  return coverage > LOD.midExit * scale ? 'near' : 'mid';
}

/**
 * Group triangles into parts: vertices closer than `weld` metres count as one point, and triangles that share a point belong to
 * one part. Returns [{triangles:[index...], min:[x,y,z], max:[x,y,z], diagonal}] for a position array and a triangle index list.
 */
export function partsOf(positions, indices, weld = 1e-3) {
  const vertexCount = positions.length / 3, parent = new Int32Array(vertexCount).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
  const cells = new Map();
  for (let v = 0; v < vertexCount; v++) {
    const key = Math.round(positions[v * 3] / weld) + ',' + Math.round(positions[v * 3 + 1] / weld) + ',' + Math.round(positions[v * 3 + 2] / weld);
    const first = cells.get(key);
    if (first === undefined) cells.set(key, v); else join(first, v);
  }
  for (let t = 0; t < indices.length; t += 3) { join(indices[t], indices[t + 1]); join(indices[t], indices[t + 2]); }
  const byRoot = new Map();
  for (let t = 0; t < indices.length; t += 3) {
    const root = find(indices[t]);
    let part = byRoot.get(root);
    if (!part) byRoot.set(root, part = {triangles: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], diagonal: 0});
    part.triangles.push(t);
    for (let k = 0; k < 3; k++) {
      const v = indices[t + k];
      for (let axis = 0; axis < 3; axis++) {
        const value = positions[v * 3 + axis];
        if (value < part.min[axis]) part.min[axis] = value;
        if (value > part.max[axis]) part.max[axis] = value;
      }
    }
  }
  for (const part of byRoot.values()) part.diagonal = Math.hypot(part.max[0] - part.min[0], part.max[1] - part.min[1], part.max[2] - part.min[2]);
  return [...byRoot.values()];
}

/**
 * Which parts the middle model keeps. Drops parts smaller than partFraction of the hull diagonal, then, while the
 * model is over the triangle budget, the smallest remaining parts. Returns the kept parts (input order).
 */
export function keepParts(parts, hullDiagonal, {fraction = LOD.partFraction, budget = LOD.triangleBudget} = {}) {
  let kept = parts.filter((part) => part.diagonal >= hullDiagonal * fraction);
  if (!kept.length) kept = [...parts].sort((a, b) => b.diagonal - a.diagonal).slice(0, 1);
  let total = kept.reduce((n, part) => n + part.triangles.length, 0);
  if (total > budget) {
    const bySize = [...kept].sort((a, b) => a.diagonal - b.diagonal), drop = new Set();
    for (const part of bySize) {
      if (total <= budget || drop.size >= kept.length - 1) break;
      drop.add(part); total -= part.triangles.length;
    }
    kept = kept.filter((part) => !drop.has(part));
  }
  return kept;
}

/** Average colour of an RGBA byte array, sampling at most `limit` pixels (alpha-weighted, ignoring fully clear pixels). */
export function averageColour(pixels, limit = 4096) {
  const count = Math.floor(pixels.length / 4), stride = Math.max(1, Math.floor(count / limit));
  let r = 0, g = 0, b = 0, weight = 0;
  for (let i = 0; i < count; i += stride) {
    const a = pixels[i * 4 + 3] / 255;
    r += pixels[i * 4] * a; g += pixels[i * 4 + 1] * a; b += pixels[i * 4 + 2] * a; weight += a;
  }
  return weight > 0 ? [r / weight / 255, g / weight / 255, b / weight / 255] : [1, 1, 1];
}

/** True when a material is light-emitting (windows, engine glow) rather than lit hull: it goes in the emissive mesh. */
export function isGlowMaterial({emissive = [0, 0, 0], diffuse = [1, 1, 1], name = ''} = {}) {
  const e = Math.max(...emissive), d = Math.max(...diffuse);
  return /window|glow|lamp|beacon|nav|engine|thruster|nozzle/i.test(name) ? e > .2 : e > .35 && d < .3;
}
