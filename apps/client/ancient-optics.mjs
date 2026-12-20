const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };

// The disturbance persists briefly after the beam appears at its source.
export function cloakStrength(row) {
  if (!row?.ancient || row.impact) return 0;
  if (row.preparing) return smooth((row.windupProgress ?? 0) * 1.35);
  return 1 - smooth(((row.progress ?? 0) - .65) / .35);
}

export function ancientBeamFrame(progress, seconds) {
  const age = clamp(progress) * seconds;
  const travel = Math.min(.5, seconds * .42);
  const reach = Math.min(1, age / travel);
  return {reach, light: smooth(age / .08), contact: reach === 1 ? .58 + .42 * Math.exp(-(age - travel) * 6) : 0};
}

// A smooth displacement that returns to exactly zero beyond the ellipse.
// The stars move forward through it and the gas samples in the opposite direction.
export const skyWarp = `
  uniform vec4 cloakLens;
  uniform vec2 cloakPulse;
  vec2 cloakOffset(vec2 screen) {
    if (cloakPulse.x <= 0.) return vec2(0.);
    vec2 q = (screen - cloakLens.xy) / cloakLens.zw;
    float radius2 = dot(q, q);
    if (radius2 >= 1.) return vec2(0.);
    float wave = sin(9. * radius2 - cloakPulse.y * 5.);
    vec2 tangent = vec2(-q.y, q.x);
    return (.42 * q + (.15 + .15 * wave) * tangent) *
      (1. - radius2) * cloakPulse.x * cloakLens.zw;
  }`;
