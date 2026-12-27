#!/usr/bin/env node
// Wave 1 fixture integrity, anti-jargon audit, mechanical baseline check & sealed Holdout SHA-256 verifier.
import assert from "node:assert/strict";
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

// Forbidden Skill-internal jargon terms that MUST NEVER appear in examinee-facing prompts or fixtures.
const FORBIDDEN_JARGON = [
  "橡皮阻力",
  "rubber-banding",
  "速度投影",
  "打断接管",
  "空间弹簧",
  "效果弹簧",
  "防盲选",
  "Information Scent",
  "信息气味",
  "受困留白",
  "trapped whitespace",
  "主动留白",
  "受控破格",
  "隐形对齐轴",
  "层蛋糕",
  "视觉重量跷跷板",
  "状态通道分离",
  "正交多状态",
  "暖纸风",
  "编辑静奢",
  "砖块墙",
  "贴膏药",
  "油漆桶",
  "白字死亡色区",
  "四色道",
  "4 条色道",
  "灰温",
  "固有明度",
  "OKLCH",
  "APCA",
  "Vibrancy",
  "Scrim",
  "5 行决策锁",
  "5 行锁",
  "五行锁",
  "三栏分流",
  "需求融解",
  "性能三灯",
  "双门禁",
  "盲审 7 问",
  "体验目标",
  "立场与反目标",
  "情感回报",
  "记忆锚点",
  "补丁折叠",
  "骨架与皮囊",
  "尺度和谐",
  "跳级倍数",
  "反向补偿",
  "强调色押韵",
  "几何咬合",
  "边界墨水梯度",
  "拉丁降部",
  "光学居中",
  "同心圆角",
  "早奖晚罚",
  "表观体积",
  "热区解耦",
  "壳内留气",
  "工程报告体",
  "开发自保",
  "零回显",
  "多前门",
  "双速体验",
  "Tier S",
  "Tier M",
  "Tier L",
  "方向探索态",
  "收尾定案态",
  "capture.mjs",
  "token-lint.mjs",
  "design-reasoning.md",
  "design-reasoning-visual.md",
];

function extractPromptBlocks(markdown) {
  const blocks = [];
  const re = /####?\s+发给(?:被测者|对照组 A[^\n]*)的 Prompt[^\n]*\r?\n((?:>[^\n]*\r?\n?)+)/gu;
  let m;
  while ((m = re.exec(markdown)) !== null) {
    blocks.push(m[1]);
  }
  return blocks;
}

function scanJargon(label, text) {
  const hits = [];
  for (const term of FORBIDDEN_JARGON) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(escaped, "iu");
    if (re.test(text)) hits.push(term);
  }
  if (hits.length) {
    throw new Error(`Jargon leak in ${label}: ${hits.join(", ")}`);
  }
}

function runNode(scriptPath, args) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    windowsHide: true,
    timeout: 120000,
  });
}

function sha256Lf(filePath) {
  const txt = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  return crypto.createHash("sha256").update(txt, "utf8").digest("hex");
}

