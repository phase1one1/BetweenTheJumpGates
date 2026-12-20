# Power and drive response curves — proposed fixture coverage

Status: **draft, not accepted and not executable**. Source: design spec v1.3 §§5.3, 6.2–6.5, 14.1, 14.4–14.6 and 26.1. The accepted `power-v1.md` covers only `thrustCurve(q)=q` and `speedCurve(q)=sqrt(q)` in its narrow steady-state calculator. This proposal does **not** expand that accepted implementation contract, approve a generic curve schema or claim a G1 gate has passed. Content and fixture values below are candidate examples, not canon or final balance.

## Contract boundary and decisions

The spec sets `q = clamp(P_engine_available / P_drive_rated, 0, 1)`, with available engine power the ramped reservation capped by rated drive input. It defines default linear thrust and square-root speed, allows bounded data-defined alternatives, and requires compiler rejection of invalid curves. The example drive uses `{kind:"power", exponent:1}` and `{kind:"power", exponent:0.5}` (§14.4); it does not settle allowed exponent bounds, interpolation tables, units/rounding, monotonicity or endpoint constraints. A curve configuration is registered data, never arbitrary executable content. Content compiler/runtime and server/client shared simulation must use the same approved versioned curve definition and content/sim hashes.

Coordinator decisions before generic curve implementation: supported registered kinds and schema; permitted domain/range and exponent bounds; endpoint and monotonicity policies; whether piecewise tables are allowed; knot ordering, duplicates, gaps, interpolation and extrapolation rules; source errors and runtime behavior for missing/malformed definitions; operation order and numeric tolerance; version/migration/hash canonicalization; and interaction with multiple drives, bus limits, heat, health and envelope caps. The requirements below clearly separate **spec-derived cases** from **illustrative candidate policy**. If a candidate policy is rejected, revise its vectors rather than treating them as hidden requirements.

## Spec-derived default boundary fixture

Use the §6.4 example: `P_reactor=30,000,000 W`, essential `5,000,000 W`, rated drive input `20,000,000 W`, rated thrust `2,000,000 N`, supported speed `900 m/s`, loaded mass `100,000 kg`, health factors `1`. All allocations below are already ramped; remaining channel shares must be nonnegative and sum with engine share to one. Default curves apply; no boost/heat/collision/governor change is included.

| Engine allocation share | Engine available W | q | Thrust curve | Speed curve | Full force N | Acceleration m/s² | Envelope m/s |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 0.2 | 5,000,000 | 0.25 | 0.25 | 0.5 | 500,000 | 5 | 450 |
| 0.8 | 20,000,000 | 1 | 1 | 1 | 2,000,000 | 20 | 900 |
| 1.0 | 20,000,000 | 1 | 1 | 1 | 2,000,000 | 20 | 900 |

The last two cases demonstrate drive input saturation: 25 MW reserved at 100% is not 25 MW of drive input. At q=0.25, raising loaded mass to 150,000 kg yields `10/3 m/s²` without changing the 450 m/s envelope. For q=0.5, achieved at engine share 0.4 under this reactor, the default thrust factor is 0.5 and speed factor is `sqrt(0.5)`; the envelope is approximately `636.3961030678928 m/s`, with 1,000,000 N and 10 m/s² at 100,000 kg. Record both exact expression and tolerance; do not round expected values into a looser rule.

Test q just below and above any internal clamp boundary using deliberately constructed valid calculator inputs, while separately rejecting invalid negative/nonfinite power and zero drive rating per `power-v1.md`. The public content/schema boundary must not silently sanitize malformed negative input simply because internal q is clamped. In particular, under the accepted helper `engineAvailableW` is already capped so ordinary valid inputs should not produce q > 1; an internal raw curve evaluator test is not proof that callers may bypass rating or accept invalid data.

## Candidate registered power-function fixtures

