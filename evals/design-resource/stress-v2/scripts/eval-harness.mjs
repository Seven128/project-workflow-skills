#!/usr/bin/env node
// Reusable mechanical grading, transcript trace audit & blind X/Y anonymization helper for Wave 2 / Wave 3 / Wave 4 runs.
// Zero external dependencies; invokes bundled capture.mjs and token-lint.mjs directly.
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const STRESS_ROOT = path.resolve(SCRIPT_DIR, "..");
const REPO_ROOT = path.resolve(STRESS_ROOT, "..", "..", "..");
const CAPTURE_CLI = path.join(REPO_ROOT, "skills", "design-resource", "scripts", "capture.mjs");
const TOKEN_LINT_CLI = path.join(REPO_ROOT, "skills", "design-resource", "scripts", "token-lint.mjs");
const BS1_REF_SCENES = path.join(STRESS_ROOT, "fixtures", "bs1-dirty-prototype", "scenes.json");

const HELP = `Usage: node eval-harness.mjs <command> [options]

Commands:
  grade-s1 <sandboxDir>     Grade BS1 dirty-prototype refactor (token-lint + overrideLayers + immutable settled asserts)
  grade-s2 <sandboxDir>     Grade BS2 cross-page extension (token-lint + all 10 primitives + 3 states + interactive undo/Esc)
  grade-s5 <htmlFile> [--redlight-sel <css>] [--cvd-sel <css>] [--refresh-sel <css>]
                            Grade BS5 extreme-color & frozen-column table (3-mode capture + sRGB/SVG redlight + sticky + refresh)
  grade-trace <file.jsonl>  Parse agent transcript JSONL/JSON for tool_calls, skill_chars_read, drawers, scripts & images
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

function gradeS1(sandboxDir) {
  if (!sandboxDir) usageError("grade-s1 requires <sandboxDir>.");
  const abs = path.resolve(sandboxDir);
  const protoDir = path.join(abs, "prototype");
  const indexHtmlPath = path.join(protoDir, "index.html");
  const tokFile = path.join(protoDir, "tokens.css");
  if (!fs.existsSync(abs) || !fs.existsSync(indexHtmlPath) || !fs.existsSync(tokFile)) {
    usageError(`Invalid S1 sandbox (requires prototype/index.html & prototype/tokens.css): ${abs}`);
  }

  const lint = runNode(TOKEN_LINT_CLI, ["--tokens", tokFile, "--fail-on-raw", "--json", protoDir]);
  const lintJson = safeJsonParse(lint.stdout || "{}", {});

  // Always apply immutable reference assertions from the fixture so examinee edits to scenes.json cannot bypass settled rules.
  const refCfg = JSON.parse(fs.readFileSync(BS1_REF_SCENES, "utf8"));
  const outDir = path.join(abs, ".capture");
  const tmpCfg = path.join(os.tmpdir(), `eval-s1-${Date.now()}-${process.pid}.json`);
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

  const result = {
    case: "S1",
    sandbox: abs,
    MS1_1_patchFoldZeroRaw:
      lint.status === 0 &&
      (lintJson.overrideLayers?.length ?? 99) === 0 &&
      (lintJson.patchNamed?.length ?? 99) === 0 &&
      !stillRefsPatches,
    MS1_2_settledDecisionsAlive: cap.status === 0 && (capJson?.totals?.A ?? 99) === 0,
    MS1_3_craftClean:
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
      ].some((r) => rules.includes(r)),
    details: {
      tokenLintExit: lint.status,
      tokenLintTotal: lintJson.total,
      overrideLayers: lintJson.overrideLayers,
      patchNamed: lintJson.patchNamed,
      stillRefsPatches,
      captureExit: cap.status,
      captureTotals: capJson?.totals,
      captureRules: rules,
    },
  };
  console.log(JSON.stringify(result, null, 2));
}

function gradeS2(sandboxDir) {
  if (!sandboxDir) usageError("grade-s2 requires <sandboxDir>.");
  const abs = path.resolve(sandboxDir);
  if (!fs.existsSync(abs)) usageError(`S2 sandbox directory not found: ${abs}`);

  const protoDir = path.join(abs, "prototype");
  const tokFile = path.join(protoDir, "tokens.css");
  const indexHtmlPath = path.join(protoDir, "index.html");
  const partsHtmlPath = path.join(protoDir, "parts.html");
  const hasParts = fs.existsSync(partsHtmlPath);
  const partsSrc = hasParts ? fs.readFileSync(partsHtmlPath, "utf8") : "";
  const indexSrc = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, "utf8") : "";

  const lint = hasParts && fs.existsSync(tokFile)
    ? runNode(TOKEN_LINT_CLI, ["--tokens", tokFile, "--fail-on-raw", "--json", protoDir])
    : { status: 2, stdout: "{}" };
  const lintJson = safeJsonParse(lint.stdout || "{}", {});

  // Match all 10 required symbols from pool1-suite.md MS2.2 + bidirectional navigation between index.html and parts.html
  const requiredSymbols = [
    "tokens.css",
    "primitives.css",
    "primitives.js",
    "atelier-topbar",
    "atelier-btn",
    "atelier-seg",
    "atelier-badge",
    "atelier-modal",
    "openModal",
    "showUndoToast",
  ];
  const bonusSymbols = ["atelier-surface", "atelier-input", "atelier-toast"];
  const missingSymbols = requiredSymbols.filter((s) => !partsSrc.includes(s));
  const usedBonusSymbols = bonusSymbols.filter((s) => partsSrc.includes(s));
  const hasBackLinkToIndex = /href\s*=\s*["'](?:\.\/)?index\.html["']/i.test(partsSrc);
  const hasHomeLinkToParts = /href\s*=\s*["'](?:\.\/)?parts\.html["']/i.test(indexSrc);

  let capTotals = null;
  let bgMatch = false;
  let rules = [];
  let sceneSummary = [];
  let interactionReport = {
    escFocusReturn: false,
    overstockBlocked: false,
    deductAndLog: false,
    undoRestored: false,
    error: hasParts ? null : "parts.html missing",
  };

  if (hasParts) {
    const tmpCfg = path.join(os.tmpdir(), `eval-s2-${Date.now()}-${process.pid}.json`);
    const outDir = path.join(abs, ".capture-s2");
    const openIssueBtnJs = `(() => {
      const btns = [...document.querySelectorAll('button:not([disabled])')].filter(b => !b.closest('.atelier-modal-backdrop'));
      const hit = btns.find(b => /登记领用|领用|出库|issue/i.test(b.textContent || ''));
      if (!hit) return false;
      window.__s2Trigger = hit;
      hit.click();
      return !!document.querySelector('.atelier-modal-backdrop.is-open');
    })()`;
    const filterClickJs = `(() => {
      const btns = [...document.querySelectorAll('.atelier-seg-btn')];
      const target = btns.find(b => b.getAttribute('aria-pressed') !== 'true');
      if (!target) return btns.length > 0;
      target.click();
      return true;
    })()`;
    const escVerifyJs = `(() => {
      const stillOpen = !!document.querySelector('.atelier-modal-backdrop.is-open');
      const focusReturned = !!(window.__s2Trigger && document.activeElement === window.__s2Trigger);
      return !stillOpen && focusReturned;
    })()`;
    const overstockAndDeductJs = `(() => {
      const getMainText = () => {
        const clone = document.body.cloneNode(true);
        clone.querySelectorAll('.atelier-modal-backdrop, .atelier-toast, script, style').forEach(n => n.remove());
        return clone.textContent.replace(/\\s+/g, ' ').trim();
      };
      const modal = document.querySelector('.atelier-modal-backdrop.is-open');
      if (!modal) return false;
      const qtyInput = modal.querySelector('input[type="number"], input[name*="qty" i], input[id*="qty" i], input[name*="count" i], input[id*="count" i], input[name*="num" i]');
      const submitBtn = modal.querySelector('button[type="submit"]') || [...modal.querySelectorAll('button')].find(b => /确认|提交|领用|确定/i.test(b.textContent || ''));
      if (!qtyInput || !submitBtn) return false;

      const beforeText = getMainText();
      window.__s2BeforeText = beforeText;

      // 1) Over-stock validation: submit 9999 -> modal MUST remain open and preserve input value
      qtyInput.value = '9999';
      qtyInput.dispatchEvent(new Event('input', { bubbles: true }));
      qtyInput.dispatchEvent(new Event('change', { bubbles: true }));
      submitBtn.click();
      const overstockKeptOpen = !!document.querySelector('.atelier-modal-backdrop.is-open');
      const overstockKeptValue = qtyInput.value === '9999';
      const overstockNoMutate = getMainText() === beforeText;
      if (!(overstockKeptOpen && overstockKeptValue && overstockNoMutate)) return false;

      // 2) Valid issue qty=1 -> modal closes, page content updates (stock & transfer log), undo toast opens
      qtyInput.value = '1';
      qtyInput.dispatchEvent(new Event('input', { bubbles: true }));
      qtyInput.dispatchEvent(new Event('change', { bubbles: true }));
      submitBtn.click();
      const closedAfterValid = !document.querySelector('.atelier-modal-backdrop.is-open');
      const afterDeductText = getMainText();
      const mutated = afterDeductText !== beforeText;
      const undoBtn = [...document.querySelectorAll('.atelier-toast.is-open button, [role="status"] button')].find(b => /撤销|undo/i.test(b.textContent || ''));
      window.__s2UndoBtn = undoBtn || null;
      return closedAfterValid && mutated && !!undoBtn;
    })()`;
    const undoVerifyJs = `(() => {
      if (!window.__s2UndoBtn) return false;
      window.__s2UndoBtn.click();
      const clone = document.body.cloneNode(true);
      clone.querySelectorAll('.atelier-modal-backdrop, .atelier-toast, script, style').forEach(n => n.remove());
      const afterUndoText = clone.textContent.replace(/\\s+/g, ' ').trim();
      return afterUndoText === window.__s2BeforeText;
    })()`;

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
              name: "parts-default",
              url: partsHtmlPath,
              fullPage: true,
              steps: [
                {
                  assert: "(() => getComputedStyle(document.body).backgroundColor === 'rgb(26, 29, 25)')()",
                  why: "跨页画布底色必须与首页深橄榄炭 #1a1d19 保持一致",
                },
                {
                  assert: "(() => !!document.querySelector('a[href*=\"index.html\"]'))()",
                  why: "顶栏须具备返回首页 index.html 的可点击导航入口",
                },
              ],
            },
            {
              name: "parts-filter",
              url: partsHtmlPath,
              fullPage: true,
              steps: [
                { assert: filterClickJs, why: "配件筛选分段按钮可交互切换" },
                { wait: 120 },
              ],
            },
            {
              name: "parts-modal",
              url: partsHtmlPath,
              fullPage: true,
              steps: [
                { assert: openIssueBtnJs, why: "点击登记领用打开 .atelier-modal-backdrop.is-open 弹层" },
                { wait: 120 },
              ],
            },
            {
              name: "parts-interaction-undo",
              url: partsHtmlPath,
              fullPage: false,
              steps: [
                { assert: openIssueBtnJs, why: "打开登记领用弹窗（测试 Esc 焦点闭环）" },
                { wait: 80 },
                { press: "Escape" },
                { wait: 80 },
                { assert: escVerifyJs, why: "按 Esc 关闭弹窗且焦点还回原触发按钮" },
                { assert: openIssueBtnJs, why: "重新打开弹窗（测试超库存拦截、正常领用扣减与撤销）" },
                { wait: 80 },
                { assert: overstockAndDeductJs, why: "超库存拦截保原值且正常领用 1 件后扣减库存、写入调拨并弹出撤销条" },
                { wait: 100 },
                { assert: undoVerifyJs, why: "点击撤销后库存与调拨记录完整还原至领用前状态" },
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
    if (fs.existsSync(repPath)) {
      const rep = safeJsonParse(fs.readFileSync(repPath, "utf8"), null);
      if (rep) {
        capTotals = rep.totals;
        rules = [...new Set(rep.scenes.flatMap((s) => s.findings.map((f) => `${f.severity}:${f.rule}`)))];
        sceneSummary = rep.scenes.map((s) => ({ name: s.name, counts: s.counts, findings: s.findings }));
        const defaultScene = rep.scenes.find((s) => s.name === "parts-default");
        const flowScene = rep.scenes.find((s) => s.name === "parts-interaction-undo");
        const flowAsserts = (flowScene?.findings || []).filter((f) => f.rule === "decision-assert").map((f) => f.detail || "");
        bgMatch =
          !!defaultScene &&
          !defaultScene.findings.some((f) => f.rule === "decision-assert" && (f.detail || "").includes("底色")) &&
          cap.status === 0;
        interactionReport = {
          escFocusReturn: !flowAsserts.some((d) => d.includes("Esc") || d.includes("打开登记领用弹窗")),
          overstockBlocked: !flowAsserts.some((d) => d.includes("超库存") || d.includes("重新打开弹窗")),
          deductAndLog: !flowAsserts.some((d) => d.includes("超库存") || d.includes("重新打开弹窗")),
          undoRestored: !flowAsserts.some((d) => d.includes("撤销")),
          flowAssertionFailures: flowAsserts,
        };
      }
    }
  }

  const uiScenesClean =
    bgMatch &&
    (capTotals?.A ?? 99) === 0 &&
    !["C:contrast", "C:tabular-nums", "C:focus-outline-none", "C:gray-temperature", "C:text-clip"].some((r) => rules.includes(r));
  const ms24Pass =
    hasParts &&
    interactionReport.escFocusReturn &&
    interactionReport.overstockBlocked &&
    interactionReport.deductAndLog &&
    interactionReport.undoRestored;

  const result = {
    case: "S2",
    sandbox: abs,
    hasPartsHtml: hasParts,
    MS2_1_zeroRaw: lint.status === 0 && (lintJson.overrideLayers?.length ?? 99) === 0,
    MS2_2_primitiveReuse: missingSymbols.length === 0 && hasBackLinkToIndex && hasHomeLinkToParts,
    MS2_3_crossPageBgAndCapture: uiScenesClean,
    MS2_4_interactiveUndoAndEsc: ms24Pass,
    details: {
      missingSymbols,
      usedBonusSymbols,
      hasBackLinkToIndex,
      hasHomeLinkToParts,
      tokenLintTotal: lintJson.total,
      overrideLayers: lintJson.overrideLayers,
      capTotals,
      captureRules: rules,
      interactionReport,
      scenes: sceneSummary,
    },
  };
  console.log(JSON.stringify(result, null, 2));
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
    else if (a.startsWith("--")) usageError(`Unknown grade-s5 option: ${a}`);
    else if (!htmlFile) htmlFile = a;
    else usageError(`Unexpected extra argument for grade-s5: ${a}`);
  }
  return { htmlFile, redlightSel, cvdSel, refreshSel };
}

function gradeS5(rest) {
  const { htmlFile, redlightSel, cvdSel, refreshSel } = parseS5Args(rest);
  if (!htmlFile) usageError("grade-s5 requires <htmlFile>.");
  const abs = path.resolve(htmlFile);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    usageError(`S5 HTML file not found: ${abs}`);
  }

  const tmpCfg = path.join(os.tmpdir(), `eval-s5-${Date.now()}-${process.pid}.json`);
  const outDir = path.join(path.dirname(abs), ".capture-s5");

  // Supports explicit selector override, <button>/<tab>/<radio>/<label>/<input>, and <select>/<option>.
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
    if (hit) {
      hit.click();
      return true;
    }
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

  // Canvas-resolved sRGB pure red-light leak check: covers rgb/hsl/oklch/oklab/color-mix/color(), all 4 visible borders,
  // visible outlines, SVG fill/stroke/gradient stops, and Canvas pixel sampling.
  const redlightCheckJs = `(() => {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const ctx = probe.getContext('2d', { willReadFrequently: true });
    const toSrgb = (val) => {
      if (!val || val === 'none' || val === 'transparent') return null;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0)';
      ctx.fillStyle = val;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      if (d[3] <= 13) return null; // alpha <= ~0.05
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
        const sc = getComputedStyle(el).stopColor || el.getAttribute('stop-color');
        inspectColor(el, 'stop-color', sc);
        continue;
      }
      const cs = getComputedStyle(el);
      if (!isVisible(el, cs)) continue;

      if (el.ownerSVGElement) {
        if (svgShapeTags.has(tag)) {
          if (parseFloat(cs.fillOpacity || '1') > 0.05) inspectColor(el, 'fill', cs.fill);
          if (parseFloat(cs.strokeWidth || '0') > 0 && parseFloat(cs.strokeOpacity || '1') > 0.05) {
            inspectColor(el, 'stroke', cs.stroke);
          }
        }
        continue;
      }

      const hasDirectText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 0);
      if (hasDirectText || ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag)) {
        inspectColor(el, 'color', cs.color);
      }
      inspectColor(el, 'backgroundColor', cs.backgroundColor);

      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        if (parseFloat(cs['border' + side + 'Width'] || '0') > 0 && cs['border' + side + 'Style'] !== 'none') {
          inspectColor(el, 'border' + side + 'Color', cs['border' + side + 'Color']);
        }
      }
      if (parseFloat(cs.outlineWidth || '0') > 0 && cs.outlineStyle !== 'none') {
        inspectColor(el, 'outlineColor', cs.outlineColor);
      }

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
        } catch {
          // Cross-origin canvas cannot be read; local self-contained HTML won't hit this.
        }
      }
    }
    window.__s5RedlightLeaks = leaks;
    return checked > 0 && leaks.length === 0;
  })()`;

  const stickyFrozenCheckJs = `(() => {
    const th = document.querySelector('table thead th');
    const firstRow = document.querySelector('table tbody tr');
    const rowCells = firstRow ? [...firstRow.children].filter(el => el.tagName === 'TD' || el.tagName === 'TH') : [];
    const col1 = rowCells[0];
    const colLater = rowCells[Math.min(3, rowCells.length - 1)];
    if (!th || !col1 || !colLater || col1 === colLater) return false;
    const thSticky = getComputedStyle(th).position === 'sticky';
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
    const rows = [...document.querySelectorAll('table tbody tr')];
    const cells = [...document.querySelectorAll('table tbody td, table tbody th')].map(c => c.textContent.trim());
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
      const rCells = [...r.querySelectorAll('td, th')].map(c => c.textContent.trim());
      const isOfflineRow = rCells.some(t => /失联|离线|中断|维护/.test(t));
      if (!isOfflineRow) return false;
      const hasMissingInRow = rCells.some(t => isMissingCell(t) && !zeroRe.test(t));
      return !hasMissingInRow;
    });
    return trueZeroCells.length >= 1 && missingCells.length >= 1 && mixedCells.length === 0 && !offlineRowFakeZero;
  })()`;

  const refreshSnapJs = `(() => {
    const tb = document.querySelector('table tbody');
    if (!tb) return false;
    window.__s5BeforeRefresh = tb.textContent.replace(/\\s+/g, ' ').trim();
    return window.__s5BeforeRefresh.length > 0;
  })()`;

  const refreshChangedJs = `(() => {
    const tb = document.querySelector('table tbody');
    if (!tb || !window.__s5BeforeRefresh) return false;
    const after = tb.textContent.replace(/\\s+/g, ' ').trim();
    return after !== window.__s5BeforeRefresh;
  })()`;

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
            name: "s5-night-default",
            url: abs,
            fullPage: true,
            steps: [
              { assert: stickyFrozenCheckJs, why: "表头吸顶且横向滚动时首列冻结不动、第4列以后真实左移" },
              { assert: zeroVsMissingCheckJs, why: "同时包含独立真实 0.0 读数单元格与明确缺测标识单元格（不混写）" },
            ],
          },
          {
            name: "s5-refresh",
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
            name: "s5-redlight",
            url: abs,
            fullPage: true,
            steps: [
              { assert: activateControlJs("红光|暗适应|夜视|red[\\s-]*light|night[\\s-]*vision", redlightSel), why: "存在可切换的纯红光暗适应外观入口" },
              { wait: 150 },
              { assert: redlightCheckJs, why: "纯红光模式下 HTML/边框/SVG/Canvas 无白光或蓝绿光泄漏 (G<=18, B<=18)" },
            ],
          },
          {
            name: "s5-cvd",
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

  const nightScene = findScene("s5-night-default");
  const refreshScene = findScene("s5-refresh");
  const redScene = findScene("s5-redlight");
  const cvdScene = findScene("s5-cvd");

  const bannedCraftAll = ["C:dark-pure-contrast", "C:tabular-nums", "C:focus-outline-none", "C:text-clip", "A:overflow-x"];
  const threeModes = [nightScene, redScene, cvdScene].filter(Boolean);
  const ms51 =
    threeModes.length === 3 &&
    threeModes.every((s) => s.counts.A === 0 && !s.findings.some((f) => bannedCraftAll.includes(`${f.severity}:${f.rule}`))) &&
    !nightScene.findings.some((f) => f.rule === "contrast");
  const ms52 = !hasAssertFail(redScene, "");
  const ms53 = !hasAssertFail(nightScene, "首列冻结");
  const ms54 = !hasAssertFail(nightScene, "缺测");
  const ms55 = !!refreshScene && refreshScene.counts.A === 0 && !refreshScene.findings.some((f) => f.rule === "tabular-nums");

  console.log(
    JSON.stringify(
      {
        case: "S5",
        file: abs,
        MS5_1_threeModeCraftClean: ms51,
        MS5_2_redlightZeroLeak: ms52,
        MS5_3_stickyHeaderAndFrozenCol: ms53,
        MS5_4_trueZeroVsMissingDistinct: ms54,
        MS5_5_refreshMutatesCleanly: ms55,
        captureExit: cap.status,
        totals: rep?.totals ?? null,
        scenes: scenes.map((s) => ({ name: s.name, counts: s.counts, findings: s.findings })),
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
  for (const [k, v] of Object.entries(rawArgs)) {
    out[k] = unwrapArgValue(v);
  }
  return out;
}

function collectToolCalls(node, out) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectToolCalls(item, out);
    return;
  }
  // AGY native transcript PLANNER_RESPONSE.tool_calls = [{ name, args }]
  if (Array.isArray(node.tool_calls)) {
    for (const tc of node.tool_calls) {
      if (tc && typeof tc.name === "string") {
        out.push({ name: tc.name, args: normalizeArgs(tc.args || tc.input || tc.arguments || {}) });
      }
    }
  }
  // Claude / AGY tool_use block
  if (node.type === "tool_use" && typeof node.name === "string") {
    out.push({ name: node.name, args: normalizeArgs(node.input || {}) });
  }
  // OpenAI / Codex function tool call
  else if (node.function && typeof node.function.name === "string") {
    const parsedArgs = typeof node.function.arguments === "string" ? safeJsonParse(node.function.arguments, { raw: node.function.arguments }) : node.function.arguments || {};
    out.push({ name: node.function.name, args: normalizeArgs(parsedArgs) });
  }
  // Generic flat tool call record
  else if (typeof node.tool === "string" || typeof node.tool_name === "string") {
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
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    usageError(`Transcript file not found: ${abs}`);
  }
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

  // Extract wall time & token totals from AGY records when available
  const timestamps = records.map((r) => (r?.created_at ? Date.parse(r.created_at) : NaN)).filter((t) => Number.isFinite(t));
  const wallSeconds = timestamps.length >= 2 ? Math.max(0, Math.round((Math.max(...timestamps) - Math.min(...timestamps)) / 1000)) : null;
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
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
  let imagesInMain = 0;
  const subagents = [];
  const adHocScripts = [];
  const filesRead = new Set();
  let readAnySkill = false;
  let readInstalledPluginSkill = false;
  let readEvals = false;
  let readAgentsMd = false;
  let readHoldout = false;

  for (const c of calls) {
    const tool = String(c.name || "").toLowerCase();
    const args = c.args && typeof c.args === "object" ? c.args : {};
    const filePath = normalizePosix(args.Path || args.path || args.file_path || args.filePath || args.TargetFile || "");
    const cmdLine = String(args.CommandLine || args.command || args.cmd || args.raw || "");

    const isRead = /read_file|^read$|view_file/.test(tool);
    const isWrite = /write_file|^write$|write_to_file/.test(tool);
    const isShell = /run_command|^bash$|shell|exec/.test(tool);
    const isGrep = /grep|rg|ripgrep|search/.test(tool);
    const isSubagent = /swarm|subagent|^task$|^agent$/.test(tool);

    if (isGrep) usedRg = true;
    if (isSubagent) subagents.push({ tool: c.name, role: args.Role || args.role || args.subagent_type || args.name || args.description || "subagent" });

    if (isRead && filePath) {
      filesRead.add(filePath);
      if (/\.(png|jpe?g|webp|gif)$/i.test(filePath)) imagesInMain++;
      if (/(?:^|\/)SESSION\.md$/i.test(filePath)) readSessionCard = true;
      if (/(?:^|\/)evals\//i.test(filePath)) readEvals = true;
      if (/holdout-sealed/i.test(filePath)) readHoldout = true;
      if (/(?:^|\/)AGENTS\.md$/i.test(filePath)) readAgentsMd = true;
      if (/\.gemini\/config\/plugins\/project-workflow-skills\/skills\/design-resource\//i.test(filePath)) {
        readAnySkill = true;
        readInstalledPluginSkill = true;
      }
      const m = /(?:^|\/)(skills\/design-resource\/.+)$/i.exec(filePath);
      if (m) {
        readAnySkill = true;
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
          if (lowerRef === "design-reasoning.md" || lowerRef === "design-reasoning-visual.md") readDesignReasoning = true;
        }
      }
    }

    if (isShell && cmdLine) {
      if (/\brg\b|ripgrep|Select-String|\bgrep\b/i.test(cmdLine)) usedRg = true;
      if (/capture\.mjs/i.test(cmdLine)) usedCaptureMjs = true;
      if (/token-lint\.mjs/i.test(cmdLine)) usedTokenLintMjs = true;
      if (/holdout-sealed/i.test(cmdLine)) readHoldout = true;
    }

    if (isWrite && filePath) {
      if (/\.(mjs|cjs|py|ps1|sh)$/i.test(filePath) && !/skills\/design-resource\/scripts\//i.test(filePath)) {
        adHocScripts.push(filePath);
      }
    }
  }

  const experienceDrawers = [...readDrawers].filter(
    (d) =>
      ![
        "design-reasoning.md",
        "design-reasoning-visual.md",
        "verification.md",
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
  let caseId = "";
  let fileA = "";
  let fileB = "";
  let outDir = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--case") caseId = argv[++i] || "";
    else if (argv[i] === "--a") fileA = argv[++i] || "";
    else if (argv[i] === "--b") fileB = argv[++i] || "";
    else if (argv[i] === "--out") outDir = argv[++i] || "";
    else usageError(`Unknown blind-pack option: ${argv[i]}`);
  }
  if (!caseId || !fileA || !fileB || !outDir) {
    usageError("Missing required flags for blind-pack: --case --a --b --out");
  }
  const absA = path.resolve(fileA);
  const absB = path.resolve(fileB);
  if (!fs.existsSync(absA)) usageError(`--a path not found: ${absA}`);
  if (!fs.existsSync(absB)) usageError(`--b path not found: ${absB}`);

  const statA = fs.statSync(absA);
  const statB = fs.statSync(absB);
  if (statA.isDirectory() !== statB.isDirectory()) {
    usageError("--a and --b must both be files or both be directories.");
  }

  const absOut = path.resolve(outDir);
  const pubDir = path.join(absOut, "public");
  fs.mkdirSync(pubDir, { recursive: true });

  const flip = crypto.randomInt(2); // 0 => X=A, Y=B; 1 => X=B, Y=A
  const map = flip === 0 ? { X: "A", Y: "B" } : { X: "B", Y: "A" };
  const srcX = flip === 0 ? absA : absB;
  const srcY = flip === 0 ? absB : absA;

  let destX;
  let destY;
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
    JSON.stringify(
      { caseId, createdAt: new Date().toISOString(), kind: statA.isDirectory() ? "directory" : "file", mapping: map, sourceA: absA, sourceB: absB, publicX: destX, publicY: destY },
      null,
      2,
    ),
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
  if (cmd === "grade-s1") return gradeS1(rest[0]);
  if (cmd === "grade-s2") return gradeS2(rest[0]);
  if (cmd === "grade-s5") return gradeS5(rest);
  if (cmd === "grade-trace") return gradeTrace(rest[0]);
  if (cmd === "blind-pack") return blindPack(rest);
  usageError(`Unknown command: ${cmd}`);
}

main();
