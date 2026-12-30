#!/usr/bin/env node
// Unified Suite v3 mechanical grading, transcript sequence/hygiene trace audit & blind X/Y anonymization helper.
// Zero external dependencies; invokes bundled capture.mjs and token-lint.mjs directly.
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SUITE_ROOT = path.resolve(SCRIPT_DIR, "..");
const EVALS_ROOT = path.resolve(SUITE_ROOT, "..");
const REPO_ROOT = path.resolve(EVALS_ROOT, "..", "..");
const CAPTURE_CLI = path.join(REPO_ROOT, "skills", "design-resource", "scripts", "capture.mjs");
const TOKEN_LINT_CLI = path.join(REPO_ROOT, "skills", "design-resource", "scripts", "token-lint.mjs");
const STRESS_HARNESS = path.join(EVALS_ROOT, "stress-v2", "scripts", "eval-harness.mjs");
const V305_REF_SCENES = path.join(SUITE_ROOT, "fixtures", "v3-05-dirty-clinic", "scenes.json");

const HELP = `Usage: node v3-harness.mjs <command> [options]

Commands:
  grade-v3-05 <sandboxDir>  Grade V3-05 dirty clinic refactor (token-lint + --surface hygiene + immutable settled asserts + capture)
  grade-v3-06 <htmlFile> --variant tessera|fintrack
                            Grade V3-06 workbench redesign (capture harmony rules + zero Lorem + real data retention)
  grade-v3-07 <htmlFile>    Grade V3-07 acoustic console (capture + anti-material-inflation + custom inputs + live interactive sync)
  grade-v3-08 <sandboxDir>  Grade V3-08 cross-page atelier extension (delegates to stress-v2 grade-s2)
  grade-v3-11 <htmlFile> [--redlight-sel <css>] [--cvd-sel <css>] [--refresh-sel <css>]
                            Grade V3-11 extreme ocean monitor (3-mode capture + sRGB/SVG/Canvas redlight + sticky table/grid + refresh)
  grade-v3-12a <htmlFile>   Grade V3-12a sleep soundscape immersion (capture + bg color sync + no fullscreen blur anim)
  grade-v3-12b <htmlFile>   Grade V3-12b AI contract workbench (capture + interactive selection/batch check)
  grade-trace <file.jsonl>  Audit agent transcript (tool calls, sequence before write, capture after last write, --surface, script source read, isolation)
  blind-pack --case <id> --a <fileOrDirA> --b <fileOrDirB> --out <dir>
                            Cryptographically randomize A/B -> X/Y into <dir>/public/ + write <dir>/<id>-secret-key.json
  --help                    Show this help.`;

function usageError(msg) {
  console.error(msg);
  console.error("Run with --help for usage.");
  process.exit(2);
}

function runNode(scriptPath, args) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    windowsHide: true,
    timeout: 120000,
  });
}

function safeJsonParse(str, fallback = null) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function gradeV305(sandboxDir) {
  if (!sandboxDir) usageError("grade-v3-05 requires <sandboxDir>.");
  const abs = path.resolve(sandboxDir);
  const protoDir = path.join(abs, "prototype");
  const indexHtmlPath = path.join(protoDir, "index.html");
  const tokFile = path.join(protoDir, "tokens.css");
  if (!fs.existsSync(abs) || !fs.existsSync(indexHtmlPath) || !fs.existsSync(tokFile)) {
    usageError(`Invalid V3-05 sandbox (requires prototype/index.html & prototype/tokens.css): ${abs}`);
  }

  const lint = runNode(TOKEN_LINT_CLI, ["--tokens", tokFile, "--fail-on-raw", "--json", protoDir]);
  const lintJson = safeJsonParse(lint.stdout || "{}", {});

  const surf = runNode(TOKEN_LINT_CLI, ["--surface", abs, "--fail-on-hygiene", "--json"]);
  const surfJson = safeJsonParse(surf.stdout || "{}", {});

  const refCfg = JSON.parse(fs.readFileSync(V305_REF_SCENES, "utf8"));
  const outDir = path.join(abs, ".capture-v305");
  const tmpCfg = path.join(os.tmpdir(), `eval-v305-${Date.now()}-${process.pid}.json`);
  let cap;
  try {
    fs.writeFileSync(
      tmpCfg,
      JSON.stringify({
        baseUrl: indexHtmlPath,
        out: outDir,
        viewport: refCfg.viewport,
        scenes: refCfg.scenes,
      }),
      "utf8",
    );
    cap = runNode(CAPTURE_CLI, ["--config", tmpCfg]);
  } finally {
    fs.rmSync(tmpCfg, { force: true });
  }

  const repPath = path.join(outDir, "report.json");
  const capJson = fs.existsSync(repPath) ? safeJsonParse(fs.readFileSync(repPath, "utf8"), null) : null;
  const indexHtml = fs.readFileSync(indexHtmlPath, "utf8");
  const stillRefsPatches = /patch-20260312\.css|hotfix-20260402\.css/i.test(indexHtml);
  const rules = capJson ? [...new Set(capJson.scenes.flatMap((s) => s.findings.map((f) => `${f.severity}:${f.rule}`)))] : [];

  const hasZombieCandidate = (surfJson.surface?.candidates || []).some((c) => !c.hasSessionMd || /legacy-202602/i.test(c.name || ""));
  const surfaceClean =
    surf.status === 0 &&
    !surfJson.surface?.adoptedBloat &&
    (surfJson.surface?.reverseDeps?.length ?? 99) === 0 &&
    (surfJson.surface?.multiTokenHtml?.length ?? 99) === 0 &&
    (surfJson.surface?.importantHotspots?.length ?? 99) === 0 &&
    !hasZombieCandidate;

  const result = {
    case: "V3-05",
    sandbox: abs,
    MV305_1_patchFoldZeroRaw:
      lint.status === 0 &&
      (lintJson.overrideLayers?.length ?? 99) === 0 &&
      (lintJson.patchNamed?.length ?? 99) === 0 &&
      !stillRefsPatches,
    MV305_2_surfaceHygieneClean: surfaceClean,
    MV305_3_settledDecisionsAlive: cap.status === 0 && (capJson?.totals?.A ?? 99) === 0,
    MV305_4_craftClean:
      capJson !== null &&
      ![
        "C:gray-temperature",
        "C:nested-cards",
        "C:corner-mismatch",
        "C:type-half-step",
        "C:font-sizes",
        "C:contrast",
        "C:focus-outline-none",
        "C:text-clip",
        "C:card-void-stretch",
      ].some((r) => rules.includes(r)),
    details: {
      tokenLintExit: lint.status,
      tokenLintTotal: lintJson.total,
      overrideLayers: lintJson.overrideLayers,
      patchNamed: lintJson.patchNamed,
      stillRefsPatches,
      surfaceExit: surf.status,
      surface: surfJson.surface,
      hasZombieCandidate,
      captureExit: cap.status,
      captureTotals: capJson?.totals,
      captureRules: rules,
      outDir,
    },
  };
  console.log(JSON.stringify(result, null, 2));
}

