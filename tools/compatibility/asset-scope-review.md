# Draft asset-scoped node lookup

`findImportedNode(imported, name)` searches only the supplied Babylon-style import result's `meshes` and `transformNodes`, deduplicates the same object identity if listed twice, and throws for a missing name or multiple distinct matching nodes. It never falls back to a scene-global lookup. The isolated Node tests cover identical names in separate imports, duplicate nodes in one import, repeated object references, missing names and invalid inputs.

Run `node --test tools/compatibility/asset-scope-review.test.mjs`. This is a diagnostic proposal with mocked import results, not wired into existing views or gameplay. It does not verify hierarchy, transforms, asset identity, type, dispose state, untrusted getters, content authorization or the accepted importer contract. The separate G1 static audit records actual repeated names; actual Babylon import and transform integration remains separate evidence.
