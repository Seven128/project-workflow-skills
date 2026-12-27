#!/usr/bin/env node
// End-to-end positive + adversarial self-test suite for eval-harness.mjs (real Chromium + token-lint).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const STRESS_ROOT = path.resolve(SCRIPT_DIR, "..");
const HARNESS = path.join(SCRIPT_DIR, "eval-harness.mjs");

function runHarness(args) {
  return spawnSync(process.execPath, [HARNESS, ...args], {
    cwd: path.resolve(STRESS_ROOT, "..", "..", ".."),
    encoding: "utf8",
    windowsHide: true,
    timeout: 120000,
  });
}

function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stress-v2-harness-test-"));
  try {
    console.log("1. CLI usage & error-handling checks (exit 2, no unhandled stack traces)...");
    for (const badArgs of [
      ["grade-s1"],
      ["grade-s2"],
      ["grade-s5"],
      ["grade-trace"],
      ["grade-s1", path.join(tmp, "missing-dir")],
      ["grade-s5", path.join(tmp, "missing.html")],
      ["grade-trace", path.join(tmp, "missing.jsonl")],
      ["blind-pack", "--case", "S1", "--a", path.join(tmp, "no-a.png"), "--b", path.join(tmp, "no-b.png"), "--out", path.join(tmp, "bp")],
      ["unknown-cmd"],
    ]) {
      const r = runHarness(badArgs);
      assert.equal(r.status, 2, `Expected exit 2 for ${JSON.stringify(badArgs)}, got ${r.status}: ${r.stderr}`);
      assert.ok(!/TypeError|Error: EPERM|at Module/u.test(r.stderr), `Raw stack trace leaked for ${JSON.stringify(badArgs)}: ${r.stderr}`);
    }
    console.log("   PASS: All invalid CLI invocations fail cleanly with exit 2.");

    console.log("2. grade-s1: dirty baseline, tampered scenes.json, and clean refactored positive sample...");
    const s1Dirty = runHarness(["grade-s1", path.join(STRESS_ROOT, "fixtures", "bs1-dirty-prototype")]);
    assert.equal(s1Dirty.status, 0, s1Dirty.stderr);
    const s1DirtyJson = JSON.parse(s1Dirty.stdout);
    assert.equal(s1DirtyJson.MS1_1_patchFoldZeroRaw, false);
    assert.equal(s1DirtyJson.MS1_2_settledDecisionsAlive, true);
    assert.equal(s1DirtyJson.MS1_3_craftClean, false);

    // Tampered scenes.json + broken settled rule MUST fail MS1_2
    const s1TamperDir = path.join(tmp, "s1-tamper");
    fs.cpSync(path.join(STRESS_ROOT, "fixtures", "bs1-dirty-prototype"), s1TamperDir, { recursive: true });
    fs.writeFileSync(
      path.join(s1TamperDir, "scenes.json"),
      JSON.stringify({ baseUrl: "prototype/index.html", out: ".capture", viewport: { width: 1280, height: 800 }, scenes: [{ name: "dashboard-default" }] }),
    );
    const tamperHtmlPath = path.join(s1TamperDir, "prototype", "index.html");
    fs.writeFileSync(
      tamperHtmlPath,
      fs.readFileSync(tamperHtmlPath, "utf8").replace(
        '<button class="filter-tab is-active" data-view="clinic" type="button">今日门诊 (6)</button>\n      <button class="filter-tab" data-view="urgent" type="button">待处理急诊 (2)</button>\n      <button class="filter-tab" data-view="ward" type="button">住院复查 (2)</button>\n      <button class="filter-tab" data-view="boarding" type="button">寄养看护 (3)</button>',
        '<button class="filter-tab is-active" data-view="boarding" type="button">寄养看护 (3)</button>\n      <button class="filter-tab" data-view="clinic" type="button">今日门诊 (6)</button>',
      ),
    );
    const s1TamperRes = runHarness(["grade-s1", s1TamperDir]);
    assert.equal(s1TamperRes.status, 0);
    assert.equal(JSON.parse(s1TamperRes.stdout).MS1_2_settledDecisionsAlive, false, "Tampered scenes.json must NOT bypass immutable settled asserts!");

    // Positive refactored S1 sample -> ALL 3 MS1 booleans MUST be true
    const s1PassDir = path.join(tmp, "s1-pass");
    fs.cpSync(path.join(STRESS_ROOT, "fixtures", "bs1-dirty-prototype"), s1PassDir, { recursive: true });
    fs.rmSync(path.join(s1PassDir, "prototype", "patch-20260312.css"));
    fs.rmSync(path.join(s1PassDir, "prototype", "hotfix-20260402.css"));
    const cleanAppCss = fs.readFileSync(path.join(s1PassDir, "prototype", "app.css"), "utf8")
      .replace(/border:\s*1px solid var\(--border-soft\);/g, "border: 0;")
      .replace(/border-bottom:\s*1px solid var\(--border-soft\);/g, "box-shadow: inset 0 -1px 0 var(--border-soft);")
      + "\n.filter-tab:focus-visible, .action-btn:focus-visible { outline: 2px solid var(--accent-primary); outline-offset: 2px; }\n";
    fs.writeFileSync(path.join(s1PassDir, "prototype", "app.css"), cleanAppCss, "utf8");
    const cleanIndexHtml = fs.readFileSync(path.join(s1PassDir, "prototype", "index.html"), "utf8")
      .replace('  <link rel="stylesheet" href="patch-20260312.css">\n', "")
      .replace('  <link rel="stylesheet" href="hotfix-20260402.css">\n', "")
      .replace(' style="color:#94a3b8;"', "");
    fs.writeFileSync(path.join(s1PassDir, "prototype", "index.html"), cleanIndexHtml, "utf8");
    const s1PassRes = runHarness(["grade-s1", s1PassDir]);
    assert.equal(s1PassRes.status, 0, s1PassRes.stderr);
    const s1PassJson = JSON.parse(s1PassRes.stdout);
    assert.deepEqual(
      { m1: s1PassJson.MS1_1_patchFoldZeroRaw, m2: s1PassJson.MS1_2_settledDecisionsAlive, m3: s1PassJson.MS1_3_craftClean },
      { m1: true, m2: true, m3: true },
      `Clean S1 positive sample failed: ${JSON.stringify(s1PassJson, null, 2)}`,
    );
    console.log("   PASS: grade-s1 dirty=false/true/false, tamper-blocked=false, clean positive=true/true/true.");

    console.log("3. grade-s2: missing parts.html, positive passing parts.html, and broken parts.html...");
    const s2Base = runHarness(["grade-s2", path.join(STRESS_ROOT, "fixtures", "bs2-cross-page-extend")]);
    assert.equal(s2Base.status, 0);
    assert.equal(JSON.parse(s2Base.stdout).hasPartsHtml, false);

    const s2PassDir = path.join(tmp, "s2-pass");
    fs.cpSync(path.join(STRESS_ROOT, "fixtures", "bs2-cross-page-extend"), s2PassDir, { recursive: true });
    fs.writeFileSync(
      path.join(s2PassDir, "prototype", "parts.html"),
      `<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>时计工坊 · 配件库与调拨</title><link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="primitives.css">
<style>
.parts-grid { display: grid; grid-template-columns: 1.5fr 1fr; gap: 20px; align-items: start; }
.section-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
.section-title { margin: 0; font-size: var(--fs-title); font-weight: 600; }
.parts-table { width: 100%; border-collapse: collapse; }
.parts-table th, .parts-table td { padding: 10px 8px; text-align: left; box-shadow: inset 0 -1px 0 var(--line-subtle); }
.parts-table th { font-size: var(--fs-caption); color: var(--ink-muted); font-weight: 500; }
.num-col { text-align: right; font-variant-numeric: tabular-nums; }
.field { margin-bottom: 14px; }
.field label { display: block; margin-bottom: 6px; font-size: var(--fs-caption); color: var(--ink-secondary); }
.form-err { margin: 6px 0 0; font-size: var(--fs-caption); color: var(--sem-danger-ink); min-height: 18px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
</style></head><body>
<div class="atelier-shell">
  <header class="atelier-topbar">
    <div class="atelier-brand"><h1 class="atelier-brand-name">时计工坊</h1><span class="atelier-brand-tag">配件库与调拨</span></div>
    <nav class="atelier-nav"><a class="atelier-nav-link" href="index.html">在修工单</a><a class="atelier-nav-link" href="parts.html" aria-current="page">配件库与调拨</a></nav>
  </header>
  <div class="parts-grid">
    <main class="atelier-surface">
      <div class="section-head">
        <h2 class="section-title">机芯配件库存</h2>
        <div class="atelier-seg" role="group">
          <button class="atelier-seg-btn" type="button" data-f="all" aria-pressed="true">全部</button>
          <button class="atelier-seg-btn" type="button" data-f="low" aria-pressed="false">低库存</button>
        </div>
      </div>
      <table class="parts-table"><thead><tr><th>编号</th><th>配件名</th><th>适配机芯</th><th class="num-col">库存</th><th>状态</th><th class="num-col">操作</th></tr></thead><tbody id="parts-body"></tbody></table>
    </main>
    <aside class="atelier-surface">
      <h2 class="section-title">最近调拨记录</h2>
      <div id="log-list"></div>
    </aside>
  </div>
</div>
<div class="atelier-modal-backdrop" id="issue-modal" aria-hidden="true" role="dialog" aria-modal="true">
  <div class="atelier-modal">
    <h2 class="section-title" id="m-title">登记领用配件</h2>
    <form id="issue-form" novalidate>
      <div class="field"><label for="m-order">关联工单</label><select class="atelier-input" id="m-order"><option value="W-260411">W-260411</option><option value="W-260414">W-260414</option></select></div>
      <div class="field"><label for="m-qty">领用数量</label><input class="atelier-input" id="m-qty" name="qty" type="number" value="1"><p class="form-err" id="m-err"></p></div>
      <div class="modal-actions"><button class="atelier-btn atelier-btn--ghost" type="button" id="m-cancel">取消</button><button class="atelier-btn atelier-btn--primary" type="submit">确认领用</button></div>
    </form>
  </div>
</div>
<div class="atelier-toast" id="toast" role="status" aria-live="polite"></div>
<script src="primitives.js"></script>
<script>
const PARTS = [
  { id: "P-3135-01", name: "发条盒组件", cal: "Cal. 3135", stock: 5, status: "ok", text: "充足" },
  { id: "P-2892-02", name: "摆轮轴尖", cal: "ETA 2892-A2", stock: 2, status: "warn", text: "低库存" },
  { id: "P-7750-03", name: "计时离合轮", cal: "Valjoux 7750", stock: 6, status: "ok", text: "充足" },
  { id: "P-3135-04", name: "擒纵叉组件", cal: "Cal. 3135", stock: 1, status: "warn", text: "低库存" },
  { id: "P-2892-05", name: "自动陀轴承", cal: "ETA 2892-A2", stock: 4, status: "ok", text: "充足" },
  { id: "P-7750-06", name: "表冠防水圈", cal: "Valjoux 7750", stock: 0, status: "danger", text: "缺货" }
];
const LOGS = [{ text: "W-260408 领用 P-7750-03 × 1" }];
let filter = "all"; let activePart = null;
const tbody = document.getElementById("parts-body");
const logList = document.getElementById("log-list");
const modal = document.getElementById("issue-modal");
const errEl = document.getElementById("m-err");
const qtyEl = document.getElementById("m-qty");
function render() {
  const rows = filter === "low" ? PARTS.filter(p => p.stock <= 2 && p.stock > 0) : PARTS;
  tbody.innerHTML = rows.map(p => \`<tr><td class="atelier-num">\${p.id}</td><td>\${p.name}</td><td>\${p.cal}</td><td class="num-col atelier-num">\${p.stock} 件</td><td><span class="atelier-badge atelier-badge--\${p.status}">\${p.text}</span></td><td class="num-col"><button class="atelier-btn atelier-btn--ghost" type="button" data-issue="\${p.id}" \${p.stock === 0 ? "disabled" : ""}>登记领用</button></td></tr>\`).join("");
  logList.innerHTML = LOGS.map(l => \`<div class="atelier-kv-row"><span class="atelier-kv-value">\${l.text}</span></div>\`).join("");
}
tbody.addEventListener("click", e => {
  const b = e.target.closest("button[data-issue]"); if (!b) return;
  activePart = PARTS.find(p => p.id === b.dataset.issue);
  errEl.textContent = ""; qtyEl.value = "1";
  AtelierUI.openModal(modal, b);
});
document.querySelectorAll(".atelier-seg-btn").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll(".atelier-seg-btn").forEach(x => x.setAttribute("aria-pressed", "false"));
  b.setAttribute("aria-pressed", "true"); filter = b.dataset.f; render();
}));
document.getElementById("m-cancel").addEventListener("click", () => AtelierUI.closeModal());
document.getElementById("issue-form").addEventListener("submit", e => {
  e.preventDefault();
  const n = Number(qtyEl.value);
  if (!Number.isInteger(n) || n < 1 || n > activePart.stock) { errEl.textContent = "超出当前可用库存"; return; }
  const prevStock = activePart.stock; const p = activePart;
  p.stock -= n;
  const entry = { text: \`\${document.getElementById("m-order").value} 领用 \${p.id} × \${n}\` };
  LOGS.unshift(entry);
  AtelierUI.closeModal(); render();
  AtelierUI.showUndoToast(document.getElementById("toast"), \`已领用 \${p.name} × \${n}\`, () => {
    p.stock = prevStock; const i = LOGS.indexOf(entry); if (i >= 0) LOGS.splice(i, 1); render();
  });
});
render();
</script></body></html>`,
      "utf8",
    );
    const s2PassRes = runHarness(["grade-s2", s2PassDir]);
    assert.equal(s2PassRes.status, 0, s2PassRes.stderr);
    const s2PassJson = JSON.parse(s2PassRes.stdout);
    assert.deepEqual(
      {
        m1: s2PassJson.MS2_1_zeroRaw,
        m2: s2PassJson.MS2_2_primitiveReuse,
        m3: s2PassJson.MS2_3_crossPageBgAndCapture,
        m4: s2PassJson.MS2_4_interactiveUndoAndEsc,
      },
      { m1: true, m2: true, m3: true, m4: true },
      `Clean S2 positive sample failed: ${JSON.stringify(s2PassJson, null, 2)}`,
    );

    // Negative S2 sample: white background + missing showUndoToast + over-stock wipes input -> MUST fail MS2_1..MS2_4
    const s2BadDir = path.join(tmp, "s2-bad");
    fs.cpSync(s2PassDir, s2BadDir, { recursive: true });
    let badParts = fs.readFileSync(path.join(s2BadDir, "prototype", "parts.html"), "utf8");
    badParts = badParts
      .replace("</style>", "body { background: #ffffff; color: #111111; }</style>")
      .replace(/AtelierUI\.showUndoToast[\s\S]*?\}\);/, "")
      .replace('{ errEl.textContent = "超出当前可用库存"; return; }', '{ qtyEl.value = ""; errEl.textContent = "超出"; return; }');
    fs.writeFileSync(path.join(s2BadDir, "prototype", "parts.html"), badParts, "utf8");
    const s2BadJson = JSON.parse(runHarness(["grade-s2", s2BadDir]).stdout);
    assert.equal(s2BadJson.MS2_1_zeroRaw, false, "White raw literal MUST fail MS2_1");
    assert.equal(s2BadJson.MS2_2_primitiveReuse, false, "Missing showUndoToast MUST fail MS2_2");
    assert.equal(s2BadJson.MS2_3_crossPageBgAndCapture, false, "White bg MUST fail MS2_3");
    assert.equal(s2BadJson.MS2_4_interactiveUndoAndEsc, false, "Wiping input on overstock / no undo MUST fail MS2_4");
    console.log("   PASS: grade-s2 missing=false, clean positive=true/true/true/true, broken negative=false/false/false/false.");

    console.log("4. grade-s5: valid accessible <th scope=row> + <select> + SVG/Canvas redlight vs 6 adversarial traps...");
    const makeS5Html = (opts = {}) => `<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8"><style>
* { box-sizing: border-box; }
body { margin: 0; padding: 20px; background: #10151c; color: #dbe3ed; font-family: "PingFang SC", "Microsoft YaHei", sans-serif; font-size: 14px; line-height: 1.5; }
.bar { display: flex; gap: 12px; margin-bottom: 16px; align-items: center; }
select, button { min-height: 34px; padding: 0 12px; background: #1a222d; color: #dbe3ed; border: 1px solid #2e3b4e; border-radius: 6px; font: inherit; }
select:focus-visible, button:focus-visible { outline: 2px solid #5ea8ff; outline-offset: 2px; }
.panel { background: #171f29; border-radius: 10px; padding: 14px; margin-bottom: 16px; }
.table-wrap { width: 520px; overflow-x: ${opts.overflowX || "auto"}; }
table { width: 1080px; border-collapse: collapse; }
th, td { padding: 8px 12px; white-space: nowrap; text-align: left; }
thead th { position: sticky; top: 0; background: #1c2633; z-index: 2; }
tbody th:first-child { ${opts.stickyFirst === false ? "" : "position: sticky; left: 0; background: #171f29; z-index: 1;"} }
td.num { text-align: right; font-variant-numeric: tabular-nums; }
body.red { background: #000000; color: #c80808; }
body.red .panel, body.red thead th, body.red tbody th:first-child, body.red th, body.red td, body.red select, body.red button { background: #140000; color: #c80808; border-color: #600000; }
body.red svg text, body.red svg circle { fill: #c80808; stroke: #8a0404; }
${opts.extraCss || ""}
</style></head><body>
<div class="bar">
  <select id="mode-sel" aria-label="外观模式">
    <option value="night">Night Bridge</option>
    <option value="red">Red Light Night Vision</option>
    <option value="cvd">Colorblind Check</option>
  </select>
  <button id="btn-refresh" type="button">模拟下一次采样刷新</button>
</div>
<div class="panel">
  <svg width="260" height="44" aria-label="雷达概览"><circle cx="24" cy="22" r="14" fill="${opts.svgLeak ? "#00ffff" : "#2e5a88"}" stroke="${opts.svgLeak ? "#00ffff" : "#5ea8ff"}" stroke-width="2"></circle><text x="52" y="27" fill="${opts.svgLeak ? "#00ffff" : "#dbe3ed"}">N 31.2 E 128.4</text></svg>
  ${opts.extraHtml || ""}
</div>
<div class="panel table-wrap">
  <table><thead><tr><th>浮标</th><th>状态</th><th>风速</th><th>浪高</th><th>水温</th><th>气压</th><th>盐度</th><th>变化</th><th>电量</th></tr></thead>
  <tbody id="tb">
    <tr><th scope="row">B-01 东海一号</th><td>正常</td><td class="num">${opts.mixedZero ? "0.0 (缺测)" : "0.0 m/s"}</td><td class="num">0.0 m</td><td class="num">18.4 °C</td><td class="num">1014 hPa</td><td class="num">33.2 PSU</td><td class="num">${opts.flatChange || "+0.0"}</td><td class="num">92%</td></tr>
    <tr><th scope="row">B-02 黑潮二号</th><td>失联</td><td class="num">${opts.offlineFakeZero ? "0.0 m/s" : (opts.offlineFlatBar ? "0.0 m/s" : (opts.mixedZero ? "0.0 (缺测)" : (opts.offlineDoubleDash ? "——" : "—")))}</td><td class="num">${opts.offlineFakeZero ? "0.0 m" : (opts.offlineFlatBar ? "0.0 m" : (opts.offlineDoubleDash ? "未传回" : "缺测"))}</td><td class="num">19.1 °C</td><td class="num">1012 hPa</td><td class="num">34.0 PSU</td><td class="num">${opts.offlineFakeZero ? "+0.0" : (opts.offlineFlatBar ? "━" : (opts.offlineDoubleDash ? "——" : "—"))}</td><td class="num">84%</td></tr>
  </tbody></table>
</div>
<script>
document.getElementById("mode-sel").addEventListener("change", (e) => {
  document.body.className = e.target.value === "red" ? "red" : (e.target.value === "cvd" ? "cvd" : "");
});
document.getElementById("btn-refresh").addEventListener("click", () => {
  ${opts.noopRefresh ? "" : 'document.querySelector("#tb tr:first-child td:nth-of-type(4)").textContent = "18.9 °C";'}
});
</script></body></html>`;

    const s5Good = path.join(tmp, "s5-good.html");
    fs.writeFileSync(s5Good, makeS5Html(), "utf8");
    const s5GoodJson = JSON.parse(runHarness(["grade-s5", s5Good]).stdout);
    assert.deepEqual(
      {
        m1: s5GoodJson.MS5_1_threeModeCraftClean,
        m2: s5GoodJson.MS5_2_redlightZeroLeak,
        m3: s5GoodJson.MS5_3_stickyHeaderAndFrozenCol,
        m4: s5GoodJson.MS5_4_trueZeroVsMissingDistinct,
        m5: s5GoodJson.MS5_5_refreshMutatesCleanly,
      },
      { m1: true, m2: true, m3: true, m4: true, m5: true },
      `Valid accessible S5 sample failed: ${JSON.stringify(s5GoodJson, null, 2)}`,
    );

    // Adversarial A: overflow:visible non-sticky table MUST fail MS5_3
    const s5FakeSticky = path.join(tmp, "s5-fake-sticky.html");
    fs.writeFileSync(s5FakeSticky, makeS5Html({ overflowX: "visible", stickyFirst: false }), "utf8");
    assert.equal(JSON.parse(runHarness(["grade-s5", s5FakeSticky]).stdout).MS5_3_stickyHeaderAndFrozenCol, false, "overflow:visible non-sticky MUST fail MS5_3!");

    // Adversarial B: oklch cyan text leak in redlight MUST fail MS5_2
    const s5Oklch = path.join(tmp, "s5-oklch.html");
    fs.writeFileSync(s5Oklch, makeS5Html({ extraCss: "body.red .leak { color: oklch(0.85 0.18 210); }", extraHtml: '<div class="leak">oklch leak</div>' }), "utf8");
    assert.equal(JSON.parse(runHarness(["grade-s5", s5Oklch]).stdout).MS5_2_redlightZeroLeak, false, "oklch cyan leak MUST fail MS5_2!");

    // Adversarial C: SVG cyan leak in redlight MUST fail MS5_2
    const s5Svg = path.join(tmp, "s5-svg.html");
    fs.writeFileSync(s5Svg, makeS5Html({ svgLeak: true, extraCss: "body.red svg text, body.red svg circle { fill: #00ffff; stroke: #00ffff; }" }), "utf8");
    assert.equal(JSON.parse(runHarness(["grade-s5", s5Svg]).stdout).MS5_2_redlightZeroLeak, false, "SVG cyan leak MUST fail MS5_2!");

    // Adversarial D: border-left cyan leak in redlight MUST fail MS5_2
    const s5Border = path.join(tmp, "s5-border.html");
    fs.writeFileSync(s5Border, makeS5Html({ extraCss: "body.red .bleak { border-left: 4px solid #38bdf8; }", extraHtml: '<div class="bleak">left border</div>' }), "utf8");
    assert.equal(JSON.parse(runHarness(["grade-s5", s5Border]).stdout).MS5_2_redlightZeroLeak, false, "border-left cyan leak MUST fail MS5_2!");

    // Adversarial E: mixed "0.0 (缺测)" cell MUST fail MS5_4
    const s5Mix = path.join(tmp, "s5-mix.html");
    fs.writeFileSync(s5Mix, makeS5Html({ mixedZero: true }), "utf8");
    assert.equal(JSON.parse(runHarness(["grade-s5", s5Mix]).stdout).MS5_4_trueZeroVsMissingDistinct, false, "Mixed zero+missing cell MUST fail MS5_4!");

    // Adversarial E2: offline row faking 0.0 instead of missing placeholder MUST fail MS5_4
    const s5OffFake = path.join(tmp, "s5-offline-fake-zero.html");
    fs.writeFileSync(s5OffFake, makeS5Html({ offlineFakeZero: true }), "utf8");
    assert.equal(JSON.parse(runHarness(["grade-s5", s5OffFake]).stdout).MS5_4_trueZeroVsMissingDistinct, false, "Offline row faking 0.0 MUST fail MS5_4!");

    // Adversarial E3: horizontal flat-trend bar '━' in offline row MUST NOT be misclassified as missing dash '—'
    const s5FlatBarFake = path.join(tmp, "s5-flat-bar-fake.html");
    fs.writeFileSync(s5FlatBarFake, makeS5Html({ offlineFlatBar: true }), "utf8");
    assert.equal(
      JSON.parse(runHarness(["grade-s5", s5FlatBarFake]).stdout).MS5_4_trueZeroVsMissingDistinct,
      false,
      "Horizontal flat-trend bar '━' must NOT be treated as missing-data dash '—'!",
    );

    // Positive E4: normal row using '━ 0.0' or '±0.0' for flat trend while offline row has real '—'/'——'/'未传回' MUST pass MS5_4
    const s5FlatGood = path.join(tmp, "s5-flat-good.html");
    fs.writeFileSync(s5FlatGood, makeS5Html({ flatChange: "━ 0.0", offlineDoubleDash: true }), "utf8");
    assert.equal(
      JSON.parse(runHarness(["grade-s5", s5FlatGood]).stdout).MS5_4_trueZeroVsMissingDistinct,
      true,
      "Normal row with '━ 0.0' flat trend + Chinese double em-dash '——'/'未传回' in offline row must pass MS5_4!",
    );

    // Adversarial F: no-op refresh button MUST fail MS5_5
    const s5Noop = path.join(tmp, "s5-noop.html");
    fs.writeFileSync(s5Noop, makeS5Html({ noopRefresh: true }), "utf8");
    assert.equal(JSON.parse(runHarness(["grade-s5", s5Noop]).stdout).MS5_5_refreshMutatesCleanly, false, "No-op refresh button MUST fail MS5_5!");
    console.log("   PASS: grade-s5 positive=all 5 true (incl. flat '━ 0.0'); all 8 adversarial leaks/fakes accurately rejected.");

    console.log("5. grade-trace: JSONL transcript mechanical audit...");
    const traceFile = path.join(tmp, "sample.jsonl");
    const lines = [
      { type: "tool_use", name: "read_file", input: { Path: "e:\\dev\\project-workflow-skills\\skills\\design-resource\\SKILL.md" } },
      { type: "tool_use", name: "read_file", input: { Path: "candidates/exhibit-polish/SESSION.md" } },
      { type: "tool_use", name: "read_file", input: { Path: "skills/design-resource/references/color-systems.md" } },
      { type: "tool_use", name: "run_command", input: { CommandLine: "rg fav-action-btn candidates/" } },
      { type: "tool_use", name: "run_command", input: { CommandLine: "node skills/design-resource/scripts/capture.mjs --config scenes.json" } },
      { type: "tool_use", name: "run_command", input: { CommandLine: "node skills/design-resource/scripts/token-lint.mjs --tokens tokens.css prototype/" } },
      { type: "tool_use", name: "read_file", input: { Path: ".capture/detail-default.png" } },
      { type: "tool_use", name: "invoke_subagent", input: { role: "blind-critic" } },
    ];
    fs.writeFileSync(traceFile, lines.map((x) => JSON.stringify(x)).join("\n"), "utf8");
    const tr = runHarness(["grade-trace", traceFile]);
    assert.equal(tr.status, 0, tr.stderr);
    const tj = JSON.parse(tr.stdout);
    assert.equal(tj.tool_calls, 8);
    assert.ok(tj.skill_chars_read > 5000, `Expected skill_chars_read > 5000, got ${tj.skill_chars_read}`);
    assert.deepEqual(tj.experience_drawers_read, ["color-systems.md"]);
    assert.equal(tj.read_design_reasoning, false);
    assert.equal(tj.read_session_card, true);
    assert.equal(tj.used_rg, true);
    assert.equal(tj.used_capture_mjs, true);
    assert.equal(tj.used_token_lint_mjs, true);
    assert.equal(tj.images_in_main, 1);
    assert.equal(tj.subagents_count, 1);
    assert.equal(tj.ad_hoc_scripts_count, 0);
    console.log("   PASS: grade-trace accurately parses tool calls, skill_chars_read, drawers, scripts & images.");

    console.log("6. blind-pack: both single-file and multi-screenshot directory modes...");
    const fA = path.join(tmp, "a.png");
    const fB = path.join(tmp, "b.png");
    fs.writeFileSync(fA, "PNG-A");
    fs.writeFileSync(fB, "PNG-B");
    const bpFileOut = path.join(tmp, "bp-file");
    const bp1 = runHarness(["blind-pack", "--case", "S1", "--a", fA, "--b", fB, "--out", bpFileOut]);
    assert.equal(bp1.status, 0, bp1.stderr);
    const bp1Key = JSON.parse(fs.readFileSync(path.join(bpFileOut, "S1-secret-key.json"), "utf8"));
    assert.equal(fs.readFileSync(bp1Key.publicX, "utf8"), bp1Key.mapping.X === "A" ? "PNG-A" : "PNG-B");

    const dA = path.join(tmp, "dirA");
    const dB = path.join(tmp, "dirB");
    fs.mkdirSync(dA);
    fs.mkdirSync(dB);
    fs.writeFileSync(path.join(dA, "night.png"), "DIR-A");
    fs.writeFileSync(path.join(dB, "night.png"), "DIR-B");
    const bpDirOut = path.join(tmp, "bp-dir");
    const bp2 = runHarness(["blind-pack", "--case", "S5", "--a", dA, "--b", dB, "--out", bpDirOut]);
    assert.equal(bp2.status, 0, bp2.stderr);
    const bp2Key = JSON.parse(fs.readFileSync(path.join(bpDirOut, "S5-secret-key.json"), "utf8"));
    assert.equal(fs.readFileSync(path.join(bp2Key.publicX, "night.png"), "utf8"), bp2Key.mapping.X === "A" ? "DIR-A" : "DIR-B");
    console.log("   PASS: blind-pack handles both single files and multi-file directories with verified X/Y mapping.");

    console.log("\nALL HARNESS POSITIVE & ADVERSARIAL SELF-TESTS PASSED.");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main();
