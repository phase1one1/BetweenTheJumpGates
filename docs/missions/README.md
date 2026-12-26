# Mission design cards

Every story mission has a design card at `docs/missions/ch<chapter>/<missionId>.md`. The chapter folders' own `README.md` files hold each chapter's arc, intensity curve and open questions. The full schema and how the storyboard measures each field are in `docs/plans/mission-storyboard.md`; this page is the short reference for card writers.

Independent arcs without a chapter use `docs/missions/arcs/<missionId>.md`. Include them by mission ID when running the storyboard gate.

## A card is required

The storyboard (`tools/reports/mission-storyboard.mjs`) checks every card against what its runs measure. A mission that is not in the frozen list `tools/reports/storyboard/legacy-missions.json` (every mission authored by 2026-12-11) is **strict**: a missing card, or a card with no `json experience` block, is a `FAIL`. The merge gate `node scripts/test.mjs storyboard --missions <id,id>` runs every named mission in strict mode. Legacy missions get `WARN` for both outside the gate.

## Sections

Canon event, year and place, contact, directors, kind and version; Player fantasy; Beat sheet (node, player does, sees and hears, feeling, threat and owner, can fail by, duration); Forks (node, option, mark ◇ or ◆, why, sets); Rewards; Experience (the `json experience` block); Intent vs current build; Threads (the `json threads` block).

## The experience block

Info string `json experience`. One entry per node; every field is optional (a missing field is `SKIP`).

| field | the solo run must show |
|---|---|
| `playerJob` | informational: escort, intercept, destroy, disable, scan, board, deliver, travel, dialogue, choice, other |
| `withoutPlayer` | the no-fire result: `success`, `failure` or `any` |
| `withPlayer` | the solo result: `success`, `failure` or `any` |
| `firstContactSeconds` | `[low, high]` seconds to the first hostile within 3000 m; `null` expects no contact |
| `wardFloor` | a fraction (0.5 = half): when the node succeeded, every escorted ward kept at least this much health; a failed run is left to `withPlayer` |
| `objectiveDownedBy` | `"player"`: every ship of the node's destroy, disable or board groups was downed by the pilot's hit, not an NPC's (the side of the last recorded impact; nothing downed is a `FAIL`) |
| `threatOwner` | `player` (no-fire fails and NPC friendlies make under half the kills and disables), `none` (no hostile appears), `shared` or `npc` (informational) |
| `ownerAccepted` | a reason, set only after the owner played the node: a solo loss is a `WARN`, not a `FAIL` |
| `repeats` | not a node field: a map beside `nodes`, `{"<step>": "<why>"}`. The reason why a step asks for the same thing as a step of a mission that can be played right before this one (`docs/reviews/storyboard-rubric.md`) |
| `knownGap` | a reason, with the `todo` row it cites (for example in `packages/sim/mission-combat-autoplay.test.mjs`): "bots disagree" at this node is a note |

"Bots disagree": the storyboard's solo bot (tracking aim, upper bound) wins the node in every run while the combat autoplay's human model wins under 30 % from the staging point or the gate, or the solo bot fails while the human model wins 70 % or more. Both fly the chapter's first realistic ship (`chapterShips` in `packages/sim/mission-combat-flight.mjs`; the White Star at rank 3 in chapters 4 and 5).

## The threads block

Info string `json threads`: `memorableMoment`, `plants` (flag, meaning, payoff), `payoffs` (flag, from, how) and `secret` (flag, how, or null). See `docs/plans/mission-storyboard.md`.

## Review

Every new or changed mission passes the gate in `docs/reviews/storyboard-rubric.md`: `node scripts/mission-review.mjs <missionId>`, then two cold readers and a judge. A card can't set a limit on time. The limits are the same for every mission (`tools/review/limits.json`), and older cards that still hold `minSeconds`, `maxSeconds` or `maxDeadAirSeconds` are read as if they did not.
