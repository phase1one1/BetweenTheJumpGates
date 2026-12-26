# Babylon 5: Between Jumpgates

A fan-made 3D space game that runs in your browser. You captain your own ship in the Babylon 5 universe from 2258: fly missions, trade, fight, explore and change who trusts you. The story follows the five seasons of the series, one chapter each. Play alone or with friends on your home network.

![The launch screen: Babylon 5 and passing ships above a planet, beside the form for creating a pilot](assets/readme/launch-screen.webp)

This is an unofficial, non-commercial fan project. It is not connected to or endorsed by the owners of Babylon 5, whose names and characters belong to them.

## What you need

- A 64-bit Windows 10 or 11 PC, a Linux x64 PC, or a Mac. On Windows, the game server runs in Ubuntu 24.04 through WSL.
- An up-to-date Chrome or Edge.
- [Docker](https://www.docker.com/products/docker-desktop/), but only if you want to save your progress.

Only the person who hosts needs any of this. Friends who join just need a browser.

Set it up once, following the steps for your computer: [Windows](#set-it-up-on-windows), [Linux](#set-it-up-on-linux) or [macOS](#set-it-up-on-macos).

## Set it up on Windows

1. **Install [Git](https://git-scm.com/downloads) and [Node.js 24](https://nodejs.org/en/download).**

2. **Install Ubuntu.** In PowerShell, run this, restart if Windows asks, and choose a username and password when Ubuntu opens:

   ```powershell
   wsl --install -d Ubuntu-24.04
   ```

3. **Get the game.** In PowerShell, go to the folder you keep projects in, then run:

   ```powershell
   git clone https://github.com/phase1one1/BetweenTheJumpGates.git
   cd BetweenTheJumpGates
   ```

4. **Install its parts.** Still in that folder. The first command downloads the exact Node version the server uses, only for this project. The second creates your `.env` settings file and installs the libraries. It can take several minutes.

   ```powershell
   wsl -d Ubuntu-24.04 bash scripts/install-node-linux.sh
   wsl -d Ubuntu-24.04 bash scripts/pnpm-linux.sh setup:dev
   ```

Don't run `pnpm install` or `npm install` from Windows: the libraries must be the Linux ones.

## Set it up on Linux

1. **Install the basics.** You need Git, curl and xz. On Ubuntu or Debian:

   ```bash
   sudo apt install git curl xz-utils
   ```

2. **Get the game and install its parts.** This downloads the exact Node version the game uses, only for this project, then the libraries.

   ```bash
   git clone https://github.com/phase1one1/BetweenTheJumpGates.git
   cd BetweenTheJumpGates
   bash scripts/install-node-linux.sh
   bash scripts/pnpm-linux.sh setup:dev
   ```

3. **Use that Node version.** Run this in the game's folder each time you open a new terminal to play:

   ```bash
   export PATH="$PWD/.toolchain/node-v24.14.0-linux-x64/bin:$PATH"
   ```

## Set it up on macOS

Not verified.

1. **Install Git.** In Terminal, run this and accept the prompt:

   ```bash
   xcode-select --install
   ```

2. **Install Node.js 24.14.0.** Use [this installer](https://nodejs.org/dist/v24.14.0/node-v24.14.0.pkg). The game needs this exact version.

3. **Get the game and install its parts.**

   ```bash
   git clone https://github.com/phase1one1/BetweenTheJumpGates.git
   cd BetweenTheJumpGates
   node scripts/setup.mjs --install
   ```

## Play

Run these in the game's folder, in PowerShell on Windows or a terminal on Linux and macOS.

**A quick solo flight.** Nothing is saved.

```
node scripts/play.mjs --build
```

Wait for the line that starts with `Open http://` and open that address. Choose **Connect to server**, then create your pilot. Press Ctrl+C in the same window to stop the game. You only need `--build` the first time and after updating the game.

**Keep your progress.** Start Docker, then:

```
docker compose up -d db
node scripts/play.mjs --save my-campaign --build
```

Use the same save name next time to carry on.

**Play with friends on your home network.**

```
docker compose up -d db
node scripts/play.mjs --lan --save my-campaign --build
```

Send your friends the full link the game prints after `Open`. They only need a browser. Keep the `Private host controls` link to yourself. The invite changes each time you start the game. If Windows asks about the firewall, allow private networks only. This server isn't built to be open to the internet.

## Update to the newest version

Stop the game, then run this in the game's folder:

```
git pull
```

Start the game once with `--build`, as above. Your saved campaigns carry over. If it then says something is missing, run the install step for your computer again.

## First controls

![In flight: a Meridian courier seen from behind, with two Centauri warships ahead and a jump gate in the distance](assets/readme/flight.webp)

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

## If something goes wrong

- **"The WSL host failed to start" (Windows).** Check that `wsl -l -v` lists Ubuntu-24.04, then run step 4 again.
- **"Port already in use".** Another copy is running. Stop it, or add `--port 2600`.
- **"Windows cannot reach its forwarded loopback port" (Windows).** Close the game, run `wsl --shutdown`, and start again. This stops everything running in WSL, Docker included.
- **"Could not open the PostgreSQL pilot campaign".** Docker isn't running. Start it and run `docker compose up -d db`.
- **"Node mismatch" or "Use Node 24.14.0".** Linux: run step 3 again in this terminal. macOS: install the version from step 2.
- **Anything else.** `node scripts/doctor.mjs` checks your PC and says what's missing.

## Change or test the game

- Tests: `node scripts/test.mjs fast` (about 10 minutes).
- [Development notes](docs/development.md), [design spec](Babylon5_Free_Captain_Design_Spec.md), [recent changes](docs/status.md).
- The code is in `apps/client` (browser), `apps/server` (game host) and `packages/sim` (game rules). Missions are in `content/missions`.

## Credits

Sound effects and their authors are listed in [sound-credits.json](apps/client/sound-credits.json) and in the game's Settings. Interface and some ship sounds are by [Kenney](https://kenney.nl), and the alarm is by Bonzille (all CC0). The music kit uses VSCO 2 Community Edition by Versilian Studios (CC0).

The Cinematic soundtrack was composed for this project as derivative fan music. Settings lets you switch between it and the Original score.

No licence is granted for the rest of this project. You're welcome to look and play; ask before reusing anything.