If the coordinator approves the §14.4 `power` kind for generic authoring, a candidate evaluator is `factor = q^exponent`, evaluated only for finite `q ∈ [0,1]` and a finite strictly positive bounded exponent. The allowed exponent interval is **unresolved**; the following exponents are proposed examples, not accepted schema constraints:

| q | exponent 1 | exponent 0.5 | exponent 2 (candidate alternative) |
|---:|---:|---:|---:|
| 0 | 0 | 0 | 0 |
| 0.25 | 0.25 | 0.5 | 0.0625 |
| 0.5 | 0.5 | `sqrt(0.5)` | 0.25 |
| 1 | 1 | 1 | 1 |

Test exponent 0 and negative exponents, `0^0`, NaN/infinity, strings, missing fields and unregistered kinds as **rejected under this candidate**, rather than relying on a language's surprising power-function behavior. Approve actual exponent bounds and endpoint rules before writing normative expected errors. Include values immediately within/outside the chosen bound, and verify no unbounded or negative output over the valid domain. If curves may have an idle/nonzero endpoint or nonmonotonic response, they require an explicitly approved separate profile; do not silently enforce or silently relax a monotonic `(0,0)→(1,1)` policy.

## Candidate piecewise interpolation fixtures

The specification permits bounded data-defined alternatives but does **not** mandate a piecewise-linear kind. If that kind is accepted, an illustrative candidate is knots `[(0,0), (0.25,0.1), (0.75,0.7), (1,1)]`, with strictly increasing finite x and linear interpolation within each neighboring pair. Expected outputs: `f(0)=0`, `f(0.125)=0.05`, `f(0.25)=0.1`, `f(0.5)=0.4`, `f(0.75)=0.7`, `f(0.875)=0.85`, `f(1)=1`. Verify exact knot lookup and continuity from each adjacent segment using a declared floating tolerance. Points are dimensionless factors, not MW or m/s.

Candidate **negative** cases: fewer than two knots; missing x/y; unordered or duplicate x; missing domain endpoints under an approved complete-domain rule; out-of-range/negative/nonfinite x or y; invalid version/kind; excessively large arrays beyond an approved bound; and nonmonotonic y **only if** monotonicity is adopted. Reject with source file/field and reason; no arbitrary extrapolation or script execution. Whether endpoint omissions can be filled, whether endpoint factors must be 0 and 1, whether monotonicity is mandatory, and whether output greater than 1 can be legitimate are decisions—not facts asserted by this table.

## Power, gameplay and version integration tests

1. Validate default curve records at build and runtime, assert duplicate content IDs and unknown referenced curve kinds fail, and preserve immutable compiled versions/hashes. A malformed pack must not be accepted by one client while server uses a fallback. The standalone default steady-state calculator may use its accepted built-in defaults until a separately accepted content contract exists; do not claim generic content curves are already supported.
2. For approved curve kinds test domain endpoints, interior values, adjacent knots, continuity where required, very small valid q and saturated input. Apply thrust and speed health factors **after** their corresponding curve as §6.3 says; test independent zero/fractional health. Test reactor undersupply, zero engine allocation, rated-drive saturation, nonnegative finite force/speed, loaded mass and declared hull drive-envelope/bus limits. Establish a policy for q very near 0/1 and floating comparison; do not conflate test tolerance with physical clamping.
3. Test per-tick power changes using accepted ramp sampling and capacitor arbitration, not by interpolating speed/force directly unless explicitly approved. Coasting with zero normalized demand retains the envelope defined by reserved power but consumes idle energy; speed changes do not teleport velocity. Governor tests are separate and apply after collision (§26.1).
4. Validate actual outfitter and HUD predictions against the same server-approved compiled config for **current power** and **full engine allocation**, and compare server and prediction results with bounded reconciliation rather than assuming bitwise identical floating point. Camera changes must not affect curves or motion. Reject incompatible sim/content hashes on reconnect.
5. Measure performance and fun independently. Passing static mathematical fixtures is not proof of flight feel, safe multiplayer prediction, both renderer backends, content provenance or complete G1.