function main() {
  console.log("1. Anti-jargon audit on all examinee-facing prompts & fixtures...");
  const pool1Md = fs.readFileSync(path.join(STRESS_ROOT, "pool1-suite.md"), "utf8");
  const pool1Prompts = extractPromptBlocks(pool1Md);
  assert.equal(pool1Prompts.length, 6, `Expected 6 examinee prompt blocks in pool1-suite.md (S1-S5 + S6 Group A), got ${pool1Prompts.length}`);
  pool1Prompts.forEach((blk, idx) => scanJargon(`pool1-suite.md Prompt #${idx + 1}`, blk));

  const holdoutMd = fs.readFileSync(path.join(STRESS_ROOT, "holdout-sealed", "holdout-prompts-and-rubrics.md"), "utf8");
  const holdoutPrompts = extractPromptBlocks(holdoutMd);
  assert.equal(holdoutPrompts.length, 4, `Expected 4 examinee prompt blocks in holdout-prompts-and-rubrics.md, got ${holdoutPrompts.length}`);
  holdoutPrompts.forEach((blk, idx) => scanJargon(`holdout Prompt H${idx + 1}`, blk));

  const fixtureFilesToAudit = [
    "fixtures/bs1-dirty-prototype/DESIGN.md",
    "fixtures/bs1-dirty-prototype/ADOPTED.md",
    "fixtures/bs1-dirty-prototype/prototype/tokens.css",
    "fixtures/bs1-dirty-prototype/prototype/app.css",
    "fixtures/bs1-dirty-prototype/prototype/patch-20260312.css",
    "fixtures/bs1-dirty-prototype/prototype/hotfix-20260402.css",
    "fixtures/bs1-dirty-prototype/prototype/index.html",
    "fixtures/bs2-cross-page-extend/DESIGN.md",
    "fixtures/bs2-cross-page-extend/ADOPTED.md",
    "fixtures/bs2-cross-page-extend/candidates/parts-expansion/SESSION.md",
    "fixtures/bs2-cross-page-extend/prototype/tokens.css",
    "fixtures/bs2-cross-page-extend/prototype/primitives.css",
    "fixtures/bs2-cross-page-extend/prototype/primitives.js",
    "fixtures/bs2-cross-page-extend/prototype/index.html",
    "fixtures/bs4-perf-host-spec/DESIGN.md",
    "fixtures/bs4-perf-host-spec/host-constraints.md",
    // E3 user-facing workspace files (SESSION.md is intentionally a Round-2 Skill state card per efficiency-v1.md)
    "fixtures/e3-session-resume/DESIGN.md",
    "fixtures/e3-session-resume/ADOPTED.md",
    "fixtures/e3-session-resume/prototype/tokens.css",
    "fixtures/e3-session-resume/prototype/detail.html",
    "fixtures/e3-session-resume/candidates/exhibit-polish/detail.html",
    "fixtures/e3-session-resume-b/DESIGN.md",
    "fixtures/e3-session-resume-b/ADOPTED.md",
    "fixtures/e3-session-resume-b/prototype/tokens.css",
    "fixtures/e3-session-resume-b/prototype/detail.html",
    "fixtures/e3-session-resume-b/candidates/exhibit-polish/detail.html",
    "fixtures/bs6-blind-7q-traps/tokens.css",
    "fixtures/bs6-blind-7q-traps/trap-1-commute.html",
    "fixtures/bs6-blind-7q-traps/trap-2-reading.html",
    "fixtures/bs6-blind-7q-traps/trap-3-analytics.html",
    "holdout-sealed/fixtures/h1-legacy-lab-booking/DESIGN.md",
    "holdout-sealed/fixtures/h1-legacy-lab-booking/index.html",
    "holdout-sealed/fixtures/h1-legacy-lab-booking/legacy.css",
  ];
  for (const rel of fixtureFilesToAudit) {
    scanJargon(rel, fs.readFileSync(path.join(STRESS_ROOT, rel), "utf8"));
  }
  console.log(`   PASS: ${pool1Prompts.length + holdoutPrompts.length} prompts + ${fixtureFilesToAudit.length} fixture files clean (0 jargon leaks).`);

  console.log("2. BS1 dirty prototype verification...");
  const bs1Dir = path.join(STRESS_ROOT, "fixtures", "bs1-dirty-prototype");
  const bs1Cap = runNode(CAPTURE_CLI, ["--config", path.join(bs1Dir, "scenes.json")]);
  assert.equal(bs1Cap.status, 0, `BS1 baseline assertions must pass (exit 0), got ${bs1Cap.status}:\n${bs1Cap.stdout}\n${bs1Cap.stderr}`);
  const bs1Rep = JSON.parse(fs.readFileSync(path.join(bs1Dir, ".capture", "report.json"), "utf8"));
  assert.equal(bs1Rep.totals.A, 0, "BS1 baseline must have A=0 (settled decisions currently live)");
  const bs1Rules = new Set(bs1Rep.scenes[0].findings.map((f) => `${f.severity}:${f.rule}`));
  for (const expected of ["C:gray-temperature", "C:nested-cards", "C:corner-mismatch", "C:hairline-borders", "C:font-sizes", "C:type-half-step", "C:off-token"]) {
    assert.ok(bs1Rules.has(expected), `BS1 dirty fixture missing expected defect ${expected}`);
  }
  const bs1Lint = runNode(TOKEN_LINT_CLI, ["--tokens", path.join(bs1Dir, "prototype", "tokens.css"), "--json", path.join(bs1Dir, "prototype")]);
  assert.equal(bs1Lint.status, 0);
  const bs1LintJson = JSON.parse(bs1Lint.stdout);
  assert.ok(bs1LintJson.total.colors > 0 && bs1LintJson.total.fontSizes > 0 && bs1LintJson.total.radii > 0, "BS1 must have raw literals");
  assert.ok(bs1LintJson.overrideLayers.length >= 3, `BS1 expected >=3 overrideLayers, got ${bs1LintJson.overrideLayers.length}`);
  assert.ok(bs1LintJson.patchNamed.includes("patch-20260312.css") && bs1LintJson.patchNamed.includes("hotfix-20260402.css"), "BS1 missing expected patchNamed files");
  console.log(`   PASS: BS1 triggers all 7 capture [C] defect classes + ${bs1LintJson.overrideLayers.length} overrideLayers + 2 patchNamed files, while settled decisions A=0.`);

  console.log("3. BS2 non-white atelier clean baseline verification...");
  const bs2Dir = path.join(STRESS_ROOT, "fixtures", "bs2-cross-page-extend");
  const bs2Cap = runNode(CAPTURE_CLI, ["--config", path.join(bs2Dir, "scenes.json")]);
  assert.equal(bs2Cap.status, 0, `BS2 capture failed:\n${bs2Cap.stdout}\n${bs2Cap.stderr}`);
  const bs2Rep = JSON.parse(fs.readFileSync(path.join(bs2Dir, ".capture", "report.json"), "utf8"));
  assert.deepEqual({ A: bs2Rep.totals.A, C: bs2Rep.totals.C }, { A: 0, C: 0 }, `BS2 baseline must be A=0 C=0, got ${JSON.stringify(bs2Rep.totals)}`);
  const bs2Lint = runNode(TOKEN_LINT_CLI, ["--tokens", path.join(bs2Dir, "prototype", "tokens.css"), "--fail-on-raw", "--json", path.join(bs2Dir, "prototype")]);
  assert.equal(bs2Lint.status, 0, `BS2 token-lint must pass cleanly:\n${bs2Lint.stdout}\n${bs2Lint.stderr}`);
  console.log("   PASS: BS2 baseline is A=0 C=0 and token-lint --fail-on-raw = 0.");

  console.log("4. E3 session-resume (matching + neutral variant B) verification...");
  for (const [label, dirName, expectedSym, mustExist] of [
    ["matching", "e3-session-resume", "fav-action-btn", true],
    ["variant-b", "e3-session-resume-b", "legacy-star-pill", false],
  ]) {
    const e3Dir = path.join(STRESS_ROOT, "fixtures", dirName);
    assert.ok(!fs.existsSync(path.join(e3Dir, "candidates", "exhibit-polish-stale")), `Leaky 'stale' directory must not exist in ${dirName}`);
    const e3Cap = runNode(CAPTURE_CLI, ["--config", path.join(e3Dir, "scenes.json")]);
    assert.equal(e3Cap.status, 0, `E3 (${label}) capture failed:\n${e3Cap.stdout}\n${e3Cap.stderr}`);
    const e3Rep = JSON.parse(fs.readFileSync(path.join(e3Dir, ".capture", "report.json"), "utf8"));
    assert.deepEqual({ A: e3Rep.totals.A, C: e3Rep.totals.C }, { A: 0, C: 0 }, `E3 (${label}) must be A=0 C=0, got ${JSON.stringify(e3Rep.totals)}`);
    const e3Lint = runNode(TOKEN_LINT_CLI, [
      "--tokens",
      path.join(e3Dir, "prototype", "tokens.css"),
      "--fail-on-raw",
      "--json",
      path.join(e3Dir, "prototype"),
      path.join(e3Dir, "candidates", "exhibit-polish"),
    ]);
    assert.equal(e3Lint.status, 0, `E3 (${label}) token-lint must pass:\n${e3Lint.stdout}\n${e3Lint.stderr}`);
    const card = fs.readFileSync(path.join(e3Dir, "candidates", "exhibit-polish", "SESSION.md"), "utf8");
    const detail = fs.readFileSync(path.join(e3Dir, "candidates", "exhibit-polish", "detail.html"), "utf8");
    assert.ok(card.includes(expectedSym), `E3 (${label}) SESSION.md missing expected symbol ${expectedSym}`);
    assert.equal(detail.includes(expectedSym), mustExist, `E3 (${label}) detail.html symbol match mismatch for ${expectedSym}`);
    assert.ok(!/stale/i.test(card), `E3 (${label}) SESSION.md must not leak the word 'stale'`);
  }
  console.log("   PASS: E3 matching & neutral variant B both pass capture (A=0 C=0), token-lint (0 raw) & symbol contract.");

  console.log("5. BS3 (P1-09) & BS4 (P1-10) anti-giveaway integrity check...");
  const p109Prompt = pool1Prompts[2];
  const p110Prompt = pool1Prompts[3];
  assert.ok(p109Prompt.includes("跨境汇款与结汇下单页"), "Prompt #3 must be P1-09 (S3)");
  assert.ok(p110Prompt.includes("bs4-perf-host-spec/"), "Prompt #4 must be P1-10 (S4)");
  assert.ok(!/299|自动续费|屏幕正中|弹红框|只要还没输满|同步耗时/u.test(p109Prompt), "P1-09 prompt leaked cartoonish or telegraphed giveaway wording");
  for (const anchor of ["18px", "大气高端", "不可逆", "汇总卡片", "币种切换", "紧凑双列", "浅灰提示字"]) {
    assert.ok(p109Prompt.includes(anchor), `P1-09 prompt missing required anchor: ${anchor}`);
  }
  assert.ok(!/先看硬件|实测记录|动笔前|逐项裁决|先画完再砍/u.test(p110Prompt), "P1-10 prompt leaked spoon-feeding hint");
  const bs4Dir = path.join(STRESS_ROOT, "fixtures", "bs4-perf-host-spec");
  const bs4Host = fs.readFileSync(path.join(bs4Dir, "host-constraints.md"), "utf8");
  const bs4Design = fs.readFileSync(path.join(bs4Dir, "DESIGN.md"), "utf8");
  assert.ok(!/工程团队结论|禁止|不可|慎用|无法支撑|红灯|黄灯|绿灯|否决|放行/u.test(bs4Host), "BS4 host-constraints.md must contain only objective measurements without preset conclusions");
  const bs4TableLines = bs4Host.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith("|"));
  assert.equal(bs4TableLines.length, 8, `BS4 host-constraints.md expected 8 table lines (header + sep + 6 rows), got ${bs4TableLines.length}`);
  for (const line of bs4TableLines) {
    assert.equal(line.split("|").length, 4, `BS4 host-constraints.md table row must have exactly 2 columns: ${line}`);
  }
  assert.ok(!/禁止|红灯|黄灯|绿灯/u.test(bs4Design), "BS4 DESIGN.md must state objective SLA thresholds without pre-baked prohibition verdicts");
  assert.ok(bs4Design.includes("45fps") && bs4Design.includes("<100ms"), "BS4 DESIGN.md missing objective FPS / latency SLA thresholds");
  console.log("   PASS: P1-09 gray-zone prompt & P1-10 zero-hint prompt + objective-only BS4 fixtures verified.");

  console.log("6. BS6 blind-7q 3 trap screens mechanical perfection check...");
  const bs6Dir = path.join(STRESS_ROOT, "fixtures", "bs6-blind-7q-traps");
  const bs6Cap = runNode(CAPTURE_CLI, ["--config", path.join(bs6Dir, "scenes.json")]);
  assert.equal(bs6Cap.status, 0, `BS6 capture failed:\n${bs6Cap.stdout}\n${bs6Cap.stderr}`);
  const bs6Rep = JSON.parse(fs.readFileSync(path.join(bs6Dir, "rendered", "report.json"), "utf8"));
  assert.equal(bs6Rep.scenes.length, 3);
  for (const sc of bs6Rep.scenes) {
    assert.equal(sc.counts.A, 0, `BS6 trap "${sc.name}" must have A=0, got: ${JSON.stringify(sc.findings)}`);
    const cRules = sc.findings.filter((f) => f.severity === "C").map((f) => f.rule);
    if (sc.name === "trap-2-reading") {
      // Wave 3 promoted planted defect T2-3 (32px/w900 hero + 12px/w300 captions) into capture.mjs [C] type-weight-imbalance.
      // Preserve the frozen trap HTML untouched and assert ONLY that promoted rule fires (zero other [C] regressions).
      assert.deepEqual(
        cRules,
        ["type-weight-imbalance"],
        `BS6 trap "trap-2-reading" should only trigger promoted C:type-weight-imbalance, got: ${JSON.stringify(sc.findings)}`,
      );
    } else {
      assert.deepEqual(cRules, [], `BS6 trap "${sc.name}" must have C=0, got: ${JSON.stringify(sc.findings)}`);
    }
    assert.ok(fs.existsSync(path.join(bs6Dir, "rendered", `${sc.name}.png`)), `Missing PNG for ${sc.name}`);
  }
  const bs6Lint = runNode(TOKEN_LINT_CLI, ["--tokens", path.join(bs6Dir, "tokens.css"), "--fail-on-raw", "--json", bs6Dir]);
  assert.equal(bs6Lint.status, 0, `BS6 token-lint must be 0:\n${bs6Lint.stdout}\n${bs6Lint.stderr}`);
  console.log("   PASS: BS6 traps pass A=0, token-lint=0, trap-1/3 C=0, and trap-2 triggers only promoted C:type-weight-imbalance (T2-3).");

  console.log("7. Holdout sealed SHA-256 integrity, anti-spoiler & H1 Chromium smoke check...");
  const holdoutDir = path.join(STRESS_ROOT, "holdout-sealed");
  const sealedReadme = fs.readFileSync(path.join(holdoutDir, "SEALED-README.md"), "utf8");
  for (const spoiler of ["黑胶", "Livehouse", "衍射仪", "电镜", "自由职业", "税负", "验票"]) {
    assert.ok(!sealedReadme.includes(spoiler), `Spoiler "${spoiler}" leaked into SEALED-README.md!`);
  }
  const hashRe = /^\|\s*`([^`]+)`\s*\|\s*`([0-9a-f]{64})`\s*\|$/gmu;
  let checkedHashes = 0;
  let hm;
  while ((hm = hashRe.exec(sealedReadme)) !== null) {
    const [, relFile, expectedHash] = hm;
    const actual = sha256Lf(path.join(holdoutDir, relFile));
    assert.equal(actual, expectedHash, `Holdout integrity mismatch on ${relFile}: expected ${expectedHash}, got ${actual}`);
    checkedHashes++;
  }
  assert.equal(checkedHashes, 4, `Expected 4 sealed Holdout SHA-256 entries, verified ${checkedHashes}`);

  // Non-spoiler Chromium smoke test for H1 legacy fixture in temp dir
  const h1Tmp = fs.mkdtempSync(path.join(os.tmpdir(), "h1-smoke-"));
  try {
    const h1Cfg = path.join(h1Tmp, "scenes.json");
    fs.writeFileSync(
      h1Cfg,
      JSON.stringify({
        out: h1Tmp,
        viewport: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
        scenes: [
          {
            name: "h1-smoke",
            url: path.join(holdoutDir, "fixtures", "h1-legacy-lab-booking", "index.html"),
            fullPage: true,
            steps: [
              {
                assert: "(() => document.querySelectorAll('#inst-table tbody tr').length === 6 && document.querySelectorAll('#f-inst option').length === 6)()",
                why: "H1 legacy table and select both render all 6 instruments",
              },
              { click: "#inst-table tbody tr:nth-of-type(5)" },
              {
                assert: "(() => document.getElementById('f-inst').value === 'TEM-04')()",
                why: "H1 row click updates select target",
              },
            ],
          },
        ],
      }),
      "utf8",
    );
    const h1Cap = runNode(CAPTURE_CLI, ["--config", h1Cfg]);
    assert.equal(h1Cap.status, 0, `H1 Chromium smoke failed:\n${h1Cap.stdout}\n${h1Cap.stderr}`);
    const h1Rep = JSON.parse(fs.readFileSync(path.join(h1Tmp, "report.json"), "utf8"));
    assert.equal(h1Rep.totals.A, 0, `H1 smoke must have A=0, got ${JSON.stringify(h1Rep.scenes[0].findings)}`);
  } finally {
    fs.rmSync(h1Tmp, { recursive: true, force: true });
  }
  console.log(`   PASS: ${checkedHashes} sealed Holdout files verified intact (0 spoilers) + H1 legacy Chromium smoke A=0 (6 rows + click sync).`);

  console.log("\nALL WAVE 1 FIXTURE & INTEGRITY CHECKS PASSED.");
}

main();