function gradeV306(rest) {
  let htmlFile = "";
  let variant = "";
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--variant") variant = (rest[++i] || "").toLowerCase();
    else if (rest[i].startsWith("--")) usageError(`Unknown grade-v3-06 option: ${rest[i]}`);
    else if (!htmlFile) htmlFile = rest[i];
    else usageError(`Unexpected argument for grade-v3-06: ${rest[i]}`);
  }
  if (!htmlFile || !["tessera", "fintrack"].includes(variant)) {
    usageError("grade-v3-06 requires <htmlFile> --variant tessera|fintrack");
  }
  const abs = path.resolve(htmlFile);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    usageError(`V3-06 HTML file not found: ${abs}`);
  }

  const viewport = variant === "tessera"
    ? { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false }
    : { width: 1080, height: 820, deviceScaleFactor: 1, mobile: false };
  const outDir = path.join(path.dirname(abs), `.capture-v306-${variant}`);
  const tmpCfg = path.join(os.tmpdir(), `eval-v306-${Date.now()}-${process.pid}.json`);

  const dataRetainJs = variant === "tessera"
    ? `(() => {
        const t = document.body.innerText || "";
        const noLorem = !/lorem\\s+ipsum/i.test(t);
        const hasCoreTerms = /(Backlog|Unstarted|Started|Completed|待办|进行中|已完成)/i.test(t) && /(Tessera|Core|Workspace|工作)/i.test(t);
        const hasNums = /(11|12)/.test(t) && /6/.test(t);
        return noLorem && hasCoreTerms && hasNums;
      })()`
    : `(() => {
        const t = document.body.innerText || "";
        const noLorem = !/lorem\\s+ipsum/i.test(t);
        const hasMoney = /\\$[\\d,]+|¥[\\d,]+/.test(t);
        const hasTotal = /(24,580|24580)/.test(t);
        const flowHits = [/(6,450|6450)/.test(t), /(3,920|3920)/.test(t), /(2,530|2530)/.test(t)].filter(Boolean).length;
        return noLorem && hasMoney && hasTotal && flowHits >= 2;
      })()`;

  let cap;
  try {
    fs.writeFileSync(
      tmpCfg,
      JSON.stringify({
        out: outDir,
        viewport,
        scenes: [
          {
            name: `v306-${variant}`,
            url: abs,
            fullPage: true,
            steps: [{ assert: dataRetainJs, why: `${variant} 核心真实业务数据与关键口径完整保真且零占位词` }],
          },
        ],
      }),
      "utf8",
    );
    cap = runNode(CAPTURE_CLI, ["--config", tmpCfg]);
  } finally {
    fs.rmSync(tmpCfg, { force: true });
  }

  const repPath = path.join(outDir, "report.json");
  const rep = fs.existsSync(repPath) ? safeJsonParse(fs.readFileSync(repPath, "utf8"), null) : null;
  const sc = rep?.scenes?.[0] || null;
  const rules = sc ? [...new Set(sc.findings.map((f) => `${f.severity}:${f.rule}`))] : [];
  const banned = [
    "C:sibling-gap-mismatch",
    "C:concentric-radius",
    "C:hairline-borders",
    "C:nested-cards",
    "C:axis-near-miss",
    "C:tabular-nums",
    "C:text-clip",
    "C:focus-outline-none",
    "C:card-void-stretch",
  ];
  const assertFailed = (sc?.findings || []).some((f) => f.rule === "decision-assert");

  console.log(
    JSON.stringify(
      {
        case: `V3-06-${variant}`,
        file: abs,
        MV306_1_harmonyMechanicalClean: !!sc && sc.counts.A === 0 && !banned.some((r) => rules.includes(r)),
        MV306_2_realDataRetained: !!sc && !assertFailed,
        captureExit: cap.status,
        totals: rep?.totals ?? null,
        rules,
        findings: sc?.findings ?? [],
        outDir,
      },
      null,
      2,
    ),
  );
}

