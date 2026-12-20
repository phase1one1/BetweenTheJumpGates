# Balance kit (2026-11-28)

Measures only; it changes no game content or rule. Player model: `packages/sim/pilot-model.mjs` (skills novice, average, skilled; average is the headline).

| Task | Command |
|---|---|
| Duels, three skills, n=20 per row | `node tools/balance/run.mjs --matrix duels [--quick] [--variants] [--groups] --jobs 4` |
| Weapon bench (time to kill by range band, 30 s sustained DPS) | `node tools/balance/run.mjs --matrix bench --jobs 4` |
| Contracts and story missions (real `playFlown` with the model) | `--matrix contracts` or `--matrix missions` |
| Ratings and the price that fits each ship | `node tools/balance/ratings.mjs --file .tmp/balance/duels-average.jsonl --skill average` |
| Sensitivity sweep (in-memory override, no file edited) | `node tools/balance/sweep.mjs --param weapons.seeker.damage --values 53,45,40,35 --matrix duels --filter "aurora-standard vs starfury" --target 15,25` |
| Fit the player model to the owner's play log | `node tools/balance/calibrate.mjs --log logs/playtest/<save>.jsonl --out .tmp/calibration.json` (prints a report; writes only to `--out` or, with `--write-shipped`, the `measured` block of the shipped `pilot-calibration.json`; tier `parameters` only with `--assign <tier>` and a fitted result; skips `temporary.jsonl`). Default `--path fight`: the model flies `fight()` as missions fly it, and one vector (errorDeg, holdDeg, holdSeconds, fireDeg) is searched jointly over the aim classes (coarse grid, then pattern search, common random numbers, `--budget 18` evaluations; `--base skilled` gives the other traits); then sensitivity, health left, lock completion, reactor share and the shipped tiers' rates. Defaults `--runs 2 --window 12 --max-scenarios 4`; about 17 minutes on the 1,510-fight log. `--check-tiers` prints the shipped tiers' hit rates per class alone (about 2 minutes). `--path step` is the older per-class errorDeg fit on `step()`. `--out` files are local evidence (they hold full ship fit ids under `detail`), not for commit. Weapon classes: `lib/weapon-class.mjs`. Enemies: the log's `enemies` field, else the reference fighters salt-jackal, starfury, sentri (`--enemies a,b` overrides) |
| Play-log combat summary | `node tools/reports/playtest-summary.mjs` |

Keep `--jobs` at 4 or fewer while the owner plays; run one matrix or sweep at a time.

## What the harness still cannot measure
- Real human variance: the model is one scripted style per skill; calibration only matches hit rate and lock success, not tactics or positioning habits.
- Enemy point defence against missiles per hull: only seen as `missiles.lost` in duels (shot down or self-destroyed are not separated).
- Lock time against a deliberately jinking target: locks are measured against the NPC AI's own movement, not a scripted weave.
- Multiplayer wings flown by humans, boarding, cargo, mining, and anything that needs a client (UI, camera, aim feel).
- Sweeps cover weapon-table and NPC fleet values; hull stats, prices and reactor allocation are not overridable yet.
- Contract difficulty is a pre-crew-tier baseline; it will move when crew tiers land.
- Win probability against fleets of 3+ and capital ships in the arena, and shield recovery tactics beyond a fixed back-off.
