# Performance numbers

## Stress-test comparison

Use the in-game Performance Lab. Rows are measured on the same 5,000-enemy / 100-turret / 1,000-projectile scene, after warm-up. The reference mode is a deliberately naive all-pairs baseline supplied by this project; it is not a measurement of a prior hidden or historical implementation.

| Optimization step | Mode comparison | Candidate checks / frame | Observed FPS* | 95th-percentile frame time | Frames over 33 ms |
|---|---|---:|---:|---:|---:|
| Initial reference | Reference | 5,000,000 | Pending browser run | Pending browser run | Pending browser run |
| Uniform-grid broad phase | Reference → Grid only | Pending browser run | Pending browser run | Pending browser run | Pending browser run |
| Offscreen draw culling | Grid only → Optimized | Same as Grid only | Pending browser run | Pending browser run | Pending browser run |
| Combined result | Reference → Optimized | Pending browser run | Pending browser run | Pending browser run | Pending browser run |

**Measurement context:** Browser run not yet available. Record browser/version, operating system, viewport and device-pixel ratio alongside the actual run; do not treat these blanks as benchmark results. Compare identical entity counts and scene; allow the browser to warm up before reading the rolling measurements. *The lab shows instantaneous FPS based on the latest observed animation-frame interval; p95 and >33 ms use its rolling 240-frame window. Candidate checks are the work performed by the collision query and should match between the two grid modes. Counts are fixed while measuring, so no mode receives an easier scene.

## Campaign verification

| Check | Result |
|---|---|
| Campaign length | 50 waves |
| Tower types | 3 (Pulse, Cannon, Frost) |
| Enemy types | 5 (Scout, Runner, Brute, Warden, Siege Core) |
| Campaign victory / game over | To be verified in browser |
