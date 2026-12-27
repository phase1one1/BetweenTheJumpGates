# Mission design cards

Every story mission has a design card at `docs/missions/ch<chapter>/<missionId>.md`. The chapter folders' own `README.md` files hold each chapter's arc, intensity curve and open questions. This page is the reference for card writers.

Independent arcs without a chapter use `docs/missions/arcs/<missionId>.md`. Include them by mission ID when running the storyboard.

## What reads a card

A card is for people: what the mission is meant to be. No test demands one. Two blocks are read by tools: `repeats` in the `json experience` block by the mission review, and the `json threads` block by the storyboard. Limits are never on a card.

## Sections

Canon event, year and place, contact, directors, kind and version; Player fantasy; Beat sheet (node, player does, sees and hears, feeling, threat and owner, can fail by, duration); Forks (node, option, mark ◇ or ◆, why, sets); Rewards; Experience (the `json experience` block); Intent vs current build; Threads (the `json threads` block).

## The experience block

Info string `json experience`. One field is read: `repeats`, a map `{"<step>": "<why>"}`. It gives the reason why a step asks for the same thing as a step of a mission that can be played right before this one (`docs/reviews/storyboard-rubric.md`).

Older cards also hold a `nodes` map with `playerJob`, `withoutPlayer`, `withPlayer`, `firstContactSeconds`, `threatOwner`, `wardFloor`, `objectiveDownedBy`, `ownerAccepted`, `knownGap` and time limits. Nothing reads them any more. They may stay as a note of what was intended; don't write new ones.

## The threads block

Info string `json threads`: `memorableMoment`, `plants` (flag, meaning, payoff), `payoffs` (flag, from, how) and `secret` (flag, how, or null). See `docs/plans/mission-storyboard.md`.

## Review

Every new or changed mission passes the gate in `docs/reviews/storyboard-rubric.md`: `node scripts/mission-review.mjs <missionId>` and `--packet`, then a fresh reader and an evaluator who did not write the mission. The limits are the same for every mission (`tools/review/limits.json`).
