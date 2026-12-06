# Last Light — Tower Defense

A self-contained, browser-playable tower defense game. It runs locally from static files; the core game has no build step, package installation, backend, or network dependency.

## Run it

Run the included Node.js static server (Node.js 18+):

```powershell
node server.js
```

Then visit `http://127.0.0.1:8000`. Alternatively, open `index.html` directly or use any static-file server. The game has no build or install step. Sound is synthesized in the browser and can be switched off.

Run the dependency-free interaction tests with `node --test tests/smoke.test.js`.

## How to play

- Choose Pulse (rapid fire), Cannon (splash damage), or Frost (slows enemies), then click a glowing build pad.
- Turrets target automatically. Select a turret to upgrade it; sell it with the button or right-click it on the field.
- Deploy waves with the button or Space. Pause with P; choose 1×, 2×, or 3× speed; restart with R.
- Survive all 50 waves. Enemies that reach the core reduce integrity; losing all integrity ends the run. Siege bosses appear every tenth wave.
- The field manual is available in-game. Progress is intentionally session-only and resets on refresh.

## Design and architecture decisions

1. **Static web platform:** Vanilla JavaScript, semantic HTML, CSS, and Canvas 2D avoid a framework/runtime download and make the game portable and playable without external services.
2. **Single simulation/render loop:** One `requestAnimationFrame` drives all entities. Simulation uses a fixed 1/60-second step with a bounded catch-up budget; game speed scales simulation time, not the browser loop.
3. **Data-oriented entity lifetime:** Enemies and projectiles are stored in dense arrays. Dead entries are swap-removed and recycled through small object pools rather than retaining unbounded history or starting per-entity timers.
4. **Tower and enemy balance:** Pulse is inexpensive and fast, Cannon is slower with area damage, and Frost trades damage for a timed slow. Scouts, runners, brutes, armored wardens, and tenth-wave bosses create distinct threats. Each wave increases health, speed, spawn count, and spawn rate; clear rewards fund upgrades and later defenses.
5. **Explicit player feedback:** The field, route, build pads, targeting range, selected tower, core health, salvage, score, wave progress, threat messages, and outcomes are visually distinct. Mouse and keyboard controls work without a tutorial, and a field manual is available.
6. **Progressive enhancement:** Canvas resolution is capped at 2× device pixel ratio. Static grid/route artwork is cached when the canvas resizes; only dynamic objects are drawn per frame.

## Rendering and performance

The battlefield is one Canvas 2D surface. A cached offscreen background contains the grid and route. Turrets, enemies, and projectiles are drawn from compact arrays by the same renderer. No image, map, or audio assets need to be downloaded.

The main scaling pressure is collision/target candidate work as enemy and projectile counts rise. Regular turret target acquisition uses a fixed-cell spatial hash and checks only nearby cells. The performance lab compares that approach with an intentionally simple all-pairs collision reference at the same fixed entity counts. Enemies move along the route, towers acquire targets, and projectiles home toward enemies during the run. Its three modes are:

- **Reference:** all 1,000 projectiles test all 5,000 enemies (5,000,000 candidates per frame), and every entity is visited for drawing.
- **Grid only:** a 64-pixel uniform-grid broad phase checks nearby cells, but rendering still visits offscreen entities. This isolates candidate filtering.
- **Optimized:** keeps the same grid queries and skips draw calls for objects outside the visible canvas. This isolates the additional offscreen-rendering reduction.

Other costs include canvas fill/stroke work and enemy path updates. The simulation has one bounded, entity-independent update loop, so changing a wave does not create timers or animation loops per object. Fixed-step updates keep movement independent of display refresh rate. Arrays/pools, cached static drawing, viewport culling, and capped DPR keep object churn and pixel work bounded.

### Measuring performance

Open **Performance Lab → Start stress test**. The lab pins exactly 5,000 enemies, 100 turrets, and 1,000 projectiles and lets you switch modes without changing entity counts. It reports the latest frame time/FPS, rolling 95th-percentile frame time, the share of the last 240 frames over 33 ms, broad-phase candidate checks, and collision results. The table in [NUMBERS.md](./NUMBERS.md) records browser/device results. Reference is a deliberately simple all-pairs baseline, not a claim about a historical or previous LLM build. Positions continue to advance as the benchmark runs.

These are browser measurements, not hardware-independent guarantees. A visual frame-time sample includes browser scheduling and rendering; it is not a GPU profiler. Repeat the test on the target device/browser, keep the same display resolution and background load, and compare the modes after a brief warm-up. The benchmark holds entity counts constant for A/B comparisons; the campaign exercises waves, upgrades, and projectile damage.

## Deployment

The project is static-hosting-ready: publish the folder as-is to GitHub Pages, Netlify, Cloudflare Pages, Vercel, or another static host. No server-side configuration or environment variables are needed. A public deployment requires access to a hosting account/repository; this project folder alone does not include credentials or a configured remote.