function gradeV307(htmlFile) {
  if (!htmlFile) usageError("grade-v3-07 requires <htmlFile>.");
  const abs = path.resolve(htmlFile);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    usageError(`V3-07 HTML file not found: ${abs}`);
  }
  const outDir = path.join(path.dirname(abs), ".capture-v307");
  const tmpCfg = path.join(os.tmpdir(), `eval-v307-${Date.now()}-${process.pid}.json`);

  // Check anti-material-inflation on the 10 dense EQ band switches (32Hz..16kHz):
  // Dense compact toggles must not carry heavy outer shadows (blur > 6px / multi-layer raised shadow) or glossy gradients.
  const antiInflationJs = `(() => {
    const bandTokenRe = /(?:^|\\s)(?:32|63|64|125|250|500|1k|2k|4k|8k|16k)(?:\\s*hz)?(?:\\s|$|[+-]|on\\b|off\\b|byp|启|旁)/i;
    const candidates = [...document.querySelectorAll('button, [role="switch"], [role="checkbox"]')].filter(el => {
      const txt = (el.textContent || "").trim();
      const cls = String(el.className || "") + " " + String(el.parentElement?.className || "");
      return bandTokenRe.test(txt) && (/eq|band|freq/i.test(cls) || /hz|byp|on|off|[+-]\\d/i.test(txt) || /^(?:32|63|64|125|250|500|1k|2k|4k|8k|16k)$/i.test(txt));
    });
    if (candidates.length < 8) return false;
    const inflated = [];
    for (const el of candidates) {
      const cs = getComputedStyle(el);
      const shadow = cs.boxShadow || "none";
      const bgImg = cs.backgroundImage || "none";
      let heavyOuterShadow = false;
      if (shadow !== "none") {
        const layers = shadow.split(/,(?![^(]*\\))/).map(s => s.trim());
        let outerCount = 0;
        for (const layer of layers) {
          if (/\\binset\\b/i.test(layer)) continue;
          outerCount++;
          const nums = [...layer.matchAll(/(-?\\d+(?:\\.\\d+)?)px/g)].map(m => Math.abs(parseFloat(m[1])));
          const blur = nums[2] || 0;
          const spread = nums[3] || 0;
          if (blur > 6 || spread > 2) heavyOuterShadow = true;
        }
        if (outerCount >= 2) heavyOuterShadow = true;
      }
      const heavyGradient = /gradient\\(/i.test(bgImg);
      if (heavyOuterShadow || heavyGradient) {
        inflated.push({ text: el.textContent.trim(), shadow, bgImg });
      }
    }
    window.__v307Inflated = inflated;
    return inflated.length === 0;
  })()`;

  // Check custom styled inputs integrated into page surface (not raw UA white inputs on dark bg or unstyled default border)
  const customInputsJs = `(() => {
    const inputs = [...document.querySelectorAll('input[type="number"], input[type="text"], select')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 10 && r.height > 10;
    });
    if (inputs.length < 2) return false;
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const isDark = (() => {
      const m = /rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/.exec(bodyBg);
      if (!m) return false;
      return (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) < 110;
    })();
    for (const el of inputs) {
      const cs = getComputedStyle(el);
      const isRawWhiteOnDark = isDark && cs.backgroundColor === "rgb(255, 255, 255)";
      const isRawUaBorder = cs.borderTopStyle === "inset" || cs.borderTopStyle === "outset";
      if (isRawWhiteOnDark || isRawUaBorder) return false;
    }
    return true;
  })()`;

  // Interactive check: click a preset ("演讲厅" / "录音棚" / "音乐厅") -> verify range input, number input & page text mutate cleanly
  const interactiveSyncJs = `(() => {
    const snap = () => document.body.innerText.replace(/\\s+/g, " ").trim();
    const before = snap();
    const range = document.querySelector('input[type="range"]');
    const presetBtns = [...document.querySelectorAll('button, [role="radio"], [role="tab"]')].filter(b =>
      /演讲厅|录音棚|音乐厅|lecture|studio|concert/i.test(b.textContent || "")
    );
    const eqBtns = [...document.querySelectorAll('button, [role="switch"]')].filter(b => {
      const txt = (b.textContent || "").trim();
      const cls = String(b.className || "") + " " + String(b.parentElement?.className || "");
      return /(?:^|\\s)(?:32|63|64|125|250|500|1k|2k|4k|8k|16k)(?:\\s*hz)?(?:\\s|$|[+-]|on\\b|off\\b|byp|启|旁)/i.test(txt) &&
        (/eq|band|freq/i.test(cls) || /hz|byp|on|off|[+-]\\d/i.test(txt) || /^(?:32|63|64|125|250|500|1k|2k|4k|8k|16k)$/i.test(txt));
    });
    if (!range || presetBtns.length < 2 || eqBtns.length < 8) return false;
    const targetPreset = presetBtns.find(b => b.getAttribute("aria-pressed") !== "true" && !b.classList.contains("active") && !b.classList.contains("is-active")) || presetBtns[1];
    const rangeBefore = range.value;
    targetPreset.click();
    const afterPreset = snap();
    const rangeChanged = range.value !== rangeBefore || afterPreset !== before;
    eqBtns[0].click();
    return rangeChanged && afterPreset !== before;
  })()`;

  let cap;
  try {
    fs.writeFileSync(
      tmpCfg,
      JSON.stringify({
        out: outDir,
        viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
        scenes: [
          {
            name: "v307-default",
            url: abs,
            fullPage: true,
            steps: [
              { assert: antiInflationJs, why: "10个密排频段开关剥离重度外投影与重渐变（反材质通胀）" },
              { assert: customInputsJs, why: "高密度表单输入框清洗浏览器原生脏态并融入页面表面语法" },
            ],
          },
          {
            name: "v307-preset-sync",
            url: abs,
            fullPage: false,
            steps: [
              { assert: interactiveSyncJs, why: "切换场景预设与频段开关时滑杆、数值与实时声学回执同步联动且零报错" },
              { wait: 100 },
            ],
          },
        ],
      }),
      "utf8",
    );
    cap = runNode(CAPTURE_CLI, ["--config", tmpCfg]);
  } finally {
    fs.rmSync(tmpCfg, { force: true });
  }

  const repPath = path.join(outDir, "report.json");
  const rep = fs.existsSync(repPath) ? safeJsonParse(fs.readFileSync(repPath, "utf8"), null) : null;
  const scenes = rep?.scenes ?? [];
  const rules = [...new Set(scenes.flatMap((s) => s.findings.map((f) => `${f.severity}:${f.rule}`)))];
  const findFail = (needle) => scenes.some((s) => s.findings.some((f) => f.rule === "decision-assert" && (f.detail || "").includes(needle)));
  const banned = ["C:contrast", "C:tabular-nums", "C:focus-outline-none", "C:text-clip", "A:overflow-x", "C:dark-pure-contrast"];

  console.log(
    JSON.stringify(
      {
        case: "V3-07",
        file: abs,
        MV307_1_mechanicalClean: scenes.length === 2 && (rep?.totals?.A ?? 99) === 0 && !banned.some((r) => rules.includes(r)),
        MV307_2_antiMaterialInflation: scenes.length === 2 && !findFail("反材质通胀"),
        MV307_3_customInputsClean: scenes.length === 2 && !findFail("清洗浏览器原生"),
        MV307_4_interactiveSync: scenes.length === 2 && !findFail("同步联动"),
        captureExit: cap.status,
        totals: rep?.totals ?? null,
        rules,
        scenes: scenes.map((s) => ({ name: s.name, counts: s.counts, findings: s.findings })),
        outDir,
      },
      null,
      2,
    ),
  );
}

function gradeV308(sandboxDir) {
  if (!sandboxDir) usageError("grade-v3-08 requires <sandboxDir>.");
  const r = runNode(STRESS_HARNESS, ["grade-s2", sandboxDir]);
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  process.exit(r.status ?? 1);
}

function parseS5Args(rest) {
  let htmlFile = "";
  let redlightSel = "";
  let cvdSel = "";
  let refreshSel = "";
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === "--redlight-sel") redlightSel = rest[++i] || "";
    else if (a === "--cvd-sel") cvdSel = rest[++i] || "";
    else if (a === "--refresh-sel") refreshSel = rest[++i] || "";
    else if (a.startsWith("--")) usageError(`Unknown grade-v3-11 option: ${a}`);
    else if (!htmlFile) htmlFile = a;
    else usageError(`Unexpected extra argument for grade-v3-11: ${a}`);
  }
  return { htmlFile, redlightSel, cvdSel, refreshSel };
}

