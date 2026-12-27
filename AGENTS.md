# Project instructions

- **Mobile visual reviews (owner 2026-12-16).** Show labeled pictures inline in the chat first. Then ask the approval question separately. Pictures embedded in the question are invisible on the owner’s phone.

- **Finish delegated work (owner 2026-12-16).** Track every delegated item through validation, review, commit and merge. Report what remains incomplete, who owns the next step and any blocker. For visual changes, present before-and-after evidence. The owner’s visual approval also authorizes commit and merge of the reviewed changes. Do not ask for a second approval. For other changes, ask for merge approval as soon as the batch is ready unless already authorized. Commit reviewed work promptly, continue independent tasks while awaiting decisions and confirm each merge with its revision and any pending checks.

- Delegate implementation to an agent by default. The coordinator reviews the work, gives feedback and verifies it before accepting it. The coordinator makes fixes of a few lines itself, then reviews and tests them as usual.
- Before implementing, read the sections of `Babylon5_Free_Captain_Design_Spec.md` that your brief names, Grep the spec for any other topic you touch, and read the recent `docs/status.md` entries for your area. Never read either file whole: the spec alone is about 1.3 MB, over half of it generated tables. Entries from 2026-11-26 and earlier are in `docs/status-archive.md`; search it only when you need that history.
- **The spec describes the game as it is now (owner 2026-12-20).** It must be complete enough to rebuild the game from it alone.
  - Write rules, numbers and formulas, each once, in the section that owns it. Put no history, dates, plans or reasons for past changes in it; those go in `docs/status.md`.
  - A change to a rule or number updates its section in the same commit.
- The W0 packages are scaffolding (`docs/w0-scaffolding.md`): their draft types are not accepted contracts, and gameplay that depends on a contract waits until that contract is accepted. Shared contracts, lockfiles and migrations are owned by the coordinator.
- Never reset campaign data during routine setup. Record the checks you actually ran, limitations, asset provenance and review evidence.
- `node scripts/doctor.mjs` gives a quick diagnostic of the host machine.
- When the owner asks to set an earlier numbered story episode as the next mission in a named Sortie world, read [the rewind-sortie-mission project skill](skills/rewind-sortie-mission/SKILL.md).

## Mission design principles (owner 2026-11-27; plan: `docs/plans/mission-design-plan.md`)
1. KISS: simplify or remove anything that doesn't improve play.
2. **Extend the engine, don't add one-offs (owner 2026-12-19).** Before building, search `packages/sim` for what already does the job. Use it. If it almost fits, extend it so every mission can use it. Write something new only when neither works.
   - Engine code never checks for a particular mission, contract type or scene. It reads a general field that any mission can set. `packages/sim/engine-one-offs.test.mjs` fails on a new one; its exception list gives a reason for each that remains.
   - Never write a second version of an existing helper. Move the first one somewhere shared.
   - Briefs name the existing features to build on. Reports list each new capability as reused, extended or new, with the reason. The coordinator rejects a "new" without one.
3. Quality over quantity: few story missions. The main branch is the Shadow or Vorlon patron, chosen through forks. A mission has at most 3 forks, each with 2 options (3 at most). Every fork sets ◇ order against ◆ ambition, never good against evil.
   - **Mark pull by canon camp, not by obedience (owner 2026-11-28).** Pull feeds a patron.
     - Serving the Shadows' camp is ◆, even when it is lawful or ordered: Psi Corps and Bester (for example, registering a telepath with the Corps for Bester), Morden, Clark's EarthGov and Nightwatch, Refa, Centauri expansion.
     - Serving the Vorlons' camp is ◇, even when it breaks a rule: Kosh, Sinclair, Sheridan, Delenn, the Rangers, the Minbari.
     - When no camp is involved, mark it by order against ambition.
   - Check every new fork against `content/consequences/patron-camps.json`; its content test must pass.
