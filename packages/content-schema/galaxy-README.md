# Draft galaxy review schemas and mapping

`galaxy-source.v1.schema.json` describes the current Section 32 review fixture's shape; `galaxy-registry.v1.schema.json` describes an illustrative stable-ID mapping. `galaxy-mapping.mjs` copies roster fields and converts numeric aliases to `system.*` IDs. This is not an accepted content compiler, a full system/route manifest, a runtime registry or personal authorization. Gate labels are declarations; they cannot decide travel, live/historical trust, discovery, landing or archive claims.

The mapper checks both schemas and `tools/validation/launch40.mjs` semantics before returning a review registry; invalid input is rejected. JSON Schema alone cannot check cross-record uniqueness, edge membership/connectivity, source identity mappings or policy semantics. R/I are roster classes, not actual verified provenance or asset permission. Future records must provide reviewed source evidence and actual ports, opportunities, epoch policies, duration/security, mechanics and other dependencies per `docs/contracts/galaxy-schema-draft.md`.

Run with the coordinator-selected AJV dependency: `node --test packages/content-schema/galaxy-schema.test.mjs`. These tests do not establish game access enforcement or playable content.
