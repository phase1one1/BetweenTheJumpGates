---
name: rewind-sortie-mission
description: Set an earlier numbered Babylon 5 FreeSpace story episode as the next mission in one named PostgreSQL Sortie world. Use when the owner asks to rewind or reopen campaign progress in a specific save and world.
---

# Rewind a Sortie mission

Use the repository root containing `AGENTS.md`. Identify the exact Sortie save key, world name, and episode number or mission ID from the request. Apply only when the owner has authorized that specific rewind. A request for a private replay, a mid-mission checkpoint, or a forward skip needs a different workflow.

Run the helper first in its default read-only mode. On the project’s Windows host, use the pinned Linux Node via WSL:

```powershell
wsl.exe --exec .toolchain/node-v24.14.0-linux-x64/bin/node --env-file=.env tools/admin/rewind-sortie-mission.mjs --save 'captain-v7' --world 'New world' --mission '2.3'
```

Use the requested names and episode in place of the example. On Linux, use the project’s pinned Node directly. The helper reads the local database settings from `.env`; keep its credentials and the save payload out of the conversation.

Check the preview for the requested episode, offer location, prerequisite or active-operation blockers, and later progress that will reopen. Cargo and berth requirements show which pilots can pick up the mission. If the preview already shows the episode as next, report the offer without writing.

For an authorized change with a valid preview, run the same command with `--apply`. The helper rechecks under the save worker’s lock, writes a verified backup under `.toolchain/dev-sessions/`, updates only the selected world, and verifies the committed row. If the host has the lock, the owner must stop their game host first. Follow the repo’s owner-host instructions.

Report the confirmed next mission, where to pick it up, and any remaining acceptance requirement. The rewind keeps pilot accounts and historical runs while reopening the selected and later shared story progression. Keep the backup path available for recovery.