4. Canon embraced: every campaign mission is grounded in a real B5 event. There are five chapters, one per season, and canon names stay.
   - Canon characters may talk to, direct and give orders to the captain, in person or by hail (spec 3.1).
   - The captain never replaces a canon lead or decides a canon outcome. Canon ships are invulnerable.
   - Register every canon character you use in `content/consequences/canon-speakers.json` (year and place). Quote series lines word for word only from `canon-phrases.json`.
   - **Canon voices (owner 2026-12-03).** Write every canon character's lines from `docs/canon/voice-library.md`: their rhythm, humour, vocabulary and how they address people. Generic lines are defects ("I'll find out who." is not Ivanova). Writers and reviewers check each canon line against the library; a brief that asks for canon dialogue names it. A new signature phrase goes into both the library and `canon-phrases.json`, with its source.
   - Some tests still enforce the old canon limits until the engine work in plan section 8 lands.
5. Social areas: people in bars and venues offer story missions, never a list. Patron brokers approach the captain once pull is high enough. The one exception is generated contracts: the faction that owns a port posts them on its Contracts terminal, chosen from the system's live state (plan section 4b).
6. Arrival triggers: landing where the mission says opens the next scene.
7. Clear rewards: the result screen shows credits, gear, licences, permits, reputation and pull.
8. Briefing art is the last phase.

## Working notes
These rules come from problems that cost time or caused defects in past sessions.

### The owner's host and saves
- The owner's host runs on port 2644, and only the owner starts it (`node scripts/play.mjs --lan --port 2644 --save <name> --build`). Never start, stop, restart or edit it or its save; the one exception is a rewind the owner asked for, through the rewind-sortie-mission skill, after the owner has stopped the host. Never delete a save file you did not create.
- **Keep saves working (owner 2026-11-28).** A friend is playtesting, and every reset costs them their progress.
  - Every change must load existing version 7 saves (`saveFormatVersion` in `apps/server/sortie-save.mjs`), including runs in progress and their stored mission definitions.
  - Prefer additive fields with defaults. When an old field must go, convert it on load.
  - Bump the format version and refuse old saves only with the owner's explicit approval.
- **Migrations and the save corpus (review ENG-3).**
  - Load-time repairs are ordered, idempotent migrations in `apps/server/save-migrations.mjs`. They run when a save opens, over every seat, every world and the mission graph, and are recorded in `appliedMigrations`.
  - When you change saved state, add a migration (the file header explains how) and a new corpus file (`node tools/reports/write-save-corpus.mjs --label <name>`). Never delete old corpus files: they stand for saves already in the wild.
  - For such changes, run `node scripts/test.mjs x apps/server/save-corpus.test.mjs apps/server/save-migrations.test.mjs` under the merge timing rule in Tests. It migrates every save in `packages/sim/fixtures/saves/`, runs 300 ticks, checks invariants and checks that a second migration pass changes nothing.
  - For a risky change, also load a disposable named save made on main.
- **Backups.** A named save keeps its newest 6 checkpoints (at host start, then every 10 minutes): PostgreSQL table `b5_lan_sortie_backup (campaign, taken_at, payload)`, or SQLite table `sortie_backup (id, taken_at, payload)` in `.toolchain/dev-sessions/sortie-<name>.sqlite`. To restore, stop the host and copy the row's `payload` over `b5_lan_sortie.payload` (`campaign='<name>'`) or `sortie.payload` (`id=1`).
- **Write-behind saves (review SRV-5;** `apps/server/sortie-write-queue.mjs`, `sortie-postgres.mjs`**).** Timer and progress checkpoints don't wait for the write: latest payload wins, at most one progress write a second, generation numbers keep order. A crash loses at most a second or two of progress. Retrofit, exchange settlement, replay, join, leave and seat changes are acknowledged only after they are written. Closing the host drains the queue.

### Hosts and networking (Windows and WSL)
- For checks, use disposable hosts: `node scripts/play.mjs --lan --port <port> --temporary --build`.
  - Use only your assigned port range (for example 3700-3799). Each host also uses port+9 for its backend.
  - Before you report, stop every host you started, including the WSL backend (`pgrep -f "play.mjs --backend"` inside WSL), and every browser and background process. A host left over from a finished agent once blocked a later check.
