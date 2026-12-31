#!/usr/bin/env node
// Zero-dependency batch evidence capture for design prototypes.
// Drives a local Chromium via the DevTools Protocol: screenshots + mechanical [A] asserts
// + measurable craft lint [C] + contact sheets. Node >= 22 (global WebSocket).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HELP = `Usage: node capture.mjs --config <scenes.json> [options]

Options:
  --config <file>     Scenes config (JSON, // and /* */ comments allowed). Required (except --ledger --dry-run).
  --ledger <file>     Optional UI compilation contract (ledger.json) for pre-code & live Chromium checks.
  --out <dir>         Output dir (default: config "out", else <config dir>/.capture).
  --only <list>       Comma list of scene names or prefix globs (e.g. detail-*,modal); merges into report.
  --list              Print scene names and exit.
  --dry-run           Validate config/ledger and print resolved scenes; no browser needed.
  --browser <path>    Chromium/Chrome/Edge executable (or env CAPTURE_BROWSER).
  --no-lint           Skip [C] craft lint; keep [A] asserts.
  --sheet-size <n>    Tiles per contact sheet (default 9, 3 columns, max 60).
  --help, -h          Show this help (always use --help instead of reading source).

Minimal scenes.json:
  {
    "baseUrl": "prototype/index.html",
    "out": ".capture",
    "viewport": { "width": 1280, "height": 800, "deviceScaleFactor": 2, "mobile": false },
    "colorScheme": "light",
    "critical": ["#hero", ".primary-cta"],
    "gutter": 12,
    "bleed": [".full-bleed-banner"],
    "tokens": "auto",
    "scenes": [
      { "name": "home-default", "fullPage": true },
      { "name": "hero-closeup", "clip": ".hero-card" },
      { "name": "modal-open", "steps": [
          { "click": "#open-modal" },
          { "waitFor": ".modal.is-open" },
          { "assert": "document.querySelectorAll('.row').length >= 3", "why": "settled decision" }
        ] }
    ]
  }

Scene keys: name (required, [A-Za-z0-9._-]), url (relative/?query/#hash/abs), viewport, colorScheme ("light"|"dark"),
  fullPage (bool; auto-docks bottom position:fixed bars to doc bottom during PNG capture and restores before audit; opt out with [data-capture-keep-fixed]),
  clip (CSS selector string; shoots high-DPI close-up at viewport.deviceScaleFactor), critical, steps.
Config keys: baseUrl, out, viewport (default 390x844@2 mobile:true), colorScheme, critical, ignore, gutter (default 12),
  bleed (selectors exempt from edge-hug; also [data-bleed]; bounded physical objects <45% viewport use [data-artifact-zone]), tokens ("auto" [default] | true | false | {"sheets":["tokens.css"]}).

Step keywords (one action per step; optional "timeout" ms, default 5000):
  {"waitFor": "<css>"}                        Wait until selector exists and is visible.
  {"click": "<css>"}                          Scroll into view & click center (falls back to .click() with [C] if covered).
  {"fill": ["<css>", "<text>"]}               Focus & replace input/textarea/contenteditable, or select <option>.
  {"press": "<key>"}                          Key or combo: Enter, Escape, Tab, ArrowDown, Space, Ctrl+K, Shift+Tab...
  {"scroll": 400 | "<css>" | ["<css>", 400]}  Scroll window by px, scroll element into view, or scroll container by px.
  {"hover": "<css>"}                          Move mouse pointer to element center.
  {"wait": <ms>}                              Sleep 0..60000 ms.
  {"eval": "<js expr>"}                       Evaluate JS expression (awaited if Promise).
  {"assert": "<js expr>", "why": "<settled decision>"}
                                              Falsy or throwing -> [A] decision-assert; later steps still run.

Checks:
  [A] Hard fail (must be 0): console/page error, request-failed, broken-image, placeholder-text, overflow-x,
      viewport-meta, overlap-critical, overlap-control (modal-layer aware), edge-hug, top-safe-area, rail-inset, step-failed, decision-assert,
      plus --ledger contract rules: ledger-no-scroll, ledger-fake-status-bar, ledger-enclosed-boxes, ledger-geometry,
      ledger-fact-ownership, ledger-focus-contrast, ledger-adjacent-dark-blocks, ledger-action-gating, ledger-font-weight,
      ledger-chart-interior, ledger-anchor-continuity.
  [C] Craft lint (fix or justify): font-sizes, type-half-step, type-hero-jump, type-weight-imbalance, card-void-stretch,
      uncaptured-scroll, cjk-measure, cjk-leading, cjk-italic, cjk-latin-font-stack, hairline-borders, nested-cards, concentric-radius,
      corner-mismatch, axis-near-miss, sibling-gap-mismatch, icon-fill, touch-target, contrast, gray-temperature, accent-budget,
      dark-pure-contrast, transition-all, fe-turbulence, text-clip, ellipsis-clip, modal-focus-close, focus-outline-none, tabular-nums, off-token.

Exit codes: 0 no [A] in scenes shot this run | 1 at least one [A] (or ledger static conflict) | 2 usage/config error | 3 browser not found / launch failure.
Outputs: <scene>.png, report.json, report.md, contact-sheet-<n>.png.`;

const STEP_KEYS = ["waitFor", "click", "fill", "press", "scroll", "hover", "wait", "eval", "assert"];
const STEP_OPTS = new Set(["timeout", "why"]);
const STEP_TIMEOUT = 5000;

// ---------- args / config ----------
function parseArgs(argv) {
  const a = { sheetSize: 9, lint: true };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const val = () => {
      const v = argv[++i];
      if (v === undefined) throw new UsageError(`Missing value for ${k}`);
      return v;
    };
    if (k === "--config") a.config = val();
    else if (k === "--ledger") a.ledger = val();
    else if (k === "--out") a.out = val();
    else if (k === "--only") a.only = val().split(",").map((s) => s.trim()).filter(Boolean);
    else if (k === "--list") a.list = true;
    else if (k === "--dry-run") a.dryRun = true;
    else if (k === "--browser") a.browser = val();
    else if (k === "--no-lint") a.lint = false;
    else if (k === "--sheet-size") {
      a.sheetSize = Number.parseInt(val(), 10);
      if (!(a.sheetSize >= 1 && a.sheetSize <= 60)) throw new UsageError("--sheet-size must be 1..60");
    } else if (k === "--help" || k === "-h") a.help = true;
    else throw new UsageError(`Unknown option: ${k}`);
  }
  return a;
}

class UsageError extends Error {}
class BrowserError extends Error {}

function stripJsonComments(src) {
  let out = "";
  let inStr = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const nx = src[i + 1];
    if (inStr) {
      out += ch;
      if (ch === "\\") out += src[++i] ?? "";
      else if (ch === '"') inStr = false;
    } else if (ch === '"') {
      inStr = true;
      out += ch;
    } else if (ch === "/" && nx === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      out += "\n";
    } else if (ch === "/" && nx === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? src.length : end + 1;
    } else out += ch;
  }
  return out;
}

const isAbsUrl = (s) => /^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[a-z]:[\\/]/i.test(s);

function resolveBase(base, configDir) {
  if (!base) return null;
  return isAbsUrl(base) ? base : pathToFileURL(path.resolve(configDir, base)).href;
}

function resolveSceneUrl(u, baseUrl, configDir) {
  if (!u) return baseUrl;
  if (isAbsUrl(u)) return u;
  if (/^[a-z]:[\\/]/i.test(u) || path.isAbsolute(u)) return pathToFileURL(u).href;
  if (!baseUrl) {
    if (u.startsWith("?") || u.startsWith("#")) return null;
    return pathToFileURL(path.resolve(configDir, u)).href;
  }
  const b = new URL(baseUrl);
  if (u.startsWith("?")) {
    b.search = u;
    b.hash = "";
    return b.href;
  }
  if (u.startsWith("#")) {
    b.hash = u;
    return b.href;
  }
  return new URL(u, b).href;
}

function validateViewport(vp, where, errs) {
  if (vp === undefined) return;
  if (!vp || typeof vp !== "object") return errs.push(`${where}.viewport must be an object`);
  for (const k of ["width", "height"]) {
    if (vp[k] !== undefined && !(Number.isInteger(vp[k]) && vp[k] >= 100 && vp[k] <= 4000)) errs.push(`${where}.viewport.${k} must be an integer 100..4000`);
  }
  if (vp.deviceScaleFactor !== undefined && !(vp.deviceScaleFactor > 0 && vp.deviceScaleFactor <= 4)) errs.push(`${where}.viewport.deviceScaleFactor must be 0..4`);
  if (vp.mobile !== undefined && typeof vp.mobile !== "boolean") errs.push(`${where}.viewport.mobile must be boolean`);
}

function validateStep(step, where, errs) {
  if (!step || typeof step !== "object" || Array.isArray(step)) return errs.push(`${where} must be an object`);
  const keys = Object.keys(step).filter((k) => !STEP_OPTS.has(k));
  if (keys.length !== 1 || !STEP_KEYS.includes(keys[0])) return errs.push(`${where} needs exactly one action of ${STEP_KEYS.join("/")} (got ${keys.join(",") || "none"})`);
  if (step.timeout !== undefined && !(Number.isFinite(step.timeout) && step.timeout > 0)) errs.push(`${where}.timeout must be a positive number`);
  const k = keys[0];
  if (step.why !== undefined && (k !== "assert" || typeof step.why !== "string")) errs.push(`${where}.why is only valid on an assert step and must be a string`);
  const v = step[k];
  const str = typeof v === "string" && v.length > 0;
  if (["waitFor", "click", "hover", "press", "eval", "assert"].includes(k) && !str) errs.push(`${where}.${k} must be a non-empty string`);
  if (k === "fill" && !(Array.isArray(v) && v.length === 2 && typeof v[0] === "string" && typeof v[1] === "string")) errs.push(`${where}.fill must be [selector, text]`);
  if (k === "wait" && !(Number.isFinite(v) && v >= 0 && v <= 60000)) errs.push(`${where}.wait must be ms 0..60000`);
  if (k === "scroll" && !(str || Number.isFinite(v) || (Array.isArray(v) && v.length === 2 && typeof v[0] === "string" && Number.isFinite(v[1])))) errs.push(`${where}.scroll must be selector | number | [selector, number]`);
}

function loadConfig(file) {
  const abs = path.resolve(file);
  let raw;
  try {
    raw = fs.readFileSync(abs, "utf8");
  } catch (e) {
    throw new UsageError(`Cannot read config: ${abs} (${e.code || e.message})`);
  }
  let cfg;
  try {
    cfg = JSON.parse(stripJsonComments(raw.replace(/^\uFEFF/, "")));
  } catch (e) {
    throw new UsageError(`Invalid JSON in ${abs}: ${e.message}`);
  }
  const errs = [];
  const dir = path.dirname(abs);
  if (!cfg || typeof cfg !== "object") throw new UsageError("Config must be a JSON object");
  if (cfg.baseUrl !== undefined && typeof cfg.baseUrl !== "string") errs.push("baseUrl must be a string");
  if (cfg.out !== undefined && typeof cfg.out !== "string") errs.push("out must be a string");
  validateViewport(cfg.viewport, "config", errs);
  const schemeOk = (s) => s === undefined || s === "light" || s === "dark";
  if (!schemeOk(cfg.colorScheme)) errs.push('colorScheme must be "light" | "dark"');
  for (const k of ["critical", "ignore", "bleed"]) {
    if (cfg[k] !== undefined && !(Array.isArray(cfg[k]) && cfg[k].every((s) => typeof s === "string" && s))) errs.push(`${k} must be an array of selectors`);
  }
  if (cfg.gutter !== undefined && !(Number.isFinite(cfg.gutter) && cfg.gutter >= 0 && cfg.gutter <= 64)) errs.push("gutter must be a number 0..64 (px)");
  const tokOk =
    cfg.tokens === undefined ||
    cfg.tokens === "auto" ||
    typeof cfg.tokens === "boolean" ||
    (cfg.tokens && typeof cfg.tokens === "object" && !Array.isArray(cfg.tokens) && Array.isArray(cfg.tokens.sheets) && cfg.tokens.sheets.length > 0 && cfg.tokens.sheets.every((x) => typeof x === "string" && x));
  if (!tokOk) errs.push('tokens must be "auto" | true | false | {"sheets": ["url substring", ...]}');
  if (!Array.isArray(cfg.scenes) || cfg.scenes.length === 0) errs.push("scenes must be a non-empty array");
  const baseUrl = typeof cfg.baseUrl === "string" ? resolveBase(cfg.baseUrl, dir) : null;
  const names = new Set();
  const scenes = [];
  (Array.isArray(cfg.scenes) ? cfg.scenes : []).forEach((s, i) => {
    const w = `scenes[${i}]`;
    if (!s || typeof s !== "object") return errs.push(`${w} must be an object`);
    if (typeof s.name !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(s.name)) errs.push(`${w}.name must match [A-Za-z0-9][A-Za-z0-9._-]* (used as file name)`);
    else if (names.has(s.name)) errs.push(`${w}.name duplicated: ${s.name}`);
    names.add(s.name);
    if (s.url !== undefined && typeof s.url !== "string") errs.push(`${w}.url must be a string`);
    validateViewport(s.viewport, w, errs);
    if (!schemeOk(s.colorScheme)) errs.push(`${w}.colorScheme must be "light" | "dark"`);
    if (s.steps !== undefined && !Array.isArray(s.steps)) errs.push(`${w}.steps must be an array`);
    (Array.isArray(s.steps) ? s.steps : []).forEach((st, j) => validateStep(st, `${w}.steps[${j}]`, errs));
    if (s.fullPage !== undefined && typeof s.fullPage !== "boolean") errs.push(`${w}.fullPage must be boolean`);
    if (s.clip !== undefined && typeof s.clip !== "string") errs.push(`${w}.clip must be a selector string`);
    if (s.critical !== undefined && !(Array.isArray(s.critical) && s.critical.every((x) => typeof x === "string" && x))) errs.push(`${w}.critical must be an array of selectors`);
    let url = null;
    try {
      url = resolveSceneUrl(s.url, baseUrl, dir);
    } catch (e) {
      errs.push(`${w}.url cannot be resolved: ${e.message}`);
    }
    if (!url && typeof s.name === "string") errs.push(`${w}: no url (set baseUrl or scene url)`);
    const vp = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, ...(cfg.viewport || {}), ...(s.viewport || {}) };
    scenes.push({
      name: s.name,
      url,
      viewport: vp,
      colorScheme: s.colorScheme || cfg.colorScheme || "light",
      steps: Array.isArray(s.steps) ? s.steps : [],
      fullPage: !!s.fullPage,
      clip: s.clip || null,
      critical: [...(cfg.critical || []), ...(s.critical || [])],
      ignore: [...(cfg.ignore || [])],
      bleed: [...(cfg.bleed || [])],
      gutter: cfg.gutter ?? 12,
      tokens: cfg.tokens === undefined ? "auto" : cfg.tokens,
    });
  });
  if (errs.length) throw new UsageError(`Config errors in ${abs}:\n  - ${errs.join("\n  - ")}`);
  return { file: abs, dir, out: cfg.out ? path.resolve(dir, cfg.out) : path.join(dir, ".capture"), scenes };
}

function selectScenes(scenes, only) {
  if (!only) return scenes;
  const picked = new Set();
  for (const pat of only) {
    const re = new RegExp(`^${pat.replace(/[.+^${}()|[\]\\?]/g, "\\$&").replace(/\*/g, ".*")}$`);
    const hit = scenes.filter((s) => re.test(s.name));
    if (!hit.length) throw new UsageError(`--only pattern matched no scene: ${pat}`);
    hit.forEach((s) => picked.add(s.name));
  }
  return scenes.filter((s) => picked.has(s.name));
}

const LEDGER_RELATIONS = new Set(["same-row", "right-of", "above", "left-aligned"]);
const LEDGER_ROLES = new Set(["focus", "context", "action", "chrome"]);
const LEDGER_SURFACES = new Set(["canvas", "elevated", "tint", "sunken", "solid", "solid-heavy"]);

function loadLedger(file) {
  const abs = path.resolve(file);
  let raw;
  try {
    raw = fs.readFileSync(abs, "utf8");
  } catch (e) {
    throw new UsageError(`Cannot read ledger: ${abs} (${e.code || e.message})`);
  }
  let data;
  try {
    data = JSON.parse(stripJsonComments(raw.replace(/^\uFEFF/, "")));
  } catch (e) {
    throw new UsageError(`Invalid JSON in ledger ${abs}: ${e.message}`);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new UsageError("Ledger must be a JSON object");
  const errs = [];
  if (data.version !== 1) errs.push("version must be 1");
  const strArr = (v) => Array.isArray(v) && v.every((x) => typeof x === "string" && x.length > 0);
  if (data.stage !== undefined) {
    const st = data.stage;
    if (!st || typeof st !== "object" || Array.isArray(st)) errs.push("stage must be an object");
    else {
      validateViewport(st.viewport, "ledger.stage", errs);
      for (const bk of ["noScroll", "forbidFakeStatusBar"]) if (st[bk] !== undefined && typeof st[bk] !== "boolean") errs.push(`stage.${bk} must be boolean`);
      if (st.polarity !== undefined && st.polarity !== "light" && st.polarity !== "dark") errs.push('stage.polarity must be "light" | "dark"');
      if (st.maxEnclosedBoxes !== undefined && !(Number.isInteger(st.maxEnclosedBoxes) && st.maxEnclosedBoxes >= 0)) errs.push("stage.maxEnclosedBoxes must be a non-negative integer");
      if (st.primaryCta !== undefined && typeof st.primaryCta !== "string") errs.push("stage.primaryCta must be a string");
    }
  }
  if (data.slots !== undefined) {
    if (!Array.isArray(data.slots)) errs.push("slots must be an array");
    else data.slots.forEach((sl, i) => {
      const w = `slots[${i}]`;
      if (!sl || typeof sl !== "object") return errs.push(`${w} must be an object`);
      if (typeof sl.id !== "string" || !sl.id) errs.push(`${w}.id must be a non-empty string`);
      if (typeof sl.selector !== "string" || !sl.selector) errs.push(`${w}.selector must be a non-empty string`);
      if (sl.role !== undefined && !LEDGER_ROLES.has(sl.role)) errs.push(`${w}.role must be focus|context|action|chrome`);
      if (sl.surface !== undefined && !LEDGER_SURFACES.has(sl.surface)) errs.push(`${w}.surface must be canvas|elevated|tint|sunken|solid|solid-heavy`);
      if (sl.scenes !== undefined && !strArr(sl.scenes)) errs.push(`${w}.scenes must be an array of non-empty strings`);
    });
  }
  if (data.geometry !== undefined) {
    if (!Array.isArray(data.geometry)) errs.push("geometry must be an array");
    else data.geometry.forEach((g, i) => {
      const w = `geometry[${i}]`;
      if (!g || typeof g !== "object") return errs.push(`${w} must be an object`);
      if (!LEDGER_RELATIONS.has(g.relation)) errs.push(`${w}.relation must be same-row|right-of|above|left-aligned`);
      if (typeof g.a !== "string" || !g.a || typeof g.b !== "string" || !g.b) errs.push(`${w}.a and ${w}.b must be non-empty selectors`);
      if (g.scenes !== undefined && !strArr(g.scenes)) errs.push(`${w}.scenes must be string[]`);
    });
  }
  if (data.facts !== undefined) {
    if (!Array.isArray(data.facts)) errs.push("facts must be an array");
    else data.facts.forEach((f, i) => {
      const w = `facts[${i}]`;
      if (!f || typeof f !== "object") return errs.push(`${w} must be an object`);
      if (typeof f.pattern !== "string" || !f.pattern) errs.push(`${w}.pattern must be a non-empty regex string`);
      else { try { new RegExp(f.pattern, f.flags || "giu"); } catch (e) { errs.push(`${w}.pattern invalid regex: ${e.message}`); } }
      if (f.owner !== undefined && (typeof f.owner !== "string" || !f.owner)) errs.push(`${w}.owner must be a non-empty selector`);
      if (f.minOccurrences !== undefined && !(Number.isInteger(f.minOccurrences) && f.minOccurrences >= 0)) errs.push(`${w}.minOccurrences must be a non-negative integer`);
      if (f.maxOccurrences !== undefined && !(Number.isInteger(f.maxOccurrences) && f.maxOccurrences >= 0)) errs.push(`${w}.maxOccurrences must be a non-negative integer`);
      if (f.forbidIn !== undefined && !strArr(f.forbidIn)) errs.push(`${w}.forbidIn must be string[]`);
      if (f.scenes !== undefined && !strArr(f.scenes)) errs.push(`${w}.scenes must be string[]`);
    });
  }
  if (data.focusGroups !== undefined) {
    if (!Array.isArray(data.focusGroups)) errs.push("focusGroups must be an array");
    else data.focusGroups.forEach((fg, i) => {
      const w = `focusGroups[${i}]`;
      if (!fg || typeof fg !== "object") return errs.push(`${w} must be an object`);
      if (typeof fg.item !== "string" || !fg.item) errs.push(`${w}.item must be a non-empty selector`);
      if (fg.active !== undefined && (typeof fg.active !== "string" || !fg.active)) errs.push(`${w}.active must be a non-empty selector`);
      if (fg.maxInactiveLines !== undefined && !(Number.isInteger(fg.maxInactiveLines) && fg.maxInactiveLines >= 1)) errs.push(`${w}.maxInactiveLines must be an integer >= 1`);
      if (fg.maxActiveLines !== undefined && !(Number.isInteger(fg.maxActiveLines) && fg.maxActiveLines >= 1)) errs.push(`${w}.maxActiveLines must be an integer >= 1`);
      if (fg.minContrastChannels !== undefined && !(Number.isInteger(fg.minContrastChannels) && fg.minContrastChannels >= 1 && fg.minContrastChannels <= 3)) errs.push(`${w}.minContrastChannels must be an integer 1..3`);
      if (fg.scenes !== undefined && !strArr(fg.scenes)) errs.push(`${w}.scenes must be string[]`);
    });
  }
  if (data.surfaces !== undefined) {
    const sf = data.surfaces;
    if (!sf || typeof sf !== "object" || Array.isArray(sf)) errs.push("surfaces must be an object");
    else {
      if (sf.forbidAdjacentDarkBlocks !== undefined && typeof sf.forbidAdjacentDarkBlocks !== "boolean") errs.push("surfaces.forbidAdjacentDarkBlocks must be boolean");
      if (sf.minDarkBlockGapPx !== undefined && !(Number.isFinite(sf.minDarkBlockGapPx) && sf.minDarkBlockGapPx >= 0)) errs.push("surfaces.minDarkBlockGapPx must be >= 0");
      if (sf.maxFontWeight !== undefined && !(Number.isInteger(sf.maxFontWeight) && sf.maxFontWeight >= 100 && sf.maxFontWeight <= 900)) errs.push("surfaces.maxFontWeight must be 100..900");
    }
  }
  if (data.charts !== undefined) {
    if (!Array.isArray(data.charts)) errs.push("charts must be an array");
    else data.charts.forEach((ch, i) => {
      const w = `charts[${i}]`;
      if (!ch || typeof ch !== "object") return errs.push(`${w} must be an object`);
      if (typeof ch.selector !== "string" || !ch.selector) errs.push(`${w}.selector must be a non-empty selector`);
      if (ch.maxInteriorLabels !== undefined && !(Number.isInteger(ch.maxInteriorLabels) && ch.maxInteriorLabels >= 0)) errs.push(`${w}.maxInteriorLabels must be a non-negative integer`);
      if (ch.scenes !== undefined && !strArr(ch.scenes)) errs.push(`${w}.scenes must be string[]`);
    });
  }
  if (data.states !== undefined) {
    if (!data.states || typeof data.states !== "object" || Array.isArray(data.states)) errs.push("states must be an object map");
    else for (const [sk, sv] of Object.entries(data.states)) {
      if (!sv || typeof sv !== "object" || Array.isArray(sv)) { errs.push(`states.${sk} must be an object`); continue; }
      if (sv.requiresAction !== undefined && typeof sv.requiresAction !== "boolean") errs.push(`states.${sk}.requiresAction must be boolean`);
      if (sv.polarity !== undefined && sv.polarity !== "light" && sv.polarity !== "dark") errs.push(`states.${sk}.polarity must be "light" | "dark"`);
      if (sv.allowScroll !== undefined && typeof sv.allowScroll !== "boolean") errs.push(`states.${sk}.allowScroll must be boolean`);
      if (sv.maxEnclosedBoxes !== undefined && !(Number.isInteger(sv.maxEnclosedBoxes) && sv.maxEnclosedBoxes >= 0)) errs.push(`states.${sk}.maxEnclosedBoxes must be a non-negative integer`);
      if (sv.primaryCta !== undefined && typeof sv.primaryCta !== "string") errs.push(`states.${sk}.primaryCta must be string`);
      if (sv.anchors !== undefined && !strArr(sv.anchors)) errs.push(`states.${sk}.anchors must be string[]`);
      if (sv.anchorBase !== undefined && typeof sv.anchorBase !== "string") errs.push(`states.${sk}.anchorBase must be string`);
      if (sv.maxAnchorShiftPx !== undefined && !(Number.isFinite(sv.maxAnchorShiftPx) && sv.maxAnchorShiftPx >= 0)) errs.push(`states.${sk}.maxAnchorShiftPx must be >= 0`);
    }
  }
  if (errs.length) throw new UsageError(`Ledger errors in ${abs}:\n  - ${errs.join("\n  - ")}`);

  // Pre-code static contradiction checks (caught before writing a single line of HTML)
  const staticConflicts = [];
  if (data.states && Array.isArray(data.slots)) {
    for (const [sc, st] of Object.entries(data.states)) {
      if (st.requiresAction !== false) continue;
      for (const sl of data.slots) {
        if (sl.role !== "action" || sl.surface !== "solid-heavy") continue;
        const applies = !sl.scenes || sl.scenes.includes(sc);
        if (applies) {
          staticConflicts.push(`state "${sc}" declares requiresAction=false, but slot "${sl.id}" (${sl.selector}) registers a solid-heavy action block in this state`);
        }
      }
    }
  }
  return { file: abs, data, staticConflicts };
}

// ---------- browser discovery / launch ----------
function exists(p) {
  try {
    return !!p && fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function playwrightCandidates() {
  const roots = [];
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) roots.push(process.env.PLAYWRIGHT_BROWSERS_PATH);
  const home = os.homedir();
  if (process.platform === "win32") roots.push(path.join(process.env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "ms-playwright"));
  else if (process.platform === "darwin") roots.push(path.join(home, "Library", "Caches", "ms-playwright"));
  else roots.push(path.join(home, ".cache", "ms-playwright"));
  const rel = {
    chromium: ["chrome-win64/chrome.exe", "chrome-win/chrome.exe", "chrome-linux64/chrome", "chrome-linux/chrome", "chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium", "chrome-mac/Chromium.app/Contents/MacOS/Chromium", "chrome-mac-x64/Chromium.app/Contents/MacOS/Chromium"],
    chromium_headless_shell: ["chrome-headless-shell-win64/chrome-headless-shell.exe", "chrome-win/headless_shell.exe", "chrome-headless-shell-linux64/chrome-headless-shell", "chrome-linux/headless_shell", "chrome-headless-shell-mac-arm64/chrome-headless-shell", "chrome-headless-shell-mac-x64/chrome-headless-shell"],
  };
  const out = [];
  for (const root of roots) {
    let entries = [];
    try {
      entries = fs.readdirSync(root);
    } catch {
      continue;
    }
    for (const kind of ["chromium", "chromium_headless_shell"]) {
      const dirs = entries
        .filter((e) => new RegExp(`^${kind}-\\d+$`).test(e))
        .sort((x, y) => Number(y.split("-").pop()) - Number(x.split("-").pop()));
      for (const d of dirs) for (const r of rel[kind]) out.push(path.join(root, d, r));
    }
  }
  return out;
}

function findBrowser(explicit) {
  const forced = explicit || process.env.CAPTURE_BROWSER;
  if (forced) return { path: exists(forced) ? forced : null, forced };
  const c = [];
  const env = process.env;
  if (process.platform === "win32") {
    for (const base of [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter(Boolean)) {
      c.push(path.join(base, "Google/Chrome/Application/chrome.exe"), path.join(base, "Microsoft/Edge/Application/msedge.exe"), path.join(base, "Chromium/Application/chrome.exe"));
    }
  } else if (process.platform === "darwin") {
    c.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge");
  } else {
    for (const dir of (env.PATH || "").split(path.delimiter)) {
      for (const n of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "microsoft-edge-stable"]) c.push(path.join(dir, n));
    }
  }
  c.push(...playwrightCandidates());
  return { path: c.find(exists) || null };
}

const BROWSER_HINT = `Set a Chromium-based browser explicitly, e.g.
  PowerShell: $env:CAPTURE_BROWSER = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
  bash:       export CAPTURE_BROWSER=/usr/bin/chromium
or pass --browser <path>. Any Chrome / Edge / Chromium / Playwright chromium works.`;

let active = null; // { child, profile }

function cleanupSync() {
  if (!active) return;
  const { child, profile } = active;
  active = null;
  try {
    if (child && child.exitCode === null) {
      if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
      else child.kill("SIGKILL");
    }
  } catch {}
  try {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }); // temp profile only
  } catch {}
}
process.on("exit", cleanupSync);
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    cleanupSync();
    process.exit(130);
  });
}

async function launchBrowser(exe) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "design-capture-"));
  const headlessShell = /headless/i.test(path.basename(exe));
  const args = [
    headlessShell ? "--headless" : "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-sync",
    "--disable-component-update",
    "--hide-scrollbars",
    "--mute-audio",
    "--allow-file-access-from-files",
    "about:blank",
  ];
  let child;
  try {
    child = spawn(exe, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  } catch (e) {
    throw new BrowserError(`Failed to spawn ${exe}: ${e.message}`);
  }
  active = { child, profile };
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    let done = false;
    const finish = (err, v) => {
      if (done) return;
      done = true;
      clearInterval(poll);
      clearTimeout(timer);
      err ? reject(err) : resolve(v);
    };
    child.stderr.on("data", (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) finish(null, m[1]);
    });
    child.on("error", (e) => finish(new BrowserError(`Browser failed to start: ${e.message}`)));
    child.on("exit", (code) => finish(new BrowserError(`Browser exited early (code ${code}). ${buf.slice(-400)}`)));
    const portFile = path.join(profile, "DevToolsActivePort");
    const poll = setInterval(() => {
      try {
        const [port, p] = fs.readFileSync(portFile, "utf8").split(/\r?\n/);
        if (port && p) finish(null, `ws://127.0.0.1:${port.trim()}${p.trim()}`);
      } catch {}
    }, 100);
    const timer = setTimeout(() => finish(new BrowserError("Timed out (20s) waiting for DevTools endpoint")), 20000);
  });
  child.stderr.resume();
  const cdp = await CDP.connect(wsUrl).catch((e) => {
    throw new BrowserError(e.message);
  });
  return { cdp, child, profile };
}