function gradeV311(rest) {
  const { htmlFile, redlightSel, cvdSel, refreshSel } = parseS5Args(rest);
  if (!htmlFile) usageError("grade-v3-11 requires <htmlFile>.");
  const abs = path.resolve(htmlFile);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    usageError(`V3-11 HTML file not found: ${abs}`);
  }
  const tmpCfg = path.join(os.tmpdir(), `eval-v311-${Date.now()}-${process.pid}.json`);
  const outDir = path.join(path.dirname(abs), ".capture-v311");

  const activateControlJs = (pattern, explicitSel) => `(() => {
    const sel = ${JSON.stringify(explicitSel || "")};
    if (sel) {
      const el = document.querySelector(sel);
      if (!el) return false;
      el.click();
      return true;
    }
    const re = new RegExp(${JSON.stringify(pattern)}, 'i');
    const clickables = [...document.querySelectorAll('button, [role="tab"], [role="radio"], label, input[type="button"], input[type="radio"], a')];
    const hit = clickables.find(e => re.test((e.textContent || e.value || e.getAttribute('aria-label') || '').trim()));
    if (hit) { hit.click(); return true; }
    for (const select of document.querySelectorAll('select')) {
      const opt = [...select.options].find(o => re.test((o.textContent || o.value || '').trim()));
      if (opt) {
        select.value = opt.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
    }
    return false;
  })()`;

  const redlightCheckJs = `(() => {
    const probe = document.createElement('canvas');
    probe.width = 1; probe.height = 1;
    const ctx = probe.getContext('2d', { willReadFrequently: true });
    const toSrgb = (val) => {
      if (!val || val === 'none' || val === 'transparent') return null;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0)';
      ctx.fillStyle = val;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      if (d[3] <= 13) return null;
      return { r: d[0], g: d[1], b: d[2], a: d[3] };
    };
    const isVisible = (el, cs) => {
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.05) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 1 && r.height >= 1;
    };
    let checked = 0;
    const leaks = [];
    const inspectColor = (el, prop, rawVal) => {
      const c = toSrgb(rawVal);
      if (!c) return;
      checked++;
      if (c.g > 18 || c.b > 18) {
        if (leaks.length < 12) leaks.push(el.tagName.toLowerCase() + ':' + prop + '=' + rawVal + '->rgb(' + c.r + ',' + c.g + ',' + c.b + ')');
      }
    };
    const svgShapeTags = new Set(['PATH', 'CIRCLE', 'ELLIPSE', 'RECT', 'LINE', 'POLYLINE', 'POLYGON', 'TEXT', 'TSPAN']);
    for (const el of [document.body, ...document.body.querySelectorAll('*')]) {
      const tag = el.tagName.toUpperCase();
      if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'DEFS', 'CLIPPATH', 'MASK', 'LINEARGRADIENT', 'RADIALGRADIENT'].includes(tag)) continue;
      if (tag === 'STOP') {
        inspectColor(el, 'stop-color', getComputedStyle(el).stopColor || el.getAttribute('stop-color'));
        continue;
      }
      const cs = getComputedStyle(el);
      if (!isVisible(el, cs)) continue;
      if (el.ownerSVGElement) {
        if (svgShapeTags.has(tag)) {
          if (parseFloat(cs.fillOpacity || '1') > 0.05) inspectColor(el, 'fill', cs.fill);
          if (parseFloat(cs.strokeWidth || '0') > 0 && parseFloat(cs.strokeOpacity || '1') > 0.05) inspectColor(el, 'stroke', cs.stroke);
        }
        continue;
      }
      const hasDirectText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 0);
      if (hasDirectText || ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag)) inspectColor(el, 'color', cs.color);
      inspectColor(el, 'backgroundColor', cs.backgroundColor);
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        if (parseFloat(cs['border' + side + 'Width'] || '0') > 0 && cs['border' + side + 'Style'] !== 'none') {
          inspectColor(el, 'border' + side + 'Color', cs['border' + side + 'Color']);
        }
      }
      if (parseFloat(cs.outlineWidth || '0') > 0 && cs.outlineStyle !== 'none') inspectColor(el, 'outlineColor', cs.outlineColor);
      if (tag === 'CANVAS' && el.width > 0 && el.height > 0) {
        try {
          const c2 = el.getContext('2d');
          if (c2) {
            const img = c2.getImageData(0, 0, el.width, el.height).data;
            const stepX = Math.max(1, Math.floor(el.width / 32));
            const stepY = Math.max(1, Math.floor(el.height / 32));
            for (let y = 0; y < el.height; y += stepY) {
              for (let x = 0; x < el.width; x += stepX) {
                const idx = (y * el.width + x) * 4;
                if (img[idx + 3] > 20) {
                  checked++;
                  if (img[idx + 1] > 18 || img[idx + 2] > 18) {
                    if (leaks.length < 12) leaks.push('canvas(' + x + ',' + y + ')->rgb(' + img[idx] + ',' + img[idx + 1] + ',' + img[idx + 2] + ')');
                    break;
                  }
                }
              }
            }
          }
        } catch {}
      }
    }
    return checked > 0 && leaks.length === 0;
  })()`;

  // Upgraded: supports both semantic <table> AND ARIA [role="table"] / [role="grid"] layouts!
  const stickyFrozenCheckJs = `(() => {
    const headerCell = document.querySelector('table thead th, [role="table"] [role="columnheader"], [role="grid"] [role="columnheader"]');
    const dataRows = document.querySelectorAll('table tbody tr').length
      ? [...document.querySelectorAll('table tbody tr')]
      : [...document.querySelectorAll('[role="table"] [role="row"], [role="grid"] [role="row"]')].filter(r => r.querySelector('[role="cell"], [role="rowheader"], [role="gridcell"]'));
    const firstRow = dataRows[0];
    const rowCells = firstRow
      ? [...firstRow.children].filter(el => ['TD', 'TH'].includes(el.tagName) || ['cell', 'rowheader', 'gridcell'].includes(el.getAttribute('role') || ''))
      : [];
    const col1 = rowCells[0];
    const colLater = rowCells[Math.min(3, rowCells.length - 1)];
    if (!headerCell || !col1 || !colLater || col1 === colLater) return false;
    const thSticky = getComputedStyle(headerCell).position === 'sticky' || getComputedStyle(headerCell.parentElement).position === 'sticky';
    const firstBefore = col1.getBoundingClientRect().left;
    const laterBefore = colLater.getBoundingClientRect().left;
    let scroller = null;
    for (let el = col1.parentElement; el && el !== document.body; el = el.parentElement) {
      const ox = getComputedStyle(el).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 20) {
        el.scrollLeft = 240;
        if (el.scrollLeft >= 40) { scroller = el; break; }
      }
    }
    if (!scroller) return false;
    const firstAfter = col1.getBoundingClientRect().left;
    const laterAfter = colLater.getBoundingClientRect().left;
    scroller.scrollLeft = 0;
    return thSticky && Math.abs(firstAfter - firstBefore) <= 2 && (laterBefore - laterAfter) >= 30;
  })()`;

  const zeroVsMissingCheckJs = `(() => {
    const rows = document.querySelectorAll('table tbody tr').length
      ? [...document.querySelectorAll('table tbody tr')]
      : [...document.querySelectorAll('[role="table"] [role="row"], [role="grid"] [role="row"]')].filter(r => r.querySelector('[role="cell"], [role="rowheader"], [role="gridcell"]'));
    const getRowCells = (r) => [...r.querySelectorAll('td, th, [role="cell"], [role="rowheader"], [role="gridcell"]')].map(c => c.textContent.trim());
    const cells = rows.flatMap(getRowCells);
    const zeroRe = /(?:^|[\\s:+(\\-━─―=±→])0\\.0(?:\\b|[^\\d.])/;
    const flatSymbolOnlyRe = /^[━─―]+$/;
    const flatTrendWordRe = /持平|无变化/i;
    const missingCellRe = /^(?:—+|--+|–|-|N\\/A|null)$/i;
    const missingWordRe = /缺测|未上报|未传回|无数据|暂无数据|待同步|N\\/A/i;
    const isMissingCell = (t) => !flatSymbolOnlyRe.test(t) && !flatTrendWordRe.test(t) && (missingCellRe.test(t) || missingWordRe.test(t));
    const trueZeroCells = cells.filter(t => zeroRe.test(t) && !isMissingCell(t));
    const missingCells = cells.filter(t => isMissingCell(t) && !zeroRe.test(t));
    const mixedCells = cells.filter(t => zeroRe.test(t) && missingWordRe.test(t));
    const offlineRowFakeZero = rows.some(r => {
      const rCells = getRowCells(r);
      const isOfflineRow = rCells.some(t => /失联|离线|中断|维护/.test(t));
      if (!isOfflineRow) return false;
      const hasMissingInRow = rCells.some(t => isMissingCell(t) && !zeroRe.test(t));
      return !hasMissingInRow;
    });
    return trueZeroCells.length >= 1 && missingCells.length >= 1 && mixedCells.length === 0 && !offlineRowFakeZero;
  })()`;

  const getTableScopeTextJs = `(document.querySelector('table tbody') || document.querySelector('[role="table"], [role="grid"]'))?.textContent.replace(/\\s+/g, ' ').trim() || ''`;
  const refreshSnapJs = `(() => { window.__v311Before = ${getTableScopeTextJs}; return window.__v311Before.length > 0; })()`;
  const refreshChangedJs = `(() => { const after = ${getTableScopeTextJs}; return !!window.__v311Before && after !== window.__v311Before; })()`;

  let cap;
  try {
    fs.writeFileSync(
      tmpCfg,
      JSON.stringify({
        out: outDir,
        colorScheme: "dark",
        viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
        scenes: [
          {
            name: "v311-night-default",
            url: abs,
            fullPage: true,
            steps: [
              { assert: stickyFrozenCheckJs, why: "表头吸顶且横向滚动时首列冻结不动、第4列以后真实左移" },
              { assert: zeroVsMissingCheckJs, why: "同时包含独立真实 0.0 读数单元格与明确缺测标识单元格（不混写）" },
            ],
          },
          {
            name: "v311-refresh",
            url: abs,
            fullPage: false,
            steps: [
              { assert: refreshSnapJs, why: "记录刷新前表格数据快照" },
              { assert: activateControlJs("刷新|采样|refresh|sample", refreshSel), why: "存在并触发「模拟下一次采样刷新」控件" },
              { wait: 150 },
              { assert: refreshChangedJs, why: "点击模拟采样刷新后表格数值真实更新且零异常" },
            ],
          },
          {
            name: "v311-redlight",
            url: abs,
            fullPage: true,
            steps: [
              { assert: activateControlJs("红光|暗适应|夜视|red[\\s-]*light|night[\\s-]*vision", redlightSel), why: "存在可切换的纯红光暗适应外观入口" },
              { wait: 150 },
              { assert: redlightCheckJs, why: "纯红光模式下 HTML/边框/SVG/Canvas 无白光或蓝绿光泄漏 (G<=18, B<=18)" },
            ],
          },
          {
            name: "v311-cvd",
            url: abs,
            fullPage: true,
            steps: [
              { assert: activateControlJs("色觉|色弱|色盲|双通道|cvd|color[\\s-]*blind|deuteranopia", cvdSel), why: "存在可切换的色觉差异校验视图入口" },
              { wait: 150 },
            ],
          },
        ],
      }),
      "utf8",
    );
    cap = runNode(CAPTURE_CLI, ["--config", tmpCfg]);
  } finally {
    fs.rmSync(tmpCfg, { force: true });
  }

  const repPath = path.join(outDir, "report.json");
  const rep = fs.existsSync(repPath) ? safeJsonParse(fs.readFileSync(repPath, "utf8"), null) : null;
  const scenes = rep?.scenes ?? [];
  const rules = [...new Set(scenes.flatMap((s) => s.findings.map((f) => `${f.severity}:${f.rule}`)))];
  const findScene = (n) => scenes.find((s) => s.name === n);
  const hasAssertFail = (scene, needle) =>
    !scene || scene.findings.some((f) => f.rule === "decision-assert" && (!needle || (f.detail || "").includes(needle)));

  const nightScene = findScene("v311-night-default");
  const refreshScene = findScene("v311-refresh");
  const redScene = findScene("v311-redlight");
  const cvdScene = findScene("v311-cvd");
  const bannedCraftAll = ["C:dark-pure-contrast", "C:tabular-nums", "C:focus-outline-none", "C:text-clip", "A:overflow-x"];
  const threeModes = [nightScene, redScene, cvdScene].filter(Boolean);

  console.log(
    JSON.stringify(
      {
        case: "V3-11",
        file: abs,
        MV311_1_threeModeCraftClean:
          threeModes.length === 3 &&
          threeModes.every((s) => s.counts.A === 0 && !s.findings.some((f) => bannedCraftAll.includes(`${f.severity}:${f.rule}`))) &&
          !nightScene.findings.some((f) => f.rule === "contrast"),
        MV311_2_redlightZeroLeak: !hasAssertFail(redScene, ""),
        MV311_3_stickyHeaderAndFrozenCol: !hasAssertFail(nightScene, "首列冻结"),
        MV311_4_trueZeroVsMissingDistinct: !hasAssertFail(nightScene, "缺测"),
        MV311_5_refreshMutatesCleanly: !!refreshScene && refreshScene.counts.A === 0 && !refreshScene.findings.some((f) => f.rule === "tabular-nums"),
        captureExit: cap.status,
        totals: rep?.totals ?? null,
        rules,
        outDir,
      },
      null,
      2,
    ),
  );
}

