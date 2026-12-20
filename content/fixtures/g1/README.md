# G1 content fixture candidates — incomplete review data

**Status: draft, intentionally unresolved; not a content pack, accepted schema, runnable ship or game-ready asset.** These four JSON documents transcribe design specification v1.3 §§14.3–14.4, including the §26.2 `mountId` distinction. They are retained as examples for future schema, dependency and semantic validation; no default, behavior or implied reference has been invented to make them pass. Numerical values are provisional gameplay tuning, not Babylon 5 canon. The source labels the Meridian hull original and `inspired`; no screen design, model or asset rights are asserted.

| File | Draft ID | Scope |
|---|---|---|
| `ship.meridian.json` | `ship.human.meridian_light_freighter` | Hull example and named socket references |
| `outfit.reactor.json` | `outfit.human.fusion_reactor_mk1` | Reactor example |
| `outfit.drive.json` | `outfit.human.drive_mk1` | Drive example |
| `loadout.meridian.json` | `loadout.human.meridian_trader` | Assignments and power allocation |

## Unresolved references and proof

The following references have **no record in this candidate directory** and must be resolved by actual reviewed, versioned content, not treated as generated placeholders:

- `faction.earth`, `license.civilian_pilot`.
- `asset.ship.human.meridian`, `collision.ship.human.meridian`, `asset.outfit.human.reactor_mk1`, `asset.outfit.human.drive_mk1`.
- `outfit.human.cargo_scanner`, `outfit.human.light_pulse_cannon`, the latter's weapon/visual/muzzle dependencies and any applicable ammunition records.
- Hull asset nodes `mount_nose_a`, `mount_rack_a`, associated fitting and collision definitions. The separate generic orientation GLB uses different node names and is **not** the Meridian asset or an appropriate substitute.

`defaultLoadoutId`, `hullId`, reactor and drive references resolve **within these four documents**, but no authoritative schema, category registry or fit validation has accepted them. The shown loadout adds two unresolved outfits; loaded mass cannot be calculated without their mass and chosen cargo/ammunition. The 100,000 kg illustrative flight fixture includes explicit installed equipment and payload; it must not be inferred as the hull's empty mass.

The example docs contain `schemaVersion` but omit a shared authoring-kind/content-version envelope, and the non-hull examples do not state provenance. Compiler schema, source provenance/rights, referenced content versions and migration rules require coordinator decisions. A future reviewed candidate must supply valid identities, assets and collision, source tier and usage evidence, content hash, exact socket→muzzle transforms including offset and rotated mount, both-renderer viewer evidence, and valid/invalid fit/reference/quantity fixtures. Actual content-only additions and the two-client demonstration are separate gates. Never load this incomplete directory as an approved pack or use it to authorize effects or gameplay.