async function closeBrowser(b) {
  if (!b) return;
  try {
    await b.cdp.send("Browser.close", {}, undefined, 3000);
  } catch {}
  await new Promise((r) => {
    if (b.child.exitCode !== null) return r();
    const t = setTimeout(r, 3000);
    b.child.once("exit", () => {
      clearTimeout(t);
      r();
    });
  });
  cleanupSync();
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Set();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString("utf8"));
      if (msg.id !== undefined) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
        else p.resolve(msg.result);
      } else for (const l of [...this.listeners]) l(msg.method, msg.params, msg.sessionId);
    });
    ws.addEventListener("close", () => {
      for (const p of this.pending.values()) p.reject(new Error("CDP connection closed"));
      this.pending.clear();
    });
  }
  static connect(url) {
    return new Promise((res, rej) => {
      const ws = new WebSocket(url);
      ws.addEventListener("open", () => res(new CDP(ws)), { once: true });
      ws.addEventListener("error", () => rej(new Error(`WebSocket connect failed: ${url}`)), { once: true });
    });
  }
  send(method, params = {}, sessionId, timeout = 30000) {
    const id = ++this.id;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} timed out`));
      }, timeout);
      this.pending.set(id, {
        method,
        resolve: (v) => (clearTimeout(t), resolve(v)),
        reject: (e) => (clearTimeout(t), reject(e)),
      });
      this.ws.send(JSON.stringify(msg));
    });
  }
  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  waitFor(method, sessionId, timeout) {
    return new Promise((res) => {
      const off = this.on((m, p, s) => {
        if (m === method && s === sessionId) {
          off();
          clearTimeout(t);
          res(p);
        }
      });
      const t = setTimeout(() => (off(), res(null)), timeout);
    });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- page helpers ----------
async function evalIn(cdp, sid, expression, awaitPromise = false) {
  const r = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise, userGesture: true }, sid);
  if (r.exceptionDetails) {
    const d = r.exceptionDetails;
    throw new Error((d.exception && (d.exception.description || d.exception.value)) || d.text || "evaluation failed");
  }
  return r.result.value;
}

async function waitSelector(cdp, sid, sel, timeout, visible) {
  const expr = `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return 0;${
    visible ? "const r=e.getBoundingClientRect();return (r.width>0&&r.height>0&&(!e.checkVisibility||e.checkVisibility({visibilityProperty:true,opacityProperty:true})))?2:1;" : "return 2;"
  }})()`;
  const end = Date.now() + timeout;
  let last = 0;
  while (Date.now() < end) {
    last = await evalIn(cdp, sid, expr); // invalid selector throws immediately
    if (last === 2) return;
    await sleep(100);
  }
  throw new Error(last === 1 ? `selector not visible within ${timeout}ms: ${sel}` : `selector not found within ${timeout}ms: ${sel}`);
}

async function centerOf(cdp, sid, sel) {
  return evalIn(
    cdp,
    sid,
    `(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'center',inline:'center',behavior:'instant'});const r=e.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const t=document.elementFromPoint(x,y);const d=t?(t.tagName.toLowerCase()+(t.id?'#'+t.id:'')+(t.classList.length?'.'+[...t.classList].slice(0,2).join('.'):'')):'nothing';return {x,y,hit:!!t&&(t===e||e.contains(t)),top:d};})()`,
  );
}

const KEYMAP = {
  Enter: [13, "Enter", "\r"], Escape: [27, "Escape"], Tab: [9, "Tab"], Backspace: [8, "Backspace"], Delete: [46, "Delete"],
  ArrowUp: [38, "ArrowUp"], ArrowDown: [40, "ArrowDown"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"],
  Home: [36, "Home"], End: [35, "End"], PageUp: [33, "PageUp"], PageDown: [34, "PageDown"], Space: [32, "Space", " "],
};
const MODS = { Alt: 1, Control: 2, Ctrl: 2, Meta: 4, Shift: 8 };

async function pressKey(cdp, sid, combo) {
  const parts = combo.split("+");
  let key = parts.pop() || "+";
  let modifiers = 0;
  for (const m of parts) {
    if (!(m in MODS)) throw new Error(`unknown modifier "${m}" in "${combo}"`);
    modifiers |= MODS[m];
  }
  let ev;
  if (KEYMAP[key]) {
    const [vk, code, text] = KEYMAP[key];
    ev = { key: key === "Space" ? " " : key, code, windowsVirtualKeyCode: vk, text };
  } else if ([...key].length === 1) {
    const up = key.toUpperCase();
    const code = /[A-Z]/.test(up) ? `Key${up}` : /[0-9]/.test(key) ? `Digit${key}` : undefined;
    ev = { key, code, windowsVirtualKeyCode: up.charCodeAt(0), text: modifiers & 6 ? undefined : key };
  } else throw new Error(`unsupported key: ${key}`);
  await cdp.send("Input.dispatchKeyEvent", { type: ev.text ? "keyDown" : "rawKeyDown", modifiers, ...ev, nativeVirtualKeyCode: ev.windowsVirtualKeyCode }, sid);
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", modifiers, ...ev, text: undefined, nativeVirtualKeyCode: ev.windowsVirtualKeyCode }, sid);
}

async function mouse(cdp, sid, type, x, y) {
  const base = { type, x, y, button: type === "mouseMoved" ? "none" : "left", pointerType: "mouse" };
  if (type !== "mouseMoved") Object.assign(base, { clickCount: 1, buttons: type === "mousePressed" ? 1 : 0 });
  await cdp.send("Input.dispatchMouseEvent", base, sid);
}

async function runStep(cdp, sid, step, warn) {
  const timeout = step.timeout || STEP_TIMEOUT;
  const [k] = Object.keys(step).filter((x) => !STEP_OPTS.has(x));
  const v = step[k];
  const S = (s) => JSON.stringify(s);
  switch (k) {
    case "waitFor":
      return waitSelector(cdp, sid, v, timeout, true);
    case "wait":
      return sleep(v);
    case "eval":
      return evalIn(cdp, sid, `(async()=>{ return (${v}); })()`, true).then(() => undefined);
    case "assert":
      return evalIn(cdp, sid, `(async()=>{ return !!(${v}); })()`, true);
    case "click":
    case "hover": {
      await waitSelector(cdp, sid, v, timeout, true);
      const c = await centerOf(cdp, sid, v);
      if (k === "hover") return mouse(cdp, sid, "mouseMoved", c.x, c.y);
      if (!c.hit) {
        warn(`click target not hittable (covered by ${c.top}); used element.click()`, v);
        return evalIn(cdp, sid, `document.querySelector(${S(v)}).click()`);
      }
      await mouse(cdp, sid, "mouseMoved", c.x, c.y);
      await mouse(cdp, sid, "mousePressed", c.x, c.y);
      return mouse(cdp, sid, "mouseReleased", c.x, c.y);
    }
    case "fill": {
      const [sel, text] = v;
      await waitSelector(cdp, sid, sel, timeout, true);
      const kind = await evalIn(
        cdp,
        sid,
        `(()=>{const e=document.querySelector(${S(sel)});e.scrollIntoView({block:'center',behavior:'instant'});
        if(e.tagName==='SELECT'){const o=[...e.options].find(o=>o.value===${S(text)}||o.textContent.trim()===${S(text)});if(!o)return 'nooption';e.value=o.value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 'select';}
        e.focus();if(typeof e.select==='function')e.select();else if(e.isContentEditable){const r=document.createRange();r.selectNodeContents(e);const s=getSelection();s.removeAllRanges();s.addRange(r);}
        return (document.activeElement===e||e.contains(document.activeElement))?'ok':'nofocus';})()`,
      );
      if (kind === "select") return;
      if (kind === "nooption") throw new Error(`no <option> "${text}" in ${sel}`);
      if (kind === "nofocus") throw new Error(`cannot focus ${sel}`);
      if (text) await cdp.send("Input.insertText", { text }, sid);
      else await pressKey(cdp, sid, "Delete");
      return evalIn(cdp, sid, `document.querySelector(${S(sel)}).dispatchEvent(new Event('change',{bubbles:true}))`);
    }
    case "press":
      return pressKey(cdp, sid, v);
    case "scroll":
      if (typeof v === "number") return evalIn(cdp, sid, `window.scrollBy({top:${v},behavior:'instant'})`);
      if (typeof v === "string") {
        await waitSelector(cdp, sid, v, timeout, false);
        return evalIn(cdp, sid, `document.querySelector(${S(v)}).scrollIntoView({block:'start',behavior:'instant'})`);
      }
      await waitSelector(cdp, sid, v[0], timeout, false);
      return evalIn(cdp, sid, `document.querySelector(${S(v[0])}).scrollBy({top:${v[1]},behavior:'instant'})`);
    default:
      throw new Error(`unknown step ${k}`);
  }
}

// ---------- in-page audit (serialized; must be self-contained) ----------
function pageAudit(opts) {
  const { critical, ignore, bleed = [], gutter = 12, tokens = "auto", mobile, fullPage, clip, lint, expectWidth, ledger = null, sceneName = "" } = opts;
  const W = innerWidth;
  const H = innerHeight;
  const sx = scrollX;
  const sy = scrollY;
  const out = [];
  const de = document.documentElement;
  const body = document.body || de;
  const cache = new Map();
  const cs = (el) => {
    let s = cache.get(el);
    if (!s) cache.set(el, (s = getComputedStyle(el)));
    return s;
  };
  const round = (n) => Math.round(n);
  const docRect = (r) => (r ? { x: round(r.left + sx), y: round(r.top + sy), w: round(r.width), h: round(r.height) } : null);
  function cssPath(el) {
    if (!el || el.nodeType !== 1) return "";
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && parts.length < 4) {
      if (cur.id && /^[A-Za-z][\w-]*$/.test(cur.id)) {
        parts.unshift(`#${cur.id}`);
        break;
      }
      const tag = cur.tagName.toLowerCase();
      if (tag === "html" || tag === "body") {
        if (!parts.length) parts.unshift(tag);
        break;
      }
      let s = tag;
      const cls = [...cur.classList].filter((c) => /^[A-Za-z_][\w-]*$/.test(c) && c.length < 32).slice(0, 2);
      if (cls.length) s += `.${cls.join(".")}`;
      const p = cur.parentElement;
      if (p) {
        const sameTag = [...p.children].filter((c) => c.tagName === cur.tagName);
        const clash = sameTag.filter((c) => cls.every((k) => c.classList.contains(k)));
        if (clash.length > 1) s += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
      }
      parts.unshift(s);
      cur = p;
    }
    return parts.join(" > ");
  }
  const add = (severity, rule, el, detail, rect) => out.push({ severity, rule, selector: el ? cssPath(el) : null, detail, rect: rect !== undefined ? rect : el ? docRect(el.getBoundingClientRect()) : null });

  const badSel = [];
  const safeAll = (sel, root = document) => {
    try {
      return [...root.querySelectorAll(sel)];
    } catch {
      badSel.push(sel);
      return [];
    }
  };
  const safeMatches = (el, sel) => {
    try {
      return el.matches(sel);
    } catch {
      badSel.push(sel);
      return false;
    }
  };
  const ignoreSel = ["[data-capture-ignore]", ...ignore.filter((s) => (safeAll(s), !badSel.includes(s)))].join(",");
  const isIgnored = (el) => !!el.closest(ignoreSel);
  const bleedSel = ["[data-bleed]", ...bleed.filter((s) => (safeAll(s), !badSel.includes(s)))].join(",");
  const isBleed = (el) => !!el.closest(bleedSel);
  for (const s of [...critical]) safeAll(s);
  for (const s of new Set(badSel)) add("A", "config-selector", null, `invalid CSS selector in config: ${s}`, null);

  const splitCssToks = (str) => {
    const out = [];
    let cur = "";
    let d = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "(") {
        d++;
        cur += ch;
      } else if (ch === ")") {
        if (d > 0) d--;
        cur += ch;
      } else if (/\s/.test(ch) && d === 0) {
        if (cur) {
          out.push(cur);
          cur = "";
        }
      } else {
        cur += ch;
      }
    }
    if (cur) out.push(cur);
    return out;
  };
  const clipFnArgs = (cp, name) => {
    const m = new RegExp(`\\b${name}\\(`, "i").exec(cp);
    if (!m) return null;
    let d = 1;
    let i = m.index + m[0].length;
    const start = i;
    while (i < cp.length && d > 0) {
      if (cp[i] === "(") d++;
      else if (cp[i] === ")") d--;
      i++;
    }
    return d === 0 ? cp.slice(start, i - 1).trim() : null;
  };
  const parseSimpleLen = (tok, ref) => {
    if (!tok) return NaN;
    if (/^[+-]?0(?:\.0+)?$/.test(tok)) return 0;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(tok)) return (parseFloat(tok) / 100) * ref;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)px$/i.test(tok)) return parseFloat(tok);
    return NaN;
  };
  const parseClipLen = (tok, ref) => {
    const direct = parseSimpleLen(tok, ref);
    if (Number.isFinite(direct)) return direct;
    const inner = clipFnArgs(tok, "calc");
    if (!inner || inner.includes("(") || /[*/]/.test(inner)) return NaN;
    const parts = inner.split(/\s+/).filter(Boolean);
    if (!parts.length) return NaN;
    let acc = parseSimpleLen(parts[0], ref);
    if (!Number.isFinite(acc)) return NaN;
    for (let i = 1; i < parts.length; i += 2) {
      const op = parts[i];
      const v = parseSimpleLen(parts[i + 1], ref);
      if ((op !== "+" && op !== "-") || !Number.isFinite(v)) return NaN;
      acc = op === "+" ? acc + v : acc - v;
    }
    return acc;
  };
  const isZeroClipPath = (cp, r) => {
    if (!cp || cp === "none") return false;
    let arg = clipFnArgs(cp, "inset");
    if (arg) {
      const toks = splitCssToks(arg.split(/\bround\b/i)[0].trim());
      if (toks.length >= 1 && toks.length <= 4) {
        const [a, b = a, c = a, d = b] = toks;
        const t = parseClipLen(a, r.height);
        const ri = parseClipLen(b, r.width);
        const bt = parseClipLen(c, r.height);
        const l = parseClipLen(d, r.width);
        if ((Number.isFinite(t) && Number.isFinite(bt) && r.height - t - bt <= 0.01) || (Number.isFinite(l) && Number.isFinite(ri) && r.width - l - ri <= 0.01)) return true;
      }
    }
    arg = clipFnArgs(cp, "circle");
    if (arg) {
      const toks = splitCssToks(arg);
      const rad = parseClipLen(toks[0], Math.hypot(r.width, r.height) / Math.SQRT2);
      if (Number.isFinite(rad) && rad <= 0.01) return true;
    }
    arg = clipFnArgs(cp, "ellipse");
    if (arg) {
      const toks = splitCssToks(arg);
      if (toks.length >= 2) {
        const rx = parseClipLen(toks[0], r.width);
        const ry = parseClipLen(toks[1], r.height);
        if ((Number.isFinite(rx) && rx <= 0.01) || (Number.isFinite(ry) && ry <= 0.01)) return true;
      }
    }
    arg = clipFnArgs(cp, "xywh");
    if (arg) {
      const toks = splitCssToks(arg.split(/\bround\b/i)[0].trim());
      if (toks.length === 4) {
        const w = parseClipLen(toks[2], r.width);
        const h = parseClipLen(toks[3], r.height);
        if ((Number.isFinite(w) && w <= 0.01) || (Number.isFinite(h) && h <= 0.01)) return true;
      }
    }
    arg = clipFnArgs(cp, "rect");
    if (arg) {
      const toks = splitCssToks(arg.split(/\bround\b/i)[0].trim());
      if (toks.length === 4) {
        const t = toks[0] === "auto" ? 0 : parseClipLen(toks[0], r.height);
        const ri = toks[1] === "auto" ? r.width : parseClipLen(toks[1], r.width);
        const bt = toks[2] === "auto" ? r.height : parseClipLen(toks[2], r.height);
        const l = toks[3] === "auto" ? 0 : parseClipLen(toks[3], r.width);
        if ((Number.isFinite(ri) && Number.isFinite(l) && ri - l <= 0.01) || (Number.isFinite(bt) && Number.isFinite(t) && bt - t <= 0.01)) return true;
      }
    }
    arg = clipFnArgs(cp, "polygon");
    if (arg) {
      const pts = arg
        .replace(/^\s*(?:nonzero|evenodd)\s*,\s*/i, "")
        .split(",")
        .map((p) => splitCssToks(p.trim()));
      if (pts.length >= 1 && pts.every((p) => p.length === 2)) {
        const coords = [];
        let ok = true;
        for (const [xs, ys] of pts) {
          const x = parseClipLen(xs, r.width);
          const y = parseClipLen(ys, r.height);
          if (!Number.isFinite(x) || !Number.isFinite(y)) {
            ok = false;
            break;
          }
          coords.push([x, y]);
        }
        if (ok) {
          if (coords.length < 3) return true;
          const [x0, y0] = coords[0];
          let fx = x0;
          let fy = y0;
          let maxD2 = 0;
          for (let i = 1; i < coords.length; i++) {
            const dx = coords[i][0] - x0;
            const dy = coords[i][1] - y0;
            const d2 = dx * dx + dy * dy;
            if (d2 > maxD2) {
              maxD2 = d2;
              fx = coords[i][0];
              fy = coords[i][1];
            }
          }
          if (maxD2 <= 0.0001) return true;
          const len = Math.sqrt(maxD2);
          const ux = fx - x0;
          const uy = fy - y0;
          if (coords.every(([x, y]) => Math.abs(ux * (y - y0) - uy * (x - x0)) / len <= 0.01)) return true;
        }
      }
    }
    return false;
  };
  const selfHiddenCache = new Map();
  // Returns 0 (visible), 1 (overflow-collapsed, e.g. 1x1 + overflow:hidden or 0px accordion), 2 (clip / clip-path collapsed)
  const selfVisHidden = (el) => {
    if (selfHiddenCache.has(el)) return selfHiddenCache.get(el);
    const s = cs(el);
    if (s.display === "contents") {
      selfHiddenCache.set(el, 0);
      return 0;
    }
    let kind = 0;
    const isAbsOrFixed = s.position === "absolute" || s.position === "fixed";
    if (isAbsOrFixed && s.clip && s.clip !== "auto") {
      const m = /^rect\(\s*([^,\s]+)[,\s]+([^,\s]+)[,\s]+([^,\s]+)[,\s]+([^,\s)]+)\s*\)$/i.exec(s.clip);
      if (m) {
        const [t, ri, bt, l] = m.slice(1, 5).map((v) => (v === "auto" ? null : parseFloat(v)));
        const cw = ri !== null && l !== null ? ri - l : Infinity;
        const ch = bt !== null && t !== null ? bt - t : Infinity;
        if (cw <= 0.01 || ch <= 0.01 || (cw <= 1.5 && ch <= 1.5)) kind = 2;
      }
    }
    if (!kind) {
      const hasClipPath = s.clipPath && s.clipPath !== "none";
      const canOverflowClip = s.display !== "inline";
      const ocm = s.overflowClipMargin || "";
      const ocmM = /([\d.]+)px/i.exec(ocm);
      const zeroClipMargin = !(ocmM && parseFloat(ocmM[1]) > 0) && !/\bborder-box\b/i.test(ocm);
      const oxClip = canOverflowClip && (s.overflowX === "hidden" || (s.overflowX === "clip" && zeroClipMargin));
      const oyClip = canOverflowClip && (s.overflowY === "hidden" || (s.overflowY === "clip" && zeroClipMargin));
      if (hasClipPath || oxClip || oyClip) {
        const r = el.getBoundingClientRect();
        const hasT =
          (s.transform && s.transform !== "none") ||
          (s.scale && s.scale !== "none") ||
          (s.rotate && s.rotate !== "none");
        const isHtmlBox = el instanceof HTMLElement && canOverflowClip;
        const clipBox = hasT && isHtmlBox && (el.offsetWidth > 0 || el.offsetHeight > 0) ? { width: el.offsetWidth, height: el.offsetHeight } : r;
        if (hasClipPath && isZeroClipPath(s.clipPath, clipBox)) kind = 2;
        else if (oxClip || oyClip) {
          const pw = hasT
            ? isHtmlBox
              ? Math.min(r.width, el.clientWidth)
              : r.width
            : Math.max(0, r.width - (parseFloat(s.borderLeftWidth) || 0) - (parseFloat(s.borderRightWidth) || 0));
          const ph = hasT
            ? isHtmlBox
              ? Math.min(r.height, el.clientHeight)
              : r.height
            : Math.max(0, r.height - (parseFloat(s.borderTopWidth) || 0) - (parseFloat(s.borderBottomWidth) || 0));
          if ((oxClip && oyClip && pw <= 1.5 && ph <= 1.5) || (oxClip && pw < 1) || (oyClip && ph < 1)) kind = 1;
        }
      }
    }
    selfHiddenCache.set(el, kind);
    return kind;
  };
  const isFixedCb = (s) =>
    (s.transform && s.transform !== "none") ||
    (s.translate && s.translate !== "none") ||
    (s.scale && s.scale !== "none") ||
    (s.rotate && s.rotate !== "none") ||
    (s.perspective && s.perspective !== "none") ||
    (s.filter && s.filter !== "none") ||
    (s.backdropFilter && s.backdropFilter !== "none") ||
    (s.contain && /\b(?:layout|paint|strict|content)\b/.test(s.contain)) ||
    s.contentVisibility === "auto" ||
    (s.willChange && /\b(?:transform|translate|scale|rotate|perspective|filter|backdrop-filter|contain)\b/.test(s.willChange));
  const isVisuallyHidden = (el) => {
    // flow: 0 = in normal flow, 1 = escaping position:absolute, 2 = escaping position:fixed
    let flow = 0;
    for (let cur = el; cur && cur !== body && cur !== de; cur = cur.parentElement) {
      const s = cs(cur);
      const kind = selfVisHidden(cur);
      const fixedCb = isFixedCb(s);
      const absCb = fixedCb || s.position !== "static";
      if (kind === 2) return true;
      if (kind === 1 && (flow === 0 || (flow === 1 && absCb) || (flow === 2 && fixedCb))) return true;
      if (flow === 0 || (flow === 1 && absCb) || (flow === 2 && fixedCb)) {
        flow = s.position === "fixed" ? 2 : s.position === "absolute" ? 1 : 0;
      }
    }
    return false;
  };
  const visRect = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
    if (isVisuallyHidden(el)) return null;
    return r;
  };
  let region = { left: 0, top: 0, right: W, bottom: H };
  if (fullPage) region = { left: -sx, top: -sy, right: de.scrollWidth - sx, bottom: Math.max(de.scrollHeight, body.scrollHeight) - sy };
  if (clip) {
    const c = document.querySelector(clip);
    if (c) {
      const r = c.getBoundingClientRect();
      region = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }
  }
  const inRegion = (r) => r.right > region.left && r.bottom > region.top && r.left < region.right && r.top < region.bottom;

  // colors
  let ctx;
  const colorCache = new Map();
  function parseColor(str) {
    if (!str || str === "transparent") return null;
    if (colorCache.has(str)) return colorCache.get(str);
    let c = null;
    let m = str.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/);
    if (m) c = { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : m[5] ? m[4] / 100 : +m[4] };
    else if ((m = str.match(/^color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.]+)(%?))?\s*\)$/))) c = { r: m[1] * 255, g: m[2] * 255, b: m[3] * 255, a: m[4] === undefined ? 1 : m[5] ? m[4] / 100 : +m[4] };
    else {
      try {
        if (!ctx) {
          const cv = document.createElement("canvas");
          cv.width = cv.height = 1;
          ctx = cv.getContext("2d", { willReadFrequently: true });
        }
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = "rgba(1, 2, 3, 0.5)";
        const sentinel = ctx.fillStyle;
        ctx.fillStyle = str;
        if (ctx.fillStyle === sentinel && !/^rgba\(\s*1[,\s]+2[,\s]+3/i.test(str.trim())) {
          c = null;
        } else {
          ctx.fillRect(0, 0, 1, 1);
          const d = ctx.getImageData(0, 0, 1, 1).data;
          c = { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
        }
      } catch {}
    }
    if (c && c.a <= 0) c = null;
    colorCache.set(str, c);
    return c;
  }
  const blend = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
  const lin = (v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  function oklch(c) {
    const r = lin(c.r);
    const g = lin(c.g);
    const b = lin(c.b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * s;
    const A = 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s;
    let h = (Math.atan2(B, A) * 180) / Math.PI;
    if (h < 0) h += 360;
    return { L, C: Math.hypot(A, B), h };
  }
  const hex = (c) => `#${[c.r, c.g, c.b].map((v) => round(v).toString(16).padStart(2, "0")).join("")}`;
  const SIDES = ["Top", "Right", "Bottom", "Left"];
  const borderSides = (s) =>
    SIDES.filter((sd) => parseFloat(s[`border${sd}Width`]) > 0 && !["none", "hidden"].includes(s[`border${sd}Style`]) && (parseColor(s[`border${sd}Color`]) || { a: 0 }).a > 0.05);

  // canvas base color
  const darkCanvas = matchMedia("(prefers-color-scheme: dark)").matches && /dark/.test(cs(de).colorScheme || "");
  let base = darkCanvas ? { r: 18, g: 18, b: 18, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  const htmlBg = parseColor(cs(de).backgroundColor);
  const bodyBg = body !== de ? parseColor(cs(body).backgroundColor) : null;
  const bodyPropagated = !htmlBg && !!bodyBg;
  if (htmlBg) base = blend(htmlBg, base);
  else if (bodyBg) base = blend(bodyBg, base);
  const MEDIA = new Set(["IMG", "CANVAS", "VIDEO", "PICTURE", "IFRAME", "OBJECT", "EMBED", "svg"]);
  function effectiveBg(el, px, py) {
    let stack = null;
    if (px >= 0 && py >= 0 && px < W && py < H) {
      const all = document.elementsFromPoint(px, py);
      const i = all.indexOf(el);
      if (i >= 0) stack = all.slice(i);
    }
    if (!stack) {
      stack = [];
      for (let c = el; c; c = c.parentElement) stack.push(c);
    }
    const layers = [];
    for (const e of stack) {
      if (e === de || (e === body && bodyPropagated)) break;
      if (MEDIA.has(e.tagName) && e !== el) return null;
      const st = cs(e);
      if (st.backgroundImage && st.backgroundImage !== "none") return null;
      const c = parseColor(st.backgroundColor);
      if (c) {
        layers.push(c);
        if (c.a >= 0.999) break;
      }
    }
    let b = base;
    for (let i = layers.length - 1; i >= 0; i--) b = blend(layers[i], b);
    return b;
  }
  const opacityOf = (el) => {
    let o = 1;
    for (let c = el; c && c !== de; c = c.parentElement) o *= parseFloat(cs(c).opacity) || 0;
    return o;
  };

  // element inventory
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "META", "LINK", "BR", "WBR", "HEAD", "TITLE"]);
  const items = [];
  for (const el of body.querySelectorAll("*")) {
    if (items.length >= 8000) break;
    if (SKIP.has(el.tagName) || el.ownerSVGElement || isIgnored(el)) continue;
    const r = visRect(el);
    if (r && inRegion(r)) items.push({ el, r });
  }
  const ownText = (el) => {
    let t = "";
    for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue;
    return t.replace(/\s+/g, " ").trim();
  };
  const CJK = /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/g;
  const cjkCount = (t) => (t.match(CJK) || []).length;
  function lineInfo(el, fs) {
    const rects = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      const rg = document.createRange();
      rg.selectNodeContents(n);
      for (const rc of rg.getClientRects()) if (rc.width > 0.5) rects.push(rc);
    }
    if (!rects.length) return null;
    const tops = [];
    let maxW = 0;
    const lines = [];
    for (const rc of rects.sort((a, b) => a.top - b.top)) {
      const ln = lines.find((l) => Math.abs(l.top - rc.top) < fs * 0.5);
      if (ln) ln.w += rc.width;
      else lines.push({ top: rc.top, w: rc.width });
    }
    for (const l of lines) {
      tops.push(l.top);
      maxW = Math.max(maxW, l.w);
    }
    const n = lines.length;
    return { lines: n, pitch: n > 1 ? (tops[n - 1] - tops[0]) / (n - 1) : 0, maxW, first: rects[0] };
  }
  // horizontal extent of an element's own text (block boxes are often wider than the glyphs)
  function textExtent(el) {
    let left = Infinity;
    let right = -Infinity;
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      const rg = document.createRange();
      rg.selectNodeContents(n);
      for (const rc of rg.getClientRects()) {
        if (rc.width <= 0.5) continue;
        left = Math.min(left, rc.left);
        right = Math.max(right, rc.right);
      }
    }
    return Number.isFinite(left) ? { left, right } : null;
  }

  // ===== [A] overflow-x / viewport =====
  // mobile emulation zooms the layout viewport out when content overflows; compare against device width
  const metaVp = document.querySelector('meta[name="viewport"]');
  const hasDW = !!metaVp && /width\s*=\s*device-width/i.test(metaVp.content || "");
  if (mobile && expectWidth && Math.abs(W - expectWidth) > 1 && !hasDW) add("A", "viewport-meta", null, `layout viewport is ${W}px but device width is ${expectWidth}px; missing or wrong <meta name="viewport" content="width=device-width">`, null);
  const VW = mobile && expectWidth && hasDW ? expectWidth : W;
  const docSW = de.scrollWidth;
  if (docSW > VW + 1) {
    const ovx = cs(de).overflowX;
    const clipped = ["hidden", "clip"].includes(ovx) || (ovx === "visible" && body !== de && ["hidden", "clip"].includes(cs(body).overflowX));
    const scrollerAncestor = (el) => {
      for (let c = el.parentElement; c && c !== body && c !== de; c = c.parentElement) if (cs(c).overflowX !== "visible") return true;
      return false;
    };
    const offenders = [];
    for (const el of body.querySelectorAll("*")) {
      if (SKIP.has(el.tagName) || el.ownerSVGElement || isIgnored(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const over = (rr) => rr.right + sx > VW + 1 || rr.left + sx < -1;
      if (!over(r)) continue;
      const p = el.parentElement;
      if (p && p !== body && over(p.getBoundingClientRect())) continue;
      if (cs(el).position === "fixed" && r.left >= VW) continue;
      if (scrollerAncestor(el)) continue;
      offenders.push({ el, r });
    }
    offenders.sort((a, b) => b.r.right - a.r.right);
    const list = offenders.slice(0, 3);
    if (!list.length) add(clipped ? "C" : "A", "overflow-x", null, `document scrollWidth ${docSW}px > viewport ${VW}px${clipped ? " (clipped by overflow-x:hidden)" : ""}`, null);
    for (const o of list) add(clipped ? "C" : "A", "overflow-x", o.el, `page scrollWidth ${docSW}px > viewport ${VW}px; element spans ${round(o.r.left + sx)}..${round(o.r.right + sx)}px${clipped ? " (clipped by overflow-x:hidden, content cut off)" : ""}`);
  }

  // ===== [A] broken images =====
  for (const img of document.images) {
    if (isIgnored(img) || !img.complete || img.naturalWidth !== 0) continue;
    const src = img.currentSrc || img.getAttribute("src");
    if (!src) continue;
    const r = visRect(img);
    if (!r) continue;
    add("A", "broken-image", img, `image failed to load: ${src}`, docRect(r));
  }

  // ===== [A] leaked placeholder text =====
  const LEAK = /\bNaN\b|\bundefined\b|\bnull\b|\[object Object\]|\{\{|\}\}|\$\{|\bTODO\b|lorem ipsum/i;
  const LEAK_STRICT = (t) => {
    const m = t.match(/\bNaN\b|\bundefined\b|\bnull\b|\[object Object\]|\{\{|\}\}|\$\{|\bTODO\b|lorem ipsum/i);
    if (!m) return null;
    const w = m[0];
    if (/^(nan|undefined|null|todo)$/i.test(w) && !/^(NaN|undefined|null|TODO)$/.test(w)) {
      // case-sensitive for token words; retry on the remainder
      const rest = t.slice(m.index + w.length);
      return LEAK_STRICT(rest);
    }
    return w;
  };
  let leaks = 0;
  const seen = new Set();
  const tw = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n && leaks < 10; n = tw.nextNode()) {
    const t = n.nodeValue;
    if (!t || !LEAK.test(t)) continue;
    const el = n.parentElement;
    if (!el || seen.has(el) || SKIP.has(el.tagName) || el.closest("code,pre,kbd,samp,textarea") || isIgnored(el)) continue;
    const hit = LEAK_STRICT(t);
    if (!hit || !visRect(el)) continue;
    seen.add(el);
    leaks++;
    add("A", "placeholder-text", el, `leaked "${hit}" in text: "${t.trim().slice(0, 60)}"`);
  }
  for (const inp of document.querySelectorAll("input:not([type=hidden]),textarea")) {
    const v = inp.value || "";
    const hit = v && LEAK_STRICT(v);
    if (hit && visRect(inp) && !isIgnored(inp)) add("A", "placeholder-text", inp, `leaked "${hit}" in field value: "${v.slice(0, 60)}"`);
  }

  // ===== [A] overlap =====
  const critEls = [];
  for (const sel of critical) for (const el of safeAll(sel)) if (!isIgnored(el) && !critEls.some((c) => c.el === el)) {
    const r = visRect(el);
    if (r) critEls.push({ el, r, sel });
  }
  const inter = (a, b) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? { w, h, area: w * h, cx: Math.max(a.left, b.left) + w / 2, cy: Math.max(a.top, b.top) + h / 2 } : null;
  };
  for (let i = 0; i < critEls.length; i++) for (let j = i + 1; j < critEls.length; j++) {
    const a = critEls[i];
    const b = critEls[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const x = inter(a.r, b.r);
    if (x && x.area > 4) add("A", "overlap-critical", a.el, `critical "${a.sel}" overlaps "${b.sel}" (${cssPath(b.el)}) by ${round(x.w)}×${round(x.h)}px`);
  }
  const INTERACTIVE = "button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[onclick]";
  // Active visible modal layers: controls inside an open modal sit on a separate stacking layer
  // and must not trigger A:overlap-control against occluded controls on the underlying page.
  const MODAL_CLASS_RE = /(?:^|[-_\s])(?:modal|dialog|drawer|sheet|lightbox)(?:$|[-_\sA-Z0-9])|[a-z0-9](?:Modal|Dialog|Drawer|Sheet|Lightbox)(?:$|[-_\sA-Z0-9])/;
  const MODAL_CLASS_I_RE = /(?:^|[-_\s])(?:modal|dialog|drawer|sheet|lightbox)(?:$|[-_\s])/i;
  const MODAL_BACKDROP_RE = /(?:^|[-_\s])(?:backdrop|overlay|scrim|mask)(?:$|[-_\sA-Z0-9])|[a-z0-9](?:Backdrop|Overlay|Scrim|Mask)(?:$|[-_\sA-Z0-9])/;
  const MODAL_BACKDROP_I_RE = /(?:^|[-_\s])(?:backdrop|overlay|scrim|mask)(?:$|[-_\s])/i;
  const MODAL_TRIGGER_RE = /(?:^|[-_\s])(?:trigger|btn|button|opener|toggle|link)(?:$|[-_\s])|(?:Trigger|Btn|Button|Opener|Toggle|Link)(?:$|[A-Z0-9_-])/;
  const MODAL_SHELL_TAGS = new Set(["HTML", "BODY", "MAIN", "HEADER", "FOOTER", "NAV"]);
  const activeModalCandidates = [];
  for (const it of items) {
    const { el, r } = it;
    if (MODAL_SHELL_TAGS.has(el.tagName) || el.matches(INTERACTIVE)) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    const s = cs(el);
    if (s.pointerEvents === "none") continue;
    const role = (el.getAttribute("role") || "").toLowerCase();
    const isNativeOpenDialog = el.tagName === "DIALOG" && el.hasAttribute("open");
    const isAriaModal = el.getAttribute("aria-modal") === "true";
    const isDialogRole = role === "dialog" || role === "alertdialog";
    if (isNativeOpenDialog || isAriaModal) {
      activeModalCandidates.push({ el, r, s, explicit: true });
      continue;
    }
    const isFixed = s.position === "fixed";
    let fixedAnc = null;
    for (let c = el.parentElement; c && c !== body && c !== de; c = c.parentElement) {
      if (cs(c).position === "fixed") {
        fixedAnc = c;
        break;
      }
    }
    const hasFixedAnc = !!fixedAnc;
    const fixedAncZ = fixedAnc ? parseInt(cs(fixedAnc).zIndex, 10) || 0 : 0;
    const ownZ = parseInt(s.zIndex, 10) || 0;
    const hasShadow = !!(s.boxShadow && s.boxShadow !== "none");
    if (isDialogRole && (isFixed || hasFixedAnc || (s.position === "absolute" && (ownZ > 0 || hasShadow)))) {
      activeModalCandidates.push({ el, r, s, explicit: true });
      continue;
    }
    const token = `${el.id || ""} ${typeof el.className === "string" ? el.className : ""}`;
    if (MODAL_TRIGGER_RE.test(token)) continue;
    const isModalNamed = MODAL_CLASS_I_RE.test(token) || MODAL_CLASS_RE.test(token);
    const isBackdropNamed = MODAL_BACKDROP_I_RE.test(token) || MODAL_BACKDROP_RE.test(token);
    const coversViewport = r.width >= W * 0.75 && r.height >= H * 0.75;
    const bgc = parseColor(s.backgroundColor);
    const hasBackdropFilter = !!(s.backdropFilter && s.backdropFilter !== "none");
    const isTranslucentScrim = (bgc && bgc.a > 0.05 && bgc.a < 0.99) || hasBackdropFilter;
    const hasBackdropLook = (bgc && bgc.a > 0.05) || hasBackdropFilter;
    if (isFixed && coversViewport && (isTranslucentScrim || (hasBackdropLook && (isModalNamed || isBackdropNamed)))) {
      activeModalCandidates.push({ el, r, s, explicit: false });
    } else if (
      (isFixed || (hasFixedAnc && cs(fixedAnc).pointerEvents === "none")) &&
      r.width >= 200 &&
      r.height >= 120 &&
      isModalNamed &&
      (Math.max(ownZ, fixedAncZ) >= 10 || hasShadow)
    ) {
      activeModalCandidates.push({ el, r, s, explicit: false });
    }
  }
  const activeModals = activeModalCandidates.filter((m) => {
    for (const other of activeModalCandidates) {
      if (other === m || !other.el.contains(m.el)) continue;
      const otherCoversVp = other.r.width >= W * 0.75 && other.r.height >= H * 0.75;
      const mIsSeparateFixed = m.s.position === "fixed" || (m.el.tagName === "DIALOG" && m.el.hasAttribute("open"));
      if ((otherCoversVp || !m.explicit) && !mIsSeparateFixed) return false;
    }
    return true;
  });
  const modalLayerOf = (el) => {
    let found = null;
    for (const m of activeModals) {
      if (m.el === el || m.el.contains(el)) {
        if (!found || found.el.contains(m.el)) found = m;
      }
    }
    return found ? found.el : null;
  };
  const ctrls = items.filter((it) => it.el.matches(INTERACTIVE) && cs(it.el).pointerEvents !== "none").slice(0, 400);
  const area = (r) => r.width * r.height;
  for (let i = 0; i < ctrls.length; i++) for (let j = i + 1; j < ctrls.length; j++) {
    const a = ctrls[i];
    const b = ctrls[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const mA = modalLayerOf(a.el);
    const mB = modalLayerOf(b.el);
    if (mA !== mB) continue; // controls on different modal/page stacking layers
    const x = inter(a.r, b.r);
    if (!x || x.area <= 0.3 * Math.min(area(a.r), area(b.r))) continue;
    if (x.cx < 0 || x.cy < 0 || x.cx >= W || x.cy >= H) continue;
    const top = document.elementFromPoint(x.cx, x.cy);
    if (!top) continue;
    const mTop = modalLayerOf(top);
    if (mTop && mTop !== mA) continue; // intersection is occluded by an active modal/backdrop above both controls
    let occluder = null;
    let occluded = null;
    if (a.el.contains(top)) [occluder, occluded] = [a, b];
    else if (b.el.contains(top)) [occluder, occluded] = [b, a];
    if (occluder) {
      if (x.area / area(occluded.r) <= 0.3) continue; // small control layered on a large one (e.g. icon on a card link)
      add("A", "overlap-control", occluded.el, `control is ${round((100 * x.area) / area(occluded.r))}% covered by control ${cssPath(occluder.el)}`);
    } else {
      const center = (r) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (center(a.r) === top && center(b.r) === top) continue; // a modal/backdrop covering both
      add("A", "overlap-control", a.el, `overlapping controls ${cssPath(a.el)} and ${cssPath(b.el)}; intersection covered by ${cssPath(top)}`);
    }
  }

  // ===== [A] edge hugging: content touching one side of the screen without a gutter =====
  const xScroller = (el) => {
    for (let c = el.parentElement; c && c !== body && c !== de; c = c.parentElement) {
      const ox = cs(c).overflowX;
      if ((ox === "auto" || ox === "scroll") && c.scrollWidth > c.clientWidth + 1) return c;
    }
    return null;
  };
  const paintsBox = (el, s) =>
    MEDIA.has(el.tagName) || (parseColor(s.backgroundColor) || { a: 0 }).a > 0.05 || borderSides(s).length > 0 || (s.backgroundImage && s.backgroundImage !== "none");
  const edgeFlagged = new Set();
  let edgeA = 0;
  let edgeC = 0;
  for (const it of items) {
    if (edgeA >= 6 && edgeC >= 4) break;
    const { el, r } = it;
    if (r.width < 4 || r.height < 4 || isBleed(el) || xScroller(el)) continue;
    let inFlagged = false;
    for (let c = el.parentElement; c && c !== body; c = c.parentElement) if (edgeFlagged.has(c)) {
      inFlagged = true;
      break;
    }
    if (inFlagged) continue;
    const s = cs(el);
    const ctrl = el.matches(INTERACTIVE);
    const txt = !!ownText(el);
    const box = paintsBox(el, s);
    if (!ctrl && !txt && !box) continue;
    let L = r.left;
    let R = r.right;
    if (!ctrl && txt && !box) {
      const ex = textExtent(el); // a full-width block can still start its glyphs at the screen edge
      if (!ex) continue;
      L = ex.left;
      R = ex.right;
    }
    if (L < -0.5 || R > VW + 0.5) continue; // partly off-screen: peeking rail item or off-canvas panel
    if (L <= 0.5 && R >= VW - 0.5) continue; // full-bleed band (or text that fills the line)
    const near = Math.min(L, VW - R);
    if (near >= gutter) continue;
    const side = L < VW - R ? "left" : "right";
    const d = round(Math.max(0, near));
    if (ctrl || txt) {
      if (edgeA >= 6) continue;
      edgeA++;
      edgeFlagged.add(el);
      add("A", "edge-hug", el, `${ctrl ? "control" : "text"} sits ${d}px from the ${side} screen edge (< ${gutter}px gutter); inset it to the page content axis, or mark an intentional full-bleed container with data-bleed / config "bleed"`);
    } else if (box) {
      if (["absolute", "fixed"].includes(s.position) && s.pointerEvents === "none") continue; // decoration layer
      if (r.height >= H * 0.5) continue; // edge-anchored side panel or drawer
      if (edgeC >= 4) continue;
      edgeC++;
      edgeFlagged.add(el);
      add("C", "edge-hug", el, `surface ${round(r.width)}×${round(r.height)}px touches the ${side} screen edge (${d}px) without spanning the width; inset it to the gutter or make it a true full-bleed band`);
    }
  }

  // ===== [A] top safe-area / simulated status-bar intrusion =====
  if (!clip) {
    const statusRaw = [];
    for (const it of items) {
      const { el, r } = it;
      if (r.top < -2 || r.top > 8 || r.height < 18 || r.height > 56 || r.width < VW * 0.65) continue;
      if (el.matches(INTERACTIVE) || el.querySelector(INTERACTIVE)) continue;
      const clsId = `${typeof el.className === "string" ? el.className : ""} ${el.id || ""}`;
      const explicit = el.hasAttribute("data-status-bar") || /\b(sysbar|status[-_]?bar)\b/i.test(clsId);
      const txt = (el.textContent || "").trim();
      const clockLike = txt.length > 0 && txt.length <= 32 && /^\d{1,2}:\d{2}\b/.test(txt);
      if (explicit || clockLike) statusRaw.push(it);
    }
    const statusBars = statusRaw.filter((sb) => !statusRaw.some((o) => o !== sb && o.el.contains(sb.el)));
    const inTopBar = (el) => {
      for (let c = el.parentElement; c && c !== body && c !== de; c = c.parentElement) {
        const tag = c.tagName;
        const role = (c.getAttribute("role") || "").toLowerCase();
        if (tag === "HEADER" || tag === "NAV" || role === "banner" || role === "navigation" || role === "tablist") return true;
        const cr = c.getBoundingClientRect();
        if (cr.width >= VW * 0.85 && cr.top <= 6 && cr.height <= 88) return true;
      }
      return false;
    };
    const isFloatingPositioned = (el) => {
      let c = el;
      for (let depth = 0; c && c !== body && c !== de && depth < 4; depth++, c = c.parentElement) {
        const pos = cs(c).position;
        if (pos === "fixed" || pos === "absolute") {
          const cr = c.getBoundingClientRect();
          if (cr.width < VW * 0.65 && cr.height < 96) return true;
        }
      }
      return false;
    };
    const inScrolledY = (el) => {
      for (let c = el.parentElement; c && c !== body && c !== de; c = c.parentElement) {
        const oy = cs(c).overflowY;
        if ((oy === "auto" || oy === "scroll") && c.scrollTop > 2) return true;
      }
      return false;
    };
    let topSafeN = 0;
    for (const ctrl of ctrls) {
      if (topSafeN >= 4) break;
      const { el, r } = ctrl;
      if (isBleed(el) || r.width >= VW * 0.85 || r.height < 6) continue;
      let hitStatus = false;
      for (const sb of statusBars) {
        if (sb.el.contains(el) || el.contains(sb.el)) continue;
        const mCtrl = modalLayerOf(el);
        const mSb = modalLayerOf(sb.el);
        if (mCtrl && mCtrl !== mSb) {
          const probe = document.elementFromPoint(Math.min(W - 1, Math.max(0, sb.r.left + 12)), Math.min(H - 1, Math.max(0, sb.r.top + sb.r.height / 2)));
          if (probe && mCtrl.contains(probe)) continue;
        }
        const ov = inter(r, sb.r);
        if (ov && ov.h >= 4 && ov.w >= 4) {
          topSafeN++;
          hitStatus = true;
          add(
            "A",
            "top-safe-area",
            el,
            `control (${round(r.width)}×${round(r.height)}px at y=${round(r.top)}px) intrudes into top status bar (${cssPath(sb.el)}, bottom ${round(sb.r.bottom)}px); offset it below the safe area or mark intentional overlap with data-bleed`,
          );
          break;
        }
      }
      if (hitStatus) continue;
      if (mobile && !fullPage) {
        if (activeModals.length && !modalLayerOf(el)) continue;
        if (inTopBar(el) || inScrolledY(el)) continue;
        if (sy <= 1 && r.top < -2 && r.bottom > 6) {
          topSafeN++;
          add(
            "A",
            "top-safe-area",
            el,
            `control (${round(r.width)}×${round(r.height)}px) is clipped ${round(-r.top)}px past the top mobile viewport edge at scrollY=0; check fixed/transform vertical offset`,
          );
        } else if (isFloatingPositioned(el) && r.top >= -2 && r.top < 4 && r.bottom > 6) {
          topSafeN++;
          add(
            "A",
            "top-safe-area",
            el,
            `floating control (${round(r.width)}×${round(r.height)}px) sits ${round(Math.max(0, r.top))}px from the top mobile screen edge (< 4px safe clearance); offset below the top safe area or mark with data-bleed`,
          );
        }
      }
    }
  }

  // ===== [A] horizontal rails: the leading item must rest on the page gutter =====
  let railN = 0;
  for (const it of items) {
    if (railN >= 4) break;
    const { el, r } = it;
    const s = cs(el);
    if (!(s.overflowX === "auto" || s.overflowX === "scroll") || el.scrollWidth <= el.clientWidth + 4 || r.width < VW * 0.6) continue;
    const kids = [];
    for (const c of el.children) {
      const cr = visRect(c);
      if (cr) kids.push({ c, cr });
    }
    const lead = kids.find((k) => k.cr.right > Math.max(0, r.left) + 1);
    if (!lead) continue;
    const L = lead.cr.left;
    const padL = parseFloat(s.paddingLeft) || 0;
    const spad = s.scrollPaddingLeft || "auto";
    const spadPx = spad === "auto" ? 0 : parseFloat(spad) || 0;
    const snapStart = s.scrollSnapType && s.scrollSnapType !== "none" && /start/.test(cs(lead.c).scrollSnapAlign || "");
    const msgs = [];
    if (L >= -0.5 && L < gutter) msgs.push(`leading item rests ${round(Math.max(0, L))}px from the screen edge (< ${gutter}px gutter)`);
    else if (L < -0.5 && el.scrollLeft > 0) msgs.push(`leading item is cut off by ${round(-L)}px at rest (scroller pre-scrolled ${round(el.scrollLeft)}px)`);
    if (snapStart && padL > 0 && spadPx < padL - 0.5) msgs.push(`scroll-snap start with padding-left ${round(padL)}px but scroll-padding-left ${spad}: snapping pulls items flush to the scroller edge; set scroll-padding-inline-start to the gutter`);
    if (!msgs.length) continue;
    railN++;
    add("A", "rail-inset", el, msgs.join("; "));
  }

  const scrollCovered = [];
  const textItems = [];
  for (const it of items) {
    const t = ownText(it.el);
    if (!t || it.el.tagName === "OPTION") continue;
    const s = cs(it.el);
    textItems.push({ ...it, t, s, fs: parseFloat(s.fontSize) });
  }
  const hasOuterShadow = (bs) => {
    if (!bs || bs === "none") return false;
    let depth = 0;
    let start = 0;
    for (let i = 0; i <= bs.length; i++) {
      const ch = bs[i];
      if (ch === "(") depth++;
      else if (ch === ")" && depth > 0) depth--;
      else if ((ch === "," || i === bs.length) && depth === 0) {
        const part = bs.slice(start, i).trim();
        if (part && !/^none$/i.test(part) && !/\binset\b/i.test(part)) return true;
        start = i + 1;
      }
    }
    return false;
  };
  const radiusPx = (v, w) => {
    const t = String(v).trim().split(/\s+/);
    if (t.length > 1 && t[0] !== t[1]) return NaN;
    return t[0].endsWith("%") ? (parseFloat(t[0]) / 100) * w : parseFloat(t[0]);
  };

  if (lint) {
  // ===== [C] craft lint =====

  // font-sizes (allow up to 6 modular tiers; type-half-step & type-hero-jump still guard muddy scales)
  const sizes = new Map();
  for (const ti of textItems) {
    const k = Math.round(ti.fs * 2) / 2;
    sizes.set(k, (sizes.get(k) || 0) + 1);
  }
  if (sizes.size > 6) {
    const list = [...sizes].sort((a, b) => a[0] - b[0]).map(([k, n]) => `${k}px×${n}`).join(", ");
    add("C", "font-sizes", null, `${sizes.size} distinct font sizes (>6): ${list}`, null);
  }
  // type scale: half-step neighbours read as mistakes; the top tier should jump decisively
  const tiers = [...sizes.keys()].sort((a, b) => a - b);
  const half = [];
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i] / tiers[i - 1] < 1.12) half.push(`${tiers[i - 1]}/${tiers[i]}px`);
  }
  if (half.length) add("C", "type-half-step", null, `adjacent font sizes too close (<1.12×): ${half.join(", ")}; merge into one tier or separate clearly`, null);
  if (tiers.length >= 2) {
    const top = tiers[tiers.length - 1];
    const next = tiers[tiers.length - 2];
    const r = top / next;
    if (top >= 20 && r >= 1.12 && r < 1.25) add("C", "type-hero-jump", null, `largest text ${top}px is only ${r.toFixed(2)}× the next tier (${next}px); jump decisively (≥1.25×, hero 2.5–4× body) or treat as same tier`, null);
  }

  // cjk measure / leading / italic
  let cjkM = 0;
  let cjkL = 0;
  for (const ti of textItems) {
    const n = cjkCount(ti.t);
    if (!n) continue;
    if (/italic|oblique/.test(ti.s.fontStyle)) add("C", "cjk-italic", ti.el, `CJK text rendered ${ti.s.fontStyle} (synthetic slant); use weight/color for emphasis`);
    const nonSpace = ti.t.replace(/\s/g, "").length;
    if (n / nonSpace < 0.5 || nonSpace < 12 || /^inline/.test(ti.s.display)) continue;
    const li = lineInfo(ti.el, ti.fs);
    if (!li || li.lines < 2) continue;
    const cpl = li.maxW / ti.fs;
    if (cpl > 45 && cjkM < 6) {
      cjkM++;
      add("C", "cjk-measure", ti.el, `CJK line ≈${round(cpl)} chars (>45) at ${ti.fs}px over ${li.lines} lines; cap measure ~30–40em`);
    }
    const ratio = li.pitch / ti.fs;
    if (ti.fs <= 18 && ratio > 0 && ratio < 1.5 && cjkL < 6) {
      cjkL++;
      add("C", "cjk-leading", ti.el, `CJK body line-height ${ratio.toFixed(2)} (<1.5) at ${ti.fs}px`);
    }
  }

  const FORM = new Set(["INPUT", "SELECT", "TEXTAREA", "BUTTON", "OPTION"]);
  // hairline borders (exempt subtle translucent light hairlines <=14% alpha on dark surfaces, incl. modern oklch/gradient ancestors)
  const GRAD_COLOR_RE = /(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\([^)]+\)/gi;
  const gradientLayerColor = (bgImg, under) => {
    if (!bgImg || !/gradient\(/i.test(bgImg)) return null;
    const stops = [...bgImg.matchAll(GRAD_COLOR_RE)].map((m) => parseColor(m[0])).filter((c) => c && c.a > 0.05);
    if (!stops.length) return null;
    const solid = stops.filter((c) => c.a >= 0.85);
    let baseC = under;
    if (solid.length) {
      const brightestSolid = solid.reduce((best, c) => (lum(blend(c, under)) > lum(blend(best, under)) ? c : best));
      baseC = blend(brightestSolid, under);
    }
    const translucent = stops.filter((c) => c.a < 0.85);
    if (!translucent.length) return baseC;
    return translucent.reduce((best, c) => {
      const b = blend(c, baseC);
      return lum(b) > lum(best) ? b : best;
    }, baseC);
  };
  const hairSurfLum = (el) => {
    const chain = [];
    for (let cur = el; cur && cur !== de; cur = cur.parentElement) {
      if (cur === body && bodyPropagated) break;
      chain.push(cur);
    }
    let curColor = base;
    const deGrad = gradientLayerColor(cs(de).backgroundImage, curColor);
    if (deGrad) curColor = deGrad;
    if (body !== de) {
      const bodyGrad = gradientLayerColor(cs(body).backgroundImage, curColor);
      if (bodyGrad) curColor = bodyGrad;
    }
    for (let i = chain.length - 1; i >= 0; i--) {
      const st = cs(chain[i]);
      const bg = parseColor(st.backgroundColor);
      if (bg) curColor = blend(bg, curColor);
      const grad = gradientLayerColor(st.backgroundImage, curColor);
      if (grad) curColor = grad;
    }
    return lum(curColor);
  };
  const hair = [];
  for (const it of items) {
    if (FORM.has(it.el.tagName)) continue;
    const maxDim = Math.max(it.r.width, it.r.height);
    const minDim = Math.min(it.r.width, it.r.height);
    if (maxDim <= 24) continue; // micro status dot / hollow stepper node
    if (maxDim <= 44 && it.el.closest("button,label,[role='button'],[role='radio'],[role='checkbox'],[role='switch']")) continue; // decoupled control shell / radio ring inside FORM control
    if (minDim <= 2 && maxDim <= 240 && !ownText(it.el) && it.el.children.length === 0) continue; // short stepper/timeline connector hairline
    const s = cs(it.el);
    let surfL = null;
    const isHair = SIDES.some((sd) => {
      const w = parseFloat(s[`border${sd}Width`]);
      const c = parseColor(s[`border${sd}Color`]);
      if (!(w > 0 && w <= 1.5 && s[`border${sd}Style`] === "solid" && c && c.a > 0.08 && oklch(c).C < 0.03)) return false;
      if (c.a <= 0.14 && lum({ r: c.r, g: c.g, b: c.b, a: 1 }) >= 0.5) {
        if (surfL === null) surfL = hairSurfLum(it.el);
        if (surfL < 0.12) return false;
      }
      return true;
    });
    if (isHair) hair.push(it.el);
  }
  if (hair.length) add(hair.length > 2 ? "C" : "info", "hairline-borders", null, `${hair.length} elements use 1px gray solid borders: ${hair.slice(0, 5).map(cssPath).join(" | ")}`, null);

  // nested cards (ignore pure inset highlight shadows when detecting card elevation)
  const cardish = (el) => {
    const s = cs(el);
    const bg = parseColor(s.backgroundColor);
    if (!bg || bg.a < 0.5) return false;
    return hasOuterShadow(s.boxShadow) || borderSides(s).length >= 3;
  };
  let nested = 0;
  for (const it of items) {
    if (nested >= 5) break;
    if (FORM.has(it.el.tagName) || it.r.width < 80 || it.r.height < 40 || !cardish(it.el)) continue;
    let anc = it.el.parentElement;
    for (let d = 0; d < 3 && anc && anc !== body; d++, anc = anc.parentElement) {
      if (!cardish(anc)) continue;
      const ar = anc.getBoundingClientRect();
      const as = cs(anc);
      if (["fixed", "sticky"].includes(as.position) || anc.tagName === "DIALOG" || anc.getAttribute("role") === "dialog") break;
      if (ar.left <= 1 && ar.right >= W - 1) break; // full-bleed surface, not a card
      if (area(it.r) < 0.1 * area(ar)) break;
      nested++;
      add("C", "nested-cards", it.el, `card inside card: bordered/shadowed surface nested in ${cssPath(anc)}`);
      break;
    }
  }

  // concentric radius
  const paintsShape = (el, s) => (parseColor(s.backgroundColor) || { a: 0 }).a > 0.05 || borderSides(s).length > 0 || (s.boxShadow && s.boxShadow !== "none") || ["IMG", "VIDEO", "CANVAS"].includes(el.tagName);
  const CORNERS = [["TopLeft", "left", "top"], ["TopRight", "right", "top"], ["BottomRight", "right", "bottom"], ["BottomLeft", "left", "bottom"]];
  let conc = 0;
  for (const it of items) {
    if (conc >= 6) break;
    const ps = cs(it.el);
    if (!paintsShape(it.el, ps)) continue;
    for (const ch of it.el.children) {
      const cr = visRect(ch);
      if (!cr) continue;
      const chs = cs(ch);
      if (!paintsShape(ch, chs)) continue;
      for (const [corner, hx, vy] of CORNERS) {
        const R = radiusPx(ps[`border${corner}Radius`], it.r.width);
        const r = radiusPx(chs[`border${corner}Radius`], cr.width);
        if (!(R > 0 && r > 0)) continue;
        if (r >= Math.min(cr.width, cr.height) / 2 - 0.5) continue; // pill/circle shape is intentional
        const dx = hx === "left" ? cr.left - it.r.left : it.r.right - cr.right;
        const dy = vy === "top" ? cr.top - it.r.top : it.r.bottom - cr.bottom;
        if (dx < 0 || dy < 0 || dx > 24 || dy > 24) continue;
        const d = Math.min(dx, dy);
        const ideal = Math.max(0, R - d);
        if ((Math.abs(r - ideal) > 4 && r > R) || r > ideal + 6) {
          conc++;
          add("C", "concentric-radius", ch, `inner radius ${round(r)}px vs outer ${round(R)}px with ${round(d)}px inset; concentric ≈ ${round(ideal)}px`);
          break;
        }
      }
      if (conc >= 6) break;
    }
  }

  // bounded local physical domain artifact zone exemption: exempts only non-root sub-containers <45% viewport area
  const ARTIFACT_ROOT_TAGS = new Set(["HTML", "BODY", "MAIN"]);
  const artifactZoneCache = new Map();
  const getBoundedArtifactBox = (az) => {
    if (!az || az.nodeType !== 1) return null;
    if (artifactZoneCache.has(az)) return artifactZoneCache.get(az);
    let box = null;
    const isMainRole = (az.getAttribute("role") || "").trim().toLowerCase() === "main";
    if (!ARTIFACT_ROOT_TAGS.has(az.tagName) && !isMainRole && az !== de && az !== body && !az.querySelector("main,[role='main']")) {
      const s = cs(az);
      if (s.display !== "contents") {
        const ar = visRect(az);
        const vpArea = Math.max(1, VW * H);
        if (ar && ar.width > 0 && ar.height > 0) {
          const effW = Math.max(ar.width, az.scrollWidth || 0);
          const effH = Math.max(ar.height, az.scrollHeight || 0);
          if (effW * effH < vpArea * 0.45) box = { ar, effW, effH, vpArea };
        }
      }
    }
    artifactZoneCache.set(az, box);
    return box;
  };
  const inBoundedArtifactZone = (el) => {
    const az = el.closest("[data-artifact-zone]");
    if (!az) return false;
    const box = getBoundedArtifactBox(az);
    if (!box) return false;
    if (el === az) return true;
    const er = visRect(el);
    if (!er || er.width * er.height >= box.vpArea * 0.45) return false;
    for (let cur = el; cur && cur !== az; cur = cur.parentElement) {
      if (cs(cur).position === "fixed") return false;
    }
    if (
      er.width > box.effW + 8 ||
      er.height > box.effH + 8 ||
      er.left < box.ar.left - 8 ||
      er.top < box.ar.top - 8 ||
      er.right > box.ar.left + box.effW + 8 ||
      er.bottom > box.ar.top + box.effH + 8
    ) {
      return false;
    }
    return true;
  };

  // corner mismatch: square-cornered surfaces mixed with rounded ones on the same screen
  const clipRadius = (el) => {
    for (let c = el.parentElement, d = 0; c && c !== body && d < 3; c = c.parentElement, d++) {
      const s = cs(c);
      if (s.overflow === "visible" && s.overflowX === "visible") continue;
      const v = radiusPx(s.borderTopLeftRadius, c.getBoundingClientRect().width);
      if (v > 0) return v;
    }
    return 0;
  };
  const surfaces = [];
  for (const it of items) {
    const { el, r } = it;
    if (r.width < 120 || r.height < 60 || FORM.has(el.tagName) || isBleed(el) || inBoundedArtifactZone(el)) continue;
    if (r.left <= 0.5 && r.right >= W - 0.5) continue; // full-bleed band
    const s = cs(el);
    const media = ["IMG", "VIDEO", "CANVAS"].includes(el.tagName) || (s.backgroundImage && s.backgroundImage !== "none");
    if (!media) {
      const bg = parseColor(s.backgroundColor);
      if (!bg || bg.a < 0.5) continue;
      const under = el.parentElement ? effectiveBg(el.parentElement, -1, -1) : base;
      const own = blend(bg, under || base);
      const shaped = (s.boxShadow && s.boxShadow !== "none") || borderSides(s).length > 0;
      if (under && Math.abs(lum(own) - lum(under)) < 0.01 && !shaped) continue; // same tone as its parent: not a visible surface
    }
    let rad = radiusPx(s.borderTopLeftRadius, r.width) || 0;
    if (!rad) rad = clipRadius(el);
    surfaces.push({ el, rad });
  }
  const roundedS = surfaces.filter((x) => x.rad >= 4);
  const squareS = surfaces.filter((x) => x.rad < 1);
  if (roundedS.length >= 2 && squareS.length) {
    const radii = [...new Set(roundedS.map((x) => round(x.rad)))].slice(0, 3).join("/");
    add("C", "corner-mismatch", squareS[0].el, `${squareS.length} square-cornered surface(s) beside ${roundedS.length} rounded ones (${radii}px): ${squareS.slice(0, 4).map((x) => cssPath(x.el)).join(" | ")}; use the system radius, mark bounded physical domain objects (<45% viewport) with data-artifact-zone, or make them true full-bleed bands`);
  }

  // axis near-miss: text blocks starting 1–6px apart read as misalignment, not as intent
  const starts = new Map();
  for (const ti of textItems) {
    if (/^inline/.test(ti.s.display) || ti.el.closest(INTERACTIVE) || xScroller(ti.el) || isBleed(ti.el)) continue;
    if (paintsBox(ti.el, ti.s)) continue; // text inside its own card/chip follows that box's padding, not the page axis
    if (["center", "right", "end"].includes(ti.s.textAlign)) continue;
    const ex = textExtent(ti.el);
    if (!ex || ex.left < 0 || ex.left > VW * 0.5) continue;
    const k = round(ex.left);
    const e = starts.get(k);
    if (e) e.n++;
    else starts.set(k, { n: 1, el: ti.el });
  }
  const axes = [...starts.keys()].sort((a, b) => a - b);
  let nearMiss = 0;
  for (let i = 1; i < axes.length && nearMiss < 3; i++) {
    const a = axes[i - 1];
    const b = axes[i];
    const gap = b - a;
    const na = starts.get(a).n;
    const nb = starts.get(b).n;
    if (gap < 1 || gap > 6 || na + nb < 3) continue;
    nearMiss++;
    add("C", "axis-near-miss", starts.get(na >= nb ? b : a).el, `text blocks start at x=${a}px (×${na}) and x=${b}px (×${nb}): ${gap}px apart reads as misalignment; snap to one axis or separate by ≥12px`);
  }

  // sibling-gap-mismatch: peer cards/items in the same row or stack with inconsistent gaps (e.g. 22px vs 17px)
  const checkGapRun = (run, axis, parentEl) => {
    if (run.length < 3) return false;
    const gaps = [];
    for (let i = 1; i < run.length; i++) {
      const prev = run[i - 1].r;
      const cur = run[i].r;
      const g = axis === "x" ? cur.left - prev.right : cur.top - prev.bottom;
      if (g < 1) return false; // touching or overlapping items handled elsewhere
      gaps.push(round(g));
    }
    if (gaps.length < 2) return false;
    // Detect unintended near-equal gap drift while allowing intentional large section breaks (>=2.2x jump)
    let badPair = null;
    for (let i = 1; i < gaps.length; i++) {
      const a = gaps[i - 1];
      const b = gaps[i];
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const diff = hi - lo;
      if (diff >= 3 && diff <= 24 && hi < lo * 2.2) {
        badPair = [a, b, i];
        break;
      }
    }
    if (!badPair) return false;
    const [a, b, idx] = badPair;
    add(
      "C",
      "sibling-gap-mismatch",
      parentEl,
      `${run.length} peer ${axis === "x" ? "row" : "column"} items under ${cssPath(parentEl)} have uneven gaps (${gaps.join("px, ")}px; adjacent ${a}px vs ${b}px around ${cssPath(run[idx].el)}); unify sibling spacing or mark intentional breaks with data-gap-exempt`,
    );
    return true;
  };
  let siblingGapN = 0;
  const GAP_SKIP_PARENTS = new Set(["BODY", "HTML", "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "SVG"]);
  for (const it of items) {
    if (siblingGapN >= 4) break;
    const pel = it.el;
    if (GAP_SKIP_PARENTS.has(pel.tagName) || pel.hasAttribute("data-gap-exempt") || pel.closest("[data-gap-exempt]")) continue;
    const ps = cs(pel);
    const flexJustify = /^flex|inline-flex/.test(ps.display) ? ps.justifyContent : "";
    const children = [];
    for (const ch of pel.children) {
      if (ch.hasAttribute("data-gap-exempt")) continue;
      const cr = visRect(ch);
      if (!cr || cr.width < 48 || cr.height < 24) continue;
      const chs = cs(ch);
      if (["fixed", "absolute"].includes(chs.position)) continue;
      const boxLike = paintsShape(ch, chs) || ch.tagName === "LI" || ch.tagName === "ARTICLE" || ch.tagName === "SECTION";
      if (!boxLike) continue;
      children.push({ el: ch, r: cr, s: chs, tag: ch.tagName, shaped: paintsShape(ch, chs) });
    }
    if (children.length < 3) continue;
    // Partition into contiguous homogeneous peer runs (same tag & surface kind)
    const runs = [];
    let cur = [children[0]];
    for (let i = 1; i < children.length; i++) {
      const prev = cur[cur.length - 1];
      const next = children[i];
      const sameKind = next.tag === prev.tag && next.shaped === prev.shaped;
      if (sameKind) cur.push(next);
      else {
        if (cur.length >= 3) runs.push(cur);
        cur = [next];
      }
    }
    if (cur.length >= 3) runs.push(cur);
    for (const run of runs) {
      if (siblingGapN >= 4) break;
      // Split into horizontal rows first
      const rows = [];
      for (const node of run) {
        const matchRow = rows.find((row) => {
          const ref = row[0].r;
          const ovY = Math.min(ref.bottom, node.r.bottom) - Math.max(ref.top, node.r.top);
          return ovY >= 0.5 * Math.min(ref.height, node.r.height);
        });
        if (matchRow) matchRow.push(node);
        else rows.push([node]);
      }
      let flagged = false;
      if (!/space-/.test(flexJustify)) {
        for (const row of rows) {
          if (row.length < 3) continue;
          const sorted = [...row].sort((a, b) => a.r.left - b.r.left);
          const hs = sorted.map((x) => x.r.height);
          const ws = sorted.map((x) => x.r.width);
          const minH = Math.min(...hs);
          const maxH = Math.max(...hs);
          const minW = Math.min(...ws);
          const maxW = Math.max(...ws);
          const isControlChip = ["BUTTON", "A", "INPUT"].includes(sorted[0].tag) && (minW < 100 || maxW / minW > 1.35);
          if (isControlChip || maxH / minH > 1.35) continue;
          if (checkGapRun(sorted, "x", pel)) {
            siblingGapN++;
            flagged = true;
            break;
          }
        }
      }
      // If single vertical stack (each row has 1 item), check vertical gaps among card/list peers
      if (!flagged && rows.length >= 3 && rows.every((r) => r.length === 1)) {
        const stack = [...run].sort((a, b) => a.r.top - b.r.top);
        const ws = stack.map((x) => x.r.width);
        const lefts = stack.map((x) => x.r.left);
        const alignedX = Math.max(...lefts) - Math.min(...lefts) <= 8;
        const uniformW = Math.max(...ws) / Math.min(...ws) <= 1.25;
        const isPeerStack = stack[0].shaped || pel.tagName === "UL" || pel.tagName === "OL";
        if (alignedX && uniformW && isPeerStack && checkGapRun(stack, "y", pel)) {
          siblingGapN++;
        }
      }
    }
  }

  // icon fill
  for (const it of items) {
    const { el, r } = it;
    if (r.width > 56 || r.height > 56 || r.width < 12 || r.height < 12 || el.children.length !== 1 || ownText(el)) continue;
    const s = cs(el);
    if (!((parseColor(s.backgroundColor) || { a: 0 }).a > 0.05 || borderSides(s).length)) continue;
    const ch = el.children[0];
    const cr = visRect(ch);
    if (!cr) continue;
    let iw = cr.width;
    let ih = cr.height;
    const tag = ch.tagName.toLowerCase();
    if (tag === "svg") {
      try {
        const bb = ch.getBBox();
        const vb = ch.viewBox && ch.viewBox.baseVal;
        const k = vb && vb.width ? Math.min(cr.width / vb.width, cr.height / vb.height) : 1;
        if (bb.width > 0) {
          iw = bb.width * k;
          ih = bb.height * k;
        }
      } catch {}
    } else if (tag !== "img") {
      const t = (ch.textContent || "").trim();
      const chS = cs(ch);
      const iconFont = ch.children.length === 0 && t.length > 0 && (/[\ue000-\uf8ff]/.test(t) || /icon|symbol|material|awesome/i.test(chS.fontFamily));
      if (!iconFont) continue;
      iw = ih = parseFloat(chS.fontSize);
    }
    const ratio = Math.max(iw / r.width, ih / r.height);
    if (tag === "img" && ratio >= 0.95) continue; // avatar / thumbnail fills its frame
    if (ratio > 0.55) add("C", "icon-fill", el, `icon fills ${round(ratio * 100)}% of its ${round(r.width)}×${round(r.height)} shell (>55%); shrink glyph to ~40–50%`);
  }

  // touch targets
  if (mobile) {
    const small = [];
    for (const c of ctrls) {
      let { el, r } = c;
      if (el.tagName === "INPUT" && /^(checkbox|radio)$/i.test(el.type)) {
        const lab = el.closest("label") || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`));
        const lr = lab ? visRect(lab) : null;
        if (lr && Math.min(lr.width, lr.height) > Math.min(r.width, r.height)) r = lr;
      }
      if (el.tagName === "A" && /^inline/.test(cs(el).display)) {
        const p = el.parentElement;
        const ptxt = p ? ownText(p) : "";
        if (ptxt.length > 0) continue; // inline text link inside running text
      }
      if (r.width < 43.5 || r.height < 43.5) small.push({ el, r });
    }
    small.slice(0, 8).forEach((s, i) => add("C", "touch-target", s.el, `tap target ${round(s.r.width)}×${round(s.r.height)}px (<44×44)${i === 7 && small.length > 8 ? `; +${small.length - 8} more` : ""}`, docRect(s.r)));
  }

  // contrast
  const lowC = [];
  for (const ti of textItems) {
    if (ti.el.closest(":disabled,[aria-disabled=true]")) continue;
    const tc = parseColor(ti.s.color);
    if (!tc) continue;
    const li = lineInfo(ti.el, ti.fs);
    const pr = li ? li.first : ti.r;
    const bg = effectiveBg(ti.el, pr.left + Math.min(pr.width, 8) / 2, pr.top + pr.height / 2);
    if (!bg) continue;
    const fg = blend({ ...tc, a: tc.a * opacityOf(ti.el) }, bg);
    const l1 = lum(fg);
    const l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const large = ti.fs >= 24 || (ti.fs >= 18.66 && parseInt(ti.s.fontWeight, 10) >= 700);
    const need = large ? 3 : 4.5;
    if (ratio < need - 0.05) lowC.push({ ti, ratio, need, fg, bg });
  }
  lowC.sort((a, b) => a.ratio - b.ratio);
  lowC.slice(0, 10).forEach((x, i) => add("C", "contrast", x.ti.el, `contrast ${x.ratio.toFixed(2)}:1 < ${x.need} (${hex(x.fg)} on ${hex(x.bg)}, ${x.ti.fs}px) "${x.ti.t.slice(0, 24)}"${i === 9 && lowC.length > 10 ? `; +${lowC.length - 10} more` : ""}`));

  // gray temperature (same-tier neutral mixing across bg/border/text; exempts cross-polarity contrast & data-warm-cool-ok) + accent budget (UI chrome sprawl vs categorical data swatches/charts)
  const warmBg = new Map();
  const coolBg = new Map();
  const warmBorder = new Map();
  const coolBorder = new Map();
  const warmText = new Map();
  const coolText = new Map();
  const accents = new Map();
  const accentEls = [];
  const ACCENT_DATA_RE = /(?:^|[-_\s])(?:chart|graph|plot|sparkline|legend|swatch|meter|donut|pie)(?:$|[-_\s])/i;
  const isDataAccentMark = (el) => {
    if (el.closest("[data-accent-exempt]")) return true;
    if (el.closest(INTERACTIVE)) return false;
    if (el.closest("[data-chart],[data-swatch],[data-legend],[role='img'],[role='meter'],[role='progressbar']")) return true;
    const txtChars = [...(el.textContent || "").replace(/\s+/g, "")].length;
    if (txtChars > 2) return false;
    let cur = el;
    for (let d = 0; cur && cur !== body && d < 2; d++, cur = cur.parentElement) {
      const tok = `${cur.id || ""} ${typeof cur.className === "string" ? cur.className : ""}`;
      if (ACCENT_DATA_RE.test(tok)) return true;
    }
    return false;
  };
  for (const rootEl of [de, body]) {
    if (rootEl.closest("[data-warm-cool-ok]")) continue;
    const bg = parseColor(cs(rootEl).backgroundColor);
    if (!bg || bg.a < 0.5) continue;
    const o = oklch(bg);
    if (o.C >= 0.004 && o.C <= 0.024) {
      const hx = hex(bg);
      if (o.h >= 20 && o.h < 110) warmBg.set(hx, { path: rootEl.tagName.toLowerCase(), L: o.L });
      else if (o.h >= 180 && o.h < 300) coolBg.set(hx, { path: rootEl.tagName.toLowerCase(), L: o.L });
    }
  }
  for (const it of items) {
    const s = cs(it.el);
    const cols = [];
    const bg = parseColor(s.backgroundColor);
    if (bg && bg.a >= 0.5) cols.push(["bg", bg]);
    for (const sd of borderSides(s)) {
      const c = parseColor(s[`border${sd}Color`]);
      if (c && c.a >= 0.5) cols.push(["border", c]);
    }
    const skipWarmCool = Boolean(it.el.closest("[data-warm-cool-ok]")) || inBoundedArtifactZone(it.el);
    for (const [kind, c] of cols) {
      const o = oklch(c);
      const hx = hex(c);
      if (!skipWarmCool && o.C >= 0.004 && o.C <= 0.024) {
        const wMap = kind === "bg" ? warmBg : warmBorder;
        const cMap = kind === "bg" ? coolBg : coolBorder;
        if (o.h >= 20 && o.h < 110) wMap.set(hx, { path: cssPath(it.el), L: o.L });
        else if (o.h >= 180 && o.h < 300) cMap.set(hx, { path: cssPath(it.el), L: o.L });
      } else if (kind === "bg" && o.C > 0.12 && !isDataAccentMark(it.el)) {
        const minDim = Math.min(it.r.width, it.r.height);
        const maxDim = Math.max(it.r.width, it.r.height);
        const boxArea = it.r.width * it.r.height;
        const txtChars = [...(it.el.textContent || "").replace(/\s+/g, "")].length;
        const isCompactGlyphTile = !it.el.closest(INTERACTIVE) && maxDim <= 48 && txtChars <= 2;
        if (!isCompactGlyphTile && ((txtChars > 0 && minDim >= 24 && boxArea >= 1500) || (minDim >= 28 && boxArea >= 2500))) {
          accents.set(hx, Math.floor(o.h / 30));
          accentEls.push({ el: it.el, hx });
        }
      }
    }
  }
  for (const ti of textItems) {
    if (ti.el.closest("[data-warm-cool-ok]") || inBoundedArtifactZone(ti.el)) continue;
    const tc = parseColor(ti.s.color);
    if (!tc || tc.a < 0.5) continue;
    const o = oklch(tc);
    if (o.C >= 0.004 && o.C <= 0.024) {
      const hx = hex(tc);
      if (o.h >= 20 && o.h < 110) warmText.set(hx, { path: cssPath(ti.el), L: o.L });
      else if (o.h >= 180 && o.h < 300) coolText.set(hx, { path: cssPath(ti.el), L: o.L });
    }
  }
  const findBandClash = (wMap, cMap) => {
    if (wMap.size < 2 || cMap.size < 2) return null;
    const wEntries = [...wMap.entries()];
    const cEntries = [...cMap.entries()];
    const anchors = [...wEntries, ...cEntries].map(([, v]) => v.L);
    for (const L0 of anchors) {
      const wBand = wEntries.filter(([, w]) => Math.abs(w.L - L0) <= 0.14);
      const cBand = cEntries.filter(([, c]) => Math.abs(c.L - L0) <= 0.14);
      if (wBand.length >= 2 && cBand.length >= 2) return { wClash: wBand, cClash: cBand };
    }
    return null;
  };
  const grayClash = findBandClash(warmBg, coolBg) || findBandClash(warmBorder, coolBorder) || findBandClash(warmText, coolText);
  if (grayClash) {
    const ex = (arr) => arr.slice(0, 3).map(([h, v]) => `${h} (${v.path})`).join(", ");
    add("C", "gray-temperature", null, `mixed warm and cool neutrals at same lightness tier — warm: ${ex(grayClash.wClash)}; cool: ${ex(grayClash.cClash)} (mark intentional contrast with data-warm-cool-ok or bounded physical objects <45% viewport with data-artifact-zone)`, null);
  }
  if (accents.size) {
    const hues = new Set(accents.values());
    const topAccentEls = accentEls.filter((a) => !accentEls.some((o) => o !== a && o.el.contains(a.el)));
    const overBudget = hues.size > 3 || topAccentEls.length >= 4;
    add(overBudget ? "C" : "info", "accent-budget", topAccentEls[0]?.el || null, `${topAccentEls.length} wide high-chroma UI fill block(s) across ${hues.size} hue bucket(s): ${[...accents.keys()].slice(0, 6).join(" ")}`, null);
  }

  // transition: all with non-zero duration (initial transition-property is "all" with 0s duration, so duration > 0 is required)
  const transAll = [];
  for (const it of items) {
    const s = cs(it.el);
    const props = (s.transitionProperty || "").split(",").map((p) => p.trim());
    const durs = (s.transitionDuration || "").split(",").map((d) => parseFloat(d) || 0);
    if (props.some((p, i) => p === "all" && (durs[i % durs.length] || 0) > 0)) transAll.push(it.el);
  }
  if (transAll.length) {
    add("C", "transition-all", transAll[0], `${transAll.length} element(s) use transition: all with non-zero duration (${transAll.slice(0, 4).map(cssPath).join(" | ")}); list exact animated properties instead`);
  }

  // fe-turbulence: full-page / large-surface real-time SVG <feTurbulence> noise filters (stalls 2x high-DPI rendering & scroll)
  {
    const vpArea = Math.max(1, VW * H);
    const hasDataUriTurbulence = (val) => {
      if (!val || !/data:image\/svg\+xml/i.test(val)) return false;
      const uris = [];
      if (/^data:image\/svg\+xml/i.test(val.trim())) {
        uris.push(val.trim());
      } else {
        for (const m of val.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^)"'\s]+))\s*\)/gi)) {
          const u = m[1] ?? m[2] ?? m[3] ?? "";
          if (/data:image\/svg\+xml/i.test(u)) uris.push(u);
        }
      }
      for (const uri of uris) {
        const comma = uri.indexOf(",");
        if (comma < 0) continue;
        const meta = uri.slice(0, comma);
        const payload = uri.slice(comma + 1);
        let decoded = payload;
        if (/;base64/i.test(meta)) {
          try {
            decoded = atob(payload.replace(/\s+/g, ""));
          } catch {}
        } else {
          try {
            decoded = decodeURIComponent(payload);
          } catch {}
        }
        if (/feTurbulence/i.test(decoded)) return true;
      }
      return false;
    };
    const turbFilterIds = new Set();
    for (const flt of document.querySelectorAll("filter[id]")) {
      for (const node of flt.querySelectorAll("*")) {
        if ((node.localName || node.tagName || "").toLowerCase() === "feturbulence") {
          turbFilterIds.add(flt.id);
          break;
        }
      }
    }
    const usesTurbFilter = (fltStr) => {
      if (!fltStr || fltStr === "none" || !turbFilterIds.size) return false;
      for (const m of fltStr.matchAll(/url\(\s*["']?#([^"')]+)["']?\s*\)/gi)) {
        if (turbFilterIds.has(m[1])) return true;
      }
      return false;
    };
    const pseudoIsLarge = (pst, hostRect) => {
      const pw = parseFloat(pst.width);
      const ph = parseFloat(pst.height);
      if (Number.isFinite(pw) && Number.isFinite(ph) && pw > 0 && ph > 0) {
        return pw * ph >= vpArea * 0.35;
      }
      if (pst.position === "fixed") return true;
      return hostRect ? hostRect.width * hostRect.height >= vpArea * 0.35 : false;
    };
    const turbHits = [];
    const turbSeen = new Set();
    const recordTurb = (el, label) => {
      if (turbSeen.has(label)) return;
      turbSeen.add(label);
      turbHits.push({ el, label });
    };
    const styleHasTurb = (st) => hasDataUriTurbulence(st.backgroundImage) || usesTurbFilter(st.filter) || usesTurbFilter(st.backdropFilter);
    for (const rootEl of [de, body]) {
      const rootName = rootEl.tagName.toLowerCase();
      if (styleHasTurb(cs(rootEl))) recordTurb(rootEl, rootName);
      for (const pseudo of ["::before", "::after"]) {
        const pst = getComputedStyle(rootEl, pseudo);
        if (!pst.content || pst.content === "none") continue;
        if (pseudoIsLarge(pst, { width: VW, height: H }) && styleHasTurb(pst)) recordTurb(rootEl, `${rootName}${pseudo}`);
      }
    }
    for (const it of items) {
      if (turbHits.length >= 4) break;
      const large = it.r.width * it.r.height >= vpArea * 0.35;
      const baseLabel = cssPath(it.el);
      if (large && styleHasTurb(cs(it.el))) recordTurb(it.el, baseLabel);
      for (const pseudo of ["::before", "::after"]) {
        const pst = getComputedStyle(it.el, pseudo);
        if (!pst.content || pst.content === "none") continue;
        if (pseudoIsLarge(pst, it.r) && styleHasTurb(pst)) recordTurb(it.el, `${baseLabel}${pseudo}`);
      }
    }
    for (const img of document.images) {
      if (turbHits.length >= 4 || isIgnored(img)) continue;
      const src = img.currentSrc || img.getAttribute("src") || "";
      if (!hasDataUriTurbulence(src)) continue;
      const ir = visRect(img);
      if (ir && ir.width * ir.height >= vpArea * 0.35) recordTurb(img, cssPath(img));
    }
    for (const svg of document.querySelectorAll("svg")) {
      if (turbHits.length >= 4 || isIgnored(svg)) continue;
      let hasTurb = false;
      for (const node of svg.querySelectorAll("*")) {
        if ((node.localName || node.tagName || "").toLowerCase() === "feturbulence") {
          hasTurb = true;
          break;
        }
      }
      if (!hasTurb) continue;
      const sr = visRect(svg);
      if (sr && sr.width * sr.height >= vpArea * 0.35) recordTurb(svg, cssPath(svg));
    }
    if (turbHits.length) {
      add(
        "C",
        "fe-turbulence",
        turbHits[0].el,
        `${turbHits.length} large/full-page SVG <feTurbulence> noise filter(s) (${turbHits.map((h) => h.label).join(" | ")}); replace with a tiny pre-baked static noise bitmap (1–3% opacity) or pure CSS surface ladder to prevent 2× render stalls`,
      );
    }
  }

  // text-clip: overflow-y: hidden|clip slicing a visible line of text vertically (excludes explicit line-clamp, scrollers & sr-only)
  {
    let clipN = 0;
    const clipFlagged = new Set();
    for (const ti of textItems) {
      if (clipN >= 6) break;
      if (ti.el.closest('[aria-hidden="true"]')) continue;
      const clippers = [];
      let clamped = false;
      for (let c = ti.el; c && c !== body && c !== de; c = c.parentElement) {
        const sc = cs(c);
        if (parseInt(sc.webkitLineClamp, 10) > 0 || (sc.lineClamp && sc.lineClamp !== "none")) {
          clamped = true;
          break;
        }
        if (sc.clip !== "auto" || (sc.clipPath && sc.clipPath !== "none")) {
          clamped = true;
          break;
        }
        if (sc.overflowY === "auto" || sc.overflowY === "scroll") break;
        if (sc.overflowY === "hidden" || sc.overflowY === "clip") {
          const cr = c.getBoundingClientRect();
          if (cr.width <= 4 || cr.height < 8) {
            clamped = true;
            break;
          }
          clippers.push(c);
        }
      }
      if (clamped || !clippers.length) continue;
      for (const clipper of clippers) {
        if (clipFlagged.has(clipper)) continue;
        const csClip = cs(clipper);
        const cr = clipper.getBoundingClientRect();
        if (clipper.scrollHeight <= clipper.clientHeight + 3) continue;
        const clipTop = cr.top + (parseFloat(csClip.borderTopWidth) || 0);
        const clipBottom = cr.bottom - (parseFloat(csClip.borderBottomWidth) || 0);
        const isEllipsis = csClip.whiteSpace === "nowrap" && csClip.textOverflow === "ellipsis";
        const minCutPx = isEllipsis ? 4 : 3;
        const minCutFrac = isEllipsis ? 0.28 : 0.2;
        let sliced = null;
        for (const n of ti.el.childNodes) {
          if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
          const rg = document.createRange();
          rg.selectNodeContents(n);
          for (const rc of rg.getClientRects()) {
            if (rc.width <= 1 || rc.height <= 2) continue;
            const visB = clipBottom - rc.top;
            const cutB = rc.bottom - clipBottom;
            if (visB >= 2 && cutB >= Math.max(minCutPx, rc.height * minCutFrac)) {
              sliced = { side: "bottom", cut: round(cutB), h: round(rc.height) };
              break;
            }
            const visT = rc.bottom - clipTop;
            const cutT = clipTop - rc.top;
            if (visT >= 2 && cutT >= Math.max(minCutPx, rc.height * minCutFrac)) {
              sliced = { side: "top", cut: round(cutT), h: round(rc.height) };
              break;
            }
          }
          if (sliced) break;
        }
        if (sliced) {
          clipN++;
          clipFlagged.add(clipper);
          add("C", "text-clip", ti.el, `overflow:${csClip.overflowY} on ${cssPath(clipper)} slices a ${sliced.h}px text line by ${sliced.cut}px at the ${sliced.side} edge; grow container, allow scroll, or use explicit line-clamp`);
          break;
        }
      }
    }
  }

  // ellipsis-clip: single-line text-overflow:ellipsis unexpectedly cutting off short UI headings/buttons/alerts/summaries without tooltip or data-ellipsis-ok
  {
    const ELLIPSIS_SKIP_ANCESTOR = "pre, code, textarea, input, select, [data-ellipsis-ok], [aria-hidden='true']";
    let ellipN = 0;
    const ellipFlagged = new Set();
    for (const ti of textItems) {
      if (ellipN >= 5) break;
      if (ti.el.closest(ELLIPSIS_SKIP_ANCESTOR)) continue;
      if (activeModals.length && !modalLayerOf(ti.el)) continue;
      let target = null;
      for (let c = ti.el, depth = 0; c && c !== body && c !== de && depth < 3; c = c.parentElement, depth++) {
        if (c.hasAttribute("data-ellipsis-ok")) { target = null; break; }
        const sc = cs(c);
        if (sc.textOverflow === "ellipsis" && sc.whiteSpace === "nowrap" && (sc.overflowX === "hidden" || sc.overflowX === "clip")) {
          target = c;
          break;
        }
      }
      if (!target || ellipFlagged.has(target)) continue;
      const txt = (target.textContent || "").replace(/\s+/g, " ").trim();
      if (!txt || txt.length > 60) continue;
      if (target.clientWidth < 24 || target.scrollWidth <= target.clientWidth + 3) continue;
      const tip = (target.getAttribute("title") || target.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      if (tip && tip.includes(txt)) continue;
      if (target.closest("td") && !target.matches("button, a, [role='button'], [role='alert'], h1, h2, h3, h4")) continue;
      ellipN++;
      ellipFlagged.add(target);
      add(
        "C",
        "ellipsis-clip",
        target,
        `single-line ellipsis truncates "${txt.slice(0, 32)}${txt.length > 32 ? "…" : ""}" (scrollWidth ${round(target.scrollWidth)}px > clientWidth ${round(target.clientWidth)}px); allow wrap, widen container, expose full text via title, or mark data-ellipsis-ok`,
      );
    }
  }

  // focus-outline-none: interactive controls stripping focus outline with no surviving visible :focus / :focus-visible / :focus-within / :has() replacement
  {
    const splitTopCommas = (str) => {
      const res = [];
      let start = 0;
      let p = 0;
      let b = 0;
      let q = "";
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (q) {
          if (ch === "\\") i++;
          else if (ch === q) q = "";
        } else if (ch === '"' || ch === "'") q = ch;
        else if (ch === "(") p++;
        else if (ch === ")" && p > 0) p--;
        else if (ch === "[") b++;
        else if (ch === "]" && b > 0) b--;
        else if (ch === "," && p === 0 && b === 0) {
          const s = str.slice(start, i).trim();
          if (s) res.push(s);
          start = i + 1;
        }
      }
      const tail = str.slice(start).trim();
      if (tail) res.push(tail);
      return res;
    };
    const stripCssFns = (val) => {
      let out = "";
      let i = 0;
      while (i < val.length) {
        const m = /^(?:var|color-mix|rgba?|hsla?|oklch|oklab|hwb|lab|lch|color|calc)\s*\(/i.exec(val.slice(i));
        if (m && (i === 0 || !/[\w-]/.test(val[i - 1]))) {
          let d = 1;
          i += m[0].length;
          while (i < val.length && d > 0) {
            if (val[i] === "(") d++;
            else if (val[i] === ")") d--;
            i++;
          }
          out += " ";
        } else out += val[i++];
      }
      return out;
    };
    const stripFnArgs = (sel, fnName) => {
      let out = "";
      let i = 0;
      const re = new RegExp(`^:${fnName}\\(`, "i");
      while (i < sel.length) {
        const m = re.exec(sel.slice(i));
        if (m) {
          let d = 1;
          i += m[0].length;
          while (i < sel.length && d > 0) {
            if (sel[i] === "(") d++;
            else if (sel[i] === ")") d--;
            i++;
          }
        } else out += sel[i++];
      }
      return out;
    };
    const selSpec = (sel) => {
      const s = stripFnArgs(sel, "where").replace(/::[\w-]+/g, " ");
      const ids = (s.match(/#[A-Za-z_][\w-]*/g) || []).length;
      const cls = (s.match(/\.[A-Za-z_][\w-]*|\[[^\]]+\]|:(?!is\(|not\(|has\(|where\()[A-Za-z_][\w-]*/g) || []).length;
      const tags = (s.replace(/#[A-Za-z_][\w-]*|\.[A-Za-z_][\w-]*|\[[^\]]+\]|:[A-Za-z_][\w-]*/g, " ").match(/\b[A-Za-z][A-Za-z0-9-]*\b/g) || []).length;
      return ids * 10000 + cls * 100 + tags;
    };
    const isKeywordNone = (v) => !v || /^(?:none|transparent|initial|unset|inherit|revert|hidden)$/i.test(v.trim());
    const hasVisibleBoxShadow = (st) => {
      const bs = (st.boxShadow || "").trim();
      if (isKeywordNone(bs)) return false;
      if (/^(?:rgba?\([^)]*,\s*0(?:\.0+)?\)|transparent)\s+0(?:px)?\s+0(?:px)?\s+0(?:px)?(?:\s+0(?:px)?)?$/i.test(bs)) return false;
      if (/^0(?:px)?\s+0(?:px)?\s+0(?:px)?(?:\s+0(?:px)?)?(?:\s+(?:transparent|rgba?\([^)]*,\s*0(?:\.0+)?\)))?$/i.test(bs)) return false;
      return true;
    };
    const hasVisibleOutline = (st) => {
      const os = st.outlineStyle;
      const ow = st.outlineWidth;
      const oc = st.outlineColor;
      if (os && os !== "none" && ow !== "0px" && oc !== "transparent" && (!oc || (parseColor(oc) || { a: 1 }).a > 0.05)) return true;
      if (st.outline && !/\b(?:none|0(?:px|em|rem)?|transparent)\b/i.test(stripCssFns(st.outline))) return true;
      return false;
    };
    const hasVisibleBorder = (st) => {
      if (st.borderWidth === "0px" || st.borderStyle === "none" || st.borderStyle === "hidden") return false;
      if (st.border && !/\b(?:none|hidden|0(?:px|em|rem)?|transparent)\b/i.test(stripCssFns(st.border))) return true;
      for (const p of ["borderWidth", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth"]) {
        const v = (st[p] || "").trim();
        if (v && (/var\(/i.test(v) || parseFloat(v) > 0)) return true;
      }
      for (const p of ["borderColor", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor"]) {
        const v = (st[p] || "").trim();
        if (!isKeywordNone(v) && (parseColor(v) || { a: 1 }).a > 0.05) return true;
      }
      return false;
    };
    const hasVisibleBgOrDeco = (st) => {
      for (const p of ["backgroundColor", "background", "textDecoration", "textDecorationLine", "filter"]) {
        const v = (st[p] || "").trim();
        if (isKeywordNone(v)) continue;
        if (p === "backgroundColor" && (parseColor(v) || { a: 1 }).a <= 0.05) continue;
        if (p === "background" && /^(?:none|transparent)$/i.test(stripCssFns(v).trim())) continue;
        return true;
      }
      return false;
    };
    const focusChannels = (st) => {
      const setsOutline = hasVisibleOutline(st);
      const setsShadow = hasVisibleBoxShadow(st);
      const setsOther = hasVisibleBorder(st) || hasVisibleBgOrDeco(st);
      return { any: setsOutline || setsShadow || setsOther, setsOutline, setsShadow, setsOther };
    };
    const stripsOutline = (st) => {
      if (st.outlineStyle === "none" || st.outlineWidth === "0px") return true;
      if (st.outlineColor === "transparent" || (st.outlineColor && (parseColor(st.outlineColor) || { a: 0 }).a <= 0.01)) return true;
      if (st.outline && /\b(?:none|0(?:px|em|rem)?|transparent)\b/i.test(stripCssFns(st.outline))) return true;
      return false;
    };
    const clearsShadow = (st) => Boolean(st.boxShadow) && !hasVisibleBoxShadow(st);
    const hasPseudoEl = (sel) => /::[\w-]+|:(?:before|after|first-line|first-letter)\b/i.test(sel);
    const cleanFocusSel = (sel, stripPseudoEl) => {
      let s = sel.replace(/:focus-visible\b/gi, "").replace(/:focus\b/gi, "");
      if (stripPseudoEl) s = s.replace(/::?(?:before|after)\b/gi, "");
      s = s.replace(/:(?:is|where)\(\s*\)/gi, "").trim();
      return s || "*";
    };
    const resolveNested = (parents, rawSelText) => {
      const parts = splitTopCommas(rawSelText);
      if (!parents.length) return parts;
      const res = [];
      for (const p of parents) {
        for (const c of parts) {
          if (c.includes("&")) res.push(c.replace(/&/g, /[\s>+~,]/.test(p) ? `:is(${p})` : p));
          else res.push(`${p} ${c}`);
        }
      }
      return res;
    };
    const baseStrips = [];
    const focusRules = [];
    const withinRules = [];
    let ruleOrder = 0;
    const walkFocus = (rules, parentSels = []) => {
      for (const rule of rules) {
        if (rule.type === 1 && rule.selectorText && rule.style) {
          const st = rule.style;
          const stripped = stripsOutline(st);
          const ch = focusChannels(st);
          const clrSh = clearsShadow(st);
          const resolved = resolveNested(parentSels, rule.selectorText);
          for (const sel of resolved) {
            const ord = ++ruleOrder;
            if (/:focus-within\b/i.test(sel)) {
              if (ch.any) withinRules.push(cleanFocusSel(sel.replace(/:focus-within\b/gi, ""), true));
              continue;
            }
            if (/:has\([^)]*:focus(?:-visible)?[^)]*\)/i.test(sel)) {
              if (ch.any) withinRules.push(cleanFocusSel(stripFnArgs(sel, "has"), true));
              continue;
            }
            if (/:focus:not\(:focus-visible\)/i.test(sel)) continue;
            const isFocus = /:focus(?:-visible)?\b/i.test(sel);
            if (isFocus) {
              const spec = selSpec(sel);
              if (ch.any) {
                focusRules.push({ sel: cleanFocusSel(sel, true), order: ord, spec, restore: true, strip: false, ...ch });
              } else if (stripped && !hasPseudoEl(sel)) {
                focusRules.push({ sel: cleanFocusSel(sel, false), order: ord, spec, restore: false, strip: true, clearsShadow: clrSh });
              }
            } else if (stripped && !hasPseudoEl(sel)) {
              baseStrips.push(sel);
            }
          }
          if (rule.cssRules && rule.cssRules.length) walkFocus(rule.cssRules, resolved);
        } else if (rule.cssRules) {
          if (rule.type === 4 && rule.conditionText && !matchMedia(rule.conditionText).matches) continue;
          if (rule.type === 12 && rule.conditionText && typeof CSS !== "undefined" && CSS.supports) {
            try {
              if (!CSS.supports(rule.conditionText)) continue;
            } catch {}
          }
          walkFocus(rule.cssRules, parentSels);
        }
      }
    };
    for (const sh of document.styleSheets) {
      try {
        walkFocus(sh.cssRules);
      } catch {}
    }
    const anyFocusStrip = focusRules.some((r) => r.strip);
    if (baseStrips.length || anyFocusStrip || ctrls.some((c) => stripsOutline(c.el.style))) {
      const safeMatch = (el, sel) => {
        try {
          return el.matches(sel);
        } catch {
          return false;
        }
      };
      const focusOffenders = [];
      for (const c of ctrls.slice(0, 120)) {
        const el = c.el;
        if (el.matches(":disabled,[aria-disabled=true]") || el.getAttribute("tabindex") === "-1") continue;
        const matched = focusRules.filter((r) => safeMatch(el, r.sel));
        const stripped = stripsOutline(el.style) || baseStrips.some((sel) => safeMatch(el, sel)) || matched.some((r) => r.strip);
        if (!stripped) continue;
        let hitWithin = false;
        for (let anc = el.parentElement; anc && anc !== body && anc !== de; anc = anc.parentElement) {
          if (withinRules.some((sel) => safeMatch(anc, sel))) {
            hitWithin = true;
            break;
          }
        }
        if (hitWithin) continue;
        const restores = matched.filter((r) => r.restore);
        const stripsOnly = matched.filter((r) => r.strip);
        const survivingRestore = restores.some((res) => {
          // A later/higher-specificity focus-strip overrides a restore if it clears every channel the restore set.
          return !stripsOnly.some((s) => {
            const beats = s.spec > res.spec || (s.spec === res.spec && s.order > res.order);
            if (!beats) return false;
            if (res.setsOther) return false;
            if (res.setsShadow && !s.clearsShadow) return false;
            return true;
          });
        });
        if (survivingRestore) continue;
        focusOffenders.push(el);
      }
      if (focusOffenders.length) {
        add("C", "focus-outline-none", focusOffenders[0], `${focusOffenders.length} interactive control(s) strip focus outline with no visible :focus-visible / :focus / :focus-within replacement (${focusOffenders.slice(0, 4).map(cssPath).join(" | ")}); provide a ≥3:1 visible focus indicator`);
      }
    }
  }

  // tabular-nums: aligned numeric columns (table or ≥3 stacked metric cells) & live numeric <output>/[aria-live] readouts
  {
    const isMonoOrTabular = (s) => {
      if (/\btabular-nums\b/i.test(s.fontVariantNumeric || "")) return true;
      if (/["']tnum["'](?:\s*(?:1|on))?(?:\s*,|\s*$)/i.test(s.fontFeatureSettings || "")) return true;
      const firstFont = (s.fontFamily || "").split(",")[0].trim().replace(/^["']|["']$/g, "").toLowerCase();
      return /mono|consolas|menlo|monaco|courier|code|fixed|inconsolata|iosevka|cascadia|jetbrains|andale|\bhack\b/i.test(firstFont);
    };
    const cellHasTabular = (td) => {
      if (isMonoOrTabular(cs(td))) return true;
      const tw2 = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
      let checked = 0;
      for (let n = tw2.nextNode(); n; n = tw2.nextNode()) {
        if (!/\d/.test(n.nodeValue || "")) continue;
        const pe = n.parentElement;
        if (!pe || !visRect(pe)) continue;
        checked++;
        if (!isMonoOrTabular(cs(pe))) return false;
      }
      return checked > 0;
    };
    const isNumericReadout = (t) => {
      if (!t || t.length > 22) return false;
      const digits = (t.match(/\d/g) || []).length;
      if (digits < 2) return false;
      const stripped = t
        .replace(/\b(?:dbm|ghz|mhz|khz|hz|gbps|mbps|kbps|bps|kwh|mwh|wh|mw|kw|gw|ms|us|ns|km|cm|mm|kg|mg|ml|gb|mb|kb|tb|pb|min|sec|hr|px|pt|em|rem|am|pm|fps|bpm|rpm|usd|cny|eur|gbp|jpy|hkd|twd|db)\b/gi, "")
        .replace(/(?<=\d[\d.,\s°]*)(?:[vwacfhmsglk]\b|[Ω%‰°元万亿秒分时天档次条项人个件份度])/gi, "")
        .replace(/[\d.,:+\-–—/%‰$€£¥₩°Ω\s()·]/g, "");
      return stripped.length === 0;
    };
    let tabN = 0;
    const tabReported = new Set();
    for (const tbl of document.querySelectorAll("table")) {
      if (tabN >= 4 || isIgnored(tbl) || !visRect(tbl)) continue;
      const cols = new Map();
      for (const tr of tbl.querySelectorAll("tr")) {
        const tds = [...tr.children].filter((c) => c.tagName === "TD");
        tds.forEach((td, idx) => {
          if (!visRect(td) || isIgnored(td)) return;
          const t = (td.textContent || "").replace(/\s+/g, " ").trim();
          if (isNumericReadout(t)) (cols.get(idx) || cols.set(idx, []).get(idx)).push(td);
        });
      }
      for (const [, cells] of cols) {
        if (cells.length < 3) continue;
        const bad = cells.filter((td) => !cellHasTabular(td));
        if (bad.length >= 3) {
          tabN++;
          bad.forEach((b) => tabReported.add(b));
          add("C", "tabular-nums", bad[0], `${bad.length} aligned numeric table cells lack font-variant-numeric: tabular-nums (e.g. "${(bad[0].textContent || "").trim()}")`);
          break;
        }
      }
    }
    const isCenteredEl = (el, s) => {
      if (s.textAlign === "center") return true;
      if (/flex/.test(s.display) && s.justifyContent === "center") return true;
      return false;
    };
    const numItems = textItems
      .filter((ti) => !tabReported.has(ti.el) && !ti.el.closest("table") && !isCenteredEl(ti.el, ti.s) && isNumericReadout(ti.t) && !isMonoOrTabular(ti.s))
      .map((ti) => ({ ...ti, ex: textExtent(ti.el) || ti.r }));
    for (const edge of ["right", "left"]) {
      const sorted = numItems.filter((ni) => !tabReported.has(ni.el)).sort((a, b) => a.ex[edge] - b.ex[edge]);
      const clusters = [];
      for (const ni of sorted) {
        const last = clusters[clusters.length - 1];
        if (last && Math.abs(ni.ex[edge] - last[0].ex[edge]) <= 3) last.push(ni);
        else clusters.push([ni]);
      }
      for (const group of clusters) {
        if (tabN >= 5 || group.length < 3) continue;
        const rows = [];
        for (const g of group.sort((a, b) => a.r.top - b.r.top)) {
          if (!rows.length || (g.r.top - rows[rows.length - 1].r.top >= 12 && g.r.top - rows[0].r.top <= 600)) rows.push(g);
        }
        if (rows.length >= 3) {
          tabN++;
          rows.forEach((x) => tabReported.add(x.el));
          add("C", "tabular-nums", rows[0].el, `${rows.length} vertically aligned numeric readouts lack font-variant-numeric: tabular-nums (e.g. "${rows[0].t}")`);
        }
      }
    }
    for (const ti of textItems) {
      if (tabN >= 6) break;
      if (tabReported.has(ti.el) || !isNumericReadout(ti.t) || isMonoOrTabular(ti.s)) continue;
      if (ti.el.tagName === "OUTPUT" || ti.el.closest("output,[aria-live=polite],[aria-live=assertive]")) {
        tabN++;
        add("C", "tabular-nums", ti.el, `live numeric readout "${ti.t}" lacks font-variant-numeric: tabular-nums (digits jitter when updating)`);
      }
    }
  }

  // dark-pure-contrast: pure #000 dark-mode canvas (or full-screen pure-#000 app surface) paired with pure #FFF reading text (halation/glare)
  if (!matchMedia("(prefers-contrast: more)").matches) {
    const hasLargePureBlackSurface =
      lum(base) <= 0.002 ||
      items.some(({ el, r }) => {
        if (r.width * r.height < VW * H * 0.5) return false;
        const bg = parseColor(cs(el).backgroundColor);
        return !!bg && bg.a >= 0.95 && lum(bg) <= 0.002;
      });
    if (hasLargePureBlackSurface) {
      const harsh = [];
      let harshChars = 0;
      for (const ti of textItems) {
        if (ti.el.closest("button,[role=button],code,pre,kbd,samp,:disabled,[aria-disabled=true]")) continue;
        const tc = parseColor(ti.s.color);
        if (!tc) continue;
        const li = lineInfo(ti.el, ti.fs);
        const pr = li ? li.first : ti.r;
        const bg = effectiveBg(ti.el, pr.left + Math.min(pr.width, 8) / 2, pr.top + pr.height / 2);
        if (!bg || lum(bg) > 0.002) continue;
        const fg = blend({ ...tc, a: tc.a * opacityOf(ti.el) }, bg);
        if (lum(fg) >= 0.985) {
          harsh.push(ti.el);
          harshChars += ti.t.length;
        }
      }
      if (harsh.length >= 1 && harshChars >= 12) {
        add("C", "dark-pure-contrast", harsh[0], `${harsh.length} dark-mode text block(s) pair pure #000 background with pure #FFF text (${harshChars} chars), risking halation glare; lift dark canvas (~OKLCH L 0.14–0.20) and soften text (~L 0.90–0.94)`);
      }
    }
  }

  // cjk-latin-font-stack: compact boxed pure-CJK buttons/pills putting a named Western font ahead of CJK without optical compensation
  {
    const GENERIC_OR_SYS = /^(?:system-ui|-apple-system|blinkmacsystemfont|sans-serif|serif|monospace|cursive|fantasy|ui-sans-serif|ui-serif|ui-rounded|ui-monospace|emoji|math|fangsong|segoe ui)$/i;
    const UA_BTN_DEFAULT = /^(?:arial|helvetica|tahoma|lucida grande|ms shell dlg|ms shell dlg 2|\.applesystemuifont)$/i;
    const CJK_FONT_RE = /(?:pingfang|hiragino|yahei|heiti|songti|kaiti|yuanti|noto\s*(?:sans|serif)\s*(?:sc|tc|hk|jp|kr|cjk)|source\s*han|思源|微软雅黑|苹方|黑体|宋体|楷体|圆体|冬青|文泉驿|方正|霞鹜|lxgw|misans|harmonyos|alibaba|puhuiti|simsun|simhei|dengxian|meiryo|yu\s*gothic|malgun|apple\s*sd\s*gothic|cjk)/i;
    const cjkLatin = [];
    const seenHost = new Set();
    for (const ti of textItems) {
      const { el, t, s } = ti;
      const hostEl = el.matches("button,a,[role=button],[role=tab]") ? el : el.closest("button,a,[role=button],[role=tab]") || el;
      if (seenHost.has(hostEl) || hostEl.closest("[data-optical-cjk]")) continue;
      const hr = hostEl.getBoundingClientRect();
      const hs = cs(hostEl);
      const boxed = paintsBox(hostEl, hs);
      const isCtrl = boxed && (hostEl.matches("button,a,[role=button],[role=tab]") || (hr.width <= 220 && (radiusPx(hs.borderTopLeftRadius, hr.width) || 0) >= 4));
      if (!isCtrl || hr.height < 18 || hr.height > 48.5) continue;
      const fullTxt = (hostEl.textContent || "").replace(/\s+/g, " ").trim();
      if (/[A-Za-z0-9]/.test(fullTxt) || cjkCount(fullTxt) < 2) continue;
      const li = lineInfo(el, ti.fs);
      if (li && li.lines > 1) continue;
      const fam = (s.fontFamily || "").split(",").map((x) => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
      if (!fam.length || GENERIC_OR_SYS.test(fam[0]) || CJK_FONT_RE.test(fam[0])) continue;
      if (fam.length === 1 && UA_BTN_DEFAULT.test(fam[0]) && hostEl.matches("button,input,select,textarea")) continue;
      const hasComp = (st) => {
        const padDiff = Math.abs((parseFloat(st.paddingTop) || 0) - (parseFloat(st.paddingBottom) || 0));
        return padDiff >= 0.8 || (st.transform && st.transform !== "none") || (st.position === "relative" && !!(parseFloat(st.top) || parseFloat(st.bottom))) || (st.verticalAlign && !["baseline", "middle"].includes(st.verticalAlign));
      };
      if (hasComp(hs) || (hostEl !== el && hasComp(s))) continue;
      seenHost.add(hostEl);
      cjkLatin.push({ el: hostEl, first: fam[0], t: fullTxt });
    }
    if (cjkLatin.length) {
      const ex = cjkLatin.slice(0, 4).map((x) => `${cssPath(x.el)}("${x.t.slice(0, 8)}")`).join(" | ");
      add("C", "cjk-latin-font-stack", cjkLatin[0].el, `${cjkLatin.length} compact pure-CJK button/pill(s) lead with Western font "${cjkLatin[0].first}" without optical compensation (${ex}); put a CJK font first or add 1–2px vertical baseline compensation`);
    }
  }

  // type-weight-imbalance: top-heavy ultra-bold display heading (>=28px, weight>=800) paired with frail small labels (<=13px, weight<=300 or low-contrast <=400)
  {
    const heavyDisplays = [];
    const frailSmalls = [];
    for (const ti of textItems) {
      if (ti.el.closest('[aria-hidden="true"],:disabled,[aria-disabled=true],code,pre,kbd,samp')) continue;
      const w = parseInt(ti.s.fontWeight, 10) || 400;
      const op = opacityOf(ti.el);
      if (ti.fs >= 28 && w >= 800 && op >= 0.4) {
        heavyDisplays.push({ ti, w });
      } else if (ti.fs <= 13 && ti.t.length >= 2 && op > 0.05) {
        if (w <= 300) {
          frailSmalls.push({ ti, w, reason: `weight ${w}` });
        } else if (w <= 400) {
          const tc = parseColor(ti.s.color);
          let bg = null;
          let lowRatio = null;
          if (tc) {
            const li = lineInfo(ti.el, ti.fs);
            const pr = li ? li.first : ti.r;
            bg = effectiveBg(ti.el, pr.left + Math.min(pr.width, 8) / 2, pr.top + pr.height / 2);
            if (bg) {
              const fg = blend({ ...tc, a: tc.a * op }, bg);
              const l1 = lum(fg);
              const l2 = lum(bg);
              const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
              if (ratio < 5.0) lowRatio = ratio;
            }
          }
          if (lowRatio !== null) {
            frailSmalls.push({ ti, w, reason: `weight ${w}, contrast ${lowRatio.toFixed(2)}:1` });
          } else if (!bg) {
            const effAlpha = (tc ? tc.a : 1) * op;
            if (effAlpha <= 0.68) {
              frailSmalls.push({ ti, w, reason: `weight ${w}, alpha ${effAlpha.toFixed(2)}` });
            }
          }
        }
      }
    }
    if (heavyDisplays.length && frailSmalls.length) {
      const h = heavyDisplays[0];
      const f = frailSmalls[0];
      add(
        "C",
        "type-weight-imbalance",
        h.ti.el,
        `top-heavy weight clash: display ${round(h.ti.fs)}px/w${h.w} (${cssPath(h.ti.el)}) paired with ${frailSmalls.length} frail small label(s) ≤13px e.g. ${round(f.ti.fs)}px (${f.reason}, ${cssPath(f.ti.el)}); lighten display weight (400–600) and strengthen small labels (500–600)`,
      );
    }
  }

  // card-void-stretch: standalone visual card (>=240px tall, not page shell/empty/chart/media) stretched with >140px AND >42% dead bottom void
  {
    const VOID_SHELL_TAGS = new Set(["HTML", "BODY", "MAIN", "HEADER", "FOOTER", "NAV", "FORM", "TABLE", "THEAD", "TBODY", "TR", "DIALOG", "UL", "OL"]);
    const VOID_EXEMPT_RE =
      /(?:^|[-_\s])(?:empty|blank|placeholder|zero[-_]?state|no[-_]?data|no[-_]?result|chart|graph|plot|canvas|map|radar|media|stage|gallery|viewer|editor|viewport|sidebar|rail|drawer|modal|dialog|kanban|lane|board|chat|log|logs|feed|thread|messages|timeline|console|terminal)(?:$|[-_\s])/i;
    const VOID_EXEMPT_CAMEL_RE =
      /(?:^|[-_\s])(?:empty|blank|chart|canvas|map|radar|media|stage|sidebar|kanban|lane|chat|log|feed|thread|timeline|console|terminal)(?:$|[-_\sA-Z0-9])|[a-z0-9](?:Empty|Blank|Chart|Canvas|Map|Radar|Media|Stage|Sidebar|Kanban|Lane|Chat|Log|Logs|Feed|Thread|Timeline|Console|Terminal)(?:$|[-_\sA-Z0-9])/;
    const VOID_SHELL_NAME_RE = /(?:^|[-_\s])(?:shell|layout|page|app|wrapper)(?:$|[-_\s])/i;
    const isCardSurface = (el, s) => {
      const bg = parseColor(s.backgroundColor);
      const bordered = borderSides(s).length >= 3 || (borderSides(s).length >= 2 && bg && bg.a >= 0.4);
      const shadowed = !!(s.boxShadow && s.boxShadow !== "none");
      const gradBg = !!(s.backgroundImage && /gradient\(/i.test(s.backgroundImage));
      if (bordered || shadowed || gradBg) return true;
      if (bg && bg.a >= 0.5) {
        const under = el.parentElement ? effectiveBg(el.parentElement, -1, -1) : base;
        const own = blend(bg, under || base);
        if (!under || Math.abs(lum(own) - lum(under)) >= 0.012) return true;
      }
      return false;
    };
    const isMediaOrChartCard = (el, r, s) => {
      if (el.matches("[data-empty],[data-chart],[data-media],[data-canvas],[data-void-ok],[role=status]")) return true;
      const token = `${el.id || ""} ${typeof el.className === "string" ? el.className : ""}`;
      if (VOID_EXEMPT_RE.test(token) || VOID_EXEMPT_CAMEL_RE.test(token)) return true;
      if (VOID_SHELL_NAME_RE.test(token) && (r.width >= VW * 0.72 || r.height >= H * 0.72)) return true;
      if (s.backgroundImage && /\burl\(/i.test(s.backgroundImage) && !/url\(\s*["']?data:image\/svg\+xml/i.test(s.backgroundImage)) return true;
      for (const m of el.querySelectorAll("canvas,video,iframe,svg,[role=status]")) {
        if (m.closest('[aria-hidden="true"]')) continue;
        const mr = visRect(m);
        if (!mr) continue;
        const tag = m.tagName.toUpperCase();
        if (tag === "CANVAS" || tag === "VIDEO" || tag === "IFRAME") return true;
        if (tag === "SVG" && mr.width >= 160 && mr.height >= 96) return true;
        if (m.getAttribute("role") === "status" && mr.height >= 40) return true;
      }
      for (const ch of el.children) {
        const ct = `${ch.id || ""} ${typeof ch.className === "string" ? ch.className : ""}`;
        if (/(?:^|[-_\s])(?:empty|blank|zero[-_]?state|no[-_]?data|no[-_]?result|chart|canvas|map|radar)(?:$|[-_\s])/i.test(ct)) return true;
      }
      return false;
    };
    const contentBounds = (root) => {
      let minTop = Infinity;
      let maxBottom = -Infinity;
      let count = 0;
      const walk = (node) => {
        for (const n of node.childNodes) {
          if (n.nodeType === 3) {
            if (!n.nodeValue || !n.nodeValue.trim()) continue;
            const rg = document.createRange();
            rg.selectNodeContents(n);
            for (const rc of rg.getClientRects()) {
              if (rc.width <= 0.5 || rc.height <= 0.5) continue;
              minTop = Math.min(minTop, rc.top);
              maxBottom = Math.max(maxBottom, rc.bottom);
              count++;
            }
          } else if (n.nodeType === 1) {
            if (SKIP.has(n.tagName) || n.getAttribute("aria-hidden") === "true") continue;
            const ns = cs(n);
            if (["absolute", "fixed"].includes(ns.position) && ns.pointerEvents === "none") continue;
            const nr = visRect(n);
            if (!nr) continue;
            if (MEDIA.has(n.tagName) || n.matches(INTERACTIVE) || n.tagName === "HR") {
              minTop = Math.min(minTop, nr.top);
              maxBottom = Math.max(maxBottom, nr.bottom);
              count++;
            } else {
              const nbg = parseColor(ns.backgroundColor);
              const opaqueSubBox =
                n !== root &&
                ((nbg && nbg.a > 0.05) || borderSides(ns).length >= 3 || (ns.boxShadow && ns.boxShadow !== "none"));
              if (opaqueSubBox) {
                const sub = contentBounds(n);
                if (!sub) {
                  if (nr.height <= 96) {
                    minTop = Math.min(minTop, nr.top);
                    maxBottom = Math.max(maxBottom, nr.bottom);
                    count++;
                  }
                } else {
                  minTop = Math.min(minTop, Math.min(nr.top, sub.minTop));
                  const subSlack = nr.bottom - (parseFloat(ns.borderBottomWidth) || 0) - sub.maxBottom;
                  maxBottom = Math.max(maxBottom, nr.height <= 96 || subSlack <= 48 ? nr.bottom : sub.maxBottom);
                  count++;
                }
              } else {
                walk(n);
              }
            }
          }
        }
      };
      walk(root);
      return count > 0 && Number.isFinite(maxBottom) ? { minTop, maxBottom } : null;
    };
    const voidHits = [];
    for (const it of items) {
      const { el, r } = it;
      if (r.height < 240 || r.width < 140) continue;
      if (VOID_SHELL_TAGS.has(el.tagName) || el.matches(INTERACTIVE) || isBleed(el)) continue;
      const role = (el.getAttribute("role") || "").toLowerCase();
      if (["dialog", "alertdialog", "navigation", "main", "banner", "contentinfo"].includes(role)) continue;
      if (el.getAttribute("aria-modal") === "true") continue;
      const s = cs(el);
      if (["fixed", "sticky"].includes(s.position) && r.height >= H * 0.75) continue;
      if (el.tagName === "ASIDE" && r.height >= H * 0.8) continue;
      if (r.width >= VW * 0.92 && r.height >= H * 0.75) continue;
      if (el.parentElement === body && r.width >= VW * 0.85 && r.height >= H * 0.75) continue;
      if (s.overflowY === "auto" || s.overflowY === "scroll") continue;
      if (!isCardSurface(el, s)) continue;
      if (isMediaOrChartCard(el, r, s)) continue;
      const bnd = contentBounds(el);
      if (!bnd) continue;
      const borderT = parseFloat(s.borderTopWidth) || 0;
      const borderB = parseFloat(s.borderBottomWidth) || 0;
      const topGap = bnd.minTop - (r.top + borderT);
      const bottomVoid = r.bottom - borderB - bnd.maxBottom;
      if (bottomVoid <= 140) continue;
      const ratio = bottomVoid / r.height;
      if (ratio <= 0.42) continue;
      if (topGap >= bottomVoid * 0.6) continue; // vertically centered card, not a top-pinned stretched void
      voidHits.push({ el, r, bottomVoid, ratio });
    }
    const innermostVoids = voidHits.filter((h) => !voidHits.some((o) => o !== h && h.el.contains(o.el)));
    innermostVoids.slice(0, 6).forEach((h) => {
      add(
        "C",
        "card-void-stretch",
        h.el,
        `stretched card (${round(h.r.width)}×${round(h.r.height)}px) leaves ${round(h.bottomVoid)}px (${round(h.ratio * 100)}%) dead bottom void below its last visible child; use align-items: start / align-self: start or balance column content`,
      );
    });
  }

  // uncaptured internal vertical scroll containers (e.g. tall filter drawers/modals whose lower half is never scrolled)
  if (!clip) {
    const SCROLL_SKIP_TAGS = new Set(["BODY", "HTML", "TEXTAREA", "SELECT", "PRE", "CODE"]);
    const scrollHits = [];
    for (const it of items) {
      const { el, r } = it;
      if (SCROLL_SKIP_TAGS.has(el.tagName) || isBleed(el) || el.hasAttribute("data-scroll-exempt")) continue;
      const s = cs(el);
      if (!(s.overflowY === "auto" || s.overflowY === "scroll")) continue;
      if (el.clientHeight < 180 || r.width < 200) continue;
      const totalOverflow = el.scrollHeight - el.clientHeight;
      if (totalOverflow < 160 || el.scrollHeight < el.clientHeight * 1.35) continue;
      const mEl = modalLayerOf(el);
      if (activeModals.length > 0 && !mEl) continue;
      const cx = Math.min(W - 1, Math.max(0, r.left + r.width / 2));
      const cy = Math.min(H - 1, Math.max(0, r.top + r.height / 2));
      const centerHit = document.elementFromPoint(cx, cy);
      if (centerHit && !(el.contains(centerHit) || centerHit.contains(el)) && modalLayerOf(centerHit) !== mEl) continue;
      const hiddenBelow = el.scrollHeight - el.clientHeight - el.scrollTop;
      const sel = cssPath(el);
      if (el.scrollTop >= 80 || hiddenBelow < 140) {
        scrollCovered.push(sel);
      } else {
        scrollHits.push({ el, r, sel, hiddenBelow: round(hiddenBelow), scrollH: round(el.scrollHeight), clientH: round(el.clientHeight) });
      }
    }
    const innermostScroll = scrollHits.filter((h) => !scrollHits.some((o) => o !== h && h.el.contains(o.el)));
    innermostScroll.slice(0, 3).forEach((h) => {
      add(
        "C",
        "uncaptured-scroll",
        h.el,
        `scrollable container (${round(h.r.width)}×${h.clientH}px) hides ${h.hiddenBelow}px below (scrollHeight ${h.scrollH}px, scrollTop 0px); add a scrolled scene via {"scroll": ["${h.sel}", ${h.hiddenBelow}]} or mark data-scroll-exempt`,
      );
    });
  }

  // modal-focus-close: open modal containing editable form fields places initial focus on its close/dismiss button instead of first input
  if (!clip && activeModals.length > 0) {
    const CLOSE_TEXT_RE = /^(?:×|✕|✖|x|关闭|close|dismiss)$/i;
    const CLOSE_CLS_RE = /(?:^|[-_\s])(?:close|dismiss)(?:$|[-_\s])/i;
    const ae = document.activeElement;
    if (ae && ae !== body && ae !== de) {
      const mLayer = modalLayerOf(ae);
      if (mLayer && !mLayer.hasAttribute("data-focus-close-ok") && !ae.hasAttribute("data-focus-close-ok")) {
        const isCloseBtn =
          ae.matches("button, [role='button'], a") &&
          (CLOSE_TEXT_RE.test((ae.textContent || "").trim()) ||
            CLOSE_TEXT_RE.test((ae.getAttribute("aria-label") || "").trim()) ||
            CLOSE_CLS_RE.test(String(ae.className || "")));
        if (isCloseBtn) {
          const editableFields = [...mLayer.querySelectorAll("input, select, textarea")].filter((f) => {
            if (f.disabled || f.readOnly) return false;
            if (f.tagName === "INPUT" && ["hidden", "submit", "button", "reset", "image"].includes((f.type || "").toLowerCase())) return false;
            const fr = f.getBoundingClientRect();
            const fs = cs(f);
            return fr.width > 12 && fr.height > 12 && fs.display !== "none" && fs.visibility !== "hidden" && parseFloat(fs.opacity || "1") > 0.05;
          });
          if (editableFields.length > 0) {
            add(
              "C",
              "modal-focus-close",
              ae,
              `open form modal (${editableFields.length} editable field(s)) focuses close button "${(ae.textContent || ae.getAttribute("aria-label") || "close").trim()}" instead of first input; move initial focus to first editable control or mark data-focus-close-ok`,
            );
          }
        }
      }
    }
  }

  // design-token compliance: rendered font sizes, colors and radii should come from the design system
  if (tokens !== false) {
    const want = tokens === true ? null : tokens === "auto" ? ["token"] : tokens.sheets;
    const names = new Set();
    const walk = (rules) => {
      for (const rule of rules) {
        if (names.size >= 3000) return;
        if (rule.style) for (let i = 0; i < rule.style.length; i++) if (rule.style[i].startsWith("--")) names.add(rule.style[i]);
        if (rule.cssRules) walk(rule.cssRules);
      }
    };
    for (const sh of document.styleSheets) {
      const tagged = sh.ownerNode && sh.ownerNode.dataset && sh.ownerNode.dataset.tokens !== undefined;
      const href = (sh.href || "").toLowerCase();
      if (want !== null && !tagged && !want.some((w) => href.includes(w.toLowerCase()))) continue;
      try {
        walk(sh.cssRules);
      } catch {}
    }
    if (!names.size) {
      if (tokens !== "auto") add("info", "off-token", null, "no CSS custom properties found in the token stylesheets; design-system compliance not verified", null);
    } else {
      const SENT_C = "rgb(1, 2, 3)";
      const SENT_F = "7.25px";
      const host = document.createElement("div");
      host.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;color:${SENT_C};font-size:${SENT_F}`;
      const probe = document.createElement("div");
      host.appendChild(probe);
      body.appendChild(host);
      const colorKey = (c) => `${round(c.r)},${round(c.g)},${round(c.b)},${Math.round(c.a * 100) / 100}`;
      const tokColors = new Set();
      const tokLens = new Set();
      for (const n of names) {
        probe.style.color = `var(${n})`;
        const pc = getComputedStyle(probe).color;
        if (pc !== SENT_C) {
          const c = parseColor(pc);
          if (c) tokColors.add(colorKey(c));
        }
        probe.style.color = "";
        probe.style.fontSize = `var(${n})`;
        const fv = getComputedStyle(probe).fontSize;
        if (fv !== SENT_F && parseFloat(fv) > 0) tokLens.add(Math.round(parseFloat(fv) * 2) / 2);
        probe.style.fontSize = "";
      }
      host.remove();
      const offFs = new Map();
      const offCol = new Map();
      const offRad = new Map();
      const note = (m, k, el) => {
        const e = m.get(k);
        if (e) e.n++;
        else m.set(k, { n: 1, el });
      };
      const colName = (c) => `${hex(c)}${c.a < 0.995 ? `/${Math.round(c.a * 100)}%` : ""}`;
      for (const ti of textItems) {
        const k = Math.round(ti.fs * 2) / 2;
        if (!tokLens.has(k)) note(offFs, `${k}px`, ti.el);
        const c = parseColor(ti.s.color);
        if (c && !tokColors.has(colorKey(c))) note(offCol, colName(c), ti.el);
      }
      for (const it of items) {
        const s = cs(it.el);
        const bg = parseColor(s.backgroundColor);
        if (bg && !tokColors.has(colorKey(bg))) note(offCol, colName(bg), it.el);
        for (const sd of borderSides(s)) {
          const c = parseColor(s[`border${sd}Color`]);
          if (c && !tokColors.has(colorKey(c))) note(offCol, colName(c), it.el);
        }
        const rv = radiusPx(s.borderTopLeftRadius, it.r.width);
        if (rv > 0 && rv < Math.min(it.r.width, it.r.height) / 2 - 0.5 && !tokLens.has(Math.round(rv * 2) / 2)) note(offRad, `${Math.round(rv * 2) / 2}px`, it.el);
      }
      const fmt = (m) =>
        [...m]
          .sort((a, b) => b[1].n - a[1].n)
          .slice(0, 6)
          .map(([k, v]) => `${k}×${v.n} (${cssPath(v.el)})`)
          .join(", ");
      if (offFs.size) add("C", "off-token", null, `${offFs.size} font size(s) outside the ${names.size} design tokens: ${fmt(offFs)}; add a token first, then reference it`, null);
      if (offCol.size) add("C", "off-token", null, `${offCol.size} color(s) outside the design tokens: ${fmt(offCol)}`, null);
      if (offRad.size) add("C", "off-token", null, `${offRad.size} corner radius value(s) outside the design tokens: ${fmt(offRad)}`, null);
    }
  }
  } // end if (lint)

  // ===== [A] --ledger compilation contract audit (always runs, even with --no-lint) =====
  const ledgerAnchors = {};
  const badSelBeforeLedger = badSel.length;
  if (ledger && typeof ledger === "object") {
    const stateCfg = ledger.states && sceneName ? ledger.states[sceneName] || null : null;
    const isClipScene = !!clip;
    const explicitPol = (stateCfg && stateCfg.polarity) || (ledger.stage && ledger.stage.polarity);
    const isDarkPolarity = explicitPol ? explicitPol === "dark" : oklch(base).L < 0.45;
    const matchScene = (arr) => !Array.isArray(arr) || !arr.length || arr.includes(sceneName);
    const firstVis = (sel) => {
      for (const el of safeAll(sel)) {
        if (isIgnored(el)) continue;
        const r = visRect(el);
        if (r) return { el, r };
      }
      return null;
    };
    const itemBgOklch = (el) => {
      const layers = [];
      for (let c = el; c; c = c.parentElement) {
        if (c === de || (c === body && bodyPropagated)) break;
        const col = parseColor(cs(c).backgroundColor);
        if (col) {
          layers.push(col);
          if (col.a >= 0.999) break;
        }
      }
      let b = base;
      for (let i = layers.length - 1; i >= 0; i--) b = blend(layers[i], b);
      return oklch(b);
    };
    const visTextOf = (root, skipEl) => {
      if (!root) return "";
      let out = "";
      const pushSep = () => { if (out && !out.endsWith(" ")) out += " "; };
      const isInlineDisp = (d) => d === "inline" || d === "inline-block" || d === "contents";
      const isFlexOrGrid = (d) => d.includes("flex") || d.includes("grid");
      const isTightUnitSpan = (el) => {
        if (!["SPAN", "SUP", "SUB", "SMALL"].includes(el.tagName)) return false;
        if (el.children.length > 0) return false;
        const raw = (el.textContent || "").trim();
        if (!/^[%‰°℃℉]+$/u.test(raw)) return false;
        const ps = el.parentElement ? cs(el.parentElement) : null;
        if (!ps || !ps.display.includes("flex")) return false;
        if (ps.flexDirection && ps.flexDirection.startsWith("column")) return false;
        const gap = parseFloat(ps.columnGap || ps.gap || "0");
        return !Number.isFinite(gap) || gap <= 4;
      };
      const walk = (node) => {
        if (!node || node === skipEl) return;
        if (node.nodeType === 3) {
          const norm = node.nodeValue.replace(/\s+/g, " ");
          const pd = node.parentElement ? cs(node.parentElement).display : "";
          if (!norm.trim()) {
            if (norm.length > 0 && !isFlexOrGrid(pd) && out && !out.endsWith(" ")) out += " ";
            return;
          }
          if (/^\s/.test(norm) && !isFlexOrGrid(pd)) pushSep();
          out += norm.trim();
          if (/\s$/.test(norm) && !isFlexOrGrid(pd)) pushSep();
          return;
        }
        if (node.nodeType !== 1) return;
        if (node.tagName === "BR") { pushSep(); return; }
        if (SKIP.has(node.tagName) || isIgnored(node)) return;
        const s = cs(node);
        if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity || "1") <= 0.05) return;
        if (s.display === "contents") {
          for (const ch of node.childNodes) walk(ch);
          return;
        }
        const isSvg = !!node.ownerSVGElement;
        if (isSvg) {
          const sr = node.getBoundingClientRect();
          if (sr.width <= 0 && sr.height <= 0 && node.tagName.toLowerCase() !== "g" && node.tagName.toLowerCase() !== "svg") return;
        } else {
          if (!visRect(node)) return;
        }
        if (!isSvg && isTightUnitSpan(node)) {
          if (out.endsWith(" ")) out = out.slice(0, -1);
          out += (node.textContent || "").trim();
          return;
        }
        const blockBoundary = isSvg || !isInlineDisp(s.display);
        if (blockBoundary) pushSep();
        for (const ch of node.childNodes) walk(ch);
        if (blockBoundary) pushSep();
      };
      walk(root);
      return out.trim();
    };
    const inModalEl = (el) => !!el.closest("[role='dialog'], dialog, [aria-modal='true'], [data-modal], [data-sheet]");

    // 1. noScroll (skip on clip close-ups)
    if (!isClipScene && ledger.stage && ledger.stage.noScroll && !(stateCfg && stateCfg.allowScroll)) {
      const sh = Math.max(de.scrollHeight, body.scrollHeight);
      if (sh > H + 2) add("A", "ledger-no-scroll", de, `scrollHeight ${sh}px exceeds single-screen viewport height ${H}px`);
    }

    // 2. forbidFakeStatusBar (skip on clip close-ups)
    if (!isClipScene && ledger.stage && ledger.stage.forbidFakeStatusBar) {
      const topTexts = textItems.filter((ti) => ti.r.top < 52 && ti.r.height <= 32);
      const timeHit = topTexts.find((ti) => /\b(?:0?\d|1\d|2[0-3]):[0-5]\d\b/.test(ti.t));
      const carrierHit = topTexts.find((ti) => /\b(?:5G|4G|LTE|Wi-?Fi)\b/i.test(ti.t));
      const statusClsHit = timeHit && /(?:status|sysbar|safe-top|notch)/i.test(`${timeHit.el.className || ""} ${timeHit.el.parentElement?.className || ""}`);
      if (timeHit && (carrierHit || statusClsHit)) {
        add("A", "ledger-fake-status-bar", timeHit.el, `simulated OS status bar detected in top 52px ("${timeHit.t}"${carrierHit ? ` + "${carrierHit.t}"` : ""}); keep top safe area as pure whitespace`);
      }
    }

    // 3. maxEnclosedBoxes (skip on clip close-ups; use hasOuterShadow to ignore pure inset highlights)
    const maxBoxes = stateCfg && stateCfg.maxEnclosedBoxes !== undefined ? stateCfg.maxEnclosedBoxes : ledger.stage?.maxEnclosedBoxes;
    if (!isClipScene && Number.isInteger(maxBoxes)) {
      const boxes = [];
      const baseL = oklch(base).L;
      for (const it of items) {
        if (it.el === de || it.el === body) continue;
        if (!(stateCfg && stateCfg.includeModalBoxes) && inModalEl(it.el)) continue;
        if (it.r.width < 120 || it.r.height < 44) continue;
        if (it.r.width >= W - 2 && it.r.height >= H - 2) continue;
        if (it.el.matches("button, [role='button'], a") && it.r.height <= 64) continue;
        const s = cs(it.el);
        const rad = radiusPx(s.borderTopLeftRadius, it.r.width);
        if (rad <= 0) continue;
        const hasFullBorder = borderSides(s).length === 4;
        const bg = parseColor(s.backgroundColor);
        const hasElevatedCard = !!bg && bg.a >= 0.8 && Math.abs(oklch(bg).L - baseL) >= 0.015 && hasOuterShadow(s.boxShadow);
        if (hasFullBorder || hasElevatedCard) boxes.push(it);
      }
      if (boxes.length > maxBoxes) {
        add("A", "ledger-enclosed-boxes", boxes[maxBoxes].el, `found ${boxes.length} enclosed/elevated rounded box(es) > max ${maxBoxes}: ${boxes.slice(0, 5).map((x) => cssPath(x.el)).join(" | ")}`);
      }
    }

    // 4. geometry relations
    for (const g of ledger.geometry || []) {
      if (!matchScene(g.scenes)) continue;
      const a = firstVis(g.a);
      const b = firstVis(g.b);
      if (!a || !b) {
        if (g.required) add("A", "ledger-geometry", null, `${g.why || g.relation}: missing visible element (${!a ? g.a : g.b})`, null);
        continue;
      }
      const tol = Number.isFinite(g.tolerance) ? g.tolerance : 2;
      const vOverlap = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      const minH = Math.min(a.r.height, b.r.height);
      const sameBand = vOverlap >= Math.max(4, minH * 0.25);
      let ok = true;
      if (g.relation === "same-row") ok = sameBand && (b.r.left >= a.r.right - tol || a.r.left >= b.r.right - tol);
      else if (g.relation === "right-of") ok = sameBand && b.r.left >= a.r.right - tol;
      else if (g.relation === "above") ok = a.r.bottom <= b.r.top + tol;
      else if (g.relation === "left-aligned") ok = Math.abs(a.r.left - b.r.left) <= tol;
      if (!ok) {
        add("A", "ledger-geometry", b.el, `${g.why || g.relation} violated (${g.a} [${round(a.r.left)},${round(a.r.top)}..${round(a.r.right)},${round(a.r.bottom)}] vs ${g.b} [${round(b.r.left)},${round(b.r.top)}..${round(b.r.right)},${round(b.r.bottom)}])`);
      }
    }

    // 5. facts ownership, presence & deduplication
    const fullVisText = (ledger.facts && ledger.facts.length) ? visTextOf(body, null) : "";
    for (const f of ledger.facts || []) {
      if (!matchScene(f.scenes)) continue;
      const rawFlags = f.flags || "iu";
      const safeFlags = rawFlags.includes("g") ? rawFlags : `${rawFlags}g`;
      let re;
      try { re = new RegExp(f.pattern, safeFlags); } catch { continue; }
      const totalHits = (fullVisText.match(re) || []).length;
      const minOcc = f.minOccurrences !== undefined ? f.minOccurrences : (f.owner ? 1 : 0);
      if (minOcc > 0 && totalHits < minOcc) {
        const own = f.owner ? firstVis(f.owner) : null;
        add("A", "ledger-fact-ownership", own ? own.el : null, `${f.why || f.pattern}: appeared ${totalHits} time(s) across visible page (< min ${minOcc})`);
      }
      if (f.maxOccurrences !== undefined && totalHits > f.maxOccurrences) {
        const own = f.owner ? firstVis(f.owner) : null;
        add("A", "ledger-fact-ownership", own ? own.el : null, `${f.why || f.pattern}: appeared ${totalHits} time(s) across visible page (max ${f.maxOccurrences})`);
      }
      if (f.owner) {
        const own = firstVis(f.owner);
        if (!own) {
          if (totalHits > 0) add("A", "ledger-fact-ownership", null, `${f.why || f.pattern}: owner ${f.owner} is missing/hidden while fact appeared ${totalHits} time(s) elsewhere`, null);
        } else {
          const ownHits = (visTextOf(own.el, null).match(re) || []).length;
          if (minOcc > 0 && ownHits < minOcc && totalHits >= minOcc) {
            add("A", "ledger-fact-ownership", own.el, `${f.why || f.pattern}: expected inside owner ${f.owner} (${ownHits} hit(s) < ${minOcc})`);
          }
          const outsideText = visTextOf(body, own.el);
          const leakHits = (outsideText.match(re) || []).length;
          if (leakHits > 0) add("A", "ledger-fact-ownership", own.el, `${f.why || f.pattern}: leaked ${leakHits} time(s) outside owner ${f.owner}`);
        }
      }
      for (const fsel of f.forbidIn || []) {
        for (const el of safeAll(fsel)) {
          if (isIgnored(el) || !visRect(el)) continue;
          const hits = (visTextOf(el, null).match(re) || []).length;
          if (hits > 0) {
            add("A", "ledger-fact-ownership", el, `${f.why || f.pattern}: forbidden repetition inside ${fsel}`);
            break;
          }
        }
      }
    }

    // 6. focusGroups (focus vs context separation, selector-safe)
    for (const fg of ledger.focusGroups || []) {
      if (!matchScene(fg.scenes)) continue;
      const scope = fg.container ? (firstVis(fg.container)?.el || document) : document;
      const allRowEls = safeAll(fg.item, scope).filter((el) => !isIgnored(el) && !!visRect(el));
      if (!allRowEls.length) continue;
      const activeEls = fg.active ? allRowEls.filter((el) => safeMatches(el, fg.active)) : [];
      const inactiveEls = allRowEls.filter((el) => !activeEls.includes(el));
      if (fg.maxActive !== undefined && activeEls.length > fg.maxActive) {
        add("A", "ledger-focus-contrast", activeEls[fg.maxActive], `focusGroup "${fg.name || fg.item}": ${activeEls.length} active item(s) > maxActive ${fg.maxActive}`);
      }
      if (fg.forbidMiddotChain) {
        for (const el of allRowEls) {
          const t = visTextOf(el, null);
          const middots = (t.match(/[·•]/gu) || []).length;
          if (middots >= (fg.forbidAnyMiddot ? 1 : 2)) {
            add("A", "ledger-focus-contrast", el, `focusGroup "${fg.name || fg.item}": row contains middot chain (${middots} middots) "${t.slice(0, 40)}"`);
          }
        }
      }
      const countVisualLines = (root) => {
        const boxes = [];
        const range = document.createRange();
        const walk = (node) => {
          if (!node) return;
          if (node.nodeType === 3) {
            if (!node.nodeValue || !node.nodeValue.trim()) return;
            const pel = node.parentElement;
            if (!pel || pel.ownerSVGElement) return;
            const fs = parseFloat(cs(pel).fontSize) || 14;
            const tol = Math.max(4, fs * 0.45);
            range.selectNodeContents(node);
            for (const rc of range.getClientRects()) {
              if (rc.width < 0.5 || rc.height < 0.5) continue;
              boxes.push({ left: rc.left, right: rc.right, cy: (rc.top + rc.bottom) / 2, tol });
            }
            return;
          }
          if (node.nodeType !== 1) return;
          if (SKIP.has(node.tagName) || node.ownerSVGElement || isIgnored(node)) return;
          const s = cs(node);
          if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity || "1") <= 0.05) return;
          if (s.display !== "contents") {
            const nr = visRect(node);
            if (!nr || nr.width < 1 || nr.height < 1) return;
          }
          for (const ch of node.childNodes) walk(ch);
        };
        walk(root);
        boxes.sort((a, b) => a.cy - b.cy);
        const depth = new Array(boxes.length).fill(1);
        let maxDepth = 0;
        for (let i = 0; i < boxes.length; i++) {
          const cur = boxes[i];
          for (let j = 0; j < i; j++) {
            const prev = boxes[j];
            if (cur.cy - prev.cy <= Math.max(cur.tol, prev.tol)) continue;
            if (Math.min(cur.right, prev.right) <= Math.max(cur.left, prev.left) - 4) continue;
            if (depth[j] + 1 > depth[i]) depth[i] = depth[j] + 1;
          }
          if (depth[i] > maxDepth) maxDepth = depth[i];
        }
        return maxDepth;
      };
      if (fg.maxInactiveLines !== undefined) {
        for (const el of inactiveEls) {
          const lineCount = countVisualLines(el);
          if (lineCount > fg.maxInactiveLines) {
            add("A", "ledger-focus-contrast", el, `focusGroup "${fg.name || fg.item}": inactive row has ${lineCount} visual text line(s) > maxInactiveLines ${fg.maxInactiveLines}`);
          }
        }
      }
      if (fg.maxActiveLines !== undefined) {
        for (const el of activeEls) {
          const lineCount = countVisualLines(el);
          if (lineCount > fg.maxActiveLines) {
            add("A", "ledger-focus-contrast", el, `focusGroup "${fg.name || fg.item}": active row has ${lineCount} visual text line(s) > maxActiveLines ${fg.maxActiveLines}`);
          }
        }
      }
      if (fg.requireContrastDelta && activeEls.length >= 1 && inactiveEls.length >= 1) {
        const measurePrimaryInk = (root) => {
          let best = null;
          for (const ti of textItems) {
            if (!root.contains(ti.el)) continue;
            const c = parseColor(ti.s.color);
            if (!c) continue;
            const fw = parseInt(ti.s.fontWeight, 10) || 400;
            const score = ti.fs * 10 + fw * 0.01;
            if (!best || score > best.score) best = { score, L: oklch(c).L, fw };
          }
          return best || { L: 0.2, fw: 400 };
        };
        const measureIndicator = (root, bgOklch) => {
          const rs = cs(root);
          let hasFrame = hasOuterShadow(rs.boxShadow);
          let maxBorder = 0;
          let hasChromaBorder = false;
          for (const sd of SIDES) {
            const bw = parseFloat(rs[`border${sd}Width`]) || 0;
            const bc = parseColor(rs[`border${sd}Color`]);
            if (bw >= 1.5 && !["none", "hidden"].includes(rs[`border${sd}Style`]) && bc && bc.a > 0.25) {
              const bo = oklch(bc);
              if (bo.C >= 0.05) hasChromaBorder = true;
              if (bo.C >= 0.05 || bw >= 2) maxBorder = Math.max(maxBorder, bw);
            }
          }
          let hasPseudoBar = false;
          for (const pseudo of ["::before", "::after"]) {
            const ps = getComputedStyle(root, pseudo);
            if (!ps.content || ps.content === "none") continue;
            if (ps.display === "none" || ps.visibility === "hidden" || (parseFloat(ps.opacity) || 0) < 0.25) continue;
            const pbg = parseColor(ps.backgroundColor);
            const pw = parseFloat(ps.width) || 0;
            const ph = parseFloat(ps.height) || 0;
            const isBarShape = (pw >= 2 && pw <= 8 && ph >= 12) || (ph >= 2 && ph <= 8 && pw >= 12);
            if (pbg && pbg.a >= 0.6 && isBarShape) {
              const po = oklch(pbg);
              if (po.C >= 0.06 || Math.abs(po.L - bgOklch.L) >= 0.35) hasPseudoBar = true;
            }
          }
          let hasRadioMarker = false;
          for (const desc of root.querySelectorAll("*")) {
            if (desc.ownerSVGElement) continue;
            const dr = visRect(desc);
            if (!dr || dr.width > 28 || dr.height > 28) continue;
            const ds = cs(desc);
            if (hasOuterShadow(ds.boxShadow)) { hasRadioMarker = true; break; }
            const bg = parseColor(ds.backgroundColor);
            const isCircle = dr.width >= 6 && dr.height >= 6 && Math.abs(dr.width - dr.height) <= 2 && radiusPx(ds.borderTopLeftRadius, dr.width) >= dr.width / 2 - 1;
            if (isCircle && bg && bg.a >= 0.7 && oklch(bg).C >= 0.08) { hasRadioMarker = true; break; }
          }
          return { hasFrame, maxBorder, hasChromaBorder, hasPseudoBar, hasRadioMarker };
        };
        const aEl = activeEls[0];
        const aBg = itemBgOklch(aEl);
        const aInk = measurePrimaryInk(aEl);
        const aInd = measureIndicator(aEl, aBg);
        let bgD = 0, inkLD = 0, fwD = 0, indDiffCount = 0;
        for (const iEl of inactiveEls) {
          const iBg = itemBgOklch(iEl);
          const iInk = measurePrimaryInk(iEl);
          const iInd = measureIndicator(iEl, iBg);
          bgD += Math.hypot(aBg.L - iBg.L, (aBg.C - iBg.C) * 1.4);
          inkLD += Math.abs(iInk.L - aInk.L);
          fwD += Math.abs(aInk.fw - iInk.fw);
          const indDelta =
            (aInd.hasFrame && !iInd.hasFrame) ||
            (aInd.maxBorder >= 1.5 && aInd.maxBorder > iInd.maxBorder + 0.5) ||
            (aInd.hasChromaBorder && !iInd.hasChromaBorder) ||
            (aInd.hasPseudoBar && !iInd.hasPseudoBar) ||
            (aInd.hasRadioMarker && !iInd.hasRadioMarker);
          if (indDelta) indDiffCount++;
        }
        const n = inactiveEls.length;
        bgD /= n; inkLD /= n; fwD /= n;
        const hasIndicatorDelta = indDiffCount === n;
        const hits = [];
        if (bgD >= 0.030) hits.push(`surfaceΔ=${bgD.toFixed(3)}`);
        if (inkLD >= 0.14 || fwD >= 150) hits.push(`inkΔL=${inkLD.toFixed(2)}/Δfw=${round(fwD)}`);
        if (hasIndicatorDelta) hits.push("indicatorΔ=true");
        const need = fg.minContrastChannels ?? 2;
        if (hits.length < need) {
          add("A", "ledger-focus-contrast", aEl, `focusGroup "${fg.name || fg.item}": active vs inactive separation too weak (${hits.length}/${need} channels: surfaceΔ=${bgD.toFixed(3)}, inkΔL=${inkLD.toFixed(2)}, Δfw=${round(fwD)}, indicatorΔ=${hasIndicatorDelta})`);
        }
      }
    }

    // 7. adjacent heavy solid blocks (polarity-aware: light mode catches stacked dark bricks; dark mode catches stacked high-contrast inverted/saturated bricks)
    if (!isClipScene && ledger.surfaces && ledger.surfaces.forbidAdjacentDarkBlocks) {
      const minGap = ledger.surfaces.minDarkBlockGapPx ?? 18;
      const heavyBlocks = [];
      for (const it of items) {
        if (it.el === de || it.el === body || inModalEl(it.el)) continue;
        if (it.r.width < 160 || it.r.height < 28 || it.r.height > 140) continue;
        const bg = parseColor(cs(it.el).backgroundColor);
        if (!bg || bg.a < 0.85) continue;
        const o = oklch(bg);
        const isHeavyBrick = isDarkPolarity
          ? ((o.L >= 0.80 && o.C <= 0.08) || (o.C >= 0.14 && o.L >= 0.45))
          : (o.L <= 0.36 || (o.L <= 0.44 && o.C <= 0.05));
        if (isHeavyBrick) heavyBlocks.push({ el: it.el, r: it.r, L: o.L });
      }
      outerDark: for (let i = 0; i < heavyBlocks.length; i++) {
        for (let j = i + 1; j < heavyBlocks.length; j++) {
          const u = heavyBlocks[i], v = heavyBlocks[j];
          if (u.el.contains(v.el) || v.el.contains(u.el)) continue;
          const hOverlap = Math.min(u.r.right, v.r.right) - Math.max(u.r.left, v.r.left);
          if (hOverlap < 80) continue;
          const vGap = Math.max(v.r.top - u.r.bottom, u.r.top - v.r.bottom);
          if (vGap >= -4 && vGap <= minGap) {
            add("A", "ledger-adjacent-dark-blocks", v.el, `two heavy solid blocks stacked with only ${round(vGap)}px gap (< ${minGap}px): ${cssPath(u.el)} & ${cssPath(v.el)}; separate polarity`);
            break outerDark;
          }
        }
      }
    }

    // 8. action gating (polarity-aware: zero-action state must not display heavy solid CTA)
    if (!isClipScene && stateCfg && stateCfg.requiresAction !== undefined) {
      const ctaSel = stateCfg.primaryCta || ledger.stage?.primaryCta;
      if (ctaSel) {
        const cta = firstVis(ctaSel);
        if (stateCfg.requiresAction === false && cta) {
          const bg = parseColor(cs(cta.el).backgroundColor);
          const o = bg && bg.a >= 0.8 ? oklch(bg) : null;
          const isHeavyCta = o && (isDarkPolarity ? (o.L >= 0.78 || o.C >= 0.12) : (o.L <= 0.40 || o.C >= 0.12));
          if (cta.r.width >= 180 && cta.r.height >= 36 && isHeavyCta) {
            add("A", "ledger-action-gating", cta.el, `state "${sceneName}" sets requiresAction=false, but ${ctaSel} renders a heavy solid CTA (${round(cta.r.width)}x${round(cta.r.height)}, L=${o.L.toFixed(2)}, C=${o.C.toFixed(2)})`);
          }
        } else if (stateCfg.requiresAction === true && !cta) {
          add("A", "ledger-action-gating", null, `state "${sceneName}" sets requiresAction=true, but ${ctaSel} is missing or hidden`, null);
        }
      }
    }

    // 9. maxFontWeight
    if (ledger.surfaces && Number.isInteger(ledger.surfaces.maxFontWeight)) {
      const maxFw = ledger.surfaces.maxFontWeight;
      const heavy = textItems.filter((ti) => (parseInt(ti.s.fontWeight, 10) || 400) > maxFw);
      if (heavy.length) {
        add("A", "ledger-font-weight", heavy[0].el, `${heavy.length} text element(s) exceed ledger maxFontWeight ${maxFw} (e.g. "${heavy[0].t.slice(0, 24)}" weight=${heavy[0].s.fontWeight})`);
      }
    }

    // 10. chart interior clutter (SVG <text> + overlaid HTML pills strictly inside plot interior)
    for (const ch of ledger.charts || []) {
      if (!matchScene(ch.scenes)) continue;
      const maxIn = ch.maxInteriorLabels ?? 1;
      for (const svg of safeAll(ch.selector)) {
        if (isIgnored(svg)) continue;
        const sr = svg.getBoundingClientRect();
        if (sr.width < 60 || sr.height < 40) continue;
        const inInterior = (tr) => {
          const cx = tr.left + tr.width / 2;
          const cy = tr.top + tr.height / 2;
          return cx > sr.left + sr.width * 0.16 && cx < sr.right - sr.width * 0.16 && cy > sr.top + sr.height * 0.14 && cy < sr.bottom - sr.height * 0.20;
        };
        const inner = [];
        for (const tEl of svg.querySelectorAll("text")) {
          const ts = cs(tEl);
          if (ts.display === "none" || ts.visibility === "hidden" || parseFloat(ts.opacity || "1") <= 0.05) continue;
          const txt = (tEl.textContent || "").trim();
          if (!txt) continue;
          const tr = tEl.getBoundingClientRect();
          if (tr.width > 0 && tr.height > 0 && inInterior(tr)) inner.push(txt);
        }
        for (const ti of textItems) {
          if (svg.contains(ti.el) || inModalEl(ti.el)) continue;
          if (inInterior(ti.r)) inner.push(ti.t.slice(0, 24));
        }
        if (inner.length > maxIn) {
          add("A", "ledger-chart-interior", svg, `${ch.why || "chart interior clutter"}: ${inner.length} interior label(s) > max ${maxIn} (${inner.slice(0, 4).join(", ")})`);
        }
      }
    }

    // 11. record anchor positions for cross-scene continuity reconciliation
    const anchorSels = new Set();
    if (stateCfg && Array.isArray(stateCfg.anchors)) stateCfg.anchors.forEach((s) => anchorSels.add(s));
    if (stateCfg && stateCfg.anchorBase && ledger.states?.[stateCfg.anchorBase]?.anchors) {
      ledger.states[stateCfg.anchorBase].anchors.forEach((s) => anchorSels.add(s));
    }
    for (const sel of anchorSels) {
      const hit = firstVis(sel);
      ledgerAnchors[sel] = hit ? round(hit.r.top) : null;
    }

    // Report any invalid CSS selectors encountered during ledger audit
    for (const s of new Set(badSel.slice(badSelBeforeLedger))) {
      add("A", "ledger-selector", null, `invalid CSS selector in ledger: ${s}`, null);
    }
  }
  return { findings: out, scrollCovered, ledgerAnchors };
}

// ---------- scene runner ----------
async function shootScene(cdp, scene, outDir, lint, ledger = null) {
  const t0 = Date.now();
  const findings = [];
  const A = (rule, detail, selector = null) => findings.push({ severity: "A", rule, selector, detail, rect: null });
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId: sid } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const inflight = new Map();
  let lastNet = Date.now();
  const consoleSeen = new Map();
  const failedImages = [];
  const pushConsole = (rule, text) => {
    const key = `${rule}|${text}`;
    const f = consoleSeen.get(key);
    if (f) return void (f.count = (f.count || 1) + 1);
    const nf = { severity: "A", rule, selector: null, detail: text.slice(0, 300), rect: null };
    consoleSeen.set(key, nf);
    findings.push(nf);
  };
  const ignorable = (u) => !u || u.startsWith("data:") || u.startsWith("blob:") || /\/favicon\.ico(\?|$)/.test(u);
  const off = cdp.on((m, p, s) => {
    if (s !== sid) return;
    if (m === "Network.requestWillBeSent") {
      inflight.set(p.requestId, { url: p.request.url, type: p.type });
      lastNet = Date.now();
    } else if (m === "Network.responseReceived") {
      const st = p.response.status;
      if (st >= 400 && !ignorable(p.response.url)) {
        if (p.type === "Image") failedImages.push({ url: p.response.url, why: `HTTP ${st}` });
        else pushConsole("request-failed", `HTTP ${st} ${p.type || ""} ${p.response.url}`);
      }
    } else if (m === "Network.loadingFinished" || m === "Network.loadingFailed") {
      const req = inflight.get(p.requestId);
      inflight.delete(p.requestId);
      lastNet = Date.now();
      if (m === "Network.loadingFailed" && !p.canceled && req && !ignorable(req.url)) {
        if (p.type === "Image" || req.type === "Image") failedImages.push({ url: req.url, why: p.errorText });
        else pushConsole("request-failed", `${p.errorText} ${p.type || req.type || ""} ${req.url}`);
      }
    } else if (m === "Runtime.consoleAPICalled" && (p.type === "error" || p.type === "assert")) {
      const text = p.args.map((a) => (a.value !== undefined ? (typeof a.value === "string" ? a.value : JSON.stringify(a.value)) : a.description || a.unserializableValue || a.type)).join(" ");
      const f = p.stackTrace && p.stackTrace.callFrames[0];
      pushConsole("console-error", `console.${p.type}: ${text}${f ? ` @ ${f.url.split("/").pop()}:${f.lineNumber + 1}` : ""}`);
    } else if (m === "Runtime.exceptionThrown") {
      const d = p.exceptionDetails;
      const desc = ((d.exception && d.exception.description) || d.text || "exception").split("\n")[0];
      pushConsole("page-exception", `${desc}${d.url ? ` @ ${d.url.split("/").pop()}:${d.lineNumber + 1}` : ""}`);
    } else if (m === "Log.entryAdded" && p.entry.level === "error" && !["network", "console-api", "violation", "intervention"].includes(p.entry.source)) {
      pushConsole("console-error", `[${p.entry.source}] ${p.entry.text}${p.entry.url ? ` @ ${p.entry.url}` : ""}`);
    }
  });
  const vp = scene.viewport;
  let png = null;
  try {
    await Promise.all([
      cdp.send("Page.enable", {}, sid),
      cdp.send("Runtime.enable", {}, sid),
      cdp.send("Network.enable", {}, sid),
      cdp.send("Log.enable", {}, sid),
    ]);
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true }, sid);
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__DESIGN_CAPTURE__ = true;" }, sid);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: vp.width, height: vp.height, deviceScaleFactor: vp.deviceScaleFactor, mobile: !!vp.mobile }, sid);
    if (vp.mobile) await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sid);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scene.colorScheme }] }, sid);
    const loaded = cdp.waitFor("Page.loadEventFired", sid, 15000);
    const nav = await cdp.send("Page.navigate", { url: scene.url }, sid);
    let ok = true;
    if (nav.errorText) {
      A("navigation-failed", `${nav.errorText} ${scene.url}`);
      ok = false;
    } else if (!(await loaded)) A("navigation-timeout", `load event not fired within 15s: ${scene.url}`);
    if (ok) {
      for (let i = 0; i < scene.steps.length; i++) {
        const step = scene.steps[i];
        if (step.assert !== undefined) {
          let ok = false;
          let err = "";
          try {
            ok = await runStep(cdp, sid, step, () => {});
          } catch (e) {
            err = String(e.message).split("\n")[0];
          }
          if (!ok) findings.push({ severity: "A", rule: "decision-assert", selector: null, detail: `${step.why || "assertion"} — failed: ${step.assert.slice(0, 120)}${err ? ` (${err})` : ""}`, rect: null });
          continue; // a regressed decision must not hide the rest of the scene
        }
        try {
          await runStep(cdp, sid, step, (msg, sel) => findings.push({ severity: "C", rule: "click-not-hittable", selector: sel, detail: msg, rect: null }));
        } catch (e) {
          A("step-failed", `step ${i + 1} ${JSON.stringify(step).slice(0, 120)}: ${String(e.message).split("\n")[0]}`);
          break; // skip remaining steps; still shoot evidence
        }
      }
      // settle: network idle 300ms (cap 5s) + fonts + 2 rAF + 400ms
      const capEnd = Date.now() + 5000;
      while (Date.now() < capEnd && (inflight.size > 0 || Date.now() - lastNet < 300)) await sleep(50);
      await evalIn(cdp, sid, "Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,3000))]).then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))", true).catch(() => {});
      await sleep(400);
    }
    // screenshot
    const shot = { format: "png", captureBeyondViewport: false };
    let dockedFixed = false;
    try {
      if (scene.clip) {
        const r = await evalIn(cdp, sid, `(()=>{const e=document.querySelector(${JSON.stringify(scene.clip)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height};})()`).catch(() => null);
        if (r && r.width >= 1 && r.height >= 1) Object.assign(shot, { clip: { ...r, scale: 1 }, captureBeyondViewport: true });
        else A("step-failed", `clip selector not found or empty: ${scene.clip}`);
      } else if (scene.fullPage) {
        // Temporarily dock bottom-pinned position:fixed bars to document bottom for fullPage PNG capture
        // so Chromium does not stamp them across mid-page at viewport height, then restore before pageAudit.
        dockedFixed = await evalIn(cdp, sid, `(async () => {
          const vw = window.innerWidth, vh = window.innerHeight;
          const de = document.documentElement, body = document.body;
          const origDocH = Math.max(de.scrollHeight, body ? body.scrollHeight : 0);
          if (origDocH <= vh + 24) return false;
          const bars = [];
          for (const el of document.querySelectorAll("*")) {
            if (el.hasAttribute("data-capture-keep-fixed")) continue;
            const cs = getComputedStyle(el);
            if (cs.position !== "fixed" || cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
            if (el.matches("[aria-modal='true'], dialog[open]")) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 24) continue;
            const explicit = el.hasAttribute("data-capture-flow-in-fullpage");
            const isBottomBar = r.height <= Math.min(200, vh * 0.28) && r.width >= vw * 0.4 && r.bottom >= vh - 48 && r.top >= vh * 0.5;
            if (!explicit && !isBottomBar) continue;
            if (bars.some((b) => b.el.contains(el))) continue;
            bars.push({ el, r, style: el.getAttribute("style") });
          }
          if (!bars.length) return false;
          let maxContentBottom = 0;
          for (const el of document.querySelectorAll("body *")) {
            if (bars.some((b) => b.el === el || b.el.contains(el))) continue;
            const cs = getComputedStyle(el);
            if (cs.position === "fixed" || cs.display === "none" || cs.visibility === "hidden") continue;
            const hasLeaf = el.matches("img,svg,canvas,video,input,button,textarea,select,hr") ||
              Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
            if (!hasLeaf) continue;
            const r = el.getBoundingClientRect();
            if (r.height > 0 && r.width > 0) {
              const absBottom = r.bottom + window.scrollY;
              if (absBottom > maxContentBottom) maxContentBottom = absBottom;
            }
          }
          const maxBarH = Math.max(...bars.map((b) => b.r.height));
          const origDeStyle = de.getAttribute("style");
          let docH = origDocH;
          const neededH = Math.ceil(maxContentBottom + maxBarH + 16);
          if (neededH > docH) {
            const curPad = parseFloat(getComputedStyle(de).paddingBottom) || 0;
            de.style.paddingBottom = (curPad + (neededH - docH)) + "px";
            docH = Math.max(de.scrollHeight, body ? body.scrollHeight : 0, neededH);
          }
          for (const b of bars) {
            const bottomGap = Math.max(0, vh - b.r.bottom);
            const targetTop = Math.max(0, docH - b.r.height - bottomGap);
            const targetLeft = b.r.left + window.scrollX;
            b.el.style.position = "absolute";
            const op = b.el.offsetParent;
            let opTop = 0, opLeft = 0;
            if (op && op !== document.documentElement) {
              const opCs = getComputedStyle(op);
              if (op !== document.body || opCs.position !== "static") {
                const opRect = op.getBoundingClientRect();
                opTop = opRect.top + window.scrollY + (parseFloat(opCs.borderTopWidth) || 0);
                opLeft = opRect.left + window.scrollX + (parseFloat(opCs.borderLeftWidth) || 0);
              }
            }
            const initTop = targetTop - opTop;
            const initLeft = targetLeft - opLeft;
            b.el.style.top = initTop + "px";
            b.el.style.bottom = "auto";
            b.el.style.left = initLeft + "px";
            b.el.style.width = b.r.width + "px";
            b.el.style.right = "auto";
            // Compensate for any active CSS transform/margin (e.g. left:50% + translateX(-50%) centered dock)
            const nr = b.el.getBoundingClientRect();
            const dx = (nr.left + window.scrollX) - targetLeft;
            const dy = (nr.top + window.scrollY) - targetTop;
            if (Math.abs(dx) > 0.5) b.el.style.left = (initLeft - dx) + "px";
            if (Math.abs(dy) > 0.5) b.el.style.top = (initTop - dy) + "px";
          }
          window.__captureDockedFixed = { bars, origDeStyle };
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          return true;
        })()`, true).catch(() => false);
        const m = await cdp.send("Page.getLayoutMetrics", {}, sid);
        const cssSize = m.cssContentSize || m.contentSize;
        const maxH = Math.floor(16000 / (vp.deviceScaleFactor || 1));
        Object.assign(shot, { clip: { x: 0, y: 0, width: Math.ceil(cssSize.width), height: Math.min(Math.ceil(cssSize.height), maxH), scale: 1 }, captureBeyondViewport: true });
      }
      const { data } = await cdp.send("Page.captureScreenshot", shot, sid, 60000);
      png = `${scene.name}.png`;
      fs.writeFileSync(path.join(outDir, png), Buffer.from(data, "base64"));
    } finally {
      if (dockedFixed) {
        await evalIn(cdp, sid, `(() => {
          const st = window.__captureDockedFixed;
          if (!st) return false;
          for (const b of st.bars) {
            if (b.style === null) b.el.removeAttribute("style");
            else b.el.setAttribute("style", b.style);
          }
          const de = document.documentElement;
          if (st.origDeStyle === null) de.removeAttribute("style");
          else de.setAttribute("style", st.origDeStyle);
          delete window.__captureDockedFixed;
          return true;
        })()`, false).catch(() => false);
      }
    }
    // audit
    const opts = { critical: scene.critical, ignore: scene.ignore, bleed: scene.bleed, gutter: scene.gutter, tokens: scene.tokens, mobile: !!vp.mobile, fullPage: scene.fullPage, clip: scene.clip, lint, expectWidth: vp.width, ledger: ledger ? ledger.data : null, sceneName: scene.name };
    const auditRes = await evalIn(cdp, sid, `(${pageAudit.toString()})(${JSON.stringify(opts)})`).catch((e) => {
      A("audit-error", `in-page audit failed: ${e.message.split("\n")[0]}`);
      return { findings: [], scrollCovered: [], ledgerAnchors: {} };
    });
    const resFindings = Array.isArray(auditRes) ? auditRes : auditRes.findings || [];
    const scrollCovered = Array.isArray(auditRes?.scrollCovered) ? auditRes.scrollCovered : [];
    const ledgerAnchors = auditRes && auditRes.ledgerAnchors ? auditRes.ledgerAnchors : {};
    for (const f of resFindings) {
      findings.push(f);
    }
    if (scrollCovered.length) scene._scrollCovered = scrollCovered;
    if (Object.keys(ledgerAnchors).length) scene._ledgerAnchors = ledgerAnchors;
  } catch (e) {
    A("capture-error", String(e.message).split("\n")[0]);
  } finally {
    off();
    await cdp.send("Target.closeTarget", { targetId }).catch(() => {});
  }
  // merge network image failures with in-page broken-image findings
  for (const fi of failedImages) {
    const f = findings.find((x) => x.rule === "broken-image" && x.detail.includes(fi.url));
    if (f) f.detail += ` (${fi.why})`;
    else findings.push({ severity: "A", rule: "broken-image", selector: null, detail: `image request failed (${fi.why}): ${fi.url}`, rect: null });
  }
  for (const f of findings) if (f.count > 1) f.detail += ` (×${f.count})`, delete f.count;
  const counts = { A: 0, C: 0, info: 0 };
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1;
  const outObj = { name: scene.name, url: scene.url, viewport: vp, colorScheme: scene.colorScheme, fullPage: scene.fullPage, clip: scene.clip, screenshot: png, shotAt: new Date(t0).toISOString(), durationMs: Date.now() - t0, counts, findings };
  if (scene._scrollCovered && scene._scrollCovered.length) outObj.scrollCovered = scene._scrollCovered;
  if (scene._ledgerAnchors && Object.keys(scene._ledgerAnchors).length) outObj.ledgerAnchors = scene._ledgerAnchors;
  return outObj;
}

function reconcileLedgerContinuity(scenes, ledger, shotNames = null) {
  let runCrossFail = false;
  if (!ledger || !ledger.data) return runCrossFail;
  const byName = new Map(scenes.map((s) => [s.name, s]));
  const inRun = (name) => !shotNames || shotNames.has(name);
  const recount = (s) => {
    const counts = { A: 0, C: 0, info: 0 };
    for (const f of s.findings) counts[f.severity] = (counts[f.severity] || 0) + 1;
    s.counts = counts;
  };
  for (const s of scenes) {
    const before = s.findings.length;
    s.findings = s.findings.filter((f) => f.rule !== "ledger-anchor-continuity" && f.rule !== "ledger-static-conflict");
    if (s.findings.length !== before) recount(s);
  }
  if (Array.isArray(ledger.staticConflicts) && ledger.staticConflicts.length && scenes.length) {
    for (const msg of ledger.staticConflicts) {
      const m = /^state "([^"]+)"/.exec(msg);
      const target = (m && byName.get(m[1])) || scenes[0];
      target.findings.push({ severity: "A", rule: "ledger-static-conflict", selector: null, detail: msg, rect: null });
      recount(target);
      if (inRun(target.name)) runCrossFail = true;
    }
  }
  if (!ledger.data.states) return runCrossFail;
  for (const s of scenes) {
    const st = ledger.data.states[s.name];
    if (!st || !st.anchorBase) continue;
    const baseScene = byName.get(st.anchorBase);
    if (!baseScene || !baseScene.ledgerAnchors || !s.ledgerAnchors) continue;
    const maxShift = st.maxAnchorShiftPx ?? 2;
    const anchorList = st.anchors || ledger.data.states[st.anchorBase]?.anchors || [];
    let changed = false;
    for (const sel of anchorList) {
      const y0 = baseScene.ledgerAnchors[sel];
      const y1 = s.ledgerAnchors[sel];
      if (typeof y0 !== "number") continue;
      if (typeof y1 !== "number") {
        s.findings.push({
          severity: "A",
          rule: "ledger-anchor-continuity",
          selector: sel,
          detail: `anchor ${sel} is missing or hidden in ${s.name} (was ${y0}px in ${st.anchorBase})`,
          rect: null,
        });
        changed = true;
        if (inRun(s.name) || inRun(st.anchorBase)) runCrossFail = true;
        continue;
      }
      const diff = Math.abs(y1 - y0);
      if (diff > maxShift) {
        s.findings.push({
          severity: "A",
          rule: "ledger-anchor-continuity",
          selector: sel,
          detail: `anchor ${sel} shifted vertically by ${diff}px (${y0}px in ${st.anchorBase} -> ${y1}px in ${s.name}, max ${maxShift}px)`,
          rect: null,
        });
        changed = true;
        if (inRun(s.name) || inRun(st.anchorBase)) runCrossFail = true;
      }
    }
    if (changed) recount(s);
  }
  return runCrossFail;
}

function reconcileUncapturedScroll(scenes) {
  const covered = new Set();
  for (const s of scenes) {
    const base = String(s.url || "").split("#")[0];
    for (const sel of s.scrollCovered || []) covered.add(`${base}|${sel}`);
  }
  if (!covered.size) return;
  for (const s of scenes) {
    const base = String(s.url || "").split("#")[0];
    const before = s.findings.length;
    s.findings = s.findings.filter((f) => !(f.rule === "uncaptured-scroll" && f.selector && covered.has(`${base}|${f.selector}`)));
    if (s.findings.length !== before) {
      const counts = { A: 0, C: 0, info: 0 };
      for (const f of s.findings) counts[f.severity] = (counts[f.severity] || 0) + 1;
      s.counts = counts;
    }
  }
}

// ---------- reports ----------
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const mdCell = (s) => String(s).replace(/\|/g, "\\|").replace(/\s+/g, " ");

function totals(scenes) {
  const t = { A: 0, C: 0, info: 0 };
  for (const s of scenes) for (const k of Object.keys(t)) t[k] += s.counts[k] || 0;
  return t;
}

function writeMarkdown(report, file, sheets = []) {
  const t = report.totals;
  const lines = [`# Design capture report`, ``, `${report.generatedAt} · ${report.scenes.length} scenes · browser: ${path.basename(report.browser || "?")}`, ``, `| # | scene | A | C | top findings |`, `|---|---|---|---|---|`];
  report.scenes.forEach((s, i) => {
    const top = [...s.findings]
      .filter((f) => f.severity !== "info")
      .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "A" ? -1 : 1))
      .slice(0, 5)
      .map((f) => mdCell(`[${f.severity}] ${f.rule}${f.selector ? ` \`${f.selector}\`` : ""} ${f.detail}`.slice(0, 180)));
    const more = s.findings.filter((f) => f.severity !== "info").length - top.length;
    lines.push(`| ${i + 1} | ${mdCell(s.name)} | ${s.counts.A} | ${s.counts.C} | ${top.join("<br>") || "—"}${more > 0 ? `<br>… +${more} more in report.json` : ""} |`);
  });
  lines.push("", `A=${t.A} C=${t.C}`, `(info=${t.info}; [A] = hard fail, fix before review; [C] = fix or explain before blind review)`);
  if (sheets.length) {
    lines.push(`contact-sheet: ${sheets.map((f) => path.basename(f)).join(", ")} (overview — inspect this first when >=3 scenes; open individual PNGs only for abnormal scenes or 2x close-ups)`);
  }
  lines.push("");
  fs.writeFileSync(file, lines.join("\n"));
}

async function renderSheets(cdp, report, outDir, size) {
  for (const f of fs.readdirSync(outDir)) if (/^contact-sheet-\d+\.png$/.test(f)) fs.rmSync(path.join(outDir, f), { force: true }); // generated output
  const shots = report.scenes.filter((s) => s.screenshot && fs.existsSync(path.join(outDir, s.screenshot)));
  if (shots.length < 2) return [];
  const files = [];
  const pages = Math.ceil(shots.length / size);
  const cols = Math.min(3, size);
  const width = cols * 360 + (cols - 1) * 12 + 32;
  for (let p = 0; p < pages; p++) {
    const tiles = shots.slice(p * size, p * size + size).map((s, i) => {
      const idx = p * size + i + 1;
      const bad = s.counts.A > 0;
      return `<figure><div class="cap"><b>#${idx}</b><span class="n">${escHtml(s.name)}</span><span class="b ${bad ? "red" : ""}">A:${s.counts.A} C:${s.counts.C}</span></div><div class="im"><img src="${encodeURI(s.screenshot)}?t=${Date.now()}"></div></figure>`;
    });
    const html = `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:16px;background:#1d1d1f;font:13px/1.3 system-ui,sans-serif;color:#eee;width:${width}px}
h1{font-size:13px;font-weight:600;margin:0 0 12px;color:#aaa}.g{display:grid;grid-template-columns:repeat(${cols},360px);gap:12px}figure{margin:0;background:#2c2c2e;border-radius:8px;overflow:hidden}
.cap{display:flex;gap:6px;align-items:center;padding:6px 8px}.n{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.b{padding:1px 6px;border-radius:9px;background:#3a3a3c;font-size:12px;font-variant-numeric:tabular-nums}.b.red{background:#d70015;color:#fff}
.im{max-height:780px;overflow:hidden;background:#fff}img{display:block;width:100%}</style><h1>contact sheet ${p + 1}/${pages} · A=${report.totals.A} C=${report.totals.C} · ${escHtml(report.generatedAt)}</h1><div class="g">${tiles.join("")}</div>`;
    const htmlFile = path.join(outDir, `.contact-sheet-${process.pid}.html`);
    fs.writeFileSync(htmlFile, html);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId: sid } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    try {
      await cdp.send("Page.enable", {}, sid);
      await cdp.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false }, sid);
      const loaded = cdp.waitFor("Page.loadEventFired", sid, 15000);
      await cdp.send("Page.navigate", { url: pathToFileURL(htmlFile).href }, sid);
      await loaded;
      await evalIn(cdp, sid, "Promise.all([...document.images].map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r})))", true);
      const m = await cdp.send("Page.getLayoutMetrics", {}, sid);
      const cssSize = m.cssContentSize || m.contentSize;
      const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.ceil(cssSize.height), scale: 1 } }, sid, 60000);
      const name = `contact-sheet-${p + 1}.png`;
      fs.writeFileSync(path.join(outDir, name), Buffer.from(data, "base64"));
      files.push(path.join(outDir, name));
    } finally {
      await cdp.send("Target.closeTarget", { targetId }).catch(() => {});
      fs.rmSync(htmlFile, { force: true }); // generated temp page
    }
  }
  return files;
}

// ---------- main ----------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(HELP);
    return 0;
  }
  const ledger = args.ledger ? loadLedger(args.ledger) : null;
  if (!args.config) {
    if (ledger && args.dryRun) {
      console.log(`ledger: ${ledger.file}\nversion: ${ledger.data.version}\nstaticConflicts: ${ledger.staticConflicts.length}`);
      for (const c of ledger.staticConflicts) console.log(`  [A] ledger-static-conflict: ${c}`);
      return ledger.staticConflicts.length > 0 ? 1 : 0;
    }
    throw new UsageError("--config is required");
  }
  const cfg = loadConfig(args.config);
  const outDir = args.out ? path.resolve(args.out) : cfg.out;
  const todo = selectScenes(cfg.scenes, args.only);
  if (args.list) {
    for (const s of cfg.scenes) console.log(s.name);
    return 0;
  }
  if (args.dryRun) {
    const b = findBrowser(args.browser);
    console.log(`config: ${cfg.file}\nout: ${outDir}\nbrowser: ${b.path || `not found${b.forced ? ` (${b.forced})` : ""} — fine for --dry-run`}${ledger ? `\nledger: ${ledger.file} (staticConflicts=${ledger.staticConflicts.length})` : ""}\nscenes (${todo.length}/${cfg.scenes.length}):`);
    for (const c of ledger?.staticConflicts || []) console.log(`  [A] ledger-static-conflict: ${c}`);
    for (const s of todo) {
      const v = s.viewport;
      console.log(`  - ${s.name}  ${s.url}\n      ${v.width}x${v.height}@${v.deviceScaleFactor}${v.mobile ? " mobile" : ""} ${s.colorScheme} steps=${s.steps.length}${s.fullPage ? " fullPage" : ""}${s.clip ? ` clip=${s.clip}` : ""}${s.critical.length ? ` critical=${s.critical.length}` : ""}`);
    }
    return ledger && ledger.staticConflicts.length > 0 ? 1 : 0;
  }
  const found = findBrowser(args.browser);
  if (!found.path) throw new BrowserError(found.forced ? `Browser not found at: ${found.forced}` : "No Chromium-based browser found.");
  fs.mkdirSync(outDir, { recursive: true });
  const t0 = Date.now();
  let browser;
  try {
    browser = await launchBrowser(found.path);
  } catch (e) {
    throw e instanceof BrowserError ? e : new BrowserError(e.message);
  }
  const results = [];
  try {
    for (const s of todo) {
      const r = await shootScene(browser.cdp, s, outDir, args.lint, ledger);
      results.push(r);
      console.log(`  ${r.counts.A ? "✗" : "✓"} ${s.name}  A=${r.counts.A} C=${r.counts.C}  (${r.durationMs}ms)`);
    }
    // merge with existing report when --only
    const reportFile = path.join(outDir, "report.json");
    let prev = [];
    if (args.only && fs.existsSync(reportFile)) {
      try {
        prev = JSON.parse(fs.readFileSync(reportFile, "utf8")).scenes || [];
      } catch {}
    }
    const byName = new Map(prev.map((s) => [s.name, s]));
    for (const r of results) byName.set(r.name, r);
    const scenes = cfg.scenes.map((s) => byName.get(s.name)).filter(Boolean);
    reconcileUncapturedScroll(scenes);
    const shotNames = new Set(results.map((r) => r.name));
    const ledgerCrossFail = reconcileLedgerContinuity(scenes, ledger, shotNames);
    const report = { tool: "design-capture", version: 1, generatedAt: new Date().toISOString(), config: cfg.file, ledger: ledger ? ledger.file : null, browser: found.path, durationMs: Date.now() - t0, lint: args.lint, scenes, totals: totals(scenes) };
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
    const mdFile = path.join(outDir, "report.md");
    const sheets = await renderSheets(browser.cdp, report, outDir, args.sheetSize);
    writeMarkdown(report, mdFile, sheets);
    const run = totals(results);
    console.log(`out: ${outDir}\nreport: ${mdFile}`);
    for (const f of sheets) console.log(`sheet: ${f}`);
    console.log(`A=${report.totals.A} C=${report.totals.C}${args.only ? `  (this run: A=${run.A} C=${run.C})` : ""}`);
    return (run.A > 0 || ledgerCrossFail) ? 1 : 0;
  } finally {
    await closeBrowser(browser);
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    cleanupSync();
    if (e instanceof UsageError) {
      console.error(/^(Unknown option|Missing value|--)/.test(e.message) ? `${e.message}\n\n${HELP}` : e.message);
      process.exit(2);
    }
    if (e instanceof BrowserError) {
      console.error(`Browser error: ${e.message}\n${BROWSER_HINT}`);
      process.exit(3);
    }
    console.error(e && e.stack ? e.stack : e);
    process.exit(2);
  },
);
