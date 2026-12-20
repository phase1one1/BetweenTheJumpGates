# v006 sampled cockpit comparison

The adjacent isolated geometry test compares actual v005 and v006 identity-root mesh boxes using the existing finite pinhole/AABB ray sampler. For eye positions `(0,2,-14)` and `(0,2.15,-13.8)` m, vertical FOVs 0.8 radians and 90°, aspect 16:9, and a 9×9 grid, every sampled ray has the same named box intersections in both versions. A hypothetical forward blocker changes the sampled result and is detected by a negative test. This is consistent with the two v006 outlet plates being aft of the forward-looking camera.

Run `node --test assets/source/human/meridian/cockpit-frustum-v006-review.test.mjs`. This is a conservative box-intersection comparison with no near clipping, not a rendered pixel measurement, full-FOV or eye-box proof, collision/fit test, cockpit acceptance or hardware/backend validation. It does not establish that engine effects or future geometry cannot obstruct the view.
