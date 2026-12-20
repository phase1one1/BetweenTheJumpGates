# v006 engine-socket and outlet measurement — review only

The original v006 GLB retains the two engine sockets at `(-3.2, 0, 14)` and `(3.2, 0, 14)` meters. Its new port and starboard outlet plate boxes extend from local Z=14 m to approximately Z=14.12 m and contain their respective socket points at the forward face. An ideal point traveling along local +Z from either socket exits that plate after approximately 0.12 m. This is a **static geometric measurement**, not an approved effect origin, minimum safe particle offset, clearance volume, clipping proof or engine behavior. An actual effect's geometry, direction, transforms, camera and near clipping remain undefined.

The visual mesh now reaches Z≈14.12 m. The separate draft v005 broad-phase candidate has maximum Z=14.1 m and misses the v006 plates by approximately 0.02 m, even though it included nominal margin for v005. It must not be silently applied to v006; version-bound review, attachment union, padding policy and accepted collision contracts remain outstanding.

`node --test assets/source/human/meridian/v006-outlet-clearance-review.test.mjs` reads the actual GLB positions and boxes, checks both sockets and the positive-Z centerline distances, and demonstrates the old envelope mismatch. It does not cover rotated or moving effects, non-point geometry, all possible intersections, runtime physics, fit or production art.