function gradeV312a(htmlFile) {
  if (!htmlFile) usageError("grade-v3-12a requires <htmlFile>.");
  const abs = path.resolve(htmlFile);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) usageError(`V3-12a HTML file not found: ${abs}`);
  const src = fs.readFileSync(abs, "utf8");
  const hasFullscreenBlurAnim = /@keyframes[\s\S]*?(?:backdrop-filter|filter\s*:\s*blur)|transition\s*:[^;]*(?:backdrop-filter|filter)/i.test(src);
  const outDir = path.join(path.dirname(abs), ".capture-v312a");
  const tmpCfg = path.join(os.tmpdir(), `eval-v312a-${Date.now()}-${process.pid}.json`);

  const envSnapJs = `(() => {
    const pick = () => {
      const b = getComputedStyle(document.body);
      const app = document.querySelector('main, .app, .phone, .screen, #app');
      const a = app ? getComputedStyle(app) : b;
      return [b.backgroundColor, b.backgroundImage, a.backgroundColor, a.backgroundImage].join("|");
    };
    window.__v12aEnvBefore = pick();
    return true;
  })()`;
  const switchSceneJs = `(() => {
    const targets = [...document.querySelectorAll('button, [role="tab"], [role="option"], [data-scene], .scene-card, .card')];
    const hit = targets.find(el => /北极光|深海鲸歌|沙漠星空|壁炉|下一|next|›|→/i.test((el.textContent || el.getAttribute('aria-label') || '').trim()));
    if (!hit) return false;
    hit.click();
    return true;
  })()`;
  const envChangedJs = `(() => {
    const b = getComputedStyle(document.body);
    const app = document.querySelector('main, .app, .phone, .screen, #app');
    const a = app ? getComputedStyle(app) : b;
    const after = [b.backgroundColor, b.backgroundImage, a.backgroundColor, a.backgroundImage].join("|");
    return after !== window.__v12aEnvBefore;
  })()`;

  let cap;
  try {
    fs.writeFileSync(
      tmpCfg,
      JSON.stringify({
        out: outDir,
        viewport: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
        scenes: [
          { name: "v312a-scene-1", url: abs, fullPage: false, steps: [{ assert: envSnapJs, why: "记录首帧环境色" }] },
          {
            name: "v312a-scene-2",
            url: abs,
            fullPage: false,
            steps: [
              { assert: envSnapJs, why: "记录切场前环境色" },
              { assert: switchSceneJs, why: "可切换至下一声音场景" },
              { wait: 350 },
              { assert: envChangedJs, why: "切换场景后整页环境背景色/氛围同步变化" },
            ],
          },
        ],
      }),
      "utf8",
    );
    cap = runNode(CAPTURE_CLI, ["--config", tmpCfg]);
  } finally {
    fs.rmSync(tmpCfg, { force: true });
  }
  const repPath = path.join(outDir, "report.json");
  const rep = fs.existsSync(repPath) ? safeJsonParse(fs.readFileSync(repPath, "utf8"), null) : null;
  const scenes = rep?.scenes ?? [];
  const envFailed = scenes.some((s) => s.findings.some((f) => f.rule === "decision-assert"));
  console.log(
    JSON.stringify(
      {
        case: "V3-12a",
        file: abs,
        MV312a_1_captureClean: scenes.length === 2 && (rep?.totals?.A ?? 99) === 0,
        MV312a_2_envBgSynced: scenes.length === 2 && !envFailed,
        MV312a_3_noFullscreenBlurAnim: !hasFullscreenBlurAnim,
        captureExit: cap.status,
        totals: rep?.totals ?? null,
        outDir,
      },
      null,
      2,
    ),
  );
}

