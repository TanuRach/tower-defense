# Last Light: Tower Defense

A self-contained, browser-playable tower defense game. Vanilla JavaScript, HTML, CSS and Canvas 2D. No framework, build step, backend or network dependency.

**Live demo:** https://tower-defense-alpha-ten.vercel.app

## Run it
```bash
node server.js     # Node.js 18+, then open http://127.0.0.1:8000
```
Or open `index.html` directly, or deploy the folder to any static host (Vercel, Netlify, Cloudflare Pages). No environment variables needed.

Run the interaction tests with `node --test tests/smoke.test.js`.

## How to play
- Pick **Pulse** (rapid single target), **Cannon** (splash) or **Frost** (slows), then click a glowing build pad.
- Towers target automatically. Select a tower to upgrade it; sell with the button or right-click.
- Deploy waves with the button or Space. **P** pauses, **1x/2x/3x** changes speed, **R** restarts.
- Survive all **50 waves**. Leaks reduce core integrity; bosses appear every 10th wave. Difficulty rises each wave (more enemies, higher health and speed, faster spawns).

## Architecture

| Layer | Responsibility | Implementation | Why this choice |
|---|---|---|---|
| **UI shell** | HUD, tower shop, upgrade/sell panel, overlays, Performance Lab | Semantic HTML + CSS (`index.html`, `styles.css`) | No framework download; DOM only updates when values change |
| **Game loop** | Time and frame scheduling | A single `requestAnimationFrame` loop. No timer per entity | Constant overhead no matter how many entities exist |
| **Simulation** | Movement, targeting, firing, damage, waves | Fixed **1/60 s** timestep with a bounded catch-up budget; game speed scales simulated time | Identical behavior on 60/120/144 Hz displays; no spiral of death |
| **Entity storage** | Enemies, projectiles, towers | Dense arrays with swap-remove and small object pools | Limits allocation and garbage collection spikes |
| **Spatial index** | Fast "what is near here?" queries | Uniform grid (`CELL` size) rebuilt each tick using linked-list cell heads (`Int32Array`) | Turns all-pairs work into nearby-cell work |
| **Game rules** | Waves, economy, upgrades, win/lose | Data-driven tower and enemy specs; 50-wave scaling; victory and game-over states | Easy to balance and extend |
| **Renderer** | Draws the battlefield | Canvas 2D with a cached static background and viewport culling; DPR capped at 2x | Pixel and draw cost stays bounded |
| **Performance Lab** | Stress scene and measurement | Pins 5,000 / 100 / 1,000 and switches Reference / Grid only / Optimized live | A/B comparison on identical scenes |

## Rendering approach
- One Canvas 2D surface. The grid and enemy route are pre-rendered **once** to an offscreen canvas on resize and blitted each frame; only dynamic objects (towers, enemies, projectiles) are drawn per frame.
- Entities outside the visible canvas are skipped (viewport culling), so draw cost follows what is visible, not what exists.
- Canvas resolution is capped at 2x device pixel ratio so high-DPI screens do not multiply fill cost.
- No image or audio assets: shapes are vector-drawn and sound is synthesized, so there is nothing to download.

## Performance bottlenecks

| Bottleneck | Why it hurts | Scale at stress load |
|---|---|---|
| **All-pairs collision/targeting** | Work grows as projectiles x enemies | 1,000 x 5,000 = **5,000,000 checks per frame** |
| **Draw calls** | One canvas path per entity; each costs CPU | ~6,100 objects per frame |
| **Static redraw** | Repainting the grid and route every frame | Avoidable fill work |
| **Allocation / GC** | Creating objects in the hot loop causes pauses | Reduced with pools and arrays |
| **Refresh-rate drift** | Variable-step updates change gameplay speed on different displays | Avoided with a fixed timestep |

## Optimizations used

| # | Optimization | Targets | Effect |
|---|---|---|---|
| 1 | **Uniform spatial grid** broad phase | All-pairs checks | 5,000,000 -> ~820,000 checks/frame (**6.1x fewer**); frame time 166.7 -> 66.6 ms (**2.5x faster**) in the stress scene |
| 2 | **Viewport culling** of draws | Draw cost for off-screen entities | No measurable gain in the stress scene (everything is on-screen); helps only when entities are outside the canvas |
| 3 | **Cached offscreen background** | Static redraw | Removes per-frame grid and route painting |
| 4 | **Dense arrays + object pools**, swap-remove | Allocation / GC | Avoids per-frame allocation in the hot loops |
| 5 | **Fixed 1/60 s timestep**, single rAF loop | Refresh-rate drift, timer overhead | Same behavior on any display; no per-entity timers |
| 6 | **DPR cap (2x)** | Fill cost on high-DPI screens | Bounded pixel work |

## How performance was measured
Open **Performance Lab -> Start stress test**. It pins **5,000 enemies, 100 turrets and 1,000 projectiles** and lets you switch **Reference / Grid only / Optimized** without changing the counts. It reports:
- **Frame time / FPS:** the latest frame only, so on a 60 Hz display it flickers between steps (16.7, 33.3, 50 ms...).
- **95th-percentile frame time** and **% of frames over 33 ms**, over a rolling 240-frame window.
- **Candidates / frame:** broad-phase work done, the most stable signal.

**Method:** same scene and counts for every mode; after clicking a mode, wait **10 seconds** so the rolling window is not mixed with the previous mode; read the stable boxes. To make the baseline visibly break on a fast machine, Chrome DevTools **CPU throttling** was used. Full results are in [NUMBERS.md](./NUMBERS.md).

### Results summary (CPU throttled)

| Mode | Checks / frame | Frame time | FPS |
|---|---:|---:|---:|
| Reference | 5,000,000 | 166.7 ms | 6 |
| Grid only | 818,143 | 66.6 ms | 15 |
| Optimized | 822,770 | 66.6 ms | 15 |

The grid gives the main win (**6.1x fewer checks, 2.5x faster frames**). Culling shows no gain in this scene because every entity is already on-screen.

## Design decisions
1. **Static web platform:** vanilla JS and Canvas 2D keep the game portable and playable without external services.
2. **Data-oriented entities:** arrays and pools favor cache locality and low garbage over convenience objects.
3. **Balance:** Pulse is cheap and fast, Cannon is slow with splash, Frost trades damage for crowd control. Five enemy types (Scout, Runner, Brute, Warden, Siege Core) create distinct threats, and each wave scales health, speed, count and spawn rate.
4. **Player feedback:** the route, build pads, ranges, selected tower, core health, salvage, score, wave progress, threat messages and outcomes are all visually distinct.
5. **Honest benchmarking:** Reference is a deliberately simple all-pairs baseline, not a claim about a previous build. Results are browser measurements, not hardware-independent guarantees.

## Limitations
- The stress scene is a controlled benchmark (fixed counts, invulnerable pinned entities), separate from normal campaign play.
- Offscreen culling only pays off when entities are outside the canvas.
- Memory use over a full 50-wave run was not separately profiled; the pooled-array design is intended to keep it stable.
- Progress is session-only and resets on refresh.
