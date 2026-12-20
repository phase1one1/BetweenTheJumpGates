// Virtual flight stick for mouse steering (pure logic, no DOM; tested in flight-stick.test.mjs).
// Hold mode (default, owner 2026-11-29): mouse movement moves a deflection point that stays where it was
// left and is clamped at full deflection. Spring-back mode is the older behaviour: the deflection fades to
// zero 250-500 ms after the mouse stops, except while the cursor is pinned at a screen edge.
export const FULL_DEFLECTION = .72; // raw travel that gives full command (2 * movement / viewport size per axis)
export const DEAD_ZONE = .03;       // raw travel that still gives exactly zero in hold mode
const SPRING_DEAD = .006;
const clamp = (v, limit = 1) => Math.max(-limit, Math.min(limit, v));
const curve = travel => travel * (.30 + .70 * travel);

export function createStick({hold = true} = {}) {
  let mode = hold ? 'hold' : 'spring';
  let x = 0, y = 0, edgeX = false, edgeY = false, lastMotion = -Infinity;
  const idleScale = now => Math.max(0, Math.min(1, (500 - (now - lastMotion)) / 250));
  function axis(v, dead, full) {
    const travel = Math.min(1, Math.max(0, (Math.abs(v) - dead) / (full - dead)));
    return Math.sign(v) * curve(travel);
  }
  return {
    get mode() { return mode; },
    setMode(value) { mode = value === 'spring' ? 'spring' : 'hold'; if (mode === 'spring') lastMotion = -Infinity; },
    center() { x = y = 0; edgeX = edgeY = false; lastMotion = -Infinity; },
    // dx, dy: pointer movement in pixels (y down); width, height: viewport; pinned: the cursor is held at a screen edge.
    move(dx, dy, width, height, now = 0, pinned = {}) {
      if (!dx && !dy) return;
      if (mode === 'hold') {
        // Clamping each step means travel past full deflection is never stored: moving back reduces at once.
        x = clamp(x + 2 * dx / width, FULL_DEFLECTION);
        y = clamp(y - 2 * dy / height, FULL_DEFLECTION);
        lastMotion = now;
        return;
      }
      const scale = idleScale(now);
      x = clamp(x * (edgeX ? 1 : scale) + 2 * dx / width);
      y = clamp(y * (edgeY ? 1 : scale) - 2 * dy / height);
      edgeX = Boolean(pinned.left && x < 0 || pinned.right && x > 0);
      edgeY = Boolean(pinned.top && y > 0 || pinned.bottom && y < 0);
      lastMotion = now;
    },
    // Command axes [turn, look] in -1..1.
    axes(now = 0) {
      if (mode === 'hold') return [axis(x, DEAD_ZONE, FULL_DEFLECTION), axis(y, DEAD_ZONE, FULL_DEFLECTION)];
      const scale = idleScale(now);
      return [axis(x, SPRING_DEAD, .72) * (edgeX ? 1 : scale), axis(y, SPRING_DEAD, .72) * (edgeY ? 1 : scale)];
    },
    // Deflection for the HUD marker, -1..1 per axis (y up), zero inside the dead zone.
    deflection(now = 0) {
      const dead = mode === 'hold' ? DEAD_ZONE : SPRING_DEAD;
      const scale = mode === 'hold' ? 1 : idleScale(now);
      const show = (v, edge) => Math.abs(v) <= dead ? 0 : clamp(v * (mode === 'hold' || edge ? 1 : scale) / FULL_DEFLECTION);
      return [show(x, edgeX), show(y, edgeY)];
    }
  };
}