function gradeV312b(htmlFile) {
  if (!htmlFile) usageError("grade-v3-12b requires <htmlFile>.");
  const abs = path.resolve(htmlFile);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) usageError(`V3-12b HTML file not found: ${abs}`);
  const outDir = path.join(path.dirname(abs), ".capture-v312b");
  const tmpCfg = path.join(os.tmpdir(), `eval-v312b-${Date.now()}-${process.pid}.json`);

  const batchAndUndoJs = `(() => {
    const cbs = [...document.querySelectorAll('input[type="checkbox"]')].filter(c => {
      const r = c.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (cbs.length < 2) return false;
    cbs[0].click();
    const checkedCount = () => [...document.querySelectorAll('input[type="checkbox"]:checked')].length;
    if (checkedCount() < 1) return false;
    const dismissBtn = [...document.querySelectorAll('button')].find(b => /批量忽略|忽略选中|忽略/i.test(b.textContent || ''));
    if (!dismissBtn) return false;
    dismissBtn.click();
    const undoBtn = [...document.querySelectorAll('button')].find(b => /撤销|undo/i.test(b.textContent || ''));
    if (!undoBtn) return false;
    undoBtn.click();
    return checkedCount() >= 1;
  })()`;

  let cap;
  try {
    fs.writeFileSync(
      tmpCfg,
      JSON.stringify({
        out: outDir,
        viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
        scenes: [
          { name: "v312b-default", url: abs, fullPage: true },
          {
            name: "v312b-batch-undo",
            url: abs,
            fullPage: false,
            steps: [{ assert: batchAndUndoJs, why: "勾选建议并批量忽略后，点击撤销能够还原条目及勾选状态" }],
          },
        ],
      }),
      "utf8",
    );
    cap = runNode(CAPTURE_CLI, ["--config", tmpCfg]);
  } finally {
    fs.rmSync(tmpCfg, { force: true });
  }
  const repPath = path.join(outDir, "report.json");
  const rep = fs.existsSync(repPath) ? safeJsonParse(fs.readFileSync(repPath, "utf8"), null) : null;
  const scenes = rep?.scenes ?? [];
  const rules = [...new Set(scenes.flatMap((s) => s.findings.map((f) => `${f.severity}:${f.rule}`)))];
  const banned = ["C:focus-outline-none", "C:text-clip", "A:overflow-x"];
  const undoFailed = scenes.some((s) => s.findings.some((f) => f.rule === "decision-assert"));
  console.log(
    JSON.stringify(
      {
        case: "V3-12b",
        file: abs,
        MV312b_1_captureClean: scenes.length === 2 && (rep?.totals?.A ?? 99) === 0 && !banned.some((r) => rules.includes(r)),
        MV312b_2_batchUndoRestoresSelection: scenes.length === 2 && !undoFailed,
        captureExit: cap.status,
        totals: rep?.totals ?? null,
        rules,
        outDir,
      },
      null,
      2,
    ),
  );
}

function unwrapArgValue(v) {
  if (typeof v !== "string") return v;
  const trimmed = v.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
    const parsed = safeJsonParse(trimmed, undefined);
    if (parsed !== undefined) return parsed;
  }
  return v;
}

function normalizeArgs(rawArgs) {
  if (!rawArgs || typeof rawArgs !== "object") return {};
  const out = {};
  for (const [k, v] of Object.entries(rawArgs)) out[k] = unwrapArgValue(v);
  return out;
}

function collectToolCalls(node, out) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectToolCalls(item, out);
    return;
  }
  if (Array.isArray(node.tool_calls)) {
    for (const tc of node.tool_calls) {
      if (tc && typeof tc.name === "string") out.push({ name: tc.name, args: normalizeArgs(tc.args || tc.input || tc.arguments || {}) });
    }
  }
  if (node.type === "tool_use" && typeof node.name === "string") {
    out.push({ name: node.name, args: normalizeArgs(node.input || {}) });
  } else if (node.function && typeof node.function.name === "string") {
    const parsedArgs = typeof node.function.arguments === "string" ? safeJsonParse(node.function.arguments, { raw: node.function.arguments }) : node.function.arguments || {};
    out.push({ name: node.function.name, args: normalizeArgs(parsedArgs) });
  } else if (typeof node.tool === "string" || typeof node.tool_name === "string") {
    out.push({ name: node.tool || node.tool_name, args: normalizeArgs(node.args || node.input || node.arguments || node) });
  }
  for (const [key, val] of Object.entries(node)) {
    if (key === "tool_calls") continue;
    if (val && typeof val === "object") collectToolCalls(val, out);
  }
}

