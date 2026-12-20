# Meridian v005 broad-phase candidate — review only

The adjacent JSON records a proposed local axis-aligned static box centered at `[0, 0, -0.75]` meters with half-extents `[6.1, 2.5, 14.85]`. It adds a nominal 0.1 m on each face to the measured v005 visual vertex bounds (`[-6, -2.4, -15.5]` through `[6, 2.4, 14]`). The 0.1 m is an arbitrary review margin, not an approved physics tolerance. The earlier v003 draft box misses the lower cargo rails and is not valid for v005.

The independent candidate test reads all 112 position vertices from the structurally validated GLB and checks at least the nominal margin, allowing `1e-5` m for float representation. It exercises smaller, shifted, malformed and truncated inputs. This is a conservative envelope only for this exact static visual mesh in its identity-root local frame; it does not include mounted equipment, effects, deformation, motion sweep or future revisions. A transformed object needs a correctly transformed world-space bound, and a physics contract must define tolerances, padding and update policy.

The candidate now records the exact GLB SHA-256; its test verifies the current binary and detects a modified byte. A hash binds this review to bytes, not to source rights, approved identity, a secure content loader or runtime collider acceptance.

This box includes substantial empty space. It is not a narrow-phase collider, targeting shape, hit region, asset export, gameplay permission or production-approved proxy. The separate six-box physical-shape discussion remains intentionally incomplete. Validate collision behavior, docking and close passes only after the relevant contracts and shapes are approved.

Run `node --test assets/source/human/meridian/broadphase-v005-candidate.test.mjs`.
