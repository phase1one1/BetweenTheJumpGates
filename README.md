# Babylon 5: Between Jumpgates

A fan-made 3D space game that runs in your browser. You captain your own ship in the Babylon 5 universe from 2258: fly missions, trade, fight, explore and change who trusts you. Play alone or with friends on your home network.

This is an unofficial, non-commercial fan project. It is not connected to or endorsed by the owners of Babylon 5, whose names and characters belong to them.

## What you need

- A 64-bit Windows 10 or 11 PC. The game server runs in Ubuntu 24.04 through WSL. A Linux x64 PC works too.
- [Git](https://git-scm.com/downloads) and [Node.js 24](https://nodejs.org/en/download).
- An up-to-date Chrome or Edge.
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), but only if you want to save your progress.

## Set it up (Windows)

Do this once.

1. **Install Ubuntu.** In PowerShell, run this, restart if Windows asks, and choose a username and password when Ubuntu opens:

   ```powershell
   wsl --install -d Ubuntu-24.04
   ```

2. **Get the game.** In PowerShell, go to the folder you keep projects in, then run:

   ```powershell
   git clone https://github.com/phase1one1/BetweenTheJumpGates.git
   cd BetweenTheJumpGates
   ```

3. **Install its parts.** Still in that folder. The first command downloads the exact Node version the server uses, only for this project. The second creates your `.env` settings file and installs the libraries. It can take several minutes.

   ```powershell
   wsl -d Ubuntu-24.04 bash scripts/install-node-linux.sh
   wsl -d Ubuntu-24.04 bash scripts/pnpm-linux.sh setup:dev
   ```

Don't run `pnpm install` or `npm install` from Windows: the libraries must be the Linux ones.

## Play

**A quick solo flight.** Nothing is saved.

```powershell
node scripts/play.mjs --build
```

Wait for the line that starts with `Open http://` and open that address. Press Ctrl+C in PowerShell to stop the game. You only need `--build` the first time and after updating the game.

**Keep your progress.** Start Docker Desktop, then:

```powershell
docker compose up -d db
node scripts/play.mjs --save my-campaign --build
```

Use the same save name next time to carry on.

**Play with friends on your home network.**

```powershell
docker compose up -d db
node scripts/play.mjs --lan --save my-campaign --build
```

Send your friends the full link the game prints after `Open`. They only need a browser. Keep the `Private host controls` link to yourself. The invite changes each time you start the game. If Windows asks about the firewall, allow private networks only. This server isn't built to be open to the internet.

## First controls

| Key | Does |
| --- | --- |
| Mouse | Steer |
| W / B | Speed up / brake |
| G + W | Fly to the selected waypoint |
| X | Dock, or contact what's in range |
| T / Tab | Target the nearest hostile / next ship |
| Left click | Select the ship under the sight and fire |
| M / N / H | Star chart / Journal / Hail |
| Escape | Free the mouse |

More: [player guide](docs/player-guide.md). If the game feels slow, choose 720p in Controls.

## On Linux

Use the same steps in your own shell: `git clone`, `bash scripts/install-node-linux.sh`, `bash scripts/pnpm-linux.sh setup:dev`, then `node scripts/play.mjs --build`.

## If something goes wrong

- **"The WSL host failed to start".** Check that `wsl -l -v` lists Ubuntu-24.04, then run step 3 again.
- **"Port already in use".** Another copy is running. Stop it, or add `--port 2600`.
- **"Windows cannot reach its forwarded loopback port".** Close the game, run `wsl --shutdown`, and start again. This stops everything running in WSL, Docker included.
- **"Could not open the PostgreSQL pilot campaign".** Docker isn't running. Start Docker Desktop and run `docker compose up -d db`.
- **Anything else.** `node scripts/doctor.mjs` checks your PC and says what's missing.

## Change or test the game

- Tests: `node scripts/test.mjs fast` (about 10 minutes).
- [Development notes](docs/development.md), [design spec](Babylon5_Free_Captain_Design_Spec.md), [recent changes](docs/status.md).
- The code is in `apps/client` (browser), `apps/server` (game host) and `packages/sim` (game rules). Missions are in `content/missions`.

## Credits

Sound effects and their authors are listed in [sound-credits.json](apps/client/sound-credits.json) and in the game's Settings. Interface and some ship sounds are by [Kenney](https://kenney.nl), and the alarm is by Bonzille (all CC0). The music kit uses VSCO 2 Community Edition by Versilian Studios (CC0).

Settings also lists a Cinematic soundtrack. Its recordings aren't included here, so the game plays its Original music instead.

No licence is granted for the rest of this project. You're welcome to look and play; ask before reusing anything.
