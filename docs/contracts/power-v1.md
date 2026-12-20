# Power and drive steady-state contract v1 — proposed narrow freeze

Status: **accepted for the narrow steady-state calculation contract**. The coordinator accepts the bounds, allocation tolerance and error semantics below for v1. This does not accept an implementation, the full W0 bundle or any gameplay lane. It covers only a pure, single-drive, steady-state calculation and its validation. It does not approve allocation ramping, capacitor/weapon arbitration, heat/damage progression, multi-drive/bus behavior, translational/rotational integration, governor, networking or persistence. It refines design spec v1.3 §§5.3, 6.2–6.4 and 26.1. The spec prevails if a discrepancy is found; escalate it rather than silently changing the formulas.

## Inputs and units

Use JavaScript/TypeScript finite IEEE-754 numbers; powers in watts, thrust in newtons, mass in kilograms, speed in meters/second, time in seconds and energy in joules. All inputs below are explicit; do not infer a default from an absent field. `allocation` represents the **already ramped** reservation shares at this tick, not a new preset request. Reactor availability is the actual available output after the caller's approved damage/heat/efficiency rules; health factors are explicit drive factors, so the caller must not implicitly apply them twice.

| Input | Permitted range |
|---|---|
| `reactorAvailableW`, `essentialW` | finite 0 through 10^15 W |
| `allocation.engines`, `.defenses`, `.weapons` | each finite 0..1; sum within 10^-12 of 1 |
| `driveRatedW` | finite, greater than 0 and at most 10^15 W |
| `driveRatedThrustN` | finite 0 through 10^15 N |
| `driveSupportedSpeedMps` | finite 0 through 10^9 m/s |
| `loadedMassKg` | finite 10^-3 through 10^15 kg |
| `thrustHealthFactor`, `driveHealthFactor`, `idleFraction`, `normalizedThrustDemand` | finite 0..1 inclusive |
| `dtSeconds` | finite, greater than 0 and at most 1 second |

These explicit bounds are v1 safety limits for this narrow calculator, not assertions about canonical ship statistics. Rates are positive/finite even for an inactive drive; zero drive rating is invalid rather than an implicit disabled drive. Contents or configuration must establish loaded mass as at least dry hull plus fixed systems; this pure calculation has no hull data and cannot verify that invariant. This contract does not decide the invalid-preset UI or how already-ramped shares are produced.

## Validation and error semantics

Validate the complete input object before computing. Reject missing fields, non-numbers, NaN/infinity, out-of-range values and allocations outside the sum tolerance with a structured `INVALID_INPUT` result containing a stable field path and a reason (`required`, `type`, `finite`, `range`, or `allocation_sum`). Reject unknown properties at the external schema boundary; the narrow calculation itself must not mutate input. Never clamp an invalid input into a valid one or normalize invalid shares silently. A rejected calculation produces no valid result or resource mutation. If any calculated result is nonfinite despite validated inputs, return `NUMERIC_OVERFLOW` with no partial result. `-0` is treated as zero for outputs. For multiple invalid fields the order of reported errors is not yet part of this contract; consumers must not depend on which appears first.

## Calculation

Use the default curves only: `thrustCurve(q)=q`, `speedCurve(q)=sqrt(q)`. Apply in this order:

```text
distributableW      = max(0, reactorAvailableW - essentialW)
essentialSuppliedW  = min(reactorAvailableW, essentialW)
essentialDeficitW   = essentialW - essentialSuppliedW
engineReservationW  = distributableW * allocation.engines
defenseReservationW = distributableW * allocation.defenses
weaponReservationW  = distributableW * allocation.weapons
engineAvailableW    = min(engineReservationW, driveRatedW)
q                   = min(1, max(0, engineAvailableW / driveRatedW))
fullThrustN         = driveRatedThrustN * q * thrustHealthFactor
fullAccelerationMps2 = fullThrustN / loadedMassKg
supportedSpeedMps   = driveSupportedSpeedMps * sqrt(q) * driveHealthFactor
engineDrawW         = engineAvailableW * (idleFraction + (1 - idleFraction) * normalizedThrustDemand)
engineDrawJ         = engineDrawW * dtSeconds
```

The outputs are full-demand forward capability and actual energy draw separately. At zero demand full capability and supported envelope remain available, but the engine draws only idle power; this calculation does **not** assert actual thrust at partial demand or map a combined multi-axis demand into force. The caller supplies normalized demand only after the future actuator-budget contract has validated it. Reservation beyond drive rating is unused; it is not automatically reassigned to defenses or weapons. This function does not decide how unused allocation charges a capacitor.

If essential demand exceeds available reactor output, distributable power and all channel reservations are zero; report the actual essential supply and deficit as above. This accounting does not specify gameplay effects of life-support/control deficit. Thrust and speed health factors independently affect only the formulas shown; caller-owned reactor/drive availability rules are separate. Derived results must be nonnegative and finite; essential supply plus channel reservations must not exceed available reactor output beyond floating-point comparison tolerance.

## Fixtures and required tests

Use `packages/test-fixtures/flight-power-v0.json` as the illustrative steady-state numeric fixture. Map its `tickRateHz` to `dtSeconds = 1 / tickRateHz`, `engineShare`/`defenseShare`/`weaponShare` to the corresponding allocation fields, `engineDrawJPerTick` to `engineDrawJ`, and `fullThrustAccelerationMps2` to `fullAccelerationMps2`. Other expected names map directly. The fixture is independent of the production API shape. All six cases must pass with absolute error at most 10^-6 in the units of each recorded expected value. These cases establish full and reduced power, loaded mass, zero-demand idle draw, input saturation and zero engine allocation; they do not exercise ramp or capacitor state.

Additional tests required before accepting implementation:

1. Essential equals reactor, and essential exceeds reactor: distributable/reservations zero; supplied and deficit exactly reflect the bounded reactor supply.
2. Health factors zero and fractional independently affect their own force/speed result; zero demand draws idle fraction and full demand draws available power times `dt`.
3. Saturating drive input cannot increase force, speed or draw beyond rated input when reactor power increases. Loaded mass halves acceleration when doubled without affecting supported speed.
4. Valid shares at 0 and 1, and sum tolerance boundary. Invalid negative, >1, nonfinite and improperly summed shares, zero/negative rated power, zero mass, out-of-range factors, missing field and invalid `dt` each produce the declared error, never a partial result.
5. For representative valid inputs, assert each reservation and draw is nonnegative; `engineDrawW <= engineAvailableW <= engineReservationW`; `essentialSuppliedW + engineReservationW + defenseReservationW + weaponReservationW <= reactorAvailableW` within 10^-12 relative or 10^-6 absolute tolerance, whichever is larger. Sample and test boundaries and saturated cases, not only the illustrative values.

No energy/capacitor conservation, damage-state, concurrency or tick-order acceptance is implied by these checks. The bounds, allocation tolerance and error semantics are accepted for this narrow contract; W0 and the flight lane remain gated until the separate contracts and required fixtures are accepted.

The allocation tolerance permits a sum slightly above one. At large inputs that can make the sum of raw reservations exceed the physical supply by a nontrivial absolute amount; `docs/reviews/tick-rounding-reference.md` records a concrete vector. Raw reservations must not be mistaken for proof of spendable energy. The full-tick contract must resolve actual-delivery conservation, ordering and numeric representation; its proposed cap is not accepted by this helper contract.
