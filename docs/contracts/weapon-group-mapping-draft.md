# G1 weapon-group checked mapping — narrow candidate

Status: **accepted only for the pure checked mapping, not gameplay**. Spec v1.3 §§7.3 and 36.2 require four selectable weapon groups. The coordinator accepts nullable player-visible/wire values **1–4**, with this checked adapter for a zero-based internal index. This does not accept the rest of the draft protocol/action registry, authorize a shot, establish installed mounts or pass W0/G1.

## Proposed mathematical boundary

| Wire/player-visible value | Zero-based internal index |
|---:|---:|
| `null` | `null` (no selection) |
| 1 | 0 |
| 2 | 1 |
| 3 | 2 |
| 4 | 3 |

For numeric group `g ∈ {1,2,3,4}`, conversion is `g−1`; inverse for index `i ∈ {0,1,2,3}` is `i+1`. No internal index is sent on the wire as the selected group. Validation is strict: accept only `null` or finite integer numbers in the appropriate set; reject `undefined`, strings, booleans, fractions, NaN, infinities and out-of-range numbers rather than coercing, wrapping, clamping or defaulting. The JavaScript adapter throws `RangeError` on invalid input. A generic JSON decoder handles `-0` as zero, which is invalid as a wire group; tests must not confuse it with index 0 in the reverse mapping.

Mapping does not check whether a hull has an installed group/mount, select a target, acquire a lock, classify player hostility, validate a cooldown, fire a weapon or mutate state. Those checks belong to accepted authoritative state/action/fit/legal contracts. `null` means no selected group; it must not be silently mapped to group 1 or to an internal negative sentinel without a separately reviewed representation. Client display, server input and authored loadout must agree on the same externally visible group value.

## Evidence and bounded acceptance recommendation

`tools/reference/weapon-group-map-review.test.mjs` is an independently executable test-only mathematical oracle. It checks the four entries and null in both directions, strict invalid inputs, a deliberately broken off-by-one control, draft input schema boundary and the four §36.2 default digit bindings. The checked schema and binding registry are themselves drafts; their passing shapes do not prove browser behavior or server authorization. Test-only conversion functions are not a production adapter.

The coordinator accepts this finite mapping and JavaScript error behavior only. `packages/contracts/weapon-group.mjs` implements the checked adapter; independent review fixtures remain separate. Protocol schema, event ordering, continuous fire, W0, G1 and multiplayer behavior remain open. Before gameplay use, reconcile event/held-button routing and installed group validation, and run actual client/server/browser tests with rebindings and inappropriate/unauthorized targets.