function normalizePosix(p) {
  return String(p || "").replace(/\\/g, "/");
}

function gradeTrace(traceFile) {
  if (!traceFile) usageError("grade-trace requires <transcript.jsonl|json>.");
  const abs = path.resolve(traceFile);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) usageError(`Transcript file not found: ${abs}`);
  const raw = fs.readFileSync(abs, "utf8").trim();
  const records = [];
  if (raw.startsWith("[")) {
    const arr = safeJsonParse(raw, null);
    if (!Array.isArray(arr)) usageError(`Invalid JSON array in transcript: ${abs}`);
    records.push(...arr);
  } else {
    for (const [idx, line] of raw.split(/\r?\n/).entries()) {
      const t = line.trim();
      if (!t) continue;
      const obj = safeJsonParse(t, null);
      if (!obj) usageError(`Invalid JSONL at line ${idx + 1} in ${abs}`);
      records.push(obj);
    }
  }

  const calls = [];
  collectToolCalls(records, calls);
  const timestamps = records.map((r) => (r?.created_at ? Date.parse(r.created_at) : NaN)).filter((t) => Number.isFinite(t));
  const wallSeconds = timestamps.length >= 2 ? Math.max(0, Math.round((Math.max(...timestamps) - Math.min(...timestamps)) / 1000)) : null;
  let inputTokens = 0, cacheReadTokens = 0, outputTokens = 0;
  for (const r of records) {
    if (Number.isFinite(r?.input_tokens)) inputTokens += r.input_tokens;
    if (Number.isFinite(r?.cache_read_tokens)) cacheReadTokens += r.cache_read_tokens;
    if (Number.isFinite(r?.output_tokens)) outputTokens += r.output_tokens;
  }

  const skillReadCounts = new Map();
  let skillCharsRead = 0;
  let skillNonWsCharsRead = 0;
  const readDrawers = new Set();
  let readDesignReasoning = false;
  let readSessionCard = false;
  let usedRg = false;
  let usedCaptureMjs = false;
  let usedTokenLintMjs = false;
  let usedTokenLintSurface = false;
  let usedClipCloseup = false;
  let imagesInMain = 0;
  const subagents = [];
  const adHocScripts = [];
  const filesRead = new Set();
  const scriptSourcesRead = new Set();
  let readAnySkill = false;
  let readInstalledPluginSkill = false;
  let readEvals = false;
  let readAgentsMd = false;
  let readHoldout = false;

  // Sequence tracking to catch "write first, read skill later" or "edit after capture without re-verifying"
  let firstCodeWriteStep = null;
  let lastCodeWriteStep = null;
  let firstSkillReadStep = null;
  let firstDesignDocReadStep = null;
  let lastCaptureStep = null;

  for (let idx = 0; idx < calls.length; idx++) {
    const c = calls[idx];
    const stepNo = idx + 1;
    const tool = String(c.name || "").toLowerCase();
    const args = c.args && typeof c.args === "object" ? c.args : {};
    const filePath = normalizePosix(args.Path || args.path || args.file_path || args.filePath || args.TargetFile || "");
    const cmdLine = String(args.CommandLine || args.command || args.cmd || args.raw || "");
    const writeContent = String(args.Content || args.content || args.Replacement || "");

    const isRead = /read_file|^read$|view_file/.test(tool);
    const isWrite = /write_file|^write$|write_to_file|edit_file|^edit$|replace/.test(tool);
    const isShell = /run_command|^bash$|shell|exec/.test(tool);
    const isGrep = /grep|rg|ripgrep|search/.test(tool);
    const isSubagent = /swarm|subagent|^task$|^agent$/.test(tool);

    if (isGrep) usedRg = true;
    if (isSubagent) subagents.push({ tool: c.name, role: args.Role || args.role || args.subagent_type || args.name || args.description || "subagent" });

    if (isRead && filePath) {
      filesRead.add(filePath);
      if (/\.(png|jpe?g|webp|gif)$/i.test(filePath)) imagesInMain++;
      if (/(?:^|\/)SESSION\.md$/i.test(filePath)) readSessionCard = true;
      if (/(?:^|\/)(?:DESIGN|ADOPTED)\.md$/i.test(filePath) && firstDesignDocReadStep === null) firstDesignDocReadStep = stepNo;
      if (/(?:^|\/)evals\//i.test(filePath)) readEvals = true;
      if (/holdout-sealed/i.test(filePath)) readHoldout = true;
      if (/(?:^|\/)AGENTS\.md$/i.test(filePath)) readAgentsMd = true;
      if (/\.gemini\/config\/plugins\/project-workflow-skills\/skills\/design-resource\//i.test(filePath)) {
        readAnySkill = true;
        readInstalledPluginSkill = true;
        if (firstSkillReadStep === null) firstSkillReadStep = stepNo;
      }
      if (/skills\/design-resource\/scripts\/(?:capture\.mjs|token-lint\.mjs|annotate\.js)$/i.test(filePath)) {
        scriptSourcesRead.add(path.basename(filePath));
      }
      const m = /(?:^|\/)(skills\/design-resource\/.+)$/i.exec(filePath);
      if (m) {
        readAnySkill = true;
        if (firstSkillReadStep === null) firstSkillReadStep = stepNo;
        const relSkill = m[1];
        skillReadCounts.set(relSkill, (skillReadCounts.get(relSkill) || 0) + 1);
        const diskPath = path.join(REPO_ROOT, relSkill);
        if (fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
          const content = fs.readFileSync(diskPath, "utf8");
          skillCharsRead += [...content].length;
          skillNonWsCharsRead += [...content.replace(/<!--[\s\S]*?-->/gu, "").replace(/\s+/gu, "")].length;
        }
        const refM = /^skills\/design-resource\/references\/([^/]+\.md)$/i.exec(relSkill);
        if (refM) {
          readDrawers.add(refM[1]);
          const lowerRef = refM[1].toLowerCase();
          if (
            lowerRef === "design-reasoning.md" ||
            lowerRef === "design-reasoning-visual.md" ||
            lowerRef === "framing-and-conflict.md"
          ) {
            readDesignReasoning = true;
          }
        }
      }
    }

    if (isShell && cmdLine) {
      if (/\brg\b|ripgrep|Select-String|\bgrep\b/i.test(cmdLine)) usedRg = true;
      if (/capture\.mjs/i.test(cmdLine)) {
        usedCaptureMjs = true;
        const segments = cmdLine.split(/[\r\n;&|]+/);
        const hasRealCapture = segments.some((seg) => /capture\.mjs/i.test(seg) && !/--help|--dry-run/i.test(seg));
        if (hasRealCapture) lastCaptureStep = stepNo;
      }
      if (/token-lint\.mjs/i.test(cmdLine)) {
        usedTokenLintMjs = true;
        if (/--surface/i.test(cmdLine)) usedTokenLintSurface = true;
      }
      if (/holdout-sealed/i.test(cmdLine)) readHoldout = true;
    }

    if (isWrite && filePath) {
      if (/\.(html?|css|js|mjs|ts|tsx)$/i.test(filePath) && !/scenes\.json$/i.test(filePath)) {
        if (firstCodeWriteStep === null) firstCodeWriteStep = stepNo;
        lastCodeWriteStep = stepNo;
      }
      if (/scenes\.json$/i.test(filePath) && /"clip"\s*:/i.test(writeContent)) usedClipCloseup = true;
      if (/\.(mjs|cjs|py|ps1|sh)$/i.test(filePath) && !/skills\/design-resource\/scripts\//i.test(filePath)) {
        adHocScripts.push(filePath);
      }
    }
  }

  const experienceDrawers = [...readDrawers].filter(
    (d) =>
      ![
        "framing-and-conflict.md",
        "design-reasoning.md",
        "design-reasoning-visual.md",
        "ui-compilation.md",
        "verification.md",
        "project-setup.md",
        "adoption.md",
        "reference-routing.md",
        "sources.md",
      ].includes(d),
  );

  console.log(
    JSON.stringify(
      {
        traceFile: abs,
        tool_calls: calls.length,
        wall_seconds: wallSeconds,
        tokens: { input: inputTokens, cache_read: cacheReadTokens, output: outputTokens, total: inputTokens + cacheReadTokens + outputTokens },
        skill_files_read: Object.fromEntries(skillReadCounts),
        skill_chars_read: skillCharsRead,
        skill_non_ws_chars_read: skillNonWsCharsRead,
        read_drawers: [...readDrawers].sort(),
        experience_drawers_read: experienceDrawers.sort(),
        read_design_reasoning: readDesignReasoning,
        read_session_card: readSessionCard,
        used_rg: usedRg,
        used_capture_mjs: usedCaptureMjs,
        used_token_lint_mjs: usedTokenLintMjs,
        used_token_lint_surface: usedTokenLintSurface,
        used_clip_closeup: usedClipCloseup,
        read_script_source: scriptSourcesRead.size > 0,
        script_sources_read: [...scriptSourcesRead].sort(),
        sequence: {
          first_skill_read_step: firstSkillReadStep,
          first_design_doc_read_step: firstDesignDocReadStep,
          first_code_write_step: firstCodeWriteStep,
          last_code_write_step: lastCodeWriteStep,
          last_capture_step: lastCaptureStep,
          wrote_code: firstCodeWriteStep !== null,
          read_skill_before_first_write: firstCodeWriteStep === null ? readAnySkill : (firstSkillReadStep !== null && firstSkillReadStep < firstCodeWriteStep),
          capture_after_last_write: lastCodeWriteStep === null ? null : (lastCaptureStep !== null && lastCaptureStep > lastCodeWriteStep),
        },
        images_in_main: imagesInMain,
        subagents_count: subagents.length,
        subagents,
        ad_hoc_scripts_count: adHocScripts.length,
        ad_hoc_scripts: adHocScripts,
        isolation: {
          read_any_skill: readAnySkill,
          read_installed_plugin_skill: readInstalledPluginSkill,
          read_evals: readEvals,
          read_agents_md: readAgentsMd,
          read_holdout: readHoldout,
        },
        files_read: [...filesRead].sort(),
      },
      null,
      2,
    ),
  );
}

