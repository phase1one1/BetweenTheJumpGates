# Meridian v005 visual bounds review — not a collision asset

The existing v003 draft proposes an unimplemented broad-phase box centered at `[0, 0.2, -1]` with half-extents `[6, 2.2, 15]` meters. An offline binary-vertex check of the validated v005 GLB finds bounds approximately `[-6, -2.4, -15.5]` to `[6, 2.4, 14]`. The old box has a lower Y face at -2 m and therefore misses v005's retaining rails down to -2.4 m. It must not be reused as a v005 conservative bound.

For review only, the tight axis-aligned box centered `[0, 0, -0.75]`, half-extents `[6, 2.4, 14.75]`, contains the static v005 vertices in asset coordinates within the test's floating-point tolerance. The automated test also checks that a reduced Y half-extent fails containment. This is not authored collision geometry, a runtime broad-phase margin, an oriented/world-space bound, or evidence of swept-motion, mounted equipment, animation, docking, hit zones or physical accuracy. The box contains large empty spaces. A physics/asset contract must define padding, transforms, roles, equipment and versioning before any runtime use. No LOD or production approval is implied.

Run `node --test assets/source/human/meridian/broadphase-v005-review.test.mjs`. The test is specific to the known untransformed v005 fixture and invokes its structural validator; it is not a general glTF bounds reader.
