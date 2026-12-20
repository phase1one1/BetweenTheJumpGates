# WIP Meridian/light-pulse mount diagnostic

Open `/mount-diagnostic.html?renderer=webgl2` with the local compatibility services running. `renderer=webgpu` requests a separately initialized WebGPU engine but was not tested in this task. The page imports original WIP Meridian v005 and original WIP light-pulse v001 assets and parents the weapon root to `mount_nose_a` with a **provisional identity adapter**. The amber sphere is a diagnostic marker at `muzzle_01`, not a projectile. No game physics or firing handler is involved.

2026-11-21: `tools/compatibility/tests/mount-diagnostic.spec.mjs` passed in Ubuntu headless Chromium, explicit WebGL 2. The test checked imported hierarchy and sampled actual Babylon world positions/direction against independent expected values (tolerance `1e-5`):

| Scenario | Hull socket / weapon mount | Muzzle | Local −Z world direction |
|---|---|---|---|
| Identity hull root | `(0,-1,-15)` m | `(0,-1,-18.6)` m | `(0,0,-1)` |
| Hull translated `(10,0,20)` and rotated 180° about +Y | `(10,-1,35)` m | `(10,-1,38.6)` m | `(0,0,1)` |

This checks a real imported hierarchy for an identity adapter and a rotated *hull*. It does not test a rotated socket/adapter, authoritative server transform parity, weapon firing, collisions or networked damage. The separate rotated-socket fixture provides a different import/composition diagnostic; neither is a gameplay pass.

The test wrote an ignored, potentially transient screenshot `test-results/mount-diagnostic-candidate-d8f83-ocket-and-muzzle-in-Babylon/mount-identity-three-quarter.png`. Visual inspection of this single headless screenshot shows the WIP weapon floating beneath/in front of the cockpit rather than visibly supported. Source bounds explain a candidate gap: over their z overlap, cockpit floor bottom is y = 0 m while the cannon body's top is y = −0.7 m at this socket, about 0.7 m apart. The cannon's bracket extends further downward, not toward the floor. Perspective and one angle cannot establish full fit/clearance, but the geometry is not evidence of a plausible attachment. Decide and review a compatible pylon or a different approved adapter/asset interface; do not silently move the established socket or claim this adapter is accepted.

Capture front, side, underside and close clearance views, compare both mounts, inspect rotated adapter/muzzle axes, pilot sightlines and collision proxies, and repeat in separately initialized WebGPU/WebGL 2 and Windows stable Chrome on recorded hardware before any art, fit or performance decision. No final ship, asset-rights, combat or production approval is claimed.

## Optional WIP support

`/mount-diagnostic.html?renderer=webgl2&support=1` adds the separate original `light_pulse_support.wip.v001.glb`, parenting its root to `mount_nose_a` and the cannon to its identity `weapon_attach`. Its `hull_contact_visual` marker is a diagnostic point on the cockpit-floor underside, not an authoritative hull socket. Omitting `support=1` retains the original unsupported comparison.

2026-11-21: both dedicated Playwright tests passed in Ubuntu headless Chromium/WebGL 2. The support run checked the same identity and rotated-hull socket/muzzle positions as above plus the diagnostic hull-contact point `(0,0,-15)` / `(10,0,35)` respectively. Its ignored, potentially transient screenshot is `test-results/mount-diagnostic-optional--21c41--mount-and-muzzle-positions/mount-with-support-three-quarter.png`. Visual inspection of that single capture shows a visible pylon connecting the weapon area to the underside of the cockpit floor. This improves the observed apparent gap in that view; it does not establish geometric contact on every face, absence of z-fighting, other-mount fit, cockpit sightlines, structural plausibility, collision, rotated socket/adapter parity, WebGPU, Windows Chrome hardware or production art approval.