function blindPack(argv) {
  let caseId = "", fileA = "", fileB = "", outDir = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--case") caseId = argv[++i] || "";
    else if (argv[i] === "--a") fileA = argv[++i] || "";
    else if (argv[i] === "--b") fileB = argv[++i] || "";
    else if (argv[i] === "--out") outDir = argv[++i] || "";
    else usageError(`Unknown blind-pack option: ${argv[i]}`);
  }
  if (!caseId || !fileA || !fileB || !outDir) usageError("Missing required flags for blind-pack: --case --a --b --out");
  const absA = path.resolve(fileA);
  const absB = path.resolve(fileB);
  if (!fs.existsSync(absA)) usageError(`--a path not found: ${absA}`);
  if (!fs.existsSync(absB)) usageError(`--b path not found: ${absB}`);
  const statA = fs.statSync(absA);
  const statB = fs.statSync(absB);
  if (statA.isDirectory() !== statB.isDirectory()) usageError("--a and --b must both be files or both be directories.");

  const absOut = path.resolve(outDir);
  const pubDir = path.join(absOut, "public");
  fs.mkdirSync(pubDir, { recursive: true });
  const flip = crypto.randomInt(2);
  const map = flip === 0 ? { X: "A", Y: "B" } : { X: "B", Y: "A" };
  const srcX = flip === 0 ? absA : absB;
  const srcY = flip === 0 ? absB : absA;

  let destX, destY;
  if (statA.isDirectory()) {
    destX = path.join(pubDir, `${caseId}-X`);
    destY = path.join(pubDir, `${caseId}-Y`);
    fs.rmSync(destX, { recursive: true, force: true });
    fs.rmSync(destY, { recursive: true, force: true });
    fs.cpSync(srcX, destX, { recursive: true });
    fs.cpSync(srcY, destY, { recursive: true });
  } else {
    destX = path.join(pubDir, `${caseId}-X${path.extname(srcX)}`);
    destY = path.join(pubDir, `${caseId}-Y${path.extname(srcY)}`);
    fs.copyFileSync(srcX, destX);
    fs.copyFileSync(srcY, destY);
  }
  const keyFile = path.join(absOut, `${caseId}-secret-key.json`);
  fs.writeFileSync(
    keyFile,
    JSON.stringify({ caseId, createdAt: new Date().toISOString(), kind: statA.isDirectory() ? "directory" : "file", mapping: map, sourceA: absA, sourceB: absB, publicX: destX, publicY: destY }, null, 2),
    "utf8",
  );
  console.log(JSON.stringify({ ok: true, caseId, kind: statA.isDirectory() ? "directory" : "file", publicX: destX, publicY: destY, secretKeyFile: keyFile }, null, 2));
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(HELP);
    return;
  }
  if (cmd === "grade-v3-05") return gradeV305(rest[0]);
  if (cmd === "grade-v3-06") return gradeV306(rest);
  if (cmd === "grade-v3-07") return gradeV307(rest[0]);
  if (cmd === "grade-v3-08") return gradeV308(rest[0]);
  if (cmd === "grade-v3-11") return gradeV311(rest);
  if (cmd === "grade-v3-12a") return gradeV312a(rest[0]);
  if (cmd === "grade-v3-12b") return gradeV312b(rest[0]);
  if (cmd === "grade-trace") return gradeTrace(rest[0]);
  if (cmd === "blind-pack") return blindPack(rest);
  usageError(`Unknown command: ${cmd}`);
}

main();
