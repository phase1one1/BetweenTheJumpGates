// Reference oracle for the accepted narrow steady-state contract only.
// Not a game simulation; W0, integration and gameplay remain gated.

const fail = (field, reason) => ({ ok: false, error: { code: 'INVALID_INPUT', field, reason } });
const numeric = (value, field, min, max, exclusiveMin = false) => {
  if (value === undefined) return fail(field, 'required');
  if (typeof value !== 'number') return fail(field, 'type');
  if (!Number.isFinite(value)) return fail(field, 'finite');
  if ((exclusiveMin ? value <= min : value < min) || value > max) return fail(field, 'range');
  return null;
};

export function calculatePowerReference(input) {
  if (input === undefined) return fail('$', 'required');
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('$', 'type');
  const fields = [
    ['reactorAvailableW', 0, 1e15], ['essentialW', 0, 1e15],
    ['driveRatedW', 0, 1e15, true], ['driveRatedThrustN', 0, 1e15],
    ['driveSupportedSpeedMps', 0, 1e9], ['loadedMassKg', 1e-3, 1e15],
    ['thrustHealthFactor', 0, 1], ['driveHealthFactor', 0, 1],
    ['idleFraction', 0, 1], ['normalizedThrustDemand', 0, 1], ['dtSeconds', 0, 1, true],
  ];
  for (const [name, min, max, exclusiveMin] of fields) {
    const error = numeric(input[name], name, min, max, exclusiveMin);
    if (error) return error;
  }
  if (input.allocation === undefined) return fail('allocation', 'required');
  if (!input.allocation || typeof input.allocation !== 'object' || Array.isArray(input.allocation)) return fail('allocation', 'type');
  for (const name of ['engines', 'defenses', 'weapons']) {
    const error = numeric(input.allocation[name], `allocation.${name}`, 0, 1);
    if (error) return error;
  }
  const { engines, defenses, weapons } = input.allocation;
  if (Math.abs(engines + defenses + weapons - 1) > 1e-12) return fail('allocation', 'allocation_sum');

  const distributableW = Math.max(0, input.reactorAvailableW - input.essentialW);
  const essentialSuppliedW = Math.min(input.reactorAvailableW, input.essentialW);
  const essentialDeficitW = input.essentialW - essentialSuppliedW;
  const engineReservationW = distributableW * engines;
  const defenseReservationW = distributableW * defenses;
  const weaponReservationW = distributableW * weapons;
  const engineAvailableW = Math.min(engineReservationW, input.driveRatedW);
  const q = Math.min(1, Math.max(0, engineAvailableW / input.driveRatedW));
  const fullThrustN = input.driveRatedThrustN * q * input.thrustHealthFactor;
  const fullAccelerationMps2 = fullThrustN / input.loadedMassKg;
  const supportedSpeedMps = input.driveSupportedSpeedMps * Math.sqrt(q) * input.driveHealthFactor;
  const engineDrawW = engineAvailableW * (input.idleFraction + (1 - input.idleFraction) * input.normalizedThrustDemand);
  const engineDrawJ = engineDrawW * input.dtSeconds;
  const values = { distributableW, essentialSuppliedW, essentialDeficitW, engineReservationW, defenseReservationW,
    weaponReservationW, engineAvailableW, q, fullThrustN, fullAccelerationMps2, supportedSpeedMps, engineDrawW, engineDrawJ };
  if (Object.values(values).some((value) => !Number.isFinite(value))) return { ok: false, error: { code: 'NUMERIC_OVERFLOW' } };
  // Canonicalize -0 in every output without changing the caller's data.
  for (const key of Object.keys(values)) if (values[key] === 0) values[key] = 0;
  return { ok: true, value: values };
}
