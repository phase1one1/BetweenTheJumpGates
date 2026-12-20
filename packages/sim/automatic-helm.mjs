// Guidance expressed in ordinary pilot inputs. The flight integrator owns
// acceleration, engine draw, handling and the fitted speed governor.
const clamp = (x, low = -1, high = 1) => Math.max(low, Math.min(high, x));
const scale = (v, k) => ({ x: v.x * k, y: v.y * k, z: v.z * k });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const difference = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const length = v => Math.hypot(v.x, v.y, v.z);
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const lateral = .55; // Translation limits used by the pilot's thrusters.
const stopped = { x: 0, y: 0, z: 0 };

export function helmVelocity(ship) {
  return { x: ship.vx || 0, y: ship.vy || 0, z: ship.vz || 0 };
}

export function helmForward(ship) {
  const cp = Math.cos(ship.pitch);
  return { x: Math.sin(ship.yaw) * cp, y: Math.sin(ship.pitch), z: Math.cos(ship.yaw) * cp };
}

// A moving position's velocity is feedforward. Cap the relative approach
// by both remaining stopping distance and tracking error near the point.
export function approachVelocity(pilot, goal, { velocity = stopped, cruise, deceleration = Infinity, response = Infinity }) {
  const delta = difference(goal, pilot), distance = length(delta);
  const closing = distance ? Math.min(cruise, Math.sqrt(2 * deceleration * distance), distance * response) : 0;
  const desired = closing ? add(velocity, scale(delta, closing / distance)) : velocity;
  const limit = pilot.speedLimit || 200;
  return scale(desired, Math.min(1, limit / (length(desired) || 1)));
}

function bodyFrame(pilot) {
  const nose = helmForward(pilot);
  const cy = Math.cos(pilot.yaw), sy = Math.sin(pilot.yaw);
  const cp = Math.cos(pilot.pitch), sp = Math.sin(pilot.pitch);
  const cr = Math.cos(pilot.roll || 0), sr = Math.sin(pilot.roll || 0);
  const right = { x: cy, y: 0, z: -sy };
  const up = { x: -sy * sp, y: cp, z: -cy * sp };
  return {
    nose,
    bankRight: add(scale(right, cr), scale(up, -sr)),
    bankUp: add(scale(right, sr), scale(up, cr)),
  };
}

function orientation(pilot, body, facing, gain) {
  const side = dot(facing, body.bankRight), rise = dot(facing, body.bankUp), front = dot(facing, body.nose);
  const lateralError = Math.hypot(side, rise);
  const angle = Math.atan2(lateralError, front);
  const yaw = lateralError > 1e-8 ? angle * side / lateralError : angle;
  const pitch = lateralError > 1e-8 ? angle * rise / lateralError : 0;
  const level = wrap(-(pilot.roll || 0));
  if (!pilot.fullMomentum) return { turn: clamp(yaw * gain), look: clamp(pitch * gain), roll: clamp(level * 2) };
  // In strict momentum mode, stick deflection adds angular acceleration.
  // Track a bounded angular rate and counter existing spin before arrival.
  const [x, y, z] = pilot.spin ?? [0, 0, 0];
  const spin = { x, y, z }, steering = (pilot.pitchLimit || .72) / .72;
  const banking = (pilot.rollLimit || 1.5) * 1.2;
  const command = (error, rate, accel) => {
    const wanted = Math.sign(error) * Math.min(Math.abs(error) * 2.5, Math.sqrt(2 * accel * Math.abs(error)) * .8, 1.5);
    return clamp((wanted - rate) * 4 / accel);
  };
  return {
    turn: command(yaw, dot(spin, body.bankUp), steering),
    look: command(pitch, -dot(spin, body.bankRight), steering),
    roll: command(level, -dot(spin, body.nose), banking),
  };
}

export function automaticHelm(pilot, { velocity, facing, brake = false, assisted = false, gain = 3 }) {
  const body = bodyFrame(pilot);
  const attitude = orientation(pilot, body, facing, gain);
  const current = helmVelocity(pilot), error = difference(velocity, current);
  const acceleration = Math.max(10, pilot.ratedAcceleration || 60);
  const response = acceleration * .35;
  const flightMode = assisted ? { autoAssist: true } : { drift: true };
  // Brake uses the whole drive against the direction of travel. For a
  // correction across that direction, preserve the other axes and use jets.
  const speed = length(current);
  if (brake || (speed > 4 && dot(error, current) < -.985 * speed * length(error) && length(error) > response)) {
    return { ...attitude, thrust: 0, strafe: 0, lift: 0, brake: true, ...flightMode };
  }
  const forward = dot(error, body.nose);
  let thrust = forward / (forward < 0 ? lateral : 1);
  let strafe = dot(error, body.bankRight) / lateral;
  let lift = dot(error, body.bankUp) / lateral;
  const strength = Math.hypot(thrust, strafe, lift);
  if (strength > 1e-5) {
    // The speed governor scales each axis's cap by its stick share. Feed the
    // speed demand forward on a nearly straight leg so a small velocity
    // error can still command enough stick to reach fitted cruise.
    const cruise = thrust > 0 ? Math.max(0, dot(velocity, body.nose)) / (pilot.speedLimit || 200) : 0;
    const demand = Math.min(1, Math.max(strength / response, cruise * (thrust / strength) ** 4));
    const factor = demand / strength;
    thrust *= factor;
    strafe *= factor;
    lift *= factor;
  } else thrust = strafe = lift = 0;
  return { ...attitude, thrust, strafe, lift, brake: false, ...flightMode };
}
