# Draft content schemas

These are candidate JSON Schema 2020-12 documents, not an approved W0 registry. The ID schema corresponds to the separately accepted content-ID syntax; the schema itself is not yet integrated or approved. It does not verify uniqueness, namespace ownership, existence or compatibility. The manifest schema describes only this specific orientation fixture and fixes its local transforms; it is not a general ship or production-asset schema.

`orientation-fixture-manifest.example.json` is an example. Schema validation does not open the GLB, compare its hash, inspect actual nodes, establish rights, enforce finite values after arbitrary parser behavior, validate duplicate JSON keys, perform graphics tests, or prove asset acceptance. Those checks require separate trusted compiler/asset validation. Its SHA-256 must be rechecked after any fixture regeneration.

The root `pnpm test` runs AJV-based schema, syntax parity and hash tests. The separate Python cross-check can be run with Python 3 and `jsonschema` supporting Draft 2020-12: `python3 packages/content-schema/schema_test.py`. These checks do not establish a complete content registry.
