# DEV-BOOTSTRAP-01: development environment

Status: pre-M0; Ubuntu-24.04 and Docker integration were verified on 2026-11-21. The scaffold is not yet implemented.

1. Use the existing initialized `Ubuntu-24.04` WSL 2 distribution and its Docker Desktop integration. Do not unregister existing distributions.
2. Open a Linux-filesystem checkout with both agent and terminal set to WSL. Preserve the specification and project records. Check for an existing remote before initializing a repository.
3. Verify official compatibility and pin exact Node, pnpm, Babylon.js, Colyseus and PostgreSQL versions. Record evidence and limitations in `docs/adr/toolchain.md`.
4. Implement the Section 5 workspace and Section 35 reproducibility files and commands, safe migrations, isolated test database, validated sample content and real GLB/socket fixture. Freeze W0 contracts before dependent implementation.
5. Verify lockfile installation, database health and persistence, content and assets, two independent clients including the proxied game WebSocket, and clean restart. Record exact results and gaps in `docs/status.md`. Windows Chrome GPU checks and clean-machine onboarding are separate acceptance evidence.

Never auto-reset a campaign, expose the database publicly, or mark placeholders as accepted assets. The specification defines the complete requirements and gates.
