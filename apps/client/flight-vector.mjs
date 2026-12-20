// Pure helpers for the flight readouts and hold-to-flip steering.
// Angles follow the sim: forward = (sin yaw cos pitch, sin pitch, cos yaw cos pitch).
import {limpCause} from '../../packages/sim/drive-limp.mjs';
export const VECTOR_MIN_SPEED = 2;

const clamp = v => Math.max(-1, Math.min(1, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function velocitySpeed(pilot) {
  const speed = Math.hypot(pilot?.vx ?? 0, pilot?.vy ?? 0, pilot?.vz ?? 0);
  return Number.isFinite(speed) ? speed : 0;
}

// Angle in degrees between the nose and the velocity vector, or null when slow.
export function slipAngle(pilot) {
  const speed = velocitySpeed(pilot);
  if (!pilot || speed < VECTOR_MIN_SPEED) return null;
  const f = {x: Math.sin(pilot.yaw) * Math.cos(pilot.pitch), y: Math.sin(pilot.pitch), z: Math.cos(pilot.yaw) * Math.cos(pilot.pitch)};
  const dot = (f.x * pilot.vx + f.y * pilot.vy + f.z * pilot.vz) / speed;
  return Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
}

// Turn/look commands (-1..1) steering the nose toward retrograde, using the
// same gains and roll mixing as the G approach assist. Null when too slow.
export function flipSteering(pilot) {
  const speed = velocitySpeed(pilot);
  if (!pilot || speed < VECTOR_MIN_SPEED) return null;
  const x = -pilot.vx, y = -pilot.vy, z = -pilot.vz;
  const yaw = wrap(Math.atan2(x, z) - pilot.yaw);
  const pitch = Math.atan2(y, Math.hypot(x, z)) - pilot.pitch;
  const c = Math.cos(pilot.roll || 0), s = Math.sin(pilot.roll || 0);
  return {
    turn: clamp(yaw * 2.6 * c - pitch * 3 * s),
    look: clamp(pitch * 3 * c + yaw * 2.6 * s),
    error: Math.hypot(yaw, pitch)
  };
}

// Straight-line stop at the sim's brake deceleration (ratedAcceleration, m/s^2).
export function stopReadout(speed, decel) {
  if (!(speed >= VECTOR_MIN_SPEED) || !(decel > 0)) return null;
  return {seconds: speed / decel, distance: speed * speed / (2 * decel)};
}

// The speed limit line: a limping ship says why its limit is halved and how to end it (owner 2026-12-03).
export function speedLimitText(pilot) {
  const base='Limit '+Math.round(pilot.speedLimit)+' m/s';
  const cause=limpCause(pilot);
  return cause==='drive'?base+' · drive damaged':cause==='hull'?base+' · hull critical':base;
}

export function thrustLimitLabel({thrustLimit, autoApproach = false, paused = false}) {
  if (paused) return 'INPUT PAUSED';
  if (autoApproach) return 'AUTO-APPROACH';
  return ({'speed-cap': 'SPEED CAP', overspeed: 'OVERSPEED', power: 'ENGINE POWER LOW'})[thrustLimit] ?? '';
}

export function flightModeLabel({fullMomentum, flightAssist, driftHeld}) {
  if (fullMomentum) return 'FULL MOMENTUM';
  if (driftHeld) return 'DRIFT (HELD)';
  return flightAssist ? 'ASSIST' : 'DRIFT';
}
