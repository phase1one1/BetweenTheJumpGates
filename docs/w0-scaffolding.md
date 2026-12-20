# W0 scaffolding: status and why it was not archived (2026-12-02)

Code review item ENG-9 asked to archive `packages/contracts`, `packages/content-schema` and `tools/reference`. Runtime code (`apps/*`, `packages/sim`, `content/`) imports none of them. They were still left in place, because moving them breaks live callers that use project-relative paths:

- `packages/sim/flight.test.mjs` imports `tools/reference/power-v1.mjs` (power reference).
- `tools/validation/{galaxy-registry,fixture-manifest,g1-fixture-review,g1-reference-category-review,g1-schema-category-draft}.mjs` import `packages/content-schema` and `packages/contracts`. `pnpm content:validate` and `pnpm test:galaxy` run them.
- `scripts/db/migration-*-fixture.ps1` import `tools/reference/migration-plan-draft.mjs`.
- `tools/compatibility/tests/rotated-socket.spec.mjs` and `tools/validation/g1-selected-hull-sockets-review.test.mjs` import `tools/reference/transform-v1.mjs`.
- About 70 files under `tools/reference` and `packages/content-schema` read `content/fixtures/g1*`, `packages/test-fixtures/*` and `assets/**` by paths that would need rewriting.
- `pnpm-lock.yaml` lists both packages as workspace importers (`packages/content-schema: {}` and `packages/contracts: {}`); removing the directories needs those lines removed too.

What changed instead:

- `pnpm test` now runs `node scripts/test.mjs fast` (the real sim, client, server and validation unit tests).
- The old W0 contract/review list is kept as `pnpm test:w0`. It still runs the draft contract tests (`packages/contracts`, `packages/content-schema`, `tools/reference`, `assets/source`, `scripts/db`) for anyone touching them; nothing else depends on its result.
- The W0 packages are not accepted contracts (AGENTS.md); do not import them from runtime code.

If the owner wants a real archive later: move the three directories to `archive/w0/` with the same internal layout, rewrite the listed callers, delete the two lockfile importer lines, and delete the `test:w0` script.