- The server runs under Linux Node in WSL, and `play.mjs` forwards to it. Windows Node cannot load the packages installed for Linux (`@babylonjs/core`, `pg`, `@colyseus/core`, `jsonc-parser`, `ajv`), so run server code and builds through `play.mjs` or WSL Node.
- A `--lan` host listens only on the LAN address (currently <your-PC-LAN-IP>), not on 127.0.0.1.
- "Windows cannot reach its forwarded loopback port" from `play.mjs` means WSL localhost forwarding broke (confirm: Windows `curl` to 127.0.0.1 can't reach a trivial WSL server). Meanwhile, a host bound to the WSL address (`ip -4 addr`) is reachable. The fix, `wsl --shutdown`, kills every WSL process, so run it only when no agent uses a WSL host. It also stops the named-save PostgreSQL container (`compose.yaml` service `db`, port 54329): afterwards run `docker compose up -d db` in WSL from the repo and wait until healthy, or named saves fail with "Could not open the PostgreSQL pilot campaign".

### Tests
- **Runner:** `node scripts/test.mjs fast` (also `pnpm test`) runs the sim, client, server and validation unit tests under WSL Linux Node, 2 workers, non-zero exit on failure, about 25 minutes when everything runs. It prints a line per finished file with the time left (pipe it through `tail`). `slow` runs `SLOW_FILES` (gate sims, balance, aim, flown missions); `x <files...>` runs named files, and a name that doesn't exist stops the run; `--windows` uses the current Node (package load failures return). `pnpm test:w0` is the old W0 list.
  - A run reads the source once at the start (`scripts/test-snapshot.mjs`), so edits made meanwhile don't reach it; `--no-snapshot` loads files as usual. `--times` lists the slowest files.
  - **A run resumes (owner 2026-12-26).** `fast` and `slow` skip files that passed before when nothing they used has changed (`scripts/test-deps.mjs`), so a stopped run goes on where it was, and after a fix only what uses the changed code runs again. `--fresh` runs all; `x` runs what it is given unless `--resume` is there. Don't wait for a run, and don't hesitate to stop one.
  - A file stops at `--timeout` seconds (default 1200), or when Linux runs short of memory. Failed files keep their full output in `.tmp/test-run/logs/`, and the last lines give the command that reruns only those.
  - Keep a `fast` file under about two minutes: split long flights into a `SLOW_FILES` file, with shared setup in a `*-support.mjs` helper.
  - `createBot` (`combat-bot.mjs`) aims at the lead point as a player does. Hand it real ships; don't lead for it.
- **Who runs what (owner 2026-12-16).**
  - Implementation agents run only focused tests (`node scripts/test.mjs x <files>`) covering their changes and one relevant sweep. A brief may add one extra sweep for a risky change.
  - The coordinator defines acceptance criteria and assigns one validation agent to run `fast` once per batch and any requested benchmarks. Give it the checkout, revision, commands, worker allocation and reporting requirements. Check for an existing run before starting one. The coordinator may run checks directly if delegation is unavailable.
  - The validation agent runs commands in the foreground, edits no source and reports the revision, measured counts, duration, failures, skipped checks and evidence paths. Flag regressions against a verified baseline and label uncertain causes. Keep raw logs out of chat.
  - Delegate routine failure investigation, fixes and focused retests. Escalate ambiguous failures, architectural tradeoffs and gameplay decisions to the coordinator, who reviews evidence and owns final acceptance.
  - When the owner asks to merge, start or continue automated tests asynchronously and confirm the merge without waiting for them. Report pending checks and known failures, monitor the results, and verify and merge follow-up fixes where needed.
  - For merges the owner has not requested, wait for `fast` to pass. Required reviews and approvals still apply.
- **Full mission playthroughs need the owner's approval (owner 2026-11-29).** `mission-autoplay` (every mission can be played to its end) and `mission-combat-autoplay` (its fights flown: the mission goes on, wards are whole when the escort arrives; no win rates) are long. `node scripts/test.mjs missions` refuses to run without `--owner-approved`. Ask the owner first. To validate new or changed missions, play only those through both autoplay files with `node scripts/test.mjs missions --missions <id,id>` (minutes per mission; a focused test, no approval needed; owner 2026-12-11).
- **Mission review gate (`docs/reviews/storyboard-rubric.md`).** Before merging a new or changed mission, run `node scripts/mission-review.mjs <id>` and `--packet`.
  - A block stops the merge; notes are leads, not faults. Then a fresh reader works from the film with `docs/reviews/cold-reader-prompt.md`, and an evaluator who did not write the mission checks what the reader says against the flight and the code. Nobody judges their own work.
  - `node scripts/test.mjs storyboard --missions <id,id>` says whether each path can be finished and which lines are never heard; it exits non-zero on any FAIL.
  - Difficulty is never judged from the pilots (`docs/reviews/harness-calibration-20261226.md`): only the owner's word counts. Limits are in `tools/review/limits.json`, never on cards; only the owner adds a waiver.
  - `mission-pair.mjs` compares two versions blind, `mission-tune.mjs` tries one number at a time and writes a proposal, `mission-hard.mjs` shows margins, `mission-exam.mjs` checks the rules themselves after a change to them.
- **Sweeps** in `packages/sim`: `port-action-sweep` (every port, every client service), `spawn-invariants` (every spawn path through `validateShip`), `mission-autoplay` (every mission to success, idle-pilot fairness). Add each new service, objective type or spawn path to its sweep; mark a known gap `todo` with a one-line reason, never delete the check.
- **Test against real content.** Hand-built fixtures hid the Outfitter, boarding and escort bugs. A new feature needs a test using real content (`content/`, real ports and missions) through the real entry points.
- **Known non-code failures:** `apps/server/cadence` needs a client build first; the `g1-*` validation tests hash raw bytes and fail in CRLF worktrees. Anything else is real (open items: `docs/reviews/code-review-20261201.md`).
- Babylon scene code can't run in Node tests; check visuals in a browser.
- **Debug with fast tests, not flythroughs (owner 2026-12-05).** Node sim, server and client tests run as fast as the CPU; a real-host browser flythrough runs in real time and takes minutes. Find and fix bugs with focused tests. Then run at most one or two real-build flythroughs as confirmation, and stop and report instead of looping. Then merge so the owner can playtest: they check feel in five minutes. (A hyperspace agent once spent an hour on 15 flythroughs, mostly fixing its own harness.)
- **After a batch's fixes (owner 2026-12-05):** once the failures from a `fast` run are fixed, passing targeted tests on the fixed files are enough; don't rerun `fast` for that batch.
- Report test counts as measured, never from memory. Keep output quiet (`--test-reporter=dot` or a filter), never full logs.

### Content rules that break tests
- **After every edit under `content/`, wording included, run `tools/reports/check-content.mjs`** (Linux Node, a second or two). It makes the checks the server makes at its start. A spoken line (`voices`) may have at most 300 characters; one of 321 kept `main` from starting on 2026-12-26.
- After any change to `content/missions/*.mjs` or to generated contract types, run `node tools/reports/write-quest-guide.mjs`, or `apps/client/quest-guide.test.mjs` fails.
- After a change to missions or to data in the spec's appendices (hulls, weapons, outfits, systems, ports, goods, factions, crews), run `node tools/reports/write-spec.mjs`. It rewrites Appendix A and B in the spec.
- Bump `version` on every mission definition you change, then run `node tools/reports/write-mission-version-hashes.mjs` (`consequences-content.test.mjs` fails when content changed but the version didn't). A change to `content/missions/coop-policy.mjs` alone needs a `policyVersion` bump. Pins in other tests still need updating by hand.
- `validateAllContent()` (`packages/sim/content-validation.mjs`) shape-checks the runtime JSON under `content/` and `packages/sim/*.json`. Add a check to `contentChecks` for every new content file. The host only logs problems at boot, unless `B5_STRICT_CONTENT=1` is set.
- Every mission needs a `brief` (`BRIEF_REQUIRED` in `packages/sim/mission-brief.mjs`) with no spoilers: never name an enemy or a ship that first appears after the start node. Test fixtures use `testBrief`.

### Code health (code review 2026-12-01)
The review found these patterns again and again. Avoid them in new code, and flag them when you review a diff.
- **One failure stays local.** Guard each tick step, system, mission run and save write on its own: catch, log with `diagLog`, go on (`continue`, never `return`, in loops). Examples: the tick in `apps/server/main.mjs`, the world loop in `packages/sim/regional.mjs`, the payout retry in `mission-system.mjs`. One bad legacy run once froze every mission in its region.
- **Only finite numbers reach a save.** JSON turns NaN and Infinity into a permanent `null`.
- **Everything that grows has a limit.** Every persistent list, map or cache gets an expiry, a cap or compaction. Range-check every id and count the client sends.
- **Leaving is a normal path.** A pilot who leaves, disconnects or fails to save must not strand a run, a pickup or a ship. A feature with members tests leaving and rejoining.
- **Players and NPCs share one rule.** When NPCs do something players do (firing, point defense, docking), call the player's function with the NPC's own numbers. Don't write a second version: NPC point defense drifted from the player's that way.
- **The sim is deterministic.** Sim gameplay uses `simRandom(world)` and `simNow`, never `Math.random()` or `Date.now()`. Tests seed the world instead of stubbing.
- **Module boundaries.** `packages/sim` never imports from `apps/` (`import-boundaries.test.mjs`); no new import cycles (`import-cycles.test.mjs`). Give a new system its own module. Once a file passes about 800 lines, split it along its export clusters, with no behaviour change, before adding more (`main.js` and `scene.js` are next).
- **Snapshot budget.** A full per-seat snapshot stays under 64 KB (`apps/server/offer-wire.test.mjs`). Send rows only to the seats that read them.
- **Client rebuilds dispose what they create:** Babylon materials, meshes, observers and listeners. A message handler that runs late checks that its session is still current.
- **Tests check behaviour, not tuning.** Assert relations (A outlasts B, the ward reaches the gate), not exact tuning numbers.
- **Review each feature batch (owner 2026-12-02).** After a batch is merged and `fast` passes, the coordinator reviews the batch's combined diff (for example `/code-review medium`) against this section, not the whole repo. It fixes small findings, sends larger ones back to an agent, and lists anything deferred in the status entry before the next batch.

### Play-like mission checks (owner 2026-11-28)
Start with `docs/reviews/mission-evaluation.md`. It maps each check to its commands and evidence: story and reward, solo and co-op flights, desktop and saves. Win rates alone missed wards that sat still for a minute and then won, so mission tests play the way a player does.
- Flown runs start docked at the real port and steer only by the objective marker, the same navigation target the client shows. Never teleport the pilot next to the action for experience checks.
- `packages/sim/mission-experience.mjs` measures those runs. Stalled wards and objectives with no navigation target fail; dead air (no progress, threat or hail) and time to first contact are warnings.
- The owner's host will write a local playtest log built on the same tracker (planned). The coordinator reads it to find problems from real play, without touching the host or the save.
- **Flythrough for movement changes.** A change to mission flow or NPC movement (wards, attackers, convoys, autopilot, gates) needs one flythrough as evidence: a contact sheet of the bot flying from undock to the objective in a real build. The coordinator reviews it before merging. A still frame cannot show a ship that does not move.

### Browser checks
- Drive headless Microsoft Edge over CDP with `tools/validation/lib/` (ESM, Windows Node). No Playwright, no downloads.
  - Copy `tools/validation/dry-fire-edge.mjs` or `ammo-default-edge.mjs` as a template. `lib/selftest.mjs` shows every piece, and each lib file documents its API at the top.
  - `edge.mjs`: `launchEdge({name, outDir, width, height, hooks})` gives a page with `goto`, `js`, `waitFor`, `waitForSelector`, `click`, `clickText`, `type`, keys and `shot`. `createChecks()` and `finish()` record PASS or FAIL, write redacted JSON and close the page.
  - `host.mjs`: `startPlayHost({port})` runs a real temporary host. For staged scenarios use `buildClient` plus `startStagingHost` (template: `lib/selftest-host.mjs`). Join with `joinAsPilot(page, url, callsign)`.
  - `bot.mjs`: `BOT_HOOK`, `flyTo` and `botInput` on the client; `startServerBot` on staging hosts.
- In `finally`, close the page and `stop()` the host, including when the host fails to start.
- **A new Edge or Chrome profile costs a failed Windows sign-in, and 10 in 10 minutes lock the owner's account.** `launchEdge` prevents it. Any other launch gets its folder from `newEdgeProfile` or `seedEdgeProfile` (`lib/edge-profile.mjs`), or reuses one profile.
- Launch Edge with an absolute `--user-data-dir` (a relative one fails silently) and `--mute-audio` (otherwise sound plays through the owner's speakers).
- Check the desktop only, at 1280×720 (owner 2026-11-29). Headless Edge renders with software GL, so frame rates are only relative, and it may report reduced motion.
- Never write host URLs, host keys or invite codes into committed files. Pass `secrets` to `createChecks`, and redact results and logs.
- Screenshots: 2 to 4 key frames per effect or screen, and at most one contact sheet per review. Look at your own screenshots before you report.
- **Filmstrips for playtests and flythroughs (owner 2026-12-05).** Start `lib/filmstrip.mjs` (`startFilmstrip(page,{outDir})`) in every flythrough and call `moment(label)` at each critical step (objective change, contact, boarding, dialogs, exits). A failed check records its own moment. Each moment is one strip of 1 fps frames around it, so motion and timing bugs show (a reticle that doesn't move, a ship that sits still, a dialog swallowing a key). Reports list the strip paths; the coordinator looks at them before merging.

### Shell and file editing
- Edit files with Edit and Write in Claude, or apply_patch in Codex. Read and search with Read, Grep and Glob in Claude, or rg in Codex.
- Put any script longer than one simple line in a file in your own worktree's `.tmp/` (or `tools/` if worth keeping) and run `node <file>`. Never use the shared session scratchpad (parallel agents overwrote each other's scripts there), and never pass multi-line or regex-heavy code through `node -e`. On the first quoting or escaping failure, move the command into a file instead of retrying variations.
- Never put Markdown backticks inside a double-quoted shell string: Bash runs the words as commands and drops the text. Write prose with Edit or Write, or with a quoted heredoc (`<<'EOF'`).
- Write commit messages to a file and use `git commit -F <file>`.
- For WSL commands that contain `$`, awk or quotes, write a script file and run `MSYS_NO_PATHCONV=1 wsl.exe -e sh /mnt/c/...script.sh`.
- Many files are CRLF. Keep each file's line endings, and keep the BOM in `docs/status.md`.

### Git and parallel work
- Never run `git stash`, `git checkout -- .`, `git reset` or anything similar on a shared working tree: a stash once reverted every agent's files. If git reports changes on files that look clean, run `git update-index --really-refresh`.
- **Committing.** Agents don't stage or commit. A coordinator commits only its own paths with `git commit -F <msg> -- <paths>`, never `git add -A` or a plain `git commit` after `git add` (both have swept others' unfinished work into a commit).
- **Other people's files.** Claude and Codex coordinators can share the main checkout. Check `git status` first, and never edit, stage or revert files that another coordinator, an agent or the owner has uncommitted. Each coordinator should work on its own branch or worktree and follow the merge timing rule in Tests.
- **Parallel agents.** Briefs to parallel agents name the files the other agents are editing. When two agents need the same file, have each keep its edit small and report the exact lines, or run them one after the other.
- **Never commit** `.tmp/`, review evidence (screenshots, frame sequences, captures, raw results; keep it in `.tmp/` or the gitignored `docs/reviews/evidence/`), raw generated source images or other large scratch output. Images under `docs/` are gitignored; commit only text reviews.
- History was rewritten on 2026-12-02: map a hash quoted in older docs with `C:\Users\<you>\Documents\B5-backups\20261202-pre-rewrite\commit-map.txt`.
- Never leave untracked files under `apps/client/public/`: `play.mjs --build` rejects them and the owner's host fails to start. Build client stages only into `.tmp/`, never `apps/client/.<name>-stage` or `.play-build-*`.

### Worktrees and merging (owner 2026-11-26)
- **Setup.**
  - The coordinator creates a worktree and branch for each building agent and puts its absolute path and owned files in the brief. Codex subagents share the parent checkout unless told to use the worktree. Agents never create nested worktrees.
  - Run `node scripts/worktree-setup.mjs <path>` first. It links `node_modules` and the pinned Linux Node from the main checkout. Never run `pnpm install` in a worktree.
  - In a worktree, `node --test` runs with Windows Node, and builds land in the worktree's own `apps/client/dist`.
  - Don't regenerate the quest guide in a worktree. Report the content change, and the coordinator regenerates it after merging.
- **Merging.** The coordinator reviews each agent's actual diff and evidence for scope, correctness, regressions and save compatibility, and resolves the findings; relevant agent checks count as verification. It commits the reviewed paths on the worker branch, then merges (or applies with `git apply --3way` / `git am -3`), and rechecks changes that interact.
- **Removing.** Run `node scripts/worktree-setup.mjs --unlink <path>`, then `git worktree remove`. **Never delete a worktree folder with PowerShell `Remove-Item -Recurse` or Explorer:** both follow junctions, and once emptied the main checkout's Linux Node and Babylon packages. Delete leftovers from WSL with `rm -rf`, which doesn't follow links.
- **Clean up on merge (owner 2026-12-12).** When a branch is merged, the coordinator removes its worktree and deletes the branch in the same step. A parked branch is listed in the status entry with the decision it is waiting on. Before starting a new batch, each coordinator removes its own worktrees whose branch is already merged into main, and never another coordinator's.
- **Keep the disk clean (owner 2026-12-12).** On 2026-12-12 over 22 GB of old worktrees, scratch and builds had built up, on top of 127 merged worktrees. To prevent that:
  - A parked branch keeps its commits without a worktree: after a week idle, back up any uncommitted changes and remove the worktree, keeping the branch.
  - Put scratch, builds and evidence in one folder per task under `.tmp/<task>/`. When the work is merged or dropped, its owner deletes that folder, keeping only evidence a parked branch still needs.
  - `.toolchain/` is only for the toolchain, the PostgreSQL client and dev saves. Never put builds, evidence or browser profiles there.
  - Drive browsers with `launchEdge`, which deletes its profile on close. Give any other Edge run a `--user-data-dir` under the OS temp folder, never in the repo (old profiles were up to 470 MB each).
  - A disposable host on port N builds into `apps/client/dist/hosts/<N>/`. Delete that folder after stopping the host; never touch `2644`.

### Agents and efficiency (owner 2026-11-26 to 2026-11-28)

- **Maintain forward progress (owner 2026-12-12).** Continue authorized work independently and in parallel wherever practical while unrelated tests, reviews or approvals are pending. Track each open item through verification, review, fixes and merge. When an item needs the owner's attention, promptly explain what decision is needed and why, link directly to any review material and say what is continuing independently. Never treat silence as approval.
- **Briefs carry the context:** the files, spec sections and facts the agent needs, the files other agents are editing, and a tool-call budget (about 40 for a small fix, 80 to 120 for a feature). At the budget the agent stops and reports what is done and left; it doesn't push on or stop early to check in. Group related small fixes into one agent, since each agent pays the startup reading again.
- **Scope is fixed.** Build only what the brief and plan ask; report extra ideas instead of building them.
- **No idle waits.** Run tests and builds in the foreground with a long timeout; split long suites by file group. Never end a turn to wait on background work: a stopped agent can't always be resumed.
- **No background wait loops (owner 2026-12-12).** Never start one (`until …; do sleep`, "wait for X to finish"): run the job in the foreground with a timeout. Before reporting, list your background tasks and stop every one. When an agent finishes, the coordinator checks the task panel for leftovers before accepting the report. (Three such loops from finished agents once sat for 10 hours.)
- **Checkpoints** only for budgets over about 60 calls: one line (done / left / blockers) about every 30 calls, and at once for a blocker or decision. The coordinator replies only if off track, and tracks progress from checkpoints and the worktree's `git status`, not transcripts.
- **One retry, then report** the blocker and what you tried.
- **Test workers.** All agents share four workers on this PC. The coordinator allocates them and schedules only one heavy job at a time while the owner plays.
- **Reports.** Be as concise as possible: at most about 25 lines covering what changed, files, test counts, screenshots looked at, unverified items and decisions needed (including any test marked `todo` while it waits on the owner). Detail goes in the status entry text or a review document.
- **Waiting on agents.** Codex: completion notifications and bounded waits. Claude: the 15-minute supervisor cron exists only while agents run. Nudge only on evidence of a stall.
- **Fresh sessions.** After a batch of owner requests is merged and recorded in `docs/status.md`, the coordinator suggests a new session.
- **Diagnostics (owner 2026-11-29).** Run `node tools/reports/diag-summary.mjs --since last` at session start and whenever the owner reports a problem; it reads the host's `logs/diag` (errors, gaps, growth, churn) without touching the host. A new screen that rebuilds its DOM gets a row in `apps/client/redraw-churn.test.mjs` and calls `noteRedraw(name)` from `redraw-watch.js`, so `diag-watchdog.js` records its churn and growth.

### Delegation and model choice (owner 2026-12-16)
- The coordinator delegates, chooses each agent's model and reviews the result. It never delegates judgement: what to do, and whether to accept the result, stay with it.
- **Choose the cheapest available model that can reliably do the work.** Assign by complexity, uncertainty and regression risk. Use the column for the active tool and models available in that session.

| Role | Codex | Claude Code | Responsibilities |
| --- | --- | --- | --- |
| QA technician | Luna (high) | Haiku | Run specified tests and benchmarks, collect evidence, summarize results and handle straightforward lookups. |
| Software engineer | Terra (high) | Sonnet | Default for implementation from clear requirements, routine debugging, refactoring, writing tests and fixing regressions. |
| Senior engineer | Sol (medium) | Opus | Handle complex implementation, cross-system debugging, optimization, high-risk changes and technical reviews. Report findings to the coordinator. |
| Coordinator | Astra | Opus | Set product priorities and acceptance criteria, decide architecture, gameplay and narrative questions, and own final review and acceptance. |

- **Escalation.** Start directly at the appropriate tier. A long test run or large file count alone does not justify escalation.
  - QA reports failures to the coordinator. Assign the software engineer when diagnosis or code changes are needed.
  - Assign the senior engineer when the cause spans systems, a focused fix fails after the allowed retry, or a change risks save compatibility, determinism or performance.
  - Bring conflicting evidence, unresolved technical risks and decisions affecting scope, player experience or shared contracts to the coordinator immediately. The coordinator retains final acceptance even when both roles use Opus.
  - Include the evidence, what was tried and the specific question to resolve. Once resolved, return routine implementation to the software engineer and validation to QA. Reuse completed checks.
- When one or two searches answer a question, do them yourself instead of starting an agent.
- **Research briefs ask for evidence, not conclusions.** A read-only agent:
  - answers exactly the questions asked;
  - backs every claim with file:line and a short quote or command output;
  - labels anything inferred as inferred;
  - writes "not found" instead of guessing;
  - edits nothing, and recommends only when asked.
- **The coordinator interprets.** Before acting on a claim, check the lines it cites. If evidence is incomplete, request the missing evidence. Apply the escalation criteria above if uncertainty remains.

### Documentation, review and art
- **Status entries.** Each accepted change gets a dated entry in `docs/status.md`: what was checked, the actual results and what is unverified. Agents don't edit `docs/status.md`. They put the entry text (Markdown, no commit hash) at the end of their report, and the coordinator adds it at the top when committing.
- When the owner makes a design decision, change the spec to say how the game works once the change is built, and record the decision itself in the status entry.
- **Visual work** (models, stations, UI):
  - Send the owner before-and-after pictures and wait for sign-off before committing.
  - **Ship model references (owner 2026-12-04).** Review every ship design against the Starship Modeler Babylon 5 gallery: https://www.starshipmodeler.com/b5/bab5ship.htm (index of built kits, many angles per ship), for example the Starfury page https://www.starshipmodeler.com/b5/starfury.htm. Model and reviewer agents fetch the pages for the hull and compare silhouette, proportions, colours and markings in side-by-sides (`tools/validation/ship-model-render.mjs --refs`). Reference images stay private: keep downloads in `.tmp/`, never commit them.
  - A UI agent's report includes screenshots of the finished screens. The coordinator opens and checks each one before merging: overlaps, raw ids, clipped text, leftover controls and wording (owner 2026-11-28).
- **Art prompts** follow `docs/reviews/mission-art-bible-20261127.md`, including its species rules: Centauri women are shaved bald, optionally with one ponytail, and never crested; only Centauri men have the crest. Images to redo go in that file's regeneration backlog, which is done in one batch in P7.
- **Generated art** comes from OpenAI ImageGen, through Codex. Record it in `.toolchain/muzzle-compat/assets/source/outfitter-art-provenance.json` and in the status entry. Claude sessions have no image generator, so they write a brief instead.
