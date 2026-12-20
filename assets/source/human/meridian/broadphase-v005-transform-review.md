# Transformed broad-phase candidate: numerical review

The independent test transforms all eight corners of the draft local box and compares their extrema with the `abs(A) × halfExtents` calculation for translated identity, 90° and 45° yaw, and one reflected nonuniform scale. The 90° case also demonstrates that retaining the original half-extents after rotating the center misses box corners; its corrected half-extents are `[14.85, 2.5, 6.1]` m. This checks mathematics for selected static affine examples, not an actual physics or Babylon implementation.

Assertions permit `1e-12` for double arithmetic; they do not establish outward rounding under real simulation precision, large coordinates, non-finite inputs, asset scale policies, motion between ticks, attached equipment, or actual collision geometry. The candidate is not an accepted runtime proxy. Run `node --test assets/source/human/meridian/broadphase-v005-transform-review.test.mjs`.
