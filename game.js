(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const wrap = document.getElementById("canvas-wrap");
  const ui = {
    health: document.getElementById("health-value"),
    healthMeter: document.getElementById("health-meter"),
    gold: document.getElementById("gold-value"),
    score: document.getElementById("score-value"),
    wave: document.getElementById("wave-value"),
    waveEmblem: document.getElementById("wave-emblem"),
    waveMeter: document.getElementById("wave-meter"),
    waveStatus: document.getElementById("wave-status"),
    waveCount: document.getElementById("wave-count"),
    waveButton: document.getElementById("wave-button"),
    waveButtonLabel: document.getElementById("wave-button-label"),
    pause: document.getElementById("pause-button"),
    pauseLabel: document.getElementById("pause-label"),
    enemyCount: document.getElementById("enemy-count"),
    towerCount: document.getElementById("tower-count"),
    coreHud: document.getElementById("core-hud"),
    footerWave: document.getElementById("footer-wave"),
    toast: document.getElementById("toast"),
    overlay: document.getElementById("game-overlay"),
    overlayKicker: document.getElementById("overlay-kicker"),
    overlayTitle: document.getElementById("overlay-title"),
    overlayCopy: document.getElementById("overlay-copy"),
    threat: document.getElementById("threat-analysis"),
    selection: document.getElementById("selection-panel"),
    selectedDetails: document.getElementById("selected-details"),
    modalBackdrop: document.getElementById("modal-backdrop"),
    modalTitle: document.getElementById("modal-title"),
    modalKicker: document.getElementById("modal-kicker"),
    modalContent: document.getElementById("modal-content"),
    simFps: document.getElementById("sim-fps"),
  };

  const TOWER = {
    pulse: { name: "Pulse", cost: 80, damage: 15, range: 128, fireRate: 0.57, color: "#a7e8ba", projectile: "#dcffdf", radius: 3.2 },
    cannon: { name: "Cannon", cost: 130, damage: 48, range: 154, fireRate: 1.65, color: "#f0bf74", projectile: "#ffd399", radius: 5.2, splash: 57 },
    frost: { name: "Frost", cost: 105, damage: 7, range: 139, fireRate: 0.88, color: "#8bd4e4", projectile: "#c5f4ff", radius: 3.8, slow: 2.8 },
  };
  const ENEMY = {
    scout: { name: "Scout", health: 25, speed: 57, radius: 5, reward: 7, color: "#e5aa6e" },
    runner: { name: "Runner", health: 19, speed: 92, radius: 4, reward: 8, color: "#e6786b" },
    brute: { name: "Brute", health: 103, speed: 31, radius: 8, reward: 15, color: "#bd8a67" },
    shield: { name: "Warden", health: 63, speed: 45, radius: 6.5, reward: 13, color: "#78b7b0", armor: 0.7 },
    boss: { name: "Siege Core", health: 720, speed: 24, radius: 14, reward: 95, color: "#e85e5c", boss: true },
  };
  const WAYPOINTS = [[-0.045, 0.22], [0.22, 0.22], [0.22, 0.45], [0.48, 0.45], [0.48, 0.19], [0.76, 0.19], [0.76, 0.62], [0.56, 0.62], [0.56, 0.83], [1.045, 0.83]];
  const PAD_LAYOUT = [[0.10, 0.46], [0.11, 0.72], [0.34, 0.14], [0.34, 0.72], [0.42, 0.84], [0.42, 0.31], [0.65, 0.43], [0.64, 0.75], [0.88, 0.12], [0.90, 0.42], [0.91, 0.68], [0.32, 0.58]];
  const CELL = 64;
  const STEP = 1 / 60;
  const DPR_LIMIT = 2;
  const state = {
    width: 0, height: 0, dpr: 1, background: null, route: null, routeLengths: [], routeTotal: 0,
    enemies: [], towers: [], projectiles: [], enemyPool: [], projectilePool: [],
    pads: [], selectedType: "pulse", selectedTower: null, hoverPad: -1,
    health: 100, gold: 280, score: 0, wave: 0, waveSpawned: 0, waveTotal: 0,
    spawnRemaining: 0, spawnTimer: 0, activeWave: false, waveCleared: false,
    gameOver: false, won: false, paused: false, speed: 1, clock: 0,
    accumulator: 0, lastFrame: 0, frameTimes: [], fpsFrames: 0, fpsElapsed: 0,
    toastTimer: 0, threatTimer: 0, sound: true, audio: null,
    benchmark: false, benchMode: "reference", benchChecks: 0, benchHitCount: 0, benchTick: 0,
    gridHeads: new Int32Array(1), gridNext: new Int32Array(5000), gridCols: 1, gridRows: 1,
    uiTimer: 0,
  };

  const padAt = (index) => state.pads[index];
  const format2 = (value) => String(value).padStart(2, "0");
  const format3 = (value) => String(value).padStart(3, "0");
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
  const random = (() => {
    let seed = 724091;
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  })();

  function makePath() {
    return WAYPOINTS.map(([x, y]) => [x * state.width, y * state.height]);
  }

  function resize() {
    const rect = wrap.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    state.width = rect.width;
    state.height = rect.height;
    state.dpr = Math.min(window.devicePixelRatio || 1, DPR_LIMIT);
    canvas.width = Math.round(rect.width * state.dpr);
    canvas.height = Math.round(rect.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    state.pads = PAD_LAYOUT.map(([x, y], i) => ({ x: x * state.width, y: y * state.height, tower: null, index: i }));
    state.route = makePath();
    state.routeLengths = [];
    state.routeTotal = 0;
    for (let i = 0; i < state.route.length - 1; i += 1) {
      const start = state.route[i], end = state.route[i + 1];
      const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
      state.routeLengths.push(length);
      state.routeTotal += length;
    }
    buildBackground();
    const cols = Math.ceil(state.width * 3 / CELL) + 2;
    const rows = Math.ceil(state.height * 3 / CELL) + 2;
    state.gridCols = cols;
    state.gridRows = rows;
    state.gridHeads = new Int32Array(cols * rows);
    state.gridNext = new Int32Array(Math.max(5000, state.gridNext.length));
    state.enemies.forEach((enemy) => {
      if (enemy.pad !== undefined) {
        const pad = padAt(enemy.pad);
        if (pad) { enemy.x = pad.x; enemy.y = pad.y; }
      }
    });
  }

  function buildBackground() {
    const bg = document.createElement("canvas");
    bg.width = Math.round(state.width * state.dpr);
    bg.height = Math.round(state.height * state.dpr);
    const b = bg.getContext("2d");
    b.scale(state.dpr, state.dpr);
    b.fillStyle = "#111b20";
    b.fillRect(0, 0, state.width, state.height);
    const gradient = b.createRadialGradient(state.width * 0.52, state.height * 0.48, 20, state.width * 0.52, state.height * 0.48, Math.max(state.width, state.height) * 0.75);
    gradient.addColorStop(0, "#1a2928");
    gradient.addColorStop(1, "#11191f");
    b.fillStyle = gradient;
    b.fillRect(0, 0, state.width, state.height);
    b.strokeStyle = "#d1e4dc";
    b.globalAlpha = 0.035;
    b.lineWidth = 0.5;
    for (let x = 0; x <= state.width; x += 24) { b.beginPath(); b.moveTo(x, 0); b.lineTo(x, state.height); b.stroke(); }
    for (let y = 0; y <= state.height; y += 24) { b.beginPath(); b.moveTo(0, y); b.lineTo(state.width, y); b.stroke(); }
    b.globalAlpha = 1;
    for (let i = 0; i < 68; i += 1) {
      const x = random() * state.width, y = random() * state.height, r = random() * 1.1 + 0.35;
      b.fillStyle = i % 4 === 0 ? "#a9dbc0" : "#b7c8c0";
      b.globalAlpha = random() * 0.19 + 0.035;
      b.beginPath(); b.arc(x, y, r, 0, Math.PI * 2); b.fill();
    }
    b.globalAlpha = 1;
    drawStaticPath(b);
    state.background = bg;
  }

  function drawStaticPath(b) {
    const points = state.route;
    const path = () => {
      b.beginPath();
      points.forEach(([x, y], i) => i ? b.lineTo(x, y) : b.moveTo(x, y));
    };
    path(); b.strokeStyle = "#c9a66a1e"; b.lineWidth = 26; b.lineCap = "round"; b.lineJoin = "round"; b.stroke();
    path(); b.strokeStyle = "#c8a2652b"; b.lineWidth = 17; b.stroke();
    path(); b.strokeStyle = "#d9b675"; b.globalAlpha = 0.63; b.lineWidth = 1.3; b.setLineDash([3, 8]); b.stroke();
    b.setLineDash([]); b.globalAlpha = 1;
    const first = points[0], last = points[points.length - 1];
    b.fillStyle = "#ef8b70"; b.globalAlpha = 0.75; b.beginPath(); b.arc(first[0], first[1], 3, 0, Math.PI * 2); b.fill();
    b.globalAlpha = 1;
    b.strokeStyle = "#a7e8ba"; b.lineWidth = 1.5; b.globalAlpha = 0.48;
    b.beginPath(); b.arc(last[0] - 4, last[1], 13, 0, Math.PI * 2); b.stroke();
    b.globalAlpha = 1;
  }

  function createEnemy(typeKey, wave, progress, x, y, benchmark = false) {
    const spec = ENEMY[typeKey];
    const waveScale = Math.pow(1.065, Math.max(0, wave - 1));
    const enemy = state.enemyPool.pop() || {};
    enemy.id = (enemy.id || 0) + 1;
    enemy.type = typeKey;
    enemy.x = x;
    enemy.y = y;
    enemy.progress = progress;
    enemy.segment = 0;
    enemy.segmentProgress = 0;
    enemy.hp = spec.health * waveScale;
    enemy.maxHp = enemy.hp;
    enemy.speed = spec.speed * (1 + Math.min(wave * 0.006, 0.33));
    enemy.radius = spec.radius;
    enemy.reward = spec.reward + Math.floor(wave * 0.25);
    enemy.color = spec.color;
    enemy.armor = spec.armor || 1;
    enemy.slowTime = 0;
    enemy.slowFactor = 1;
    enemy.boss = !!spec.boss;
    enemy.dead = false;
    enemy.bench = benchmark;
    enemy.routeDistance = progress;
    return enemy;
  }

  function createTower(type, x, y, pad = -1, bench = false) {
    return { type, x, y, pad, level: 1, cooldown: random() * 0.25, target: null, targetTimer: random() * 0.08, angle: -Math.PI / 2, muzzle: 0, bench };
  }

  function createProjectile(x, y, target, type, damage, color, radius, splash = 0, slow = 0, bench = false, vx = 0, vy = 0) {
    const projectile = state.projectilePool.pop() || {};
    projectile.x = x; projectile.y = y; projectile.target = target;
    projectile.type = type; projectile.damage = damage; projectile.color = color;
    projectile.radius = radius; projectile.splash = splash; projectile.slow = slow;
    projectile.speed = type === "cannon" ? 280 : 390;
    projectile.life = 3; projectile.bench = bench; projectile.vx = vx; projectile.vy = vy;
    return projectile;
  }

  function playTone(frequency, duration = 0.055, shape = "sine") {
    if (!state.sound) return;
    try {
      if (!state.audio) state.audio = new (window.AudioContext || window.webkitAudioContext)();
      if (state.audio.state === "suspended") state.audio.resume();
      const oscillator = state.audio.createOscillator(), gain = state.audio.createGain();
      oscillator.type = shape;
      oscillator.frequency.setValueAtTime(frequency, state.audio.currentTime);
      gain.gain.setValueAtTime(0.026, state.audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, state.audio.currentTime + duration);
      oscillator.connect(gain); gain.connect(state.audio.destination);
      oscillator.start(); oscillator.stop(state.audio.currentTime + duration);
    } catch (error) {
      console.warn("Audio could not be initialized.", error);
      state.sound = false;
    }
  }

  function showToast(message, tone = "ok") {
    ui.toast.textContent = message;
    ui.toast.style.color = tone === "warn" ? "var(--amber)" : tone === "bad" ? "var(--red)" : "var(--mint)";
    ui.toast.classList.add("visible");
    state.toastTimer = 1.8;
  }

  function setTowerType(type) {
    if (!TOWER[type]) return;
    state.selectedType = type;
    state.selectedTower = null;
    document.querySelectorAll(".tower-option").forEach((button) => {
      const selected = button.dataset.tower === type;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    updateSelection();
    if (state.gold < TOWER[type].cost) showToast("NOT ENOUGH SALVAGE", "warn");
  }

  function placeTower(index) {
    const pad = padAt(index);
    const spec = TOWER[state.selectedType];
    if (!pad || pad.tower || !spec || state.gameOver || state.benchmark) return;
    if (state.gold < spec.cost) { showToast(`NEED ¢ ${spec.cost}`, "warn"); playTone(150, 0.08, "square"); return; }
    const tower = createTower(state.selectedType, pad.x, pad.y, index);
    pad.tower = tower;
    state.towers.push(tower);
    state.gold -= spec.cost;
    state.selectedTower = tower;
    playTone(440, 0.07);
    showToast(`${spec.name.toUpperCase()} TURRET DEPLOYED`);
    updateSelection();
    updateHud();
  }

  function selectTower(tower) {
    state.selectedTower = tower;
    if (tower) {
      document.querySelectorAll(".tower-option").forEach((button) => {
        const selected = button.dataset.tower === tower.type;
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
    }
    updateSelection();
  }

  function selectedSpec(tower = state.selectedTower) {
    if (!tower) return null;
    const base = TOWER[tower.type];
    const multiplier = 1 + (tower.level - 1) * 0.38;
    return {
      damage: Math.round(base.damage * multiplier),
      range: base.range + (tower.level - 1) * 13,
      fireRate: Math.max(base.fireRate * (1 - (tower.level - 1) * 0.08), base.fireRate * 0.64),
      splash: base.splash ? base.splash + (tower.level - 1) * 8 : 0,
      slow: base.slow ? Math.min(0.52, 0.3 + (tower.level - 1) * 0.06) : 0,
    };
  }

  function updateSelection() {
    const tower = state.selectedTower;
    const empty = ui.selection.querySelector(".empty-selection");
    if (!tower) {
      empty.classList.remove("hidden");
      ui.selectedDetails.classList.add("hidden");
      return;
    }
    empty.classList.add("hidden");
    ui.selectedDetails.classList.remove("hidden");
    const spec = selectedSpec(tower);
    const upgradeCost = 58 + tower.level * 42;
    ui.selectedDetails.innerHTML = `<div class="selected-topline"><strong>${TOWER[tower.type].name} Turret</strong><span class="level-tag">LVL ${tower.level}</span></div><div class="selected-stats"><span>DMG <b>${spec.damage}</b></span><span>RANGE <b>${Math.round(spec.range)}</b></span><span>RATE <b>${(1 / spec.fireRate).toFixed(1)}/s</b></span></div><button class="upgrade-button" ${tower.level >= 4 || state.gold < upgradeCost ? "disabled" : ""}>${tower.level >= 4 ? "MAX LEVEL" : `⬆ &nbsp; UPGRADE · ¢ ${upgradeCost}`}</button><button class="sell-button">↗ &nbsp; SELL · ¢ ${Math.floor(TOWER[tower.type].cost * (0.62 + tower.level * 0.11))}</button>`;
    ui.selectedDetails.querySelector(".upgrade-button").addEventListener("click", () => upgradeTower(tower));
    ui.selectedDetails.querySelector(".sell-button").addEventListener("click", () => sellTower(tower));
  }

  function upgradeTower(tower) {
    if (!state.towers.includes(tower) || tower.level >= 4) return;
    const cost = 58 + tower.level * 42;
    if (state.gold < cost) { showToast("NOT ENOUGH SALVAGE", "warn"); return; }
    state.gold -= cost;
    tower.level += 1;
    playTone(590, 0.1);
    showToast(`${TOWER[tower.type].name.toUpperCase()} UPGRADED · LVL ${tower.level}`);
    updateSelection(); updateHud();
  }

  function sellTower(tower) {
    const index = state.towers.indexOf(tower);
    if (index < 0) return;
    state.gold += Math.floor(TOWER[tower.type].cost * (0.62 + tower.level * 0.11));
    if (tower.pad >= 0 && state.pads[tower.pad]) state.pads[tower.pad].tower = null;
    state.towers[index] = state.towers[state.towers.length - 1];
    state.towers.pop();
    state.selectedTower = null;
    playTone(260, 0.07);
    showToast("TURRET RECOVERED");
    updateSelection(); updateHud();
  }

  function chooseEnemyType(wave, position, total) {
    if (wave % 10 === 0 && position === total - 1) return "boss";
    if (wave >= 8 && position % 8 === 5) return "shield";
    if (wave >= 5 && position % 6 === 3) return "brute";
    if (wave >= 3 && position % 4 === 1) return "runner";
    return "scout";
  }

  function startWave() {
    if (state.gameOver || state.activeWave || state.benchmark) return;
    if (state.wave >= 50) return;
    state.wave += 1;
    const next = state.wave;
    state.waveTotal = Math.min(75, 7 + Math.floor(next * 1.32));
    state.spawnRemaining = state.waveTotal;
    state.waveSpawned = 0;
    state.spawnTimer = 0.14;
    state.activeWave = true;
    state.waveCleared = false;
    if (next % 10 === 0) {
      ui.threat.innerHTML = `<span class="threat-symbol">⚠</span><span>Siege Core signature detected. Prepare for impact.</span>`;
    } else {
      const type = next < 3 ? "Scout" : next < 6 ? "Runner" : next % 2 ? "Brute" : "Warden";
      ui.threat.innerHTML = `<span class="threat-symbol">⌁</span><span>Wave ${format2(next)} contacts: ${type} movement.</span>`;
    }
    playTone(370, 0.15, "triangle");
    showToast(next % 10 === 0 ? "SIEGE SIGNATURE DETECTED" : `WAVE ${format2(next)} INBOUND`, next % 10 === 0 ? "warn" : "ok");
    updateHud();
  }

  function resetGame() {
    state.enemies.length = 0;
    state.towers.length = 0;
    state.projectiles.length = 0;
    state.enemyPool.length = 0;
    state.projectilePool.length = 0;
    state.pads.forEach((pad) => { pad.tower = null; });
    state.health = 100; state.gold = 280; state.score = 0; state.wave = 0;
    state.waveSpawned = 0; state.waveTotal = 0; state.spawnRemaining = 0;
    state.spawnTimer = 0; state.activeWave = false; state.waveCleared = false;
    state.gameOver = false; state.won = false; state.paused = false; state.speed = 1;
    ui.pause.innerHTML = "Ⅱ <span id=\"pause-label\">PAUSE</span>";
    ui.pause.setAttribute("aria-label", "Pause game");
    state.selectedTower = null; state.selectedType = "pulse"; state.benchmark = false;
    state.benchMode = "optimized"; state.accumulator = 0; state.clock = 0;
    ui.overlay.classList.add("hidden");
    document.querySelectorAll(".tower-option").forEach((button) => {
      const selected = button.dataset.tower === "pulse";
      button.classList.toggle("selected", selected); button.setAttribute("aria-pressed", String(selected));
    });
    document.querySelectorAll(".speed-switch button").forEach((button) => button.classList.toggle("selected", button.dataset.speed === "1"));
    ui.threat.innerHTML = `<span class="threat-symbol">⌁</span><span>Awaiting signal from the front...</span>`;
    updateSelection(); updateHud();
    if (ui.modalKicker.textContent === "PERFORMANCE LAB") closeModal();
  }

  function setPause(paused = !state.paused) {
    if (state.gameOver || state.benchmark) return;
    state.paused = paused;
    ui.pause.innerHTML = paused ? "▶ <span id=\"pause-label\">RESUME</span>" : "Ⅱ <span id=\"pause-label\">PAUSE</span>";
    ui.pause.setAttribute("aria-label", paused ? "Resume game" : "Pause game");
    if (paused) showToast("SIMULATION PAUSED");
  }

  function updateHud() {
    ui.health.textContent = Math.ceil(state.health);
    ui.healthMeter.style.width = `${clamp(state.health, 0, 100)}%`;
    ui.healthMeter.style.background = state.health < 30 ? "var(--red)" : "var(--mint)";
    ui.gold.textContent = Math.floor(state.gold);
    ui.score.textContent = format3(state.score);
    ui.wave.textContent = format2(state.wave || 1);
    ui.waveEmblem.textContent = format2(state.wave || 1);
    ui.footerWave.textContent = format2(state.wave || 1);
    ui.coreHud.textContent = Math.ceil(state.health);
    ui.enemyCount.textContent = format3(state.enemies.length);
    ui.towerCount.textContent = format2(state.towers.length);
    ui.waveMeter.style.width = `${state.waveTotal ? 100 * state.waveSpawned / state.waveTotal : 0}%`;
    ui.waveCount.textContent = `${state.waveSpawned} / ${state.waveTotal}`;
    if (state.won) {
      ui.waveStatus.textContent = "SECTOR SECURED";
      ui.waveButtonLabel.textContent = "SECTOR SECURED";
      ui.waveButton.disabled = true;
    } else if (state.activeWave) {
      ui.waveStatus.textContent = "HOSTILES IN SECTOR";
      ui.waveButtonLabel.textContent = "WAVE IN PROGRESS";
      ui.waveButton.disabled = true;
    } else if (state.waveCleared) {
      ui.waveStatus.textContent = state.wave >= 50 ? "ALL WAVES CLEARED" : "SECTOR CLEAR";
      ui.waveButtonLabel.textContent = state.wave >= 50 ? "VICTORY ACHIEVED" : "DEPLOY NEXT WAVE";
      ui.waveButton.disabled = state.wave >= 50;
    } else {
      ui.waveStatus.textContent = "READY TO DEPLOY";
      ui.waveButtonLabel.textContent = "DEPLOY WAVE";
      ui.waveButton.disabled = state.gameOver;
    }
    if (state.benchmark) {
      ui.enemyCount.textContent = format3(state.enemies.length);
      ui.towerCount.textContent = format2(state.towers.length);
    }
  }

  function updatePathEnemy(enemy, distance) {
    enemy.progress += distance;
    const points = state.route;
    while (enemy.segment < points.length - 1) {
      const [x0, y0] = points[enemy.segment], [x1, y1] = points[enemy.segment + 1];
      const segmentLength = Math.hypot(x1 - x0, y1 - y0);
      const remaining = segmentLength * (1 - enemy.segmentProgress);
      if (distance < remaining) {
        enemy.segmentProgress += distance / segmentLength;
        enemy.x = x0 + (x1 - x0) * enemy.segmentProgress;
        enemy.y = y0 + (y1 - y0) * enemy.segmentProgress;
        return false;
      }
      distance -= remaining;
      enemy.segment += 1;
      enemy.segmentProgress = 0;
    }
    return true;
  }

  function buildSpatialGrid() {
    const heads = state.gridHeads;
    heads.fill(-1);
    const cols = state.gridCols, rows = state.gridRows, enemies = state.enemies;
    for (let i = 0; i < enemies.length; i += 1) {
      const enemy = enemies[i];
      if (enemy.dead) { state.gridNext[i] = -1; continue; }
      const cx = Math.floor((enemy.x + state.width) / CELL);
      const cy = Math.floor((enemy.y + state.height) / CELL);
      if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) { state.gridNext[i] = -1; continue; }
      const cell = cy * cols + cx;
      state.gridNext[i] = heads[cell];
      heads[cell] = i;
    }
  }

  function findTarget(tower, spec) {
    const minX = Math.floor((tower.x - spec.range + state.width) / CELL);
    const maxX = Math.floor((tower.x + spec.range + state.width) / CELL);
    const minY = Math.floor((tower.y - spec.range + state.height) / CELL);
    const maxY = Math.floor((tower.y + spec.range + state.height) / CELL);
    let target = null, bestProgress = -1;
    const range2 = spec.range * spec.range, heads = state.gridHeads;
    for (let cy = Math.max(0, minY); cy <= Math.min(state.gridRows - 1, maxY); cy += 1) {
      for (let cx = Math.max(0, minX); cx <= Math.min(state.gridCols - 1, maxX); cx += 1) {
        let i = heads[cy * state.gridCols + cx];
        while (i !== -1) {
          const enemy = state.enemies[i];
          if (!enemy.dead && enemy.progress >= bestProgress && dist2(tower.x, tower.y, enemy.x, enemy.y) <= range2) {
            target = enemy;
            bestProgress = enemy.progress;
          }
          i = state.gridNext[i];
        }
      }
    }
    return target;
  }

  function shoot(tower, target, spec, base) {
    const dx = target.x - tower.x, dy = target.y - tower.y;
    tower.angle = Math.atan2(dy, dx);
    tower.muzzle = 0.1;
    const projectile = createProjectile(
      tower.x + Math.cos(tower.angle) * 12,
      tower.y + Math.sin(tower.angle) * 12,
      target,
      tower.type,
      spec.damage,
      base.projectile,
      base.radius,
      base.splash ? spec.splash : 0,
      base.slow ? spec.slow : 0
    );
    state.projectiles.push(projectile);
    if (tower.type === "cannon") playTone(120, 0.06, "triangle");
    else if (tower.type === "frost") playTone(620, 0.035, "sine");
  }

  function damageEnemy(enemy, amount, slow = 0) {
    if (enemy.dead) return;
    enemy.hp -= amount * enemy.armor;
    if (slow > 0) { enemy.slowTime = Math.max(enemy.slowTime, 1.25); enemy.slowFactor = 1 - slow; }
    if (enemy.hp <= 0) {
      enemy.dead = true;
      state.score += 1;
      state.gold += enemy.reward;
      playTone(enemy.boss ? 195 : 290, 0.045, "triangle");
    }
  }

  function updateSimulation(dt) {
    if (state.gameOver || state.paused || state.benchmark) return;
    state.clock += dt;
    if (state.toastTimer > 0) {
      state.toastTimer -= dt;
      if (state.toastTimer <= 0) ui.toast.classList.remove("visible");
    }
    if (state.activeWave && state.spawnRemaining > 0) {
      state.spawnTimer -= dt;
      while (state.spawnTimer <= 0 && state.spawnRemaining > 0) {
        const position = state.waveSpawned;
        const type = chooseEnemyType(state.wave, position, state.waveTotal);
        state.enemies.push(createEnemy(type, state.wave, 0, state.route[0][0], state.route[0][1]));
        state.waveSpawned += 1;
        state.spawnRemaining -= 1;
        state.spawnTimer += Math.max(0.28, 0.78 - state.wave * 0.008);
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = state.enemies[i];
      if (enemy.dead) {
        state.enemies[i] = state.enemies[state.enemies.length - 1];
        state.enemies.pop();
        enemy.target = null;
        state.enemyPool.push(enemy);
        continue;
      }
      if (enemy.slowTime > 0) {
        enemy.slowTime -= dt;
        if (enemy.slowTime <= 0) enemy.slowFactor = 1;
      }
      const escaped = updatePathEnemy(enemy, enemy.speed * enemy.slowFactor * dt);
      if (escaped) {
        enemy.dead = true;
        state.health = Math.max(0, state.health - (enemy.boss ? 28 : enemy.type === "brute" ? 12 : enemy.type === "scout" ? 5 : 6));
        if (state.health <= 0) { finishGame(false); break; }
      }
    }

    buildSpatialGrid();
    for (let i = 0; i < state.towers.length; i += 1) {
      const tower = state.towers[i];
      tower.cooldown -= dt;
      tower.targetTimer -= dt;
      if (tower.muzzle > 0) tower.muzzle -= dt;
      const base = TOWER[tower.type];
      const spec = selectedSpec(tower);
      if (tower.targetTimer <= 0 || !tower.target || tower.target.dead) {
        tower.target = findTarget(tower, spec);
        tower.targetTimer = 0.12 + ((tower.pad + i) % 4) * 0.018;
      }
      if (tower.target && !tower.target.dead) {
        if (dist2(tower.x, tower.y, tower.target.x, tower.target.y) <= spec.range * spec.range && tower.cooldown <= 0) {
          shoot(tower, tower.target, spec, base);
          tower.cooldown = spec.fireRate;
        }
        tower.angle = Math.atan2(tower.target.y - tower.y, tower.target.x - tower.x);
      }
    }

    for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
      const projectile = state.projectiles[i];
      if (!projectile.target || projectile.target.dead) {
        state.projectiles[i] = state.projectiles[state.projectiles.length - 1];
        state.projectiles.pop();
        state.projectilePool.push(projectile);
        continue;
      }
      const target = projectile.target;
      const dx = target.x - projectile.x, dy = target.y - projectile.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const step = projectile.speed * dt;
      if (distance <= step + target.radius) {
        projectile.x = target.x; projectile.y = target.y;
        if (projectile.splash > 0) {
          const splash2 = projectile.splash * projectile.splash;
          for (let e = 0; e < state.enemies.length; e += 1) {
            const enemy = state.enemies[e];
            if (!enemy.dead && dist2(enemy.x, enemy.y, target.x, target.y) <= splash2) damageEnemy(enemy, projectile.damage, projectile.slow);
          }
        } else {
          damageEnemy(target, projectile.damage, projectile.slow);
        }
        state.projectiles[i] = state.projectiles[state.projectiles.length - 1];
        state.projectiles.pop();
        state.projectilePool.push(projectile);
        continue;
      }
      projectile.x += dx / distance * step;
      projectile.y += dy / distance * step;
      projectile.life -= dt;
    }

    if (state.activeWave && state.spawnRemaining === 0 && state.enemies.length === 0) {
      state.activeWave = false;
      state.waveCleared = true;
      state.gold += 30 + Math.floor(state.wave * 1.7);
      ui.threat.innerHTML = `<span class="threat-symbol">✦</span><span>Sector secured. +${30 + Math.floor(state.wave * 1.7)} salvage recovered.</span>`;
      if (state.wave === 50) {
        state.won = true;
        finishGame(true);
      } else {
        playTone(520, 0.12, "triangle");
        showToast(`WAVE ${format2(state.wave)} CLEARED · SALVAGE RECOVERED`);
      }
    }
  }

  function finishGame(victory) {
    state.gameOver = true;
    state.activeWave = false;
    state.paused = false;
    ui.overlayKicker.textContent = victory ? "FRONTIER SECURED" : "SIGNAL LOST";
    ui.overlayKicker.style.color = victory ? "var(--mint)" : "var(--red)";
    ui.overlayTitle.textContent = victory ? "You held the line." : "Core breached.";
    ui.overlayCopy.textContent = victory
      ? `All 50 waves repelled. ${state.score.toLocaleString()} hostiles eliminated.`
      : `You reached wave ${format2(state.wave)} and eliminated ${state.score.toLocaleString()} hostiles.`;
    ui.overlay.classList.remove("hidden");
    updateHud();
  }

  function locatePath(progress) {
    let remaining = clamp(progress, 0, 1) * state.routeTotal;
    for (let i = 0; i < state.routeLengths.length; i += 1) {
      const length = state.routeLengths[i];
      const start = state.route[i], end = state.route[i + 1];
      if (remaining <= length) {
        const segmentProgress = remaining / length;
        return {
          x: start[0] + (end[0] - start[0]) * segmentProgress,
          y: start[1] + (end[1] - start[1]) * segmentProgress,
          segment: i,
          segmentProgress,
        };
      }
      remaining -= length;
    }
    return { x: state.route.at(-1)[0], y: state.route.at(-1)[1], segment: state.route.length - 2, segmentProgress: 1 };
  }

  function pathPosition(progress) {
    const position = locatePath(progress);
    return [position.x, position.y];
  }

  function startBenchmark() {
    state.enemies.length = 0; state.towers.length = 0; state.projectiles.length = 0;
    state.enemyPool.length = 0; state.projectilePool.length = 0;
    state.pads.forEach((pad) => { pad.tower = null; });
    state.selectedTower = null; state.benchmark = true; state.paused = false; state.gameOver = false;
    state.wave = 0; state.waveTotal = 0; state.waveSpawned = 0;
    const towers = 100, enemies = 5000, projectiles = 1000;
    for (let i = 0; i < enemies; i += 1) {
      const progress = random();
      const position = locatePath(progress);
      const entity = createEnemy(i % 23 === 0 ? "brute" : "scout", 1, progress * state.routeTotal, position.x + (random() - 0.5) * 14, position.y + (random() - 0.5) * 14, true);
      entity.segment = position.segment;
      entity.segmentProgress = position.segmentProgress;
      entity.routeDistance = progress;
      entity.bench = true;
      state.enemies.push(entity);
    }
    for (let i = 0; i < towers; i += 1) {
      const x = (random() * 4 - 1.5) * state.width;
      const y = (random() * 4 - 1.5) * state.height;
      state.towers.push(createTower(i % 3 === 0 ? "cannon" : i % 3 === 1 ? "frost" : "pulse", x, y, -1, true));
    }
    for (let i = 0; i < projectiles; i += 1) {
      const target = state.enemies[i * 5 % enemies];
      const x = target.x + (random() - 0.5) * 8;
      const y = target.y + (random() - 0.5) * 8;
      state.projectiles.push(createProjectile(x, y, target, "pulse", 1, "#e7d59b", 1.5, 0, 0, true, 0, 0));
    }
    state.benchChecks = 0;
    state.benchHitCount = 0;
    state.benchTick = 0;
    state.benchMode = "reference";
    updateSelection(); updateHud();
    showToast("STRESS TEST · 5,000 / 100 / 1,000", "warn");
  }

  function updateBenchmark(dt) {
    state.clock += dt;
    for (let i = 0; i < state.enemies.length; i += 1) {
      const enemy = state.enemies[i];
      if (updatePathEnemy(enemy, enemy.speed * dt)) {
        enemy.progress = 0;
        enemy.segment = 0;
        enemy.segmentProgress = 0;
        enemy.x = state.route[0][0];
        enemy.y = state.route[0][1];
      }
    }
    buildSpatialGrid();
    for (let i = 0; i < state.towers.length; i += 1) {
      const tower = state.towers[i];
      tower.cooldown -= dt;
      tower.targetTimer -= dt;
      if (tower.muzzle > 0) tower.muzzle -= dt;
      const spec = selectedSpec(tower);
      if (tower.targetTimer <= 0 || !tower.target || tower.target.dead) {
        tower.target = findTarget(tower, spec);
        tower.targetTimer = 0.14;
      }
      if (tower.target) tower.angle = Math.atan2(tower.target.y - tower.y, tower.target.x - tower.x);
    }
    for (let i = 0; i < state.projectiles.length; i += 1) {
      const projectile = state.projectiles[i];
      const target = projectile.target;
      if (!target) continue;
      const dx = target.x - projectile.x, dy = target.y - projectile.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const step = projectile.speed * dt;
      if (distance <= step + target.radius) {
        const nextTarget = state.enemies[(i * 13 + state.benchTick * 97) % state.enemies.length];
        projectile.target = nextTarget;
        const angle = random() * Math.PI * 2;
        projectile.x = target.x + Math.cos(angle) * 17;
        projectile.y = target.y + Math.sin(angle) * 17;
      } else {
        projectile.x += dx / distance * step;
        projectile.y += dy / distance * step;
      }
    }
    state.benchTick += 1;
  }

  function runBenchmarkWork() {
    const enemies = state.enemies, projectiles = state.projectiles;
    let checks = 0, hits = 0;
    if (state.benchMode === "reference") {
      for (let p = 0; p < projectiles.length; p += 1) {
        const bullet = projectiles[p];
        for (let e = 0; e < enemies.length; e += 1) {
          const enemy = enemies[e];
          checks += 1;
          const radius = enemy.radius + bullet.radius + 3;
          if (dist2(bullet.x, bullet.y, enemy.x, enemy.y) < radius * radius) hits += 1;
        }
      }
    } else {
      buildSpatialGrid();
      for (let p = 0; p < projectiles.length; p += 1) {
        const bullet = projectiles[p];
        const cx = Math.floor((bullet.x + state.width) / CELL);
        const cy = Math.floor((bullet.y + state.height) / CELL);
        for (let oy = -1; oy <= 1; oy += 1) {
          const row = cy + oy;
          if (row < 0 || row >= state.gridRows) continue;
          for (let ox = -1; ox <= 1; ox += 1) {
            const col = cx + ox;
            if (col < 0 || col >= state.gridCols) continue;
            let e = state.gridHeads[row * state.gridCols + col];
            while (e !== -1) {
              const enemy = enemies[e];
              checks += 1;
              const radius = enemy.radius + bullet.radius + 3;
              if (dist2(bullet.x, bullet.y, enemy.x, enemy.y) < radius * radius) hits += 1;
              e = state.gridNext[e];
            }
          }
        }
      }
    }
    state.benchChecks = checks;
    state.benchHitCount = hits;
  }

  function insideViewport(x, y, margin = 24) {
    return x > -margin && x < state.width + margin && y > -margin && y < state.height + margin;
  }

  function drawEnemy(enemy) {
    const x = enemy.x, y = enemy.y, r = enemy.radius;
    const pulse = 0.72 + Math.sin(state.clock * 5 + enemy.progress * 40) * 0.08;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = enemy.color;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = enemy.boss ? "#ffb08b" : "#f2d3a6";
    ctx.lineWidth = enemy.boss ? 1.8 : 1;
    ctx.beginPath(); ctx.arc(x, y, r + (enemy.boss ? 3 : 1.5), 0, Math.PI * 2); ctx.stroke();
    if (enemy.boss || enemy.hp < enemy.maxHp || enemy.type === "brute") {
      const width = enemy.boss ? 26 : r * 2.3, pct = clamp(enemy.hp / enemy.maxHp, 0, 1);
      ctx.fillStyle = "#081011cc"; ctx.fillRect(x - width / 2, y - r - 7, width, 2.5);
      ctx.fillStyle = enemy.boss ? "#ff766c" : "#a7e8ba"; ctx.fillRect(x - width / 2, y - r - 7, width * pct, 2.5);
    }
  }

  function drawTower(tower) {
    const base = TOWER[tower.type];
    const spec = selectedSpec(tower);
    const selected = tower === state.selectedTower;
    if (selected) {
      ctx.fillStyle = `${base.color}12`;
      ctx.beginPath(); ctx.arc(tower.x, tower.y, spec.range, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `${base.color}55`; ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.arc(tower.x, tower.y, spec.range, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.fillStyle = "#071011aa";
    ctx.beginPath(); ctx.ellipse(tower.x, tower.y + 7, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `${base.color}22`;
    ctx.beginPath(); ctx.arc(tower.x, tower.y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = selected ? base.color : `${base.color}99`;
    ctx.lineWidth = selected ? 1.7 : 1;
    ctx.beginPath(); ctx.arc(tower.x, tower.y, 10.5, 0, Math.PI * 2); ctx.stroke();
    ctx.save(); ctx.translate(tower.x, tower.y); ctx.rotate(tower.angle);
    ctx.fillStyle = "#1b2b2c"; ctx.strokeStyle = base.color; ctx.lineWidth = 1;
    ctx.fillRect(-6, -6, 12, 12); ctx.strokeRect(-6, -6, 12, 12);
    ctx.fillStyle = tower.muzzle > 0 ? "#fff6d8" : base.color;
    ctx.fillRect(0, -2.1, tower.type === "cannon" ? 12 : 10, 4.2);
    ctx.restore();
    if (tower.level > 1) {
      ctx.fillStyle = base.color;
      ctx.font = "7px monospace"; ctx.textAlign = "center"; ctx.fillText(String(tower.level), tower.x, tower.y + 2.5);
    }
    if (tower.bench) {
      ctx.fillStyle = base.color; ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.arc(tower.x, tower.y, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    }
  }

  function drawPad(pad) {
    const hover = pad.index === state.hoverPad && !pad.tower;
    const x = pad.x, y = pad.y;
    ctx.strokeStyle = hover ? "#bdffd0" : "#8cc59c8a";
    ctx.fillStyle = hover ? "#8fdaaa24" : "#243a3199";
    ctx.lineWidth = hover ? 1.5 : 1;
    ctx.beginPath(); ctx.arc(x, y, hover ? 12 : 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.stroke();
  }

  function drawCore() {
    const [x, y] = state.route[state.route.length - 1];
    const alpha = 0.56 + Math.sin(state.clock * 2.2) * 0.16;
    ctx.fillStyle = `rgba(152, 238, 178, ${alpha * 0.12})`;
    ctx.beginPath(); ctx.arc(x - 3, y, 22, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(167, 232, 186, ${alpha})`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x - 3, y, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#a7e8ba"; ctx.beginPath(); ctx.arc(x - 3, y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#bbd0c4"; ctx.font = "7px monospace"; ctx.textAlign = "center"; ctx.fillText("CORE", x - 3, y - 19);
  }

  function draw() {
    if (!state.width || !state.height || !state.background) return;
    ctx.globalAlpha = 1;
    ctx.drawImage(state.background, 0, 0, state.width, state.height);
    drawCore();
    if (!state.benchmark) state.pads.forEach((pad) => { if (!pad.tower) drawPad(pad); });
    if (state.selectedTower && !state.benchmark) {
      const spec = selectedSpec();
      ctx.fillStyle = `${TOWER[state.selectedTower.type].color}10`;
      ctx.beginPath(); ctx.arc(state.selectedTower.x, state.selectedTower.y, spec.range, 0, Math.PI * 2); ctx.fill();
    }

    if (state.benchmark && state.benchMode === "reference") runBenchmarkWork();
    else if (state.benchmark) runBenchmarkWork();

    const optimized = !state.benchmark || state.benchMode === "optimized";
    for (let i = 0; i < state.towers.length; i += 1) {
      const tower = state.towers[i];
      if (!optimized || insideViewport(tower.x, tower.y, 30)) drawTower(tower);
    }
    for (let i = 0; i < state.enemies.length; i += 1) {
      const enemy = state.enemies[i];
      if (!optimized || insideViewport(enemy.x, enemy.y, enemy.radius + 10)) drawEnemy(enemy);
    }
    for (let i = 0; i < state.projectiles.length; i += 1) {
      const projectile = state.projectiles[i];
      if (optimized && !insideViewport(projectile.x, projectile.y, projectile.radius + 8)) continue;
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = projectile.color;
      ctx.beginPath(); ctx.arc(projectile.x, projectile.y, projectile.radius + 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(projectile.x, projectile.y, projectile.radius, 0, Math.PI * 2); ctx.fill();
    }
    if (!state.benchmark && state.hoverPad >= 0 && state.selectedType) {
      const pad = padAt(state.hoverPad);
      if (pad && !pad.tower) {
        const spec = TOWER[state.selectedType];
        ctx.strokeStyle = `${spec.color}4d`; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(pad.x, pad.y, spec.range, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.globalAlpha = 0.28; ctx.fillStyle = spec.color;
        ctx.beginPath(); ctx.arc(pad.x, pad.y, 10, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
    if (state.paused && !state.benchmark) {
      ctx.fillStyle = "#07101688"; ctx.fillRect(0, 0, state.width, state.height);
      ctx.fillStyle = "#dce9df"; ctx.font = "600 21px 'Space Grotesk', sans-serif"; ctx.textAlign = "center";
      ctx.fillText("SIMULATION PAUSED", state.width / 2, state.height / 2);
      ctx.fillStyle = "#9caca5"; ctx.font = "9px monospace"; ctx.fillText("PRESS P TO RESUME", state.width / 2, state.height / 2 + 19);
    }
  }

  function frame(now) {
    if (!state.lastFrame) state.lastFrame = now;
    const rawElapsed = (now - state.lastFrame) / 1000;
    const elapsed = Math.min(rawElapsed, 0.1);
    state.lastFrame = now;
    state.frameTimes.push(rawElapsed * 1000);
    if (state.frameTimes.length > 240) state.frameTimes.shift();
    state.fpsFrames += 1;
    state.fpsElapsed += rawElapsed;
    if (state.fpsElapsed >= 0.4) {
      ui.simFps.textContent = `${Math.round(state.fpsFrames / state.fpsElapsed)} FPS`;
      state.fpsFrames = 0; state.fpsElapsed = 0;
    }
    if (state.benchmark) {
      state.accumulator += elapsed;
      let steps = 0;
      while (state.accumulator >= STEP && steps < 8) {
        updateBenchmark(STEP);
        state.accumulator -= STEP;
        steps += 1;
      }
      if (steps === 8) state.accumulator = 0;
    } else if (!state.paused && !state.gameOver) {
      state.accumulator += elapsed;
      const maxSteps = 8;
      let steps = 0;
      while (state.accumulator >= STEP && steps < maxSteps) {
        updateSimulation(STEP * state.speed);
        state.accumulator -= STEP;
        steps += 1;
      }
      if (steps === maxSteps) state.accumulator = 0;
    }
    state.uiTimer += elapsed;
    if (state.uiTimer > 0.16) { updateHud(); state.uiTimer = 0; }
    draw();
    requestAnimationFrame(frame);
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  function closestPad(x, y) {
    for (let i = 0; i < state.pads.length; i += 1) {
      const pad = state.pads[i];
      if (dist2(x, y, pad.x, pad.y) < 20 * 20) return i;
    }
    return -1;
  }

  function handleCanvasClick(event) {
    if (state.benchmark || state.gameOver) return;
    const [x, y] = canvasPoint(event);
    let tower = null, best = 18 * 18;
    for (let i = 0; i < state.towers.length; i += 1) {
      const candidate = state.towers[i];
      const distance = dist2(x, y, candidate.x, candidate.y);
      if (distance < best) { best = distance; tower = candidate; }
    }
    if (tower) { selectTower(tower); return; }
    const padIndex = closestPad(x, y);
    if (padIndex >= 0 && !state.pads[padIndex].tower) placeTower(padIndex);
    else if (state.selectedTower) selectTower(null);
  }

  function sellAtPoint(event) {
    event.preventDefault();
    if (state.benchmark) return;
    const [x, y] = canvasPoint(event);
    let tower = null, best = 22 * 22;
    for (let i = 0; i < state.towers.length; i += 1) {
      const candidate = state.towers[i], distance = dist2(x, y, candidate.x, candidate.y);
      if (distance < best) { best = distance; tower = candidate; }
    }
    if (tower) sellTower(tower);
  }

  function handlePointerMove(event) {
    const [x, y] = canvasPoint(event);
    state.hoverPad = closestPad(x, y);
  }

  function openManual() {
    ui.modalBackdrop.classList.remove("lab-open");
    ui.modalKicker.textContent = "FIELD MANUAL";
    ui.modalTitle.innerHTML = "Play smart.<br><span>Hold longer.</span>";
    ui.modalContent.innerHTML = `<p>Enemies travel the glowing route toward your core. Build on the marked pads; every turret chooses targets and attacks automatically.</p><div class="manual-grid"><div><b>01 — BUILD</b><span>Choose Pulse, Cannon, or Frost. Click an empty pad to deploy. Right-click a turret to sell it.</span></div><div><b>02 — UPGRADE</b><span>Select a deployed turret and invest salvage to improve its range and damage.</span></div><div><b>03 — SURVIVE</b><span>Deploy each wave when ready. Leaks cost core integrity; bosses arrive every tenth wave.</span></div><div><b>04 — ADAPT</b><span>Pulse excels at speed, Cannon punishes groups, and Frost slows the heaviest pushes.</span></div></div><p class="manual-note">No network connection required. Progress resets when the page is refreshed.</p>`;
    ui.modalBackdrop.classList.remove("hidden");
  }

  function openBenchmark() {
    ui.modalBackdrop.classList.add("lab-open");
    ui.modalKicker.textContent = "PERFORMANCE LAB";
    ui.modalTitle.innerHTML = "Find the <span>breaking point.</span>";
    ui.modalContent.innerHTML = `<p>Compare the same 5,000-hostile / 100-turret / 1,000-projectile workload. Reference checks every projectile against every enemy; grid mode adds broad-phase filtering; optimized also skips offscreen draws.</p><div class="bench-controls"><button class="bench-start" id="bench-start">▶ &nbsp; START STRESS TEST</button><div class="bench-switch"><button data-mode="reference" class="selected">REFERENCE</button><button data-mode="grid">GRID ONLY</button><button data-mode="optimized">OPTIMIZED</button></div><div class="bench-metrics"><div><small>ACTIVE WORKLOAD</small><b id="bench-workload">—</b></div><div><small>FRAME TIME / FPS</small><b id="bench-frame">—</b></div><div><small>95th-PERCENTILE FRAME</small><b id="bench-p95">—</b></div><div><small>CANDIDATES / FRAME</small><b id="bench-checks">—</b></div><div><small>FRAMES OVER 33 MS</small><b id="bench-slow">—</b></div><div><small>COLLISION RESULTS</small><b id="bench-hits">—</b></div></div><p class="bench-note">Toggle modes live; the exact same entities remain in the scene. Reference is a deliberately simple all-pairs comparison baseline, not a claim about an earlier measured build.</p><button class="bench-exit" id="bench-exit">← &nbsp; RETURN TO BATTLE</button></div>`;
    ui.modalBackdrop.classList.remove("hidden");
    document.getElementById("bench-start").addEventListener("click", startBenchmark);
    document.getElementById("bench-exit").addEventListener("click", () => { closeModal(); resetGame(); });
    document.querySelectorAll(".bench-switch button").forEach((button) => button.addEventListener("click", () => {
      state.benchMode = button.dataset.mode;
      document.querySelectorAll(".bench-switch button").forEach((item) => item.classList.toggle("selected", item === button));
      state.benchChecks = 0;
      showToast(`${state.benchMode === "reference" ? "REFERENCE" : state.benchMode === "grid" ? "GRID ONLY" : "OPTIMIZED"} MODE`, "warn");
    }));
  }

  function closeModal() {
    ui.modalBackdrop.classList.add("hidden");
    ui.modalBackdrop.classList.remove("lab-open");
  }

  function updateBenchmarkMetrics() {
    if (!state.benchmark) return;
    const frame = state.frameTimes.length ? state.frameTimes[state.frameTimes.length - 1] : 0;
    const sorted = state.frameTimes.slice().sort((a, b) => a - b);
    const p95 = sorted[Math.floor((sorted.length - 1) * 0.95)] || 0;
    const slow = state.frameTimes.length ? state.frameTimes.filter((duration) => duration > 33).length / state.frameTimes.length * 100 : 0;
    const workload = document.getElementById("bench-workload");
    if (!workload) return;
    workload.textContent = `${state.enemies.length.toLocaleString()} / ${state.towers.length} / ${state.projectiles.length.toLocaleString()}`;
    document.getElementById("bench-frame").textContent = `${frame.toFixed(1)} ms · ${frame ? Math.round(1000 / frame) : 0} FPS`;
    document.getElementById("bench-p95").textContent = `${p95.toFixed(1)} ms`;
    document.getElementById("bench-checks").textContent = state.benchChecks.toLocaleString();
    document.getElementById("bench-slow").textContent = `${slow.toFixed(1)}%`;
    document.getElementById("bench-hits").textContent = state.benchHitCount.toLocaleString();
  }

  function attachEvents() {
    new ResizeObserver(resize).observe(wrap);
    window.addEventListener("resize", resize, { passive: true });
    canvas.addEventListener("click", handleCanvasClick);
    canvas.addEventListener("contextmenu", sellAtPoint);
    canvas.addEventListener("pointermove", handlePointerMove);
    document.querySelectorAll(".tower-option").forEach((button) => button.addEventListener("click", () => setTowerType(button.dataset.tower)));
    document.getElementById("wave-button").addEventListener("click", startWave);
    document.getElementById("pause-button").addEventListener("click", () => setPause());
    document.getElementById("restart-button").addEventListener("click", () => { resetGame(); showToast("DEFENSE RESET"); });
    document.getElementById("overlay-restart").addEventListener("click", () => resetGame());
    document.querySelectorAll(".speed-switch button").forEach((button) => button.addEventListener("click", () => {
      state.speed = Number(button.dataset.speed);
      document.querySelectorAll(".speed-switch button").forEach((item) => item.classList.toggle("selected", item === button));
      showToast(`SIMULATION SPEED · ${state.speed}×`);
    }));
    document.getElementById("help-button").addEventListener("click", openManual);
    document.getElementById("benchmark-button").addEventListener("click", openBenchmark);
    document.getElementById("modal-close").addEventListener("click", closeModal);
    ui.modalBackdrop.addEventListener("click", (event) => { if (event.target === ui.modalBackdrop) closeModal(); });
    document.getElementById("sound-button").addEventListener("click", () => {
      state.sound = !state.sound;
      document.getElementById("sound-label").textContent = state.sound ? "SOUND ON" : "SOUND OFF";
      if (state.sound) playTone(520, 0.08);
    });
    window.addEventListener("keydown", (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.code === "Space") { event.preventDefault(); startWave(); }
      else if (event.key.toLowerCase() === "p") setPause();
      else if (event.key.toLowerCase() === "r") { resetGame(); showToast("DEFENSE RESET"); }
      else if (event.key === "Escape") closeModal();
      else if (event.key === "1") setTowerType("pulse");
      else if (event.key === "2") setTowerType("cannon");
      else if (event.key === "3") setTowerType("frost");
    });
  }

  function benchmarkUiLoop() {
    updateBenchmarkMetrics();
    window.setTimeout(benchmarkUiLoop, 180);
  }

  resize();
  attachEvents();
  updateHud();
  requestAnimationFrame(frame);
  benchmarkUiLoop();
})();
