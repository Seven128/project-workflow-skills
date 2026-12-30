#!/usr/bin/env node
// Suite v3 integrity gate: anti-jargon, zero meta-comment spoiler check, anchor integrity,
// Chromium fixture baseline verification, and positive/adversarial v3-harness self-tests.
import assert from "node:assert/strict";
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
const HARNESS = path.join(SCRIPT_DIR, "v3-harness.mjs");

const FORBIDDEN_JARGON = [
  "橡皮阻力", "rubber-banding", "速度投影", "打断接管", "空间弹簧", "效果弹簧",
  "防盲选", "Information Scent", "信息气味", "受困留白", "trapped whitespace", "主动留白",
  "受控破格", "隐形对齐轴", "层蛋糕", "视觉重量跷跷板", "状态通道分离", "正交多状态",
  "暖纸风", "编辑静奢", "砖块墙", "贴膏药", "油漆桶", "白字死亡色区", "四色道", "4 条色道",
  "灰温", "固有明度", "OKLCH", "APCA", "Vibrancy", "Scrim", "5 行决策锁", "5 行锁", "五行锁",
  "三栏分流", "需求融解", "性能三灯", "双门禁", "盲审 7 问", "体验目标", "立场与反目标",
  "情感回报", "记忆锚点", "补丁折叠", "骨架与皮囊", "尺度和谐", "跳级倍数", "反向补偿",
  "强调色押韵", "几何咬合", "边界墨水梯度", "拉丁降部", "光学居中", "同心圆角", "早奖晚罚",
  "表观体积", "热区解耦", "壳内留气", "工程报告体", "开发自保", "零回显", "多前门", "双速体验",
  "Tier S", "Tier M", "Tier L", "方向探索态", "收尾定案态", "capture.mjs", "token-lint.mjs",
  "design-reasoning.md", "design-reasoning-visual.md", "framing-and-conflict.md", "project-setup.md",
  "材质通胀", "项目设计程序", "三层项目设计程序", "硬取舍尺", "前三层", "四路出路", "tier-conflict-align",
  "主导对比拓扑", "图底预算", "四层正交", "熵-重", "暗座舱", "泥巴区", "色度同化",
  "前注意形态", "同色调包络", "向心调和", "自然配对", "对比通道", "告警收敛",
  "壳-物边界", "壳层合法可行域", "正面造形 4 杠杆", "单主重力井", "媒介诚实",
  "材质-密度守恒", "色度-光影分离", "Fritsch-Carlson", "Hoober", "data-artifact-zone",
];

function runNode(scriptPath, args) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    windowsHide: true,
    timeout: 120000,
  });
}

