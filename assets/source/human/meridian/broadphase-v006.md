# v006 visual-envelope review candidate

For discussion only, the separate JSON proposes a local axis-aligned box centered `[0,0,-0.69]` m with half-extents `[6.1,2.5,14.91]` m. Its faces are `[-6.1,-2.5,-15.6]` and `[6.1,2.5,14.22]`: approximately 0.1 m beyond the v006 visual extrema `[-6,-2.4,-15.5]` and `[6,2.4,14.12]`. The 0.1 m is an arbitrary candidate margin, not an approved physics tolerance; float32 positions and the test's `1e-5` m tolerance mean it is not an exact minimum.

The adjacent fixture-specific test checks the exact v006 GLB SHA-256, validates the identity-root box layout, reads all 128 position vertices, and confirms containment with the nominal margin. It rejects the old v005 envelope (whose maximum Z=14.1 m misses the new plates), an undersized or shifted box, malformed dimensions and a truncated GLB. Run `node --test assets/source/human/meridian/broadphase-v006-candidate.test.mjs`.

This is a local static visual envelope, **not** a collider, narrow-phase shape, hit/target proxy, asset manifest, approved broad-phase padding or runtime implementation. Mounted equipment, transformations, world precision, motion, engine effects and other collision geometry are outside the test. Do not promote it without an accepted contract and appropriate independent runtime/physics review.
