# Performance numbers

All rows use the **same stress scene**: 5,000 enemies / 100 turrets / 1,000 projectiles, measured in the in-game **Performance Lab** after a 10-second settle time per mode.

**Test setup:** Chrome (version: ___) on ___ (OS), viewport ___ × ___, DPR ___, deployed build at `tower-defense-alpha-ten.vercel.app`, **Chrome DevTools CPU throttling: ___x slowdown** (fill in the value you used, so a fast machine still shows the baseline breaking).

> **Reference** is a deliberately naive all-pairs baseline (every projectile tests every enemy, every entity is drawn). It is not a measurement of a historical build.

## Stress-test results (per mode)

| Mode | Candidate checks / frame | Frame time | FPS (instant) | 95th-percentile frame | Frames over 33 ms |
|---|---:|---:|---:|---:|---:|
| Reference (baseline) | 5,000,000 | 166.7 ms | 6 | 166.7 ms | 96.3% |
| Grid only | 818,143 | 66.6 ms | 15 | 66.7 ms | 99.2% |
| Optimized (grid + offscreen culling) | 822,770 | 66.6 ms | 15 | 66.7 ms | 97.5% |

## Before → after per optimization

| # | Optimization | Before → After | Candidate checks | Frame time | FPS | Result |
|---|---|---|---|---|---|---|
| 1 | Uniform-grid broad phase | Reference → Grid only | 5,000,000 → 818,143 (**6.1x fewer**) | 166.7 → 66.6 ms (**2.5x faster**) | 6 → 15 | **Clear improvement** |
| 2 | Offscreen draw culling | Grid only → Optimized | 818,143 → 822,770 (unchanged) | 66.6 → 66.6 ms | 15 → 15 | **No measurable gain** in this scene (see note) |
| - | Combined | Reference → Optimized | 5,000,000 → 822,770 (**6.1x fewer**) | 166.7 → 66.6 ms (**2.5x faster**) | 6 → 15 | **2.5x faster overall** |

## Reading these results honestly
- **The grid is the optimization that matters.** It cuts the all-pairs work by about 6x and cuts frame time from 166.7 ms to 66.6 ms (6 FPS to 15 FPS under CPU throttling).
- **Offscreen culling shows no gain here**, because in the stress scene all entities are on-screen, so there is nothing to skip. It only helps when entities are outside the visible canvas.
- **"Frames over 33 ms" saturates under heavy throttling.** All three modes are above 33 ms most of the time (96-99%), so that percentage cannot separate them. Use frame time and candidate checks for the comparison. The 97.5% vs 99.2% difference between Grid and Optimized is noise.
- **Frame time is quantized on a 60 Hz display** (16.7, 33.3, 50, 66.7, 100, 166.7 ms), so FPS jumps between steps. The Lab's FPS is the latest frame only; p95 and the over-33 ms figure use a rolling 240-frame window.
- Counts were identical across all modes, so no mode received an easier scene.

## Additional checks (fill in from your runs)

| Check | Result |
|---|---|
| Final load held at 45+ FPS (throttling off) | ___ enemies / ___ turrets / ___ projectiles |
| Heap size across a full 50-wave run (DevTools → Performance monitor) | ___ MB start → ___ MB end |
| Refresh-rate consistency (60 Hz vs 120/144 Hz, if tested) | ___ |

## Campaign verification

| Check | Result |
|---|---|
| Campaign length | 50 waves |
| Tower types | 3 (Pulse, Cannon, Frost) |
| Enemy types | 5 (Scout, Runner, Brute, Warden, Siege Core) |
| Controls | Pause, restart, 1x/2x/3x speed |
| Campaign victory / game over | To be verified in browser |