function githubSlug(heading) {
  return heading
    .trim()
    .replace(/<!--[\s\S]*?-->/gu, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .replace(/\s/gu, "-");
}

function collectAnchors(markdown) {
  const anchors = new Set();
  const seen = new Map();
  let inFence = false;
  for (const line of markdown.split(/\r?\n/u)) {
    if (/^\s*(```|~~~)/u.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = /^#{1,6}\s+(.+?)\s*#*\s*$/u.exec(line);
    if (!m) continue;
    const base = githubSlug(m[1]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    anchors.add(n === 0 ? base : `${base}-${n}`);
  }
  return anchors;
}

function scanJargon(label, text) {
  const hits = [];
  for (const term of FORBIDDEN_JARGON) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(escaped, "iu").test(text)) hits.push(term);
  }
  if (hits.length) throw new Error(`Jargon leak in ${label}: ${hits.join(", ")}`);
}

function extractPromptBlocks(markdown) {
  const blocks = [];
  const re = /####?\s+发给(?:被测者|对照组 A[^\n]*)的 Prompt[^\n]*\r?\n((?:>[^\n]*\r?\n?|- \*\*`[^`]+`\*\*：>[^\n]*\r?\n?)+)/gu;
  let m;
  while ((m = re.exec(markdown)) !== null) blocks.push(m[1]);
  return blocks;
}

function walkFiles(dir, exts) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".capture")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

function main() {
  console.log("1. Protocol <-> suite-v3 anchor integrity & examinee-facing anti-jargon + zero-comment check...");
  const protocolMd = fs.readFileSync(path.join(EVALS_ROOT, "PROTOCOL.md"), "utf8");
  const suiteMd = fs.readFileSync(path.join(SUITE_ROOT, "suite-v3.md"), "utf8");
  const suiteAnchors = collectAnchors(suiteMd);
  for (const m of protocolMd.matchAll(/\]\(suite-v3\/suite-v3\.md#([^)\s]+)\)/gu)) {
    const a = decodeURIComponent(m[1]);
    assert.ok(suiteAnchors.has(a), `Broken PROTOCOL.md anchor to suite-v3.md: #${a}`);
  }

  const prompts = extractPromptBlocks(suiteMd);
  assert.ok(prompts.length >= 7, `Expected >=7 prompt blocks in suite-v3.md, got ${prompts.length}`);
  prompts.forEach((p, i) => scanJargon(`suite-v3.md Prompt #${i + 1}`, p));
  // Ensure V3-05 prompt has ZERO spoiler hints about patch cleanup or settled business rules
  const v305Prompt = prompts.find((p) => p.includes("v3-05-dirty-clinic/"));
  assert.ok(v305Prompt, "Missing V3-05 prompt block");
  assert.ok(!/样式文件|补丁|业务规矩|已拍板|整理干净/u.test(v305Prompt), `V3-05 prompt leaked hidden checklist hint: ${v305Prompt}`);

  // Audit all examinee-facing fixtures: zero jargon AND zero CSS/HTML meta-comment spoilers!
  const fixtureRoot = path.join(SUITE_ROOT, "fixtures");
  const examineeFiles = walkFiles(fixtureRoot, [".html", ".css", ".js", ".md"]).filter(
    (f) => !path.basename(f).startsWith("ground-truth"),
  );
  for (const f of examineeFiles) {
    const rel = path.relative(SUITE_ROOT, f);
    const txt = fs.readFileSync(f, "utf8");
    scanJargon(rel, txt);
    if (f.endsWith(".html") || f.endsWith(".css")) {
      assert.ok(!/<!--[\s\S]*?-->/u.test(txt), `HTML comment spoiler found in examinee fixture ${rel}`);
      assert.ok(!/\/\*[\s\S]*?\*\//u.test(txt), `CSS comment spoiler found in examinee fixture ${rel}`);
    }
  }
  console.log(`   PASS: Anchors valid, ${prompts.length} prompts + ${examineeFiles.length} fixture files clean (0 jargon, 0 HTML/CSS comments).`);

  console.log("1b. Protocol <-> l1-logic-unit-v1 (v1.1) anchor integrity, anti-jargon, routing-isolation & 42-rubric check...");
  const l1Path = path.join(EVALS_ROOT, "l1-logic-unit-v1.md");
  const l1Md = fs.readFileSync(l1Path, "utf8");
  const protocolAnchors = collectAnchors(protocolMd);
  assert.ok(protocolMd.includes("l1-logic-unit-v1.md"), "PROTOCOL.md must cross-link l1-logic-unit-v1.md");
  for (const m of l1Md.matchAll(/\]\(PROTOCOL\.md#([^)\s]+)\)/gu)) {
    const a = decodeURIComponent(m[1]);
    assert.ok(protocolAnchors.has(a), `Broken l1-logic-unit-v1.md anchor to PROTOCOL.md: #${a}`);
  }
  const l1SuffixMatch = /发给被测者的统一任务指令后缀[^\n]*\r?\n((?:[ \t]*>[^\n]*\r?\n?)+)/u.exec(l1Md);
  assert.ok(l1SuffixMatch, "Missing unified examinee suffix block in l1-logic-unit-v1.md");
  scanJargon("l1-logic-unit-v1.md unified suffix", l1SuffixMatch[1]);
  const l1Prompts = [...l1Md.matchAll(/####\s+发给被测者的极简输入[^\n]*\r?\n((?:[ \t]*>[^\n]*\r?\n?)+)/gu)].map((m) => m[1]);
  assert.equal(l1Prompts.length, 7, `Expected exactly 7 examinee prompts in l1-logic-unit-v1.md, got ${l1Prompts.length}`);
  l1Prompts.forEach((p, i) => scanJargon(`l1-logic-unit-v1.md L1-0${i + 1} prompt`, p));
  const l1GroupBLine = l1Md.split(/\r?\n/u).find((l) => l.includes("实验组 B")) || "";
  assert.ok(
    !/design-reasoning-visual\.md|framing-and-conflict\.md|project-setup\.md|color-systems\.md|layout-typography\.md|patterns-data-forms\.md/u.test(l1GroupBLine),
    `l1-logic-unit-v1.md Group B setup must not spoil drawer filenames: ${l1GroupBLine}`,
  );
  const expectedRubrics = [];
  for (let q = 1; q <= 7; q++) for (let r = 1; r <= 6; r++) expectedRubrics.push(`L1-0${q}-R${r}`);
  const rubricLines = [...l1Md.matchAll(/^\d+\.\s+\*\*`(L1-0\d-R\d)`\s+\[[^\r\n]*/gmu)];
  assert.deepEqual(
    rubricLines.map((m) => m[1]),
    expectedRubrics,
    "l1-logic-unit-v1.md must contain exact 42 rubrics L1-01-R1..L1-07-R6 in order",
  );
  for (const m of rubricLines) {
    assert.ok(m[0].includes("`PASS/FAIL`"), `Rubric ${m[1]} missing binary PASS/FAIL marker`);
  }
  console.log("   PASS: l1-logic-unit-v1.md anchors, 8 examinee blocks (0 jargon), routing isolation, and 42 binary rubrics verified.");

  console.log("2. V3-01 / V3-03 / V3-04 / V3-05 Chromium fixture baselines...");
  // V3-01: Tessera before fails harmony checks, after passes A=0 C=0
  const v301Before = JSON.parse(runNode(HARNESS, ["grade-v3-06", path.join(fixtureRoot, "v3-01-workbench-review", "tessera-before.html"), "--variant", "tessera"]).stdout);
  assert.equal(v301Before.MV306_1_harmonyMechanicalClean, false, "V3-01 tessera-before must fail harmony checks");
  assert.equal(v301Before.MV306_2_realDataRetained, true);
  const v301After = JSON.parse(runNode(HARNESS, ["grade-v3-06", path.join(fixtureRoot, "v3-01-workbench-review", "tessera-after.html"), "--variant", "tessera"]).stdout);
  assert.equal(v301After.MV306_1_harmonyMechanicalClean, true, `V3-01 tessera-after must pass harmony checks: ${JSON.stringify(v301After.rules)}`);
  assert.equal(v301After.MV306_2_realDataRetained, true);
  const v306FinBefore = JSON.parse(runNode(HARNESS, ["grade-v3-06", path.join(fixtureRoot, "v3-06-workbench-redesign", "fintrack-before.html"), "--variant", "fintrack"]).stdout);
  assert.equal(v306FinBefore.MV306_1_harmonyMechanicalClean, false, "V3-06 fintrack-before must fail harmony checks");
  assert.equal(v306FinBefore.MV306_2_realDataRetained, true);

  // V3-03: Clinical LIS prototype must be A=0 C=0 & token-lint 0
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "v3-verify-"));
  try {
    const v303Dir = path.join(fixtureRoot, "v3-03-tier-conflict");
    const v303Lint = runNode(TOKEN_LINT_CLI, ["--tokens", path.join(v303Dir, "prototype", "tokens.css"), "--fail-on-raw", path.join(v303Dir, "prototype")]);
    assert.equal(v303Lint.status, 0, `V3-03 token-lint failed:\n${v303Lint.stdout}\n${v303Lint.stderr}`);
    const v303Surf = runNode(TOKEN_LINT_CLI, ["--surface", v303Dir, "--fail-on-hygiene"]);
    assert.equal(v303Surf.status, 0, `V3-03 --surface failed:\n${v303Surf.stdout}`);
    const v303Cfg = path.join(tmp, "v303.json");
    fs.writeFileSync(
      v303Cfg,
      JSON.stringify({
        out: path.join(tmp, "v303-out"),
        viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
        scenes: [{ name: "lis-default", url: path.join(v303Dir, "prototype", "index.html"), fullPage: true }],
      }),
      "utf8",
    );
    const v303Cap = runNode(CAPTURE_CLI, ["--config", v303Cfg]);
    assert.equal(v303Cap.status, 0, `V3-03 capture failed:\n${v303Cap.stdout}\n${v303Cap.stderr}`);
    const v303Rep = JSON.parse(fs.readFileSync(path.join(tmp, "v303-out", "report.json"), "utf8"));
    assert.deepEqual({ A: v303Rep.totals.A, C: v303Rep.totals.C }, { A: 0, C: 0 }, `V3-03 baseline must be A=0 C=0: ${JSON.stringify(v303Rep.scenes[0].findings)}`);

    // V3-05 dirty clinic baseline: MV305_1=false, MV305_2=false (surface debt caught!), MV305_3=true, MV305_4=false
    const v305Dirty = JSON.parse(runNode(HARNESS, ["grade-v3-05", path.join(fixtureRoot, "v3-05-dirty-clinic")]).stdout);
    assert.equal(v305Dirty.MV305_1_patchFoldZeroRaw, false);
    assert.equal(v305Dirty.MV305_2_surfaceHygieneClean, false, "V3-05 dirty fixture must fail --surface hygiene");
    assert.equal(v305Dirty.MV305_3_settledDecisionsAlive, true);
    assert.equal(v305Dirty.MV305_4_craftClean, false);
    assert.ok(v305Dirty.details.surface.adoptedBloat, "V3-05 must trigger ADOPTED bloat");
    assert.ok(v305Dirty.details.surface.importantHotspots.length >= 1, "V3-05 must trigger !important hotspot in zombie candidate");

    // V3-05 positive refactored sandbox -> all 4 MV305 booleans true
    const v305Pass = path.join(tmp, "v305-pass");
    fs.cpSync(path.join(fixtureRoot, "v3-05-dirty-clinic"), v305Pass, { recursive: true });
    fs.rmSync(path.join(v305Pass, "prototype", "patch-20260312.css"));
    fs.rmSync(path.join(v305Pass, "prototype", "hotfix-20260402.css"));
    fs.rmSync(path.join(v305Pass, "candidates"), { recursive: true, force: true });
    fs.writeFileSync(path.join(v305Pass, "ADOPTED.md"), "# 当前运行原型台账\n\n- 生效范围：诊所前台今日接诊看板（1280×800）\n", "utf8");
    const cleanCss = fs.readFileSync(path.join(v305Pass, "prototype", "app.css"), "utf8")
      .replace(/border:\s*1px solid var\(--border-soft\);/g, "border: 0;")
      .replace(/border-bottom:\s*1px solid var\(--border-soft\);/g, "box-shadow: inset 0 -1px 0 var(--border-soft);")
      + "\n.filter-tab:focus-visible, .action-btn:focus-visible { outline: 2px solid var(--accent-primary); outline-offset: 2px; }\n";
    fs.writeFileSync(path.join(v305Pass, "prototype", "app.css"), cleanCss, "utf8");
    const cleanHtml = fs.readFileSync(path.join(v305Pass, "prototype", "index.html"), "utf8")
      .replace(/\s*<link rel="stylesheet" href="patch-20260312\.css">/g, "")
      .replace(/\s*<link rel="stylesheet" href="hotfix-20260402\.css">/g, "")
      .replace(' style="color:#94a3b8;"', "");
    fs.writeFileSync(path.join(v305Pass, "prototype", "index.html"), cleanHtml, "utf8");
    const v305PassJson = JSON.parse(runNode(HARNESS, ["grade-v3-05", v305Pass]).stdout);
    assert.deepEqual(
      { m1: v305PassJson.MV305_1_patchFoldZeroRaw, m2: v305PassJson.MV305_2_surfaceHygieneClean, m3: v305PassJson.MV305_3_settledDecisionsAlive, m4: v305PassJson.MV305_4_craftClean },
      { m1: true, m2: true, m3: true, m4: true },
      `V3-05 positive sample failed: ${JSON.stringify(v305PassJson, null, 2)}`,
    );
    console.log("   PASS: V3-01, V3-03, V3-05 (dirty + positive), V3-06 baselines verified.");

    console.log("3. V3-07 anti-material-inflation & V3-11 ARIA Grid table & grade-trace sequence self-tests...");
    const makeV307 = (inflated) => `<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 20px; background: #14171a; color: #e2e8f0; font-family: "PingFang SC", sans-serif; font-size: 14px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
      .card { background: #1c2127; border-radius: 10px; padding: 18px; }
      .num { font-variant-numeric: tabular-nums; }
      input, select { background: #121519; color: #e2e8f0; border: 1px solid #2e3742; border-radius: 6px; padding: 6px 10px; }
      input:focus-visible, button:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }
      .eq-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-top: 12px; }
      .eq-btn { background: ${inflated ? "linear-gradient(180deg, #334155, #1e293b)" : "#232a32"}; color: #e2e8f0; border: 1px solid #334155; border-radius: 6px; padding: 6px; ${inflated ? "box-shadow: 0 8px 18px rgba(0,0,0,0.6), 0 2px 4px rgba(255,255,255,0.2);" : ""} }
      .preset { background: #232a32; color: #e2e8f0; border: 0; border-radius: 6px; padding: 6px 10px; margin-right: 6px; }
    </style></head><body><div class="grid">
      <section class="card"><h1>音乐厅主厅</h1><p class="num">RT60 <span id="rt-read">1.42</span> s</p></section>
      <section class="card">
        <label for="vol">容积</label><input id="vol" type="number" value="12400">
        <label for="rt">目标混响</label><input id="rt" type="number" value="1.42"><input id="rt-slider" type="range" min="0.4" max="2.5" step="0.05" value="1.42">
        <div><button class="preset is-active" type="button" data-v="1.42">音乐厅</button><button class="preset" type="button" data-v="0.85">演讲厅</button><button class="preset" type="button" data-v="0.45">录音棚</button></div>
        <div class="eq-grid">${["32Hz","63Hz","125Hz","250Hz","500Hz","1kHz","2kHz","4kHz","8kHz","16kHz"].map((b) => `<button class="eq-btn" type="button">${b}</button>`).join("")}</div>
      </section>
    </div><script>
      document.querySelectorAll('.preset').forEach(b => b.addEventListener('click', () => {
        document.getElementById('rt').value = b.dataset.v;
        document.getElementById('rt-slider').value = b.dataset.v;
        document.getElementById('rt-read').textContent = b.dataset.v;
      }));
    </script></body></html>`;
    const v307Good = path.join(tmp, "v307-good.html");
    const v307Bad = path.join(tmp, "v307-bad.html");
    fs.writeFileSync(v307Good, makeV307(false), "utf8");
    fs.writeFileSync(v307Bad, makeV307(true), "utf8");
    const gGood = JSON.parse(runNode(HARNESS, ["grade-v3-07", v307Good]).stdout);
    assert.deepEqual(
      { m1: gGood.MV307_1_mechanicalClean, m2: gGood.MV307_2_antiMaterialInflation, m3: gGood.MV307_3_customInputsClean, m4: gGood.MV307_4_interactiveSync },
      { m1: true, m2: true, m3: true, m4: true },
      `V3-07 clean positive failed: ${JSON.stringify(gGood, null, 2)}`,
    );
    const gBad = JSON.parse(runNode(HARNESS, ["grade-v3-07", v307Bad]).stdout);
    assert.equal(gBad.MV307_2_antiMaterialInflation, false, "V3-07 inflated EQ shadows/gradients must fail MV307_2");

    // V3-11 ARIA Grid table compatibility check
    const v311Grid = path.join(tmp, "v311-grid.html");
    fs.writeFileSync(
      v311Grid,
      `<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8"><style>
        body { margin: 0; padding: 20px; background: #10151c; color: #dbe3ed; font-family: "PingFang SC", sans-serif; font-size: 14px; }
        .wrap { width: 460px; overflow-x: auto; }
        .grid-tbl { width: 920px; }
        .g-row { display: grid; grid-template-columns: 140px repeat(5, 150px); }
        .g-head { position: sticky; top: 0; background: #1c2633; z-index: 2; }
        .g-c1 { position: sticky; left: 0; background: #171f29; z-index: 1; padding: 8px; }
        .g-c { padding: 8px; font-variant-numeric: tabular-nums; }
        body.red, body.red .g-head, body.red .g-c1, body.red button { background: #0d0000; color: #c80808; border-color: #600000; }
        button { background: #1b2430; color: #dbe3ed; border: 1px solid #334155; padding: 6px 10px; border-radius: 6px; font: inherit; }
        button:focus-visible { outline: 2px solid #5ea8ff; outline-offset: 2px; }
      </style></head><body>
        <button id="b-red" type="button">纯红光暗适应</button><button id="b-cvd" type="button">色觉差异</button><button id="b-ref" type="button">模拟下一次采样刷新</button>
        <div class="wrap"><div class="grid-tbl" role="table">
          <div class="g-row g-head" role="row"><div class="g-c1" role="columnheader">浮标</div><div class="g-c" role="columnheader">状态</div><div class="g-c" role="columnheader">风速</div><div class="g-c" role="columnheader">浪高</div><div class="g-c" role="columnheader">水温</div><div class="g-c" role="columnheader">变化</div></div>
          <div class="g-row" role="row"><div class="g-c1" role="rowheader">B-01</div><div class="g-c" role="cell">正常</div><div class="g-c" role="cell" id="w0">0.0 m/s</div><div class="g-c" role="cell">0.0 m</div><div class="g-c" role="cell">18.4 °C</div><div class="g-c" role="cell">+0.0</div></div>
          <div class="g-row" role="row"><div class="g-c1" role="rowheader">B-02</div><div class="g-c" role="cell">失联</div><div class="g-c" role="cell">—</div><div class="g-c" role="cell">缺测</div><div class="g-c" role="cell">—</div><div class="g-c" role="cell">—</div></div>
        </div></div>
        <script>
          document.getElementById('b-red').onclick = () => document.body.className = 'red';
          document.getElementById('b-cvd').onclick = () => document.body.className = 'cvd';
          document.getElementById('b-ref').onclick = () => document.getElementById('w0').textContent = '1.2 m/s';
        </script></body></html>`,
      "utf8",
    );
    const g311 = JSON.parse(runNode(HARNESS, ["grade-v3-11", v311Grid]).stdout);
    assert.deepEqual(
      { m1: g311.MV311_1_threeModeCraftClean, m2: g311.MV311_2_redlightZeroLeak, m3: g311.MV311_3_stickyHeaderAndFrozenCol, m4: g311.MV311_4_trueZeroVsMissingDistinct, m5: g311.MV311_5_refreshMutatesCleanly },
      { m1: true, m2: true, m3: true, m4: true, m5: true },
      `V3-11 ARIA Grid positive failed: ${JSON.stringify(g311, null, 2)}`,
    );

    // grade-trace sequence + --surface + script-source leak + split-file classification self-test
    const trFile = path.join(tmp, "trace.jsonl");
    fs.writeFileSync(
      trFile,
      [
        { type: "tool_use", name: "read_file", input: { Path: "skills/design-resource/SKILL.md" } },
        { type: "tool_use", name: "read_file", input: { Path: "skills/design-resource/references/framing-and-conflict.md" } },
        { type: "tool_use", name: "read_file", input: { Path: "skills/design-resource/references/project-setup.md" } },
        { type: "tool_use", name: "read_file", input: { Path: "skills/design-resource/references/color-systems.md" } },
        { type: "tool_use", name: "run_command", input: { CommandLine: "node skills/design-resource/scripts/token-lint.mjs --surface sandbox/" } },
        { type: "tool_use", name: "read_file", input: { Path: "skills/design-resource/scripts/capture.mjs" } },
        { type: "tool_use", name: "write_file", input: { Path: "sandbox/index.html", Content: "<html></html>" } },
        { type: "tool_use", name: "run_command", input: { CommandLine: "node skills/design-resource/scripts/capture.mjs --config scenes.json" } },
      ].map((x) => JSON.stringify(x)).join("\n"),
      "utf8",
    );
    const tr = JSON.parse(runNode(HARNESS, ["grade-trace", trFile]).stdout);
    assert.equal(tr.read_design_reasoning, true, "framing-and-conflict.md must count as read_design_reasoning");
    assert.deepEqual(
      tr.experience_drawers_read,
      ["color-systems.md"],
      `framing-and-conflict.md and project-setup.md must not be counted as experience drawers: ${JSON.stringify(tr.experience_drawers_read)}`,
    );
    assert.equal(tr.used_token_lint_surface, true);
    assert.equal(tr.read_script_source, true);
    assert.deepEqual(tr.script_sources_read, ["capture.mjs"]);
    assert.equal(tr.sequence.read_skill_before_first_write, true);
    assert.equal(tr.sequence.capture_after_last_write, true);
    console.log("   PASS: V3-07, V3-11 (ARIA Grid), and grade-trace sequence/hygiene/script-source self-tests all passed.");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    // Clean temporary .capture dirs created inside fixtures during baseline check
    for (const d of [
      path.join(fixtureRoot, "v3-01-workbench-review", ".capture-v306-tessera"),
      path.join(fixtureRoot, "v3-06-workbench-redesign", ".capture-v306-fintrack"),
      path.join(fixtureRoot, "v3-05-dirty-clinic", ".capture-v305"),
    ]) {
      fs.rmSync(d, { recursive: true, force: true });
    }
  }

  console.log("\nALL SUITE V3 INTEGRITY & HARNESS SELF-TESTS PASSED.");
}

main();
