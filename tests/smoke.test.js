"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

class FakeElement {
  constructor(id = "") {
    this.id = id;
    this._innerHTML = "";
    this.style = {};
    this.dataset = {};
    this.attributes = {};
    this.listeners = new Map();
    this.classes = new Set();
    this.classList = {
      add: (...names) => names.forEach((name) => this.classes.add(name)),
      remove: (...names) => names.forEach((name) => this.classes.delete(name)),
      contains: (name) => this.classes.has(name),
      toggle: (name, force) => {
        const enabled = force === undefined ? !this.classes.has(name) : force;
        if (enabled) this.classes.add(name);
        else this.classes.delete(name);
        return enabled;
      },
    };
    this.emptySelection = new FakeElementRef();
  }

  get innerHTML() {
    return this._innerHTML;
  }

  set innerHTML(value) {
    this._innerHTML = value;
    if (this.onInnerHTML) this.onInnerHTML(value);
  }

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  getBoundingClientRect() {
    return this.id === "canvas-wrap"
      ? { width: 960, height: 520, left: 0, top: 0 }
      : { width: 960, height: 520, left: 0, top: 0 };
  }

  querySelector(selector) {
    if (selector === ".empty-selection") return this.emptySelection;
    return new FakeElement(selector);
  }

  fire(type, event = {}) {
    const listener = this.listeners.get(type);
    if (listener) listener({ target: this, preventDefault() {}, ...event });
  }
}

class FakeElementRef {
  constructor() {
    this.classes = new Set();
    this.classList = {
      add: (name) => this.classes.add(name),
      remove: (name) => this.classes.delete(name),
      contains: (name) => this.classes.has(name),
    };
  }
}

function createBrowserHarness() {
  const elements = new Map();
  const rafQueue = [];
  const context = new Proxy({}, {
    get(target, key) {
      if (key === "createRadialGradient") return () => ({ addColorStop() {} });
      if (!(key in target)) target[key] = () => {};
      return target[key];
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  const canvas = new FakeElement("game-canvas");
  canvas.getContext = () => context;
  const wrap = new FakeElement("canvas-wrap");
  elements.set("game-canvas", canvas);
  elements.set("canvas-wrap", wrap);
  const towerOptions = ["pulse", "cannon", "frost"].map((type) => {
    const element = new FakeElement(type);
    element.dataset.tower = type;
    return element;
  });
  const speedOptions = [1, 2, 3].map((speed) => {
    const element = new FakeElement(String(speed));
    element.dataset.speed = String(speed);
    return element;
  });
  let benchmarkModes = [];
  const modalContent = new FakeElement("modal-content");
  modalContent.onInnerHTML = (html) => {
    for (const match of html.matchAll(/id="([^"]+)"/g)) {
      if (!elements.has(match[1])) elements.set(match[1], new FakeElement(match[1]));
    }
    benchmarkModes = [...html.matchAll(/data-mode="([^"]+)"/g)].map((match) => {
      const element = new FakeElement(match[1]);
      element.dataset.mode = match[1];
      return element;
    });
  };
  elements.set("modal-content", modalContent);
  const selection = new FakeElement("selection-panel");
  selection.emptySelection = new FakeElementRef();
  elements.set("selection-panel", selection);
  const selectedDetails = new FakeElement("selected-details");
  selectedDetails.querySelector = () => new FakeElement("action-button");
  elements.set("selected-details", selectedDetails);
  const document = {
    body: new FakeElement("body"),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    querySelectorAll(selector) {
      if (selector === ".tower-option") return towerOptions;
      if (selector === ".speed-switch button") return speedOptions;
      if (selector === ".bench-switch button") return benchmarkModes;
      return [];
    },
    createElement() {
      const offscreen = new FakeElement("offscreen");
      offscreen.getContext = () => context;
      return offscreen;
    },
  };
  const window = {
    devicePixelRatio: 1,
    addEventListener() {},
    setTimeout() {},
  };
  const sandbox = {
    document,
    window,
    ResizeObserver: class { observe() {} },
    requestAnimationFrame(callback) { rafQueue.push(callback); },
    console,
    Math,
    Int32Array,
    HTMLInputElement: class {},
    HTMLTextAreaElement: class {},
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "game.js"), "utf8"), sandbox);
  return {
    canvas,
    elements,
    towerOptions,
    speedOptions,
    benchmarkModes: () => benchmarkModes,
    tick(duration, frameLength = 17) {
      const frames = Math.ceil(duration / frameLength);
      let now = 16;
      for (let i = 0; i < frames; i += 1) {
        const callback = rafQueue.shift();
        assert.ok(callback, "the game should schedule its next animation frame");
        callback(now);
        now += frameLength;
      }
    },
  };
}

test("builds, selects, and sells a tower through the battlefield controls", () => {
  const game = createBrowserHarness();
  game.elements.get("sound-button").fire("click");

  game.canvas.fire("click", { clientX: 96, clientY: 239.2 });
  assert.equal(game.elements.get("gold-value").textContent, 200);
  assert.equal(game.elements.get("tower-count").textContent, "01");

  game.canvas.fire("contextmenu", { clientX: 96, clientY: 239.2 });
  assert.equal(game.elements.get("gold-value").textContent, 258);
  assert.equal(game.elements.get("tower-count").textContent, "00");
});

test("deploys a wave, respects pause, and resets its campaign state", () => {
  const game = createBrowserHarness();
  game.elements.get("sound-button").fire("click");
  game.elements.get("wave-button").fire("click");
  game.tick(1200);
  assert.equal(game.elements.get("wave-value").textContent, "01");
  const enemiesDuringWave = game.elements.get("enemy-count").textContent;
  assert.notEqual(enemiesDuringWave, "000");

  game.elements.get("pause-button").fire("click");
  game.tick(1000);
  assert.equal(game.elements.get("enemy-count").textContent, enemiesDuringWave);

  game.elements.get("restart-button").fire("click");
  assert.equal(game.elements.get("health-value").textContent, 100);
  assert.equal(game.elements.get("gold-value").textContent, 280);
  assert.equal(game.elements.get("tower-count").textContent, "00");
  assert.match(game.elements.get("pause-button").innerHTML, /PAUSE/);
});

test("runs a live performance scene with the full required entity counts", () => {
  const game = createBrowserHarness();
  game.elements.get("sound-button").fire("click");
  game.elements.get("benchmark-button").fire("click");
  game.elements.get("bench-start").fire("click");
  assert.equal(game.elements.get("enemy-count").textContent, "5000");
  assert.equal(game.elements.get("tower-count").textContent, "100");
  assert.equal(game.benchmarkModes().length, 3);

  game.benchmarkModes()[1].fire("click");
  game.tick(34);
});

test("supports three distinct towers and three simulation speeds", () => {
  const game = createBrowserHarness();
  for (const option of game.towerOptions) option.fire("click");
  assert.equal(game.elements.get("gold-value").textContent, 280);
  for (const option of game.speedOptions) option.fire("click");
  assert.deepEqual(game.speedOptions.map((option) => option.classes.has("selected")), [false, false, true]);
});
