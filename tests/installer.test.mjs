import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  PLUGIN_MANIFEST_FILE,
  SKILL_MANIFEST_FILE,
  loadPackagedSkills,
} from "../lib/installer.mjs";
import { isFileReadOnly, lstatOrNull, unlockTreeWritable } from "../lib/readonly.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI_PATH = path.join(REPO_ROOT, "bin", "wf-skills.mjs");

const EXPECTED_SKILLS = [
  "design-resource",
  "development-execution",
  "durable-goal",
  "handoff",
  "solution-research",
];

const ALLOWED_AGY_PLUGIN_FIELDS = new Set([
  "name",
  "displayName",
  "version",
  "description",
  "logo",
  "suggestedPrompts",
  "author",
  "homepage",
  "repository",
  "disabled",
]);

function runCli(args, envOverrides = {}) {
  const res = spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: REPO_ROOT,
    env: { ...process.env, ...envOverrides },
    encoding: "utf8",
    windowsHide: true,
  });
  return res;
}

async function createTempDir(prefix) {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

async function cleanupTempDir(dir) {
  await unlockTreeWritable(dir).catch(() => {});
  await rm(dir, { recursive: true, force: true });
}

test("plugin.json obeys AGY allowed top-level fields and all 5 skills are self-contained", async () => {
  const pluginJson = JSON.parse(await readFile(path.join(REPO_ROOT, "plugin.json"), "utf8"));
  for (const key of Object.keys(pluginJson)) {
    assert.ok(ALLOWED_AGY_PLUGIN_FIELDS.has(key), `Unexpected plugin.json field: ${key}`);
  }
  assert.equal(pluginJson.name, "project-workflow-skills");
  assert.ok(Array.isArray(pluginJson.suggestedPrompts) && pluginJson.suggestedPrompts.length <= 3);

  const FORBIDDEN_SPECIFIC_LEAK_RE = /微信|wechat|wxss|wxml|miniprogram|<map>|starward/iu;

  const skills = await loadPackagedSkills(REPO_ROOT);
  assert.deepEqual(skills.map((s) => s.name), EXPECTED_SKILLS);
  for (const skill of skills) {
    const skillMd = skill.files.find((f) => f.relative === "SKILL.md");
    assert.ok(skillMd, `Missing SKILL.md in ${skill.name}`);
    const skillMdText = skillMd.data.toString("utf8");
    assert.match(
      skillMdText,
      new RegExp(`^---\\r?\\nname:\\s*${skill.name}\\r?\\ndescription:\\s*.+`, "u"),
      `Invalid SKILL.md frontmatter in ${skill.name}`,
    );

    for (const file of skill.files) {
      if (!file.relative.endsWith(".md")) continue;
      const text = file.data.toString("utf8");
      const leakMatch = FORBIDDEN_SPECIFIC_LEAK_RE.exec(text);
      assert.equal(
        leakMatch,
        null,
        `Project/framework-specific leak (${leakMatch?.[0]}) in ${skill.name}/${file.relative}`,
      );
      const linkRe = /\]\(([^)]+)\)/gu;
      let match;
      while ((match = linkRe.exec(text)) !== null) {
        const target = match[1].split("#")[0].trim();
        if (!target || /^https?:\/\//iu.test(target) || target.startsWith("#")) continue;
        const resolved = path.resolve(path.dirname(path.join(skill.sourceDir, file.relative)), target);
        assert.ok(
          resolved.startsWith(skill.sourceDir + path.sep),
          `Cross-skill or escaping link in ${skill.name}/${file.relative}: ${match[1]}`,
        );
        const stat = await lstatOrNull(resolved);
        assert.ok(stat && stat.isFile(), `Broken relative link in ${skill.name}/${file.relative}: ${match[1]}`);
      }
    }
  }
});

test("packaged skills enforce anti-lossy handoff, parallel ownership, verifier re-anchoring, risk-triggered frame regression, and three-light pre-gate", async () => {
  const skills = await loadPackagedSkills(REPO_ROOT);
  const readSkillFile = (skillName, relPath) => {
    const skill = skills.find((s) => s.name === skillName);
    assert.ok(skill, `Missing skill ${skillName}`);
    const file = skill.files.find((f) => f.relative === relPath);
    assert.ok(file, `Missing file ${skillName}/${relPath}`);
    return file.data.toString("utf8");
  };

  // 1. handoff & durable-goal: anti-lossy reconciliation + first-class reference source + AGY /swarm propagation
  for (const [skillName, relPath] of [
    ["handoff", "SKILL.md"],
    ["durable-goal", "SKILL.md"],
    ["durable-goal", "references/technical-implementation.md"],
  ]) {
    const text = readSkillFile(skillName, relPath);
    assert.match(text, /反有损压缩/u, `${skillName}/${relPath} missing anti-lossy contract`);
    assert.match(text, /git diff/u, `${skillName}/${relPath} missing reference git diff reconciliation`);
    assert.match(text, /并列一等事实源/u, `${skillName}/${relPath} missing first-class source binding`);
    assert.match(text, /单条.*职责.*有界/u, `${skillName}/${relPath} missing bounded checklist item scope`);
  }

  const handoffAgy = readSkillFile("handoff", "references/host-antigravity.md");
  assert.match(handoffAgy, /并列一等事实源/u);
  assert.match(handoffAgy, /参考源.*git diff.*逐项/u);
  assert.match(handoffAgy, /共享组件.*显式归属|显式指派\s*owner/u);
  assert.match(handoffAgy, /横切.*单一.*清零|单一收口/u);

  // 1b. handoff Scenario 3 (multi-source consolidation: strict code read-only + Align -> Consolidate -> Audit)
  const handoffSkill = readSkillFile("handoff", "SKILL.md");
  const handoffMulti = readSkillFile("handoff", "references/multi-source-consolidation.md");
  const durableGoalSkill = readSkillFile("durable-goal", "SKILL.md");

  assert.match(handoffSkill, /严禁修改任何业务\/项目代码/u);
  assert.match(handoffSkill, /场景 3（多会话 \/ 多来源汇聚整理）/u);
  assert.match(handoffSkill, /references\/multi-source-consolidation\.md/u);
  assert.match(handoffSkill, /先对齐[\s\S]*再汇总[\s\S]*后审计/u);
  assert.match(handoffSkill, /4 行执行回执/u);
  assert.match(handoffSkill, /来源覆盖与代码只读审计/u);
  assert.match(handoffSkill, /业务源码零改动核验/u);

  assert.match(handoffMulti, /严禁修改任何业务\/项目代码/u);
  assert.match(handoffMulti, /阶段一：先对齐/u);
  assert.match(handoffMulti, /阶段二：再汇总/u);
  assert.match(handoffMulti, /阶段三：后审计/u);
  assert.match(handoffMulti, /逐来源全量映射表/u);
  assert.match(handoffMulti, /跨源冲突、代码偏差与联动影响清单/u);
  assert.match(handoffMulti, /待用户确认决策点/u);
  assert.match(handoffMulti, /100% 去向闭环/u);
  assert.match(handoffMulti, /零私自拍板/u);
  assert.match(handoffMulti, /业务代码零改动核验/u);
  assert.match(handoffMulti, /subagent/u);

  assert.match(durableGoalSkill, /多来源输入先对齐再汇总/u);

  // 2. development-execution: source-level reconciliation, parallel gap prevention, cross-cutting sweep, verifier re-anchoring & honest UNVERIFIED
  const devSkill = readSkillFile("development-execution", "SKILL.md");
  const devBoundaries = readSkillFile("development-execution", "references/engineering-boundaries.md");
  const devRuntime = readSkillFile("development-execution", "references/runtime-verification.md");

  for (const [label, text] of [
    ["development-execution/SKILL.md", devSkill],
    ["development-execution/references/runtime-verification.md", devRuntime],
  ]) {
    assert.match(text, /源码级逐条映射落地/u, `${label} missing source-level reference mapping`);
    assert.match(text, /禁止只看方案一句话摘要凭记忆重写/u, `${label} missing anti-summary-rewrite rule`);
  }

  for (const [label, text] of [
    ["development-execution/SKILL.md", devSkill],
    ["development-execution/references/engineering-boundaries.md", devBoundaries],
  ]) {
    assert.match(text, /并行.*防夹缝|落入并行.*边界夹缝/u, `${label} missing parallel shared-component gap guard`);
    assert.match(text, /公共\/共享组件.*owner.*显式指派/u, `${label} missing explicit shared-component owner assignment`);
    assert.match(text, /全仓横切替换.*单一收口方/u, `${label} missing single owner for cross-cutting replacements`);
    assert.match(text, /全仓检索\s*\+\s*明确例外清单/u, `${label} missing repo-wide search + exception list sweep`);
  }

  for (const [label, text] of [
    ["development-execution/SKILL.md", devSkill],
    ["development-execution/references/engineering-boundaries.md", devBoundaries],
    ["development-execution/references/runtime-verification.md", devRuntime],
  ]) {
    assert.match(text, /回锚上游.*参考源\s*diff/u, `${label} missing verifier upstream reference diff re-anchoring`);
    assert.match(text, /非默认边界态/u, `${label} missing non-default boundary state verification`);
    assert.match(text, /单独标.*`UNVERIFIED`.*严禁并入\s*`PASS`/u, `${label} missing strict UNVERIFIED separation from PASS`);
  }

  // 3. development-execution/references/runtime-verification.md: risk-category-triggered frame/memory regression
  assert.match(devRuntime, /高渲染风险类别/u);
  assert.match(devRuntime, /切页\/导航转场/u);
  assert.match(devRuntime, /重型抽屉或长列表/u);
  assert.match(devRuntime, /原生\/画布合成层进出/u);
  assert.match(devRuntime, /手势驱动控件/u);
  assert.match(devRuntime, /弹键盘输入层/u);
  assert.match(devRuntime, /整页主题切换/u);
  assert.match(devRuntime, /帧级\/内存回归核销/u);
  assert.match(devRuntime, /不对普通文案.*纯静态改动执行重型性能采集/u);

  // 3b. development-execution: DAG scheduling, fat-worker splitting, GUI exclusivity, Stage 2/3 dedup + batching, parallel Verifier + async wait, static shift-left
  for (const [label, text] of [
    ["development-execution/SKILL.md", devSkill],
    ["development-execution/references/engineering-boundaries.md", devBoundaries],
  ]) {
    assert.match(text, /真实依赖\s*DAG\s*排程/u, `${label} missing DAG scheduling`);
    assert.match(text, /零文件重叠且零接口依赖的独立轨/u, `${label} missing independent track parallel launch`);
    assert.match(text, /拆分胖\s*Worker/u, `${label} missing fat worker splitting rule`);
    assert.match(text, /Coordinator\s*单一独占复用/u, `${label} missing Coordinator exclusive GUI ownership`);
    assert.match(text, /严禁各实施\s*Worker\s*各自私开\s*GUI\s*窗口/u, `${label} missing ban on worker private GUI windows`);
    assert.match(text, /严禁每波次重复执行完整多模式\s*GUI\s*巡检/u, `${label} missing lightweight wave gate boundary`);
    assert.match(text, /立即并行派发只读\s*Verifier/u, `${label} missing parallel Verifier after push`);
    assert.match(text, /严禁每\s*30[–-]60\s*秒高频空轮询/u, `${label} missing async wait anti-polling discipline`);
    assert.match(text, /沉淀为秒级静态检查脚本前移到\s*Stage\s*0[–-]1/u, `${label} missing Stage 0-1 static shift-left`);
  }

  for (const [label, text] of [
    ["development-execution/SKILL.md", devSkill],
    ["development-execution/references/runtime-verification.md", devRuntime],
  ]) {
    assert.match(text, /1\s*份受控批量自动化脚本/u, `${label} missing single controlled batch automation script rule`);
    assert.match(text, /禁止每点一个控件走一轮\s*LLM\s*往返/u, `${label} missing ban on per-click LLM round-trips`);
    assert.match(text, /Stage\s*3\s*真实目标设备\/环境可用且即将验收时/u, `${label} missing Stage 2 vs Stage 3 dedup condition`);
    assert.match(text, /模拟器已知平台盲区/u, `${label} missing immediate SIMULATOR_ONLY transfer on simulator blind spots`);
    assert.match(text, /Stage\s*3\s*不可用\/受阻时/u, `${label} missing Stage 3 unavailable fallback guardrail`);
  }

  const durableGoalTech = readSkillFile("durable-goal", "references/technical-implementation.md");
  assert.match(durableGoalTech, /真实依赖\s*DAG/u);
  assert.match(handoffAgy, /真实依赖\s*DAG\s*排程/u);
  assert.match(handoffAgy, /Coordinator\s*单一独占复用/u);
  assert.match(handoffAgy, /立即并行派发\s*`@verifier`/u);

  // 3c. Durable Context active deletion + verified anti-misdeletion alignment
  const researchSkill = readSkillFile("solution-research", "SKILL.md");
  for (const [label, text] of [
    ["handoff/SKILL.md", handoffSkill],
    ["durable-goal/SKILL.md", durableGoalSkill],
    ["solution-research/SKILL.md", researchSkill],
  ]) {
    assert.match(text, /对照代码与当前事实核实前提确已失效/u, `${label} missing verified precondition check before deleting Context`);
    assert.match(text, /context\.toml/u, `${label} missing context.toml cleanup when deleting empty Context file`);
    assert.match(text, /被否决方案.*活坑点|活坑点.*被否决方案/u, `${label} missing living rejected-options/gotchas preservation boundary`);
    assert.match(text, /拿不准.*保留|拿不准.*不.*猜删/u, `${label} missing retain-when-uncertain guardrail`);
  }
  assert.match(handoffSkill, /role\s*=\s*"archive"/u);
  assert.match(durableGoalSkill, /role\s*=\s*"archive"/u);
  assert.match(durableGoalSkill, /唯一方案.*耐久 Context.*不保留“旧选择已取代”/u);
  assert.match(durableGoalTech, /核实前提确已失效的旧架构约束同步原地删除/u);
  assert.match(devSkill, /经核实已由可执行静态检查\/类型\/测试完整兜底后，顺手原地删除\s*Context\s*中对应的冗余文字表述/u);
  assert.match(devSkill, /不要搬进源码注释/u);
  assert.match(devBoundaries, /经核实已由可执行检查\/类型\/测试完整兜底后，顺手删除\s*Context\s*对应冗余文字/u);

  // 3d. Lightweight design-to-dev visual fidelity loop (ref-shots retention, conditional dev-skill auto-load, side-by-side visual diff)

  assert.match(handoffSkill, /条件自启动开发规范/u);
  assert.match(handoffSkill, /无须用户另行手动调用技能/u);
  assert.match(handoffSkill, /动手修改第一行业务代码前必须先实读并遵循\s*`development-execution`/u);
  assert.match(handoffSkill, /严禁误当临时草稿清理/u);
  assert.match(handoffAgy, /条件自启动开发规范/u);
  assert.match(handoffAgy, /无须用户另行手动调用技能/u);
  assert.match(handoffAgy, /双图并排找茬/u);

  assert.match(devSkill, /改样式前先扫一眼改动页原型终稿图/u);
  assert.match(devSkill, /顺手为本轮改动页各存\s*1\s*张实装图/u);
  assert.match(devSkill, /直接在同一次\s*Verifier\s*核销内把改动页的原型终稿图与\s*Stage\s*2\s*实装图成对并排看图找茬/u);
  assert.match(devRuntime, /动手改样式前先看一眼该改动页的原型终稿参考图/u);
  assert.match(devRuntime, /改动页「原型终稿图 vs 实装图」并排一眼找茬/u);
  assert.match(devRuntime, /不为全量普通控件维护跨端易碎的机械数值映射表/u);
});

// design-resource: wording is free to evolve; behaviour is protected by globally unique SSOT guard tags (presence),
// structure, dual-track budgets, anti-stitching & exam-leak guards, anchor integrity, protocol vocabulary and runnable tools.
// Behavioural quality is measured by evals/design-resource (L1 logic unit tests + L2 holdout blind tests).
const DESIGN_GUARDS = {
  "SKILL.md": [
    "mindset",
    "independent-thinking",
    "decoupled-execution",
    "tier-routing",
    "design-system-first",
    "unbind-sketch",
    "chain",
    "experience-goal",
    "silhouette-gate",
    "stop-points",
    "five-line-lock",
    "perf-three-light",
    "drawer-routing",
  ],
  "references/verification.md": [
    "phase-routing",
    "gate1-capture",
    "lint-c",
    "tool-parity",
    "gate2-blind-review",
    "benchmark-side-by-side",
    "parallel-review",
    "user-trial",
    "no-swallow",
    "freeze-and-fuse",
    "blind-7q",
  ],
  "references/framing-and-conflict.md": [
    "tier-conflict-align",
    "experience-goal-derive",
  ],
  "references/design-reasoning.md": [
    "goal-routing",
    "logic-funnel",
    "product-logic-solve",
    "info-scent",
    "context-switcher-top",
  ],
  "references/design-reasoning-visual.md": [
    "feel-form-map",
    "aesthetic-space",
    "visual-form-encoding",
    "t1-t2-weight",
    "focus-context-split",
    "syntax-converge",
    "input-receipt-split",
    "layout-order",
    "surface-topology",
    "color-derivation",
  ],
  "references/ui-compilation.md": ["ui-compilation-ir"],
  "references/design-method.md": ["requirement-abc", "copy-anti-report", "benchmark-research", "evidence-level"],
  "references/project-setup.md": [
    "primitive-ledger",
    "design-system-ssot",
    "project-goals",
    "decision-ledger",
    "session-card",
  ],
  "references/adoption.md": [
    "adopt-closure",
    "ref-shots",
    "reuse-first-scan",
    "full-evolution",
    "fold-in",
    "delivery-split",
    "tiered-receipt",
  ],
};

// Verbatim eval prompt/feedback phrases that must never leak back into generic skills/design-resource/** files.
const FORBIDDEN_EVAL_LEAK_RE =
  /离开喧嚣两日|住进山林与光影里|择一处静谧建筑|2026\s*春夏|NH920|栖居|\bOB-0[1-9]\b|\bL1-0[1-7]\b|马拉松配速|补给站|关门时间|产科门诊|医疗候诊|过号|产检|准妈妈|峰谷电费|能耗复盘|空调待机|胶片校色|专业校色|暗房|把一整句无关紧要的说明文字做成大号黑体加粗|纸质书|暖米纸\s*[+/／、与和]\s*深松绿|暖纸松绿|黑曜炭\s*[+/／、与和]\s*香槟金|黑胶唱片|品相评级签|压片编号|晚高峰|临时甩站|末班车|车厢拥挤度|浓缩咖啡机|9\s*bar|预浸泡|萃出液重|粉水比|拉丝黄铜|电车|超充|续航余量|杭瑞|黄山|昱岭关|迎宾茶点|点选实时预演|按耗时排序|可即时确认|随时可恢复|写入审计日志|老墨绿|工地土黄|松间白院|莫干山|阳澄湖服务区|芳茂山|窦庄|checkout-api/u;

// Anti-pollution guard: block rigid industry-to-skin hard bans from creeping back into generic skill docs.
const FORBIDDEN_RIGID_SKIN_BAN_RE =
  /(?:建筑民宿|精品酒店|家居零售|摄影画廊)[^\n。；;]{0,36}(?:一律|绝不误套|绝不用|严禁)|(?:一律|绝不误套|绝不用|严禁)[^\n。；;]{0,36}(?:建筑民宿|精品酒店|家居零售|摄影画廊)/u;

// Abstract logic engines must stay pure causal mechanisms: zero author names, zero brand names, zero raw hex codes.
const ABSTRACT_LOGIC_FORBIDDEN_RE =
  /\b(?:Albers|Itten|Arnheim|Garner|Treisman|Wolfe|Bertin|Munzner|Helmholtz|Kohlrausch|Fairchild|PCCS|Bezold|Rubin|Wagemans|Rosenholtz|Piepenbrock|Kobayashi|Nayatani|Skau|Kosara|Spence|Lewandowsky|Radix|Material\s*3|Apple|Airbnb|Flighty|Copilot|Linear|Stripe|Wise|Monzo|Braun|Aesop|Notion|Figma|Calm|Headspace|Things\s*3|Cooper|Norman|Gerstner|Lavie|Tractinsky|Rams|Hoober|Fritsch|Carlson|Comeau|PassKit|Wallet|Anthropic)\b|#[0-9a-fA-F]{3,8}\b/iu;

// Anti-stitching bullet ratchet (target <=250 non-ws chars; hard default ceiling <=600 for untouched legacy drawers;
// refactored files ratchet strictly <=260 and cannot grow upward).
const DEFAULT_MAX_BULLET_CHARS = 600;
const FILE_BULLET_CAP_OVERRIDES = {
  "SKILL.md": 300,
  "references/adoption.md": 260,
  "references/project-setup.md": 260,
  "references/framing-and-conflict.md": 260,
  "references/design-reasoning.md": 260,
  "references/design-reasoning-visual.md": 260,
  "references/visual-language.md": 260,
  "references/layout-typography.md": 260,
  "references/color-systems.md": 260,
  "references/color-palettes.md": 260,
  "references/patterns-data-forms.md": 260,
  "references/ui-compilation.md": 260,
  "references/execution-flow.md": 260,
};
// Strong prohibition density cap (per 1,000 non-ws chars; tightened ratchet including 一律).
const MAX_PROHIBITION_PER_1K = 2.0;
const STRONG_PROHIBITION_RE = /严禁|绝不|切勿|不得|禁止|一律/gu;
// Blind-review 7-question block hard volume ceiling (prevents re-bloating into a historical bug checklist).
const BLIND_7Q_MAX_CHARS = 1100;
// Dual-track runtime core base ceiling (SKILL.md + 2 reasoning engines + visual-language + ui-compilation + verification).
const CORE_RUNTIME_BASE_FILES = [
  "SKILL.md",
  "references/design-reasoning.md",
  "references/design-reasoning-visual.md",
  "references/visual-language.md",
  "references/ui-compilation.md",
  "references/verification.md",
];
const CORE_RUNTIME_BASE_CAP = 42000;

// Per-file anti-bloat caps (prevent monolithic files / "read 1, get 3 irrelevant" context bloat,
// NOT a cap on total knowledge volume — split drawers along task boundaries rather than lossily compressing).
const DESIGN_BUDGETS = {
  "SKILL.md": 6500,
  "references/framing-and-conflict.md": 10000,
  "references/design-reasoning.md": 12000,
  "references/design-reasoning-visual.md": 12000,
  "references/design-method.md": 12000,
  "references/verification.md": 10000,
  "references/project-setup.md": 10000,
  "references/adoption.md": 12000,
  "references/patterns.md": 12000,
  "references/patterns-data-forms.md": 12000,
  "references/patterns-surfaces.md": 12000,
  "references/visual-language.md": 12000,
  "references/color-systems.md": 12000,
  "references/color-palettes.md": 12000,
  "references/layout-typography.md": 12000,
  "references/motion.md": 12000,
  "references/ui-compilation.md": 10000,
  "references/execution-flow.md": 10000,
};
// Core knowledge references must stay 100% free of execution-layer orchestration coupling.
const CORE_KERNEL_REFERENCE_FILES = [
  "references/framing-and-conflict.md",
  "references/design-reasoning.md",
  "references/design-reasoning-visual.md",
  "references/visual-language.md",
  "references/layout-typography.md",
  "references/color-systems.md",
  "references/color-palettes.md",
  "references/patterns.md",
  "references/patterns-data-forms.md",
  "references/patterns-surfaces.md",
  "references/motion.md",
  "references/design-method.md",
  "references/project-setup.md",
  "references/adoption.md",
  "references/ui-compilation.md",
];
const KERNEL_FORBIDDEN_ORCHESTRATION_RE = /(?:slice-context\.mjs|slice-map\.json|execution-flow\.md|工位\s*[1234]|三工位|\bsubagent\b)/iu;
const COLD_REFERENCE_FILES = new Set(["references/sources.md", "references/reference-routing.md"]);

const stripHtmlComments = (s) => s.replace(/<!--[\s\S]*?-->/gu, "");
const countNonWs = (s) => [...stripHtmlComments(s).replace(/\s+/gu, "")].length;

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
    if (/^\s*(```|~~~)/u.test(line)) {
      inFence = !inFence;
      continue;
    }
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

test("design-resource keeps guard tags, structure, budgets, anchors, vocabulary and bundled tools intact", async () => {
  const skills = await loadPackagedSkills(REPO_ROOT);
  const skill = skills.find((s) => s.name === "design-resource");
  assert.ok(skill, "Missing design-resource skill");
  const read = (rel) => {
    const file = skill.files.find((f) => f.relative === rel);
    assert.ok(file, `Missing design-resource/${rel}`);
    return file.data.toString("utf8");
  };

  // 1. Guard tags: globally unique SSOT ownership across DESIGN_GUARDS; every registered guard present exactly once in its owner file; no unregistered/typo guards anywhere.
  const guardOwners = new Map();
  for (const [ownerFile, ids] of Object.entries(DESIGN_GUARDS)) {
    for (const id of ids) {
      assert.ok(
        !guardOwners.has(id),
        `Duplicate guard "${id}" registered in both ${guardOwners.get(id)} and ${ownerFile}; each guard must live solely in its SSOT owner file`,
      );
      guardOwners.set(id, ownerFile);
    }
  }
  const guardRe = /<!--\s*guard:([a-z0-9-]+)\s*-->/gu;
  for (const file of skill.files) {
    if (!file.relative.endsWith(".md")) continue;
    const text = file.data.toString("utf8");
    const allowed = new Set(DESIGN_GUARDS[file.relative] ?? []);
    const counts = new Map();
    for (const m of text.matchAll(guardRe)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
    for (const [id, n] of counts) {
      assert.ok(allowed.has(id), `Unregistered guard "${id}" in design-resource/${file.relative}; register it in DESIGN_GUARDS (core-guard change, align with maintainer)`);
      assert.equal(n, 1, `Guard "${id}" appears ${n} times in design-resource/${file.relative}`);
    }
    for (const id of allowed) {
      assert.ok(counts.has(id), `Missing guard "${id}" in design-resource/${file.relative}; removing a guarded rule requires maintainer alignment`);
    }
  }

  // 1b. Exam-leak & rigid industry-skin-ban guard: verbatim eval prompts/feedback & rigid industry-to-skin bans must never leak into skills/design-resource/**.
  for (const file of skill.files) {
    if (!/\.(md|m?js|json)$/iu.test(file.relative)) continue;
    const text = file.data.toString("utf8");
    const evalLeak = FORBIDDEN_EVAL_LEAK_RE.exec(text);
    assert.equal(
      evalLeak,
      null,
      `Eval prompt/feedback leak ("${evalLeak?.[0]}") in design-resource/${file.relative}; generalize into causal design logic/experience`,
    );
    if (file.relative.endsWith(".md") && !file.relative.startsWith("references/upstream/") && !COLD_REFERENCE_FILES.has(file.relative)) {
      const skinBan = FORBIDDEN_RIGID_SKIN_BAN_RE.exec(stripHtmlComments(text));
      assert.equal(
        skinBan,
        null,
        `Rigid industry-to-skin hard ban ("${skinBan?.[0]}") in design-resource/${file.relative}; replace with continuous optical/contextual causal logic`,
      );
    }
  }

  // 1c. Abstract logic purity guard: zero author names, brand names, or raw hexes in abstract logic engines.
  for (const rel of ["references/design-reasoning.md", "references/design-reasoning-visual.md", "references/framing-and-conflict.md"]) {
    const plain = stripHtmlComments(read(rel)).replace(/\]\([^)]*\)/gu, "]()");
    const hit = ABSTRACT_LOGIC_FORBIDDEN_RE.exec(plain);
    assert.equal(
      hit,
      null,
      `Abstract logic layer violation ("${hit?.[0]}") in design-resource/${rel}; move author/brand citations to sources.md or experience drawers`,
    );
  }

  // 1d. Plane decoupling guard: core professional-kernel reference docs must stay completely free of execution-layer orchestration terms.
  for (const rel of CORE_KERNEL_REFERENCE_FILES) {
    const plain = stripHtmlComments(read(rel));
    const hit = KERNEL_FORBIDDEN_ORCHESTRATION_RE.exec(plain);
    assert.equal(
      hit,
      null,
      `Execution-layer coupling leak ("${hit?.[0]}") in core kernel doc design-resource/${rel}; keep orchestration solely in SKILL.md, references/execution-flow.md, and scripts/slice-*`,
    );
  }

  // 2. Skeleton: two-stage chain (with 3-layer Design Programme), Step 1–6 in order, line budget, character budgets (HTML comments excluded),
  //    and every substantive section in abstract reasoning engines carries an explicit pointer to its downstream landing.
  const skillMd = read("SKILL.md");
  const framingMd = read("references/framing-and-conflict.md");
  const reasoningMd = read("references/design-reasoning.md");
  const reasoningVisualMd = read("references/design-reasoning-visual.md");
  const projectSetupMd = read("references/project-setup.md");
  assert.match(skillMd, /^---\r?\nname: design-resource\r?\ndescription: .*产品目标 → 体验目标 → 项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）.*（产品目标 \+ 体验目标 \+ 项目设计程序）→ 抽象设计逻辑 → 设计经验/u);
  assert.match(skillMd, /产品目标 → 体验目标 → 项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）[\s\S]*（产品目标 \+ 体验目标 \+ 项目设计程序）→ 抽象设计逻辑/u);
  assert.match(framingMd, /产品目标 → 体验目标 → 项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）[\s\S]*（产品目标 \+ 体验目标 \+ 项目设计程序）→ 抽象设计逻辑 → 设计经验/u);
  assert.match(reasoningMd, /产品目标 → 体验目标 → 项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）[\s\S]*（产品目标 \+ 体验目标 \+ 项目设计程序）→ 抽象设计逻辑 → 设计经验/u);
  assert.match(reasoningVisualMd, /（产品目标 \+ 体验目标 \+ 项目设计程序）→ 抽象设计逻辑 → 设计经验/u);
  assert.match(projectSetupMd, /全站不变量 × 场景可变轴 × 有界局部领域物件豁免区/u);
  for (const [relName, content, minSecs] of [
    ["framing-and-conflict.md", framingMd, 3],
    ["design-reasoning.md", reasoningMd, 4],
    ["design-reasoning-visual.md", reasoningVisualMd, 4],
  ]) {
    const sections = content.split(/^## /mu).slice(1);
    assert.ok(sections.length >= minSecs, `${relName} has unexpectedly few sections (${sections.length})`);
    for (const sec of sections) {
      const title = sec.split(/\r?\n/u, 1)[0].trim();
      if (title === "抽象逻辑与经验层的边界") continue;
      assert.match(
        sec,
        /^→ (?:经验)?落点：.*\[[^\]]+\]\([^)]+\)/mu,
        `${relName} section "## ${title}" is missing a downstream "→ 落点：" / "→ 经验落点：" link (layer-to-layer break)`,
      );
    }
  }
  let lastIdx = -1;
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const idx = skillMd.search(new RegExp(`^### Step ${n}\\b`, "mu"));
    assert.ok(idx > lastIdx, `Step ${n} missing or out of order in design-resource/SKILL.md`);
    lastIdx = idx;
  }
  const skillLines = skillMd.trimEnd().split(/\r?\n/u).length;
  assert.ok(skillLines <= 120, `design-resource/SKILL.md has ${skillLines} lines (> 120)`);
  for (const [rel, budget] of Object.entries(DESIGN_BUDGETS)) {
    const n = countNonWs(read(rel));
    assert.ok(n <= budget, `design-resource/${rel} has ${n} non-whitespace chars (> ${budget} single-file cap; split into focused drawers rather than lossily compressing)`);
  }
  for (const file of skill.files) {
    if (!file.relative.endsWith(".md")) continue;
    if (file.relative.startsWith("references/upstream/") || COLD_REFERENCE_FILES.has(file.relative)) continue;
    const text = file.data.toString("utf8");
    const n = countNonWs(text);
    if (file.relative.startsWith("references/")) {
      const cap = DESIGN_BUDGETS[file.relative] ?? 12000;
      assert.ok(n <= cap, `design-resource/${file.relative} has ${n} non-whitespace chars (> ${cap} single-file cap; split along task boundaries rather than lossily compressing)`);
    }
    // Anti-stitching bullet cap & prohibition-wall density check on hot files.
    const bulletCap = FILE_BULLET_CAP_OVERRIDES[file.relative] ?? DEFAULT_MAX_BULLET_CHARS;
    let inFence = false;
    const lines = text.split(/\r?\n/u);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*(```|~~~)/u.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      if (/^\s*(?:[-*]|\d+\.)\s+/u.test(line)) {
        const bLen = countNonWs(line);
        assert.ok(
          bLen <= bulletCap,
          `design-resource/${file.relative}:${i + 1} has a stitched bullet of ${bLen} non-ws chars (> ${bulletCap} cap); split into atomic bullets (target <=250) or a compact table`,
        );
      }
    }
    const strongProhibitions = (stripHtmlComments(text).match(STRONG_PROHIBITION_RE) || []).length;
    const prohibDensity = (strongProhibitions / Math.max(1, n)) * 1000;
    assert.ok(
      prohibDensity <= MAX_PROHIBITION_PER_1K,
      `design-resource/${file.relative} has ${strongProhibitions} strong prohibitions (${prohibDensity.toFixed(2)}/1k chars > ${MAX_PROHIBITION_PER_1K}); rewrite prohibitions into forward-derivable causal logic`,
    );
  }
  const coreBaseChars = CORE_RUNTIME_BASE_FILES.reduce((sum, rel) => sum + countNonWs(read(rel)), 0);
  assert.ok(
    coreBaseChars <= CORE_RUNTIME_BASE_CAP,
    `design-resource core runtime base is ${coreBaseChars} non-ws chars (> ${CORE_RUNTIME_BASE_CAP} dual-track cap); trim cross-file duplication`,
  );
  const framingLoadChars = ["SKILL.md", "references/framing-and-conflict.md", "references/design-reasoning.md", "references/design-reasoning-visual.md"]
    .reduce((sum, rel) => sum + countNonWs(read(rel)), 0);
  assert.ok(
    framingLoadChars <= 35000,
    `design-resource 0->1 framing load is ${framingLoadChars} non-ws chars (> 35000 target)`,
  );
  for (const [label, combo] of [
    ["visual+color+data", ["SKILL.md", "references/design-reasoning-visual.md", "references/color-systems.md", "references/patterns-data-forms.md"]],
    ["visual+language+color", ["SKILL.md", "references/design-reasoning-visual.md", "references/visual-language.md", "references/color-systems.md"]],
    ["visual+layout+color", ["SKILL.md", "references/design-reasoning-visual.md", "references/layout-typography.md", "references/color-systems.md"]],
  ]) {
    const consultChars = combo.reduce((sum, rel) => sum + countNonWs(read(rel)), 0);
    assert.ok(
      consultChars <= 35000,
      `design-resource pure visual consultation (${label}) load is ${consultChars} non-ws chars (> 35000 target)`,
    );
  }

  // 3. Shared protocol vocabulary stays identical across the files that exchange it.
  const verification = read("references/verification.md");
  const adoption = read("references/adoption.md");
  for (const term of ["[A. 硬伤阻断]", "[B. 体验与高级感提纯]", "方向探索态", "收尾定案态", "Tier S", "Tier M", "Tier L", "scripts/capture.mjs"]) {
    assert.ok(skillMd.includes(term), `SKILL.md missing protocol term ${term}`);
    assert.ok(verification.includes(term), `verification.md missing protocol term ${term}`);
  }
  for (const term of ["[A. 硬伤阻断]", "[B. 体验与高级感提纯]", "SESSION.md", "scripts/annotate.js", ".ref-shots/", "scripts/token-lint.mjs"]) {
    assert.ok(adoption.includes(term), `adoption.md missing protocol term ${term}`);
  }
  for (const term of ["SESSION.md", "scripts/capture.mjs", "scripts/token-lint.mjs", "data-artifact-zone"]) {
    assert.ok(projectSetupMd.includes(term), `project-setup.md missing protocol term ${term}`);
  }

  // 4. Drawer routing: every leaf drawer (and reasoning/framing/setup files) is reachable by an explicit "必读" trigger.
  for (const drawer of [
    "framing-and-conflict.md",
    "design-reasoning.md",
    "design-reasoning-visual.md",
    "layout-typography.md",
    "visual-language.md",
    "patterns.md",
    "patterns-data-forms.md",
    "patterns-surfaces.md",
    "color-systems.md",
    "color-palettes.md",
    "motion.md",
    "design-method.md",
    "project-setup.md",
    "adoption.md",
    "ui-compilation.md",
    "verification.md",
    "execution-flow.md",
  ]) {
    assert.ok(skillMd.includes(`必读 \`${drawer}\``), `SKILL.md routing table missing 必读 \`${drawer}\``);
  }

  // 5. Verbatim blind-review block: exactly 7 numbered questions, image-only (no doc links), dual buckets declared, and compact volume cap (anti-checklist bloat).
  const block = /<!-- blind-7q:start -->([\s\S]*?)<!-- blind-7q:end -->/u.exec(verification);
  assert.ok(block, "verification.md missing blind-7q markers");
  const numbered = [...block[1].matchAll(/^(\d)\.\s+\*\*/gmu)].map((m) => Number(m[1]));
  assert.deepEqual(numbered, [1, 2, 3, 4, 5, 6, 7], "Blind-review block must contain exactly questions 1–7");
  assert.doesNotMatch(block[1], /\]\([^)]*\.md/u, "Blind-review block must not embed doc links (image-only critic, 2-step budget)");
  assert.ok(block[1].includes("[A. 硬伤阻断]") && block[1].includes("[B. 体验与高级感提纯]"));
  const blindChars = countNonWs(block[1]);
  assert.ok(
    blindChars <= BLIND_7Q_MAX_CHARS,
    `verification.md blind-7q block has ${blindChars} non-ws chars (> ${BLIND_7Q_MAX_CHARS} anti-checklist-bloat cap); keep blind review contextual and free of historical bug blacklists`,
  );

  // 6. Anchor integrity across all design-resource markdown (incl. same-file anchors).
  const anchorCache = new Map();
  const anchorsOf = async (abs) => {
    if (!anchorCache.has(abs)) anchorCache.set(abs, collectAnchors(await readFile(abs, "utf8")));
    return anchorCache.get(abs);
  };
  for (const file of skill.files) {
    if (!file.relative.endsWith(".md")) continue;
    const abs = path.join(skill.sourceDir, file.relative);
    const text = file.data.toString("utf8");
    for (const m of text.matchAll(/\]\(([^)\s]+)\)/gu)) {
      const [target, anchor] = m[1].split("#");
      if (anchor === undefined || /^https?:/iu.test(m[1])) continue;
      const targetAbs = target ? path.resolve(path.dirname(abs), target) : abs;
      if (!targetAbs.endsWith(".md")) continue;
      const anchors = await anchorsOf(targetAbs);
      assert.ok(anchors.has(decodeURIComponent(anchor)), `Broken anchor in design-resource/${file.relative}: ${m[1]}`);
    }
  }

  // 7. Bundled tools exist, parse, stay generic, and the capture/slicer CLIs work offline (--help / --dry-run / --validate).
  const leakRe = /微信|wechat|wxss|wxml|miniprogram|<map>|starward/iu;
  for (const rel of ["scripts/capture.mjs", "scripts/token-lint.mjs", "scripts/slice-context.mjs", "scripts/annotate.js"]) {
    const text = read(rel);
    assert.equal(leakRe.exec(text), null, `Project/framework-specific leak in design-resource/${rel}`);
    const check = spawnSync(process.execPath, ["--check", path.join(skill.sourceDir, rel)], { encoding: "utf8", windowsHide: true });
    assert.equal(check.status, 0, `node --check failed for ${rel}: ${check.stderr}`);
  }
  const sliceMapText = read("scripts/slice-map.json");
  assert.equal(leakRe.exec(sliceMapText), null, "Project/framework-specific leak in design-resource/scripts/slice-map.json");
  assert.doesNotThrow(() => JSON.parse(sliceMapText), "scripts/slice-map.json must be valid JSON");

  const slicer = path.join(skill.sourceDir, "scripts", "slice-context.mjs");
  const slHelp = spawnSync(process.execPath, [slicer, "--help"], { encoding: "utf8", windowsHide: true });
  assert.equal(slHelp.status, 0, `slice-context.mjs --help failed: ${slHelp.stderr}`);
  assert.match(slHelp.stdout, /--validate/u);
  assert.match(slHelp.stdout, /--stage/u);
  const slNoArgs = spawnSync(process.execPath, [slicer], { encoding: "utf8", windowsHide: true });
  assert.equal(slNoArgs.status, 2, `slice-context.mjs without args should exit 2, got ${slNoArgs.status}`);
  const slList = spawnSync(process.execPath, [slicer, "--list"], { encoding: "utf8", windowsHide: true });
  assert.equal(slList.status, 0, `slice-context.mjs --list failed: ${slList.stderr}`);
  assert.ok(JSON.parse(slList.stdout).stages.build, "slice-context.mjs --list must list build stage");
  for (const badArgs of [
    ["--stage", "bogus"],
    ["--stage", "frame", "--device", "mobile"],
    ["--stage", "build", "--device", "watch"],
    ["--stage", "build", "--polarity", "neon"],
    ["--stage", "build", "--features", "nonexistent"],
  ]) {
    const badRes = spawnSync(process.execPath, [slicer, ...badArgs], { encoding: "utf8", windowsHide: true });
    assert.equal(badRes.status, 2, `slice-context.mjs ${badArgs.join(" ")} must exit 2, got ${badRes.status}`);
  }
  const slVal = spawnSync(process.execPath, [slicer, "--validate"], { encoding: "utf8", windowsHide: true });
  assert.equal(slVal.status, 0, `slice-context.mjs --validate failed (broken slice-map heading?):\n${slVal.stderr}${slVal.stdout}`);
  const slOutDir = await createTempDir("wf-slice-out-");
  try {
    const outFile = path.join(slOutDir, "frame.md");
    const outRes = spawnSync(process.execPath, [slicer, "--stage", "frame", "--out", outFile], { encoding: "utf8", windowsHide: true });
    assert.equal(outRes.status, 0, `slice-context.mjs --out failed: ${outRes.stderr}`);
    const outMeta = JSON.parse(outRes.stdout);
    assert.equal(outMeta.out, outFile);
    assert.ok((await readFile(outFile, "utf8")).includes("从产品目标推导体验目标"));
  } finally {
    await cleanupTempDir(slOutDir);
  }
  for (const [args, maxBudget, mustContain, mustNotContain] of [
    [["--stage", "frame"], 18000, ["从产品目标推导体验目标", "信息设计"], ["暗色模式 5 角色", "execution-flow.md"]],
    [
      ["--stage", "build", "--device", "desktop", "--polarity", "light-warm", "--features", "form,filter,modal"],
      22000,
      ["亮色模式 5 角色", "8 套场景布局构图骨架", "未装入书架目录"],
      ["暗色模式 5 角色", "移动端 390px 竖屏构图", "execution-flow.md", "verification.md"],
    ],
    [
      ["--stage", "build", "--device", "mobile", "--polarity", "dark", "--features", "svg-micro,state-feedback"],
      22000,
      ["暗色模式 5 角色", "移动端 390px 竖屏构图", "纯内联 SVG 高频微图形精确工艺"],
      ["亮色模式 5 角色", "8 套场景布局构图骨架", "execution-flow.md", "verification.md"],
    ],
    [["--stage", "critique"], 2000, ["盲审 7 问"], ["暗色模式 5 角色", "亮色模式 5 角色"]],
    [["--stage", "consult-visual", "--polarity", "dark"], 18000, ["暗色模式 5 角色"], ["亮色模式 5 角色"]],
    [["--stage", "consult-product"], 18000, ["前三层核对与冲突对齐"], ["暗色模式 5 角色", "高频视觉与几何工艺"]],
  ]) {
    const jsonRes = spawnSync(process.execPath, [slicer, ...args, "--json"], { encoding: "utf8", windowsHide: true });
    assert.equal(jsonRes.status, 0, `slice-context.mjs ${args.join(" ")} --json failed: ${jsonRes.stderr}`);
    const meta = JSON.parse(jsonRes.stdout);
    assert.ok(meta.nonWsChars > 0 && meta.nonWsChars <= maxBudget, `Slice ${args.join(" ")} chars=${meta.nonWsChars} exceeded cap ${maxBudget}`);
    assert.equal(meta.overBudget, false, `Slice ${args.join(" ")} flagged overBudget`);
    const mdRes = spawnSync(process.execPath, [slicer, ...args], { encoding: "utf8", windowsHide: true });
    assert.equal(mdRes.status, 0, `slice-context.mjs ${args.join(" ")} markdown failed: ${mdRes.stderr}`);
    const [mainBody, escapeCatalog = ""] = mdRes.stdout.split(/^## 未装入书架目录/mu);
    for (const kw of mustContain) {
      assert.ok(mdRes.stdout.includes(kw), `Slice ${args.join(" ")} missing expected content: ${kw}`);
    }
    for (const kw of mustNotContain) {
      assert.ok(!mainBody.includes(kw), `Slice ${args.join(" ")} main body leaked excluded content: ${kw}`);
      if (kw === "execution-flow.md" || kw === "verification.md") {
        assert.ok(!escapeCatalog.includes(kw), `Slice ${args.join(" ")} escape catalog leaked excluded doc: ${kw}`);
      }
    }
  }
  const capture = path.join(skill.sourceDir, "scripts", "capture.mjs");
  const help = spawnSync(process.execPath, [capture, "--help"], { encoding: "utf8", windowsHide: true });
  assert.equal(help.status, 0, `capture.mjs --help failed: ${help.stderr}`);
  assert.match(help.stdout, /--ledger/u, "capture.mjs --help must document --ledger contract validation");
  assert.match(help.stdout, /assert/u, "capture.mjs --help must document the assert step for settled decisions");
  assert.match(help.stdout, /Minimal scenes\.json/u, "capture.mjs --help must include a minimal scenes.json example");
  assert.match(help.stdout, /"clip"/u, "capture.mjs --help must document clip selector usage");
  assert.match(help.stdout, /waitFor.*click.*fill.*press.*scroll.*hover.*wait.*eval.*assert/su, "capture.mjs --help must document all step keywords");
  // Ensure the copy-paste Minimal scenes.json printed by --help itself passes --dry-run (no schema drift)
  const helpJsonMatch = /Minimal scenes\.json:\r?\n([\s\S]*?)\r?\n\r?\nScene keys:/u.exec(help.stdout);
  assert.ok(helpJsonMatch, "capture.mjs --help Minimal scenes.json block must be extractable");
  const helpCfgDir = await createTempDir("wf-capture-help-");
  try {
    const helpCfgPath = path.join(helpCfgDir, "scenes.json");
    await writeFile(helpCfgPath, helpJsonMatch[1], "utf8");
    const dryHelp = spawnSync(process.execPath, [capture, "--config", helpCfgPath, "--dry-run"], { encoding: "utf8", windowsHide: true });
    assert.equal(dryHelp.status, 0, `Minimal scenes.json from capture.mjs --help failed --dry-run: ${dryHelp.stderr}${dryHelp.stdout}`);
  } finally {
    await cleanupTempDir(helpCfgDir);
  }
  const tokenLint = path.join(skill.sourceDir, "scripts", "token-lint.mjs");
  const tlHelp = spawnSync(process.execPath, [tokenLint, "--help"], { encoding: "utf8", windowsHide: true });
  assert.equal(tlHelp.status, 0, `token-lint.mjs --help failed: ${tlHelp.stderr}`);
  assert.match(tlHelp.stdout, /--fail-on-raw/u, "token-lint.mjs --help must document --fail-on-raw quick usage");
  assert.match(tlHelp.stdout, /--surface/u, "token-lint.mjs --help must document --surface hygiene audit");
  assert.match(tlHelp.stdout, /--fail-on-hygiene/u, "token-lint.mjs --help must document --fail-on-hygiene");
  assert.match(tlHelp.stdout, /feTurbulence/u, "token-lint.mjs --help must document feTurbulence noise filter check");
  const tlNoArgs = spawnSync(process.execPath, [tokenLint], { encoding: "utf8", windowsHide: true });
  assert.equal(tlNoArgs.status, 2, `token-lint.mjs without paths should exit 2, got ${tlNoArgs.status}`);
  const fixture = path.join(REPO_ROOT, "tests", "fixtures", "design-capture", "scenes.json");
  const dry = spawnSync(
    process.execPath,
    [capture, "--config", fixture, "--dry-run", "--browser", path.join(os.tmpdir(), "no-such-browser.exe")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(dry.status, 0, `capture.mjs --dry-run should validate config without a browser: ${dry.stderr}${dry.stdout}`);
  const badConfigDir = await createTempDir("wf-capture-bad-");
  try {
    const bad = path.join(badConfigDir, "scenes.json");
    await writeFile(bad, JSON.stringify({ scenes: [{ steps: [{ click: 1 }] }] }), "utf8");
    const res = spawnSync(process.execPath, [capture, "--config", bad, "--dry-run"], { encoding: "utf8", windowsHide: true });
    assert.equal(res.status, 2, `capture.mjs should reject an invalid config with exit 2, got ${res.status}`);

    // Offline --ledger schema validation + pre-code static contradiction detection
    const okLedger = path.join(badConfigDir, "ledger-ok.json");
    await writeFile(
      okLedger,
      JSON.stringify({
        version: 1,
        stage: { noScroll: true, polarity: "light", forbidFakeStatusBar: true, maxEnclosedBoxes: 1 },
        slots: [{ id: "cta", selector: "[data-primary-cta]", role: "action", surface: "solid-heavy", scenes: ["2-alert"] }],
        states: { "1-normal": { requiresAction: false }, "2-alert": { requiresAction: true } },
      }),
      "utf8",
    );
    const okLedRes = spawnSync(process.execPath, [capture, "--ledger", okLedger, "--dry-run"], { encoding: "utf8", windowsHide: true });
    assert.equal(okLedRes.status, 0, `Valid --ledger --dry-run must exit 0: ${okLedRes.stderr}${okLedRes.stdout}`);

    const conflictLedger = path.join(badConfigDir, "ledger-conflict.json");
    await writeFile(
      conflictLedger,
      JSON.stringify({
        version: 1,
        slots: [{ id: "cta", selector: "[data-primary-cta]", role: "action", surface: "solid-heavy" }],
        states: { "1-normal": { requiresAction: false } },
      }),
      "utf8",
    );
    const conflictRes = spawnSync(process.execPath, [capture, "--ledger", conflictLedger, "--dry-run"], { encoding: "utf8", windowsHide: true });
    assert.equal(conflictRes.status, 1, `Pre-code static conflict (requiresAction=false + solid-heavy action) must exit 1: ${conflictRes.stdout}`);
    assert.match(conflictRes.stdout, /ledger-static-conflict/u);

    const badLedger = path.join(badConfigDir, "ledger-bad.json");
    await writeFile(badLedger, JSON.stringify({ version: 99, geometry: [{ relation: "bogus" }] }), "utf8");
    const badLedRes = spawnSync(process.execPath, [capture, "--ledger", badLedger, "--dry-run"], { encoding: "utf8", windowsHide: true });
    assert.equal(badLedRes.status, 2, `Invalid --ledger schema must exit 2, got ${badLedRes.status}`);

    const badPolLedger = path.join(badConfigDir, "ledger-bad-pol.json");
    await writeFile(badPolLedger, JSON.stringify({ version: 1, states: { "1-normal": { polarity: "neon" } } }), "utf8");
    const badPolRes = spawnSync(process.execPath, [capture, "--ledger", badPolLedger, "--dry-run"], { encoding: "utf8", windowsHide: true });
    assert.equal(badPolRes.status, 2, `Invalid states.<scene>.polarity must exit 2, got ${badPolRes.status}`);
    assert.match(badPolRes.stderr, /polarity must be "light" \| "dark"/u);

    const badStateFields = path.join(badConfigDir, "ledger-bad-state-fields.json");
    await writeFile(
      badStateFields,
      JSON.stringify({
        version: 1,
        focusGroups: [{ item: "[data-item]", maxActiveLines: 0, minContrastChannels: 5 }],
        states: {
          "1-normal": { allowScroll: "yes", maxEnclosedBoxes: -1, primaryCta: 42, maxAnchorShiftPx: -3 },
        },
      }),
      "utf8",
    );
    const badSfRes = spawnSync(process.execPath, [capture, "--ledger", badStateFields, "--dry-run"], { encoding: "utf8", windowsHide: true });
    assert.equal(badSfRes.status, 2, `Invalid states.<scene> / focusGroups fields must exit 2, got ${badSfRes.status}`);
    assert.match(badSfRes.stderr, /maxActiveLines must be an integer >= 1/u);
    assert.match(badSfRes.stderr, /minContrastChannels must be an integer 1\.\.3/u);
    assert.match(badSfRes.stderr, /allowScroll must be boolean/u);
    assert.match(badSfRes.stderr, /maxEnclosedBoxes must be a non-negative integer/u);
    assert.match(badSfRes.stderr, /primaryCta must be string/u);
    assert.match(badSfRes.stderr, /maxAnchorShiftPx must be >= 0/u);
  } finally {
    await cleanupTempDir(badConfigDir);
  }

  // 8. Root repo contract (repo-wide scope + mandatory skill-doc pointers) & unified design-resource docs/ folder stay aligned
  //    and strictly outside packaged runtime skill files.
  const repoAgentsMd = await readFile(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
  assert.equal(leakRe.exec(repoAgentsMd), null, "Project/framework-specific leak in AGENTS.md");
  assert.match(repoAgentsMd, /脚本优先与前置结构化原则/u);
  assert.match(repoAgentsMd, /绝不硬搞脚本/u);
  assert.match(repoAgentsMd, /迭代防过拟合与评测实事求是/u);
  assert.match(repoAgentsMd, /熟题与生题分账/u);
  assert.match(repoAgentsMd, /docs\/design-resource\/README\.md/u);
  assert.match(repoAgentsMd, /docs\/design-resource\/anti-degradation\.md/u);
  assert.match(repoAgentsMd, /docs\/design-resource\/architecture\.md/u);
  assert.doesNotMatch(
    repoAgentsMd,
    /^#{2,4}\s*(?:变更范围与防劣化分档|核心架构与护栏变更门禁)/mu,
    "design-resource-specific anti-degradation sections belong in docs/design-resource/anti-degradation.md, not repo-level AGENTS.md",
  );

  // Legacy split doc paths must be cleanly retired after consolidation into docs/design-resource/
  assert.equal(await lstatOrNull(path.join(REPO_ROOT, "docs", "design-resource-anti-degradation.md")), null, "Legacy docs/design-resource-anti-degradation.md must be retired");
  assert.equal(await lstatOrNull(path.join(REPO_ROOT, "docs", "design-resource-architecture.md")), null, "Legacy docs/design-resource-architecture.md must be retired");

  const docsReadme = await readFile(path.join(REPO_ROOT, "docs", "design-resource", "README.md"), "utf8");
  assert.equal(leakRe.exec(docsReadme), null, "Project/framework-specific leak in docs/design-resource/README.md");
  assert.match(docsReadme, /anti-degradation\.md/u);
  assert.match(docsReadme, /architecture\.md/u);
  assert.match(docsReadme, /每次修改或更新.*必须先完整阅读/u);
  assert.match(docsReadme, /最大化主体专业内核的逻辑生效性/u);

  const antiDegDoc = await readFile(path.join(REPO_ROOT, "docs", "design-resource", "anti-degradation.md"), "utf8");
  assert.equal(leakRe.exec(antiDegDoc), null, "Project/framework-specific leak in docs/design-resource/anti-degradation.md");
  assert.match(antiDegDoc, /1–5 层全链统一的「设计逻辑定义约束」/u);
  assert.match(antiDegDoc, /去禁令正向推导/u);
  assert.match(antiDegDoc, /正向可推导测试（去禁令检测/u);
  assert.match(antiDegDoc, /变更范围与防劣化分档/u);
  assert.match(antiDegDoc, /核心架构与护栏变更门禁/u);
  assert.match(antiDegDoc, /动手修改前必须先向迭代者说清改动原因/u);
  assert.match(antiDegDoc, /产品目标 → 体验目标 → 项目设计程序.*（产品目标 \+ 体验目标 \+ 项目设计程序）→ 抽象设计逻辑 → 设计经验/u);
  assert.match(antiDegDoc, /共性即跨风格硬标准/u);
  assert.match(antiDegDoc, /guard:/u);
  assert.match(antiDegDoc, /并非限制整个知识库的内容总量/u);
  assert.match(antiDegDoc, /严禁为了腾出单文件字数余量而强行有损压缩信息/u);
  assert.match(antiDegDoc, /清淤三步闸门/u);
  assert.match(antiDegDoc, /双轨上下文预算/u);
  assert.match(antiDegDoc, /流程执行层的核心职责\/目标与 6 条防劣化红线/u);
  assert.match(antiDegDoc, /首要目标——尽可能保证主体专业内核在真实运行时的“逻辑生效性”/u);
  assert.match(antiDegDoc, /在保证上述逻辑生效性目标的前提下，尽可能保证执行效率/u);
  assert.match(antiDegDoc, /上下文过大导致模型注意力不集中/u);
  assert.match(antiDegDoc, /逻辑生效性/u);
  assert.match(antiDegDoc, /未验证变更禁发红线/u);
  assert.match(antiDegDoc, /8 类系统性根因清单/u);
  assert.match(antiDegDoc, /两级评测金字塔/u);
  assert.match(antiDegDoc, /L1 · 2 分钟「设计决策逻辑单测」/u);
  assert.match(antiDegDoc, /绝不意味着“扎实的第一性原理视觉因果逻辑已触及天花板”/u);

  const protocolDoc = await readFile(path.join(REPO_ROOT, "evals", "design-resource", "PROTOCOL.md"), "utf8");
  assert.match(protocolDoc, /两级评测金字塔/u);
  assert.match(protocolDoc, /L1 · 2 分钟设计决策逻辑单测/u);
  assert.match(protocolDoc, /L2 · 端到端陌生 Holdout 实画盲测/u);

  const archDoc = await readFile(path.join(REPO_ROOT, "docs", "design-resource", "architecture.md"), "utf8");
  assert.equal(leakRe.exec(archDoc), null, "Project/framework-specific leak in docs/design-resource/architecture.md");
  assert.match(archDoc, /产品目标 → 体验目标 → 项目设计程序/u);
  assert.match(archDoc, /（产品目标 \+ 体验目标 \+ 项目设计程序）→ 抽象设计逻辑 → 设计经验/u);
  assert.match(archDoc, /分层契约总表/u);
  assert.match(archDoc, /解耦执行调度层/u);
  assert.match(archDoc, /最大化.*逻辑生效性|保证主体专业内核在运行时的“逻辑生效性”/u);
  assert.match(archDoc, /上下文过大/u);
  assert.match(archDoc, /anti-degradation\.md/u);
  assert.match(archDoc, /设计资源生命周期与上下文卫生治理/u);
  assert.match(archDoc, /防巨型文件、控单次读入峰值，而非限制内容总量/u);
  assert.match(archDoc, /绝不为了凑字数余量有损压缩/u);
  assert.ok(
    !skill.files.some((f) => f.relative.includes("anti-degradation") || f.relative.includes("architecture")),
    "docs/design-resource/* governance and architecture docs must stay outside packaged runtime skill files",
  );
});

test("token-lint.mjs catches raw literals, undefined vars, JSON token sources, extended literals, inline styles and override layers with zero false positives", async (t) => {
  const tokenLint = path.join(REPO_ROOT, "skills", "design-resource", "scripts", "token-lint.mjs");
  const fixtureDir = path.join(REPO_ROOT, "tests", "fixtures", "design-capture");

  // 1. Fixture layout.html raw literals
  const tlRaw = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(fixtureDir, "tokens.css"), "--fail-on-raw", "--json", path.join(fixtureDir, "layout.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(tlRaw.status, 1, `token-lint.mjs --fail-on-raw should exit 1 on layout.html, got ${tlRaw.status}: ${tlRaw.stderr}`);
  const tlRawJson = JSON.parse(tlRaw.stdout);
  assert.deepEqual(
    { colors: tlRawJson.total.colors, fontSizes: tlRawJson.total.fontSizes, radii: tlRawJson.total.radii },
    { colors: 1, fontSizes: 1, radii: 1 },
    `Unexpected raw literal counts on layout.html: ${JSON.stringify(tlRawJson.total)}`,
  );

  // 2. Adversarial clean HTML (incl. @property, SVG ;utf8 data URI, native nesting) must exit 0 with 0 raw/undefined issues
  const advRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(fixtureDir, "tokens.css"), "--fail-on-raw", "--json", path.join(fixtureDir, "adversarial-clean.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(advRes.status, 0, `token-lint.mjs had false positives on adversarial-clean.html: ${advRes.stdout}${advRes.stderr}`);
  const advJson = JSON.parse(advRes.stdout);
  assert.deepEqual(advJson.total, { colors: 0, fontSizes: 0, radii: 0, undefinedVars: 0, important: 0 });

  // 3. Sandbox: pure token pass, cross-file override layers & patch-named files
  const layerSandbox = await createTempDir("wf-token-lint-layers-");
  t.after(async () => cleanupTempDir(layerSandbox));

  await writeFile(path.join(layerSandbox, "tokens.css"), ":root { --c: #111111; --fs: 16px; --r: 8px; }\n", "utf8");
  await writeFile(path.join(layerSandbox, "card.css"), ".card-title { color: var(--c); font-size: var(--fs); border-radius: var(--r); }\n", "utf8");
  const tlClean = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(layerSandbox, "tokens.css"), "--fail-on-raw", "--json", path.join(layerSandbox, "card.css")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(tlClean.status, 0, `token-lint.mjs should pass on pure token CSS: ${tlClean.stdout}${tlClean.stderr}`);
  await writeFile(path.join(layerSandbox, "page-a.css"), ".card-title { color: var(--c); }\n", "utf8");
  await writeFile(path.join(layerSandbox, "page-fix-20261227.css"), ".card-title { font-size: var(--fs); }\n", "utf8");
  const tlLayers = spawnSync(process.execPath, [tokenLint, "--json", layerSandbox], { encoding: "utf8", windowsHide: true });
  assert.equal(tlLayers.status, 0, `token-lint.mjs directory scan failed: ${tlLayers.stderr}`);
  const tlLayersJson = JSON.parse(tlLayers.stdout);
  assert.ok(
    tlLayersJson.overrideLayers.some((x) => x.selector === ".card-title" && x.files.length >= 3),
    `token-lint.mjs should flag .card-title declared across 3 files: ${JSON.stringify(tlLayersJson.overrideLayers)}`,
  );
  assert.ok(
    tlLayersJson.patchNamed.includes("page-fix-20261227.css"),
    `token-lint.mjs should flag patch-named file: ${JSON.stringify(tlLayersJson.patchNamed)}`,
  );

  // 4. Sandbox: JSON token source, optional override hooks, @property, SVG data URI, native nesting, inline styles & undefined vars
  const dir = await createTempDir("wf-token-lint-adv-");
  t.after(async () => cleanupTempDir(dir));

  await writeFile(
    path.join(dir, "tokens.json"),
    JSON.stringify({ color: { text: "#222222", accent: "#1f6feb" }, radius: { md: "12px" }, "--fs-body": "15px" }),
    "utf8",
  );
  await writeFile(
    path.join(dir, "clean.css"),
    `@property --pct { syntax: "<percentage>"; initial-value: 0%; inherits: false; }\n.ok {\n  color: var(--opt-hook, var(--color-text));\n  width: var(--pct);\n  background: color-mix(in oklch, var(--color-accent) 18%, transparent);\n  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'><rect fill='#ff0000'/></svg>");\n  font-size: var(--fs-body);\n  border-radius: 9999px;\n  .nested { --local-c: #ff0000; color: var(--local-c); }\n}\n`,
    "utf8",
  );
  await writeFile(
    path.join(dir, "clean-data-attr.html"),
    `<div data-style="color: #ff0000; font-size: 99px" title="example style='color: #ff0000'">non-style attributes must not trigger</div>\n`,
    "utf8",
  );
  const cleanJsonRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(dir, "tokens.json"), "--fail-on-raw", "--json", path.join(dir, "clean.css"), path.join(dir, "clean-data-attr.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(
    cleanJsonRes.status,
    0,
    `JSON token source + optional hook + @property + data URI + nesting should pass cleanly: ${cleanJsonRes.stdout}${cleanJsonRes.stderr}`,
  );

  await writeFile(
    path.join(dir, "defects.html"),
    `<style>
      .bad {
        color: var(\n          --color-typo\n        );
        border-color: var(--opt-hook, var(--color-fallback-typo));
        background: color(display-p3 0.2 0.8 0.3);
        outline-color: hwb(200 10% 20%);
        border-radius: 0.75rem;
        border-start-start-radius: 6px;
        &:hover { font-size: .875rem; }
      }
    </style>
    <div title="a > b" style="color: #e11d48; font-size: 19px; border-radius: 6px">inline leak</div>
    <svg><svg><circle style="fill: #e11d48" r="5"></circle></svg></svg>`,
    "utf8",
  );
  const badRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(dir, "tokens.json"), "--fail-on-raw", "--json", path.join(dir, "defects.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(badRes.status, 1, `defects.html must fail --fail-on-raw: ${badRes.stdout}`);
  const badJson = JSON.parse(badRes.stdout);
  assert.equal(badJson.total.undefinedVars, 2, `Expected 2 undefined vars (multiline + fallback), got: ${JSON.stringify(badJson.total)}`);
  assert.equal(badJson.total.colors, 3, `Expected 3 raw colors (display-p3 + hwb + inline div after '>'; nested svg exempt), got: ${JSON.stringify(badJson.total)}`);
  assert.equal(badJson.total.fontSizes, 2, `Expected 2 raw font-sizes (nested &:hover .875rem + inline 19px), got: ${JSON.stringify(badJson.total)}`);
  assert.equal(badJson.total.radii, 3, `Expected 3 raw radii (0.75rem + logical border-start-start-radius + inline 6px), got: ${JSON.stringify(badJson.total)}`);

  // 5. Standalone file WITHOUT --tokens must not false-positive on undefinedVars
  const standaloneRes = spawnSync(
    process.execPath,
    [tokenLint, "--fail-on-raw", "--json", path.join(dir, "clean.css")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(standaloneRes.status, 0, `Standalone scan without --tokens must not flag undefined vars: ${standaloneRes.stdout}`);

  // 6. Malformed JSON --tokens and missing --tokens must fail closed with exit code 2
  await writeFile(path.join(dir, "broken.json"), "{ invalid json", "utf8");
  const brokenRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(dir, "broken.json"), path.join(dir, "clean.css")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(brokenRes.status, 2, `Malformed --tokens JSON must exit 2, got ${brokenRes.status}`);

  const missingTokRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(dir, "does-not-exist.json"), path.join(dir, "clean.css")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(missingTokRes.status, 2, `Missing --tokens file must exit 2, got ${missingTokRes.status}`);

  // 7. Undefined vars alone must fail --fail-on-raw (exit 1), while !important alone must still exit 0
  await writeFile(path.join(dir, "undef-only.css"), ".u { color: var(--missing-only) !important; }\n", "utf8");
  const undefOnlyRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(dir, "tokens.json"), "--fail-on-raw", "--json", path.join(dir, "undef-only.css")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(undefOnlyRes.status, 1, `Undefined var alone must fail --fail-on-raw: ${undefOnlyRes.stdout}`);
  const undefOnlyJson = JSON.parse(undefOnlyRes.stdout);
  assert.deepEqual(undefOnlyJson.total, { colors: 0, fontSizes: 0, radii: 0, undefinedVars: 1, important: 1 });

  await writeFile(path.join(dir, "important-only.css"), ".i { color: var(--color-text) !important; }\n", "utf8");
  const impOnlyRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(dir, "tokens.json"), "--fail-on-raw", "--json", path.join(dir, "important-only.css")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(impOnlyRes.status, 0, `!important alone must not fail --fail-on-raw: ${impOnlyRes.stdout}`);
  assert.deepEqual(JSON.parse(impOnlyRes.stdout).total, { colors: 0, fontSizes: 0, radii: 0, undefinedVars: 0, important: 1 });

  // 8. Default Markdown output mode (without --json) renders summary, table, undefined sample and override section cleanly
  const mdRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(dir, "tokens.json"), path.join(dir, "defects.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(mdRes.status, 0, `Default Markdown output without --fail-on-raw should exit 0: ${mdRes.stderr}`);
  assert.match(mdRes.stdout, /^# Token lint/u);
  assert.match(mdRes.stdout, /undefined vars 2/u);
  assert.match(mdRes.stdout, /\/\* undefined \*\//u);
  assert.match(mdRes.stdout, /## Override layers/u);

  // 9. Surface hygiene audit (--surface / --fail-on-hygiene): clean pass, dirty catch (bloat, reverse deps, multi-token, !important hotspots, candidates), comment immunity, missing dir exit 2
  const cleanSurf = await createTempDir("wf-surface-clean-");
  const dirtySurf = await createTempDir("wf-surface-dirty-");
  t.after(async () => cleanupTempDir(cleanSurf));
  t.after(async () => cleanupTempDir(dirtySurf));

  await mkdir(path.join(cleanSurf, "prototype"), { recursive: true });
  await mkdir(path.join(cleanSurf, "candidates", "active-task"), { recursive: true });
  await writeFile(path.join(cleanSurf, "ADOPTED.md"), "# Adopted\n\nCurrent snapshot.\n", "utf8");
  await writeFile(path.join(cleanSurf, "prototype", "tokens.css"), ":root { --c: #111111; }\n", "utf8");
  await writeFile(
    path.join(cleanSurf, "prototype", "index.html"),
    `<!doctype html><head><link rel="stylesheet" href="tokens.css"><!-- <link rel="stylesheet" href="tokens-old.css"> <link rel="stylesheet" href="../candidates/x/a.css"> --></head><body><script>// import "../candidates/old/x.mjs";</script></body>`,
    "utf8",
  );
  await writeFile(path.join(cleanSurf, "candidates", "active-task", "SESSION.md"), "# Session\n", "utf8");
  const cleanSurfRes = spawnSync(
    process.execPath,
    [tokenLint, "--surface", cleanSurf, "--fail-on-hygiene", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(cleanSurfRes.status, 0, `Clean surface must pass --fail-on-hygiene: ${cleanSurfRes.stdout}${cleanSurfRes.stderr}`);
  const cleanSurfJson = JSON.parse(cleanSurfRes.stdout);
  assert.equal(cleanSurfJson.surface.adoptedBloat, null);
  assert.deepEqual(cleanSurfJson.surface.reverseDeps, []);
  assert.deepEqual(cleanSurfJson.surface.multiTokenHtml, []);
  assert.deepEqual(cleanSurfJson.surface.importantHotspots, []);
  assert.equal(cleanSurfJson.surface.candidates.length, 1);
  assert.equal(cleanSurfJson.surface.candidates[0].hasSessionMd, true);

  await mkdir(path.join(dirtySurf, "prototype"), { recursive: true });
  await mkdir(path.join(dirtySurf, "candidates", "old-a"), { recursive: true });
  await mkdir(path.join(dirtySurf, "candidates", "wave-1"), { recursive: true });
  await writeFile(path.join(dirtySurf, "ADOPTED.md"), Array.from({ length: 220 }, (_, i) => `- row ${i}`).join("\n"), "utf8");
  await writeFile(path.join(dirtySurf, "prototype", "tokens.css"), ":root { --c: #111111; }\n", "utf8");
  await writeFile(
    path.join(dirtySurf, "prototype", "index.html"),
    `<!doctype html><head><link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="../tokens-v2.css"><link rel="stylesheet" href="../candidates/old-a/patch.css"></head><body></body>`,
    "utf8",
  );
  await writeFile(path.join(dirtySurf, "prototype", "boot.mjs"), `import { x } from "../candidates/old-a/helper.mjs";\nconsole.log(x);\n`, "utf8");
  await writeFile(
    path.join(dirtySurf, "candidates", "wave-1", "heavy.css"),
    Array.from({ length: 16 }, (_, i) => `.c${i} { color: var(--c) !important; }`).join("\n") + "\n",
    "utf8",
  );
  const dirtySurfRes = spawnSync(
    process.execPath,
    [tokenLint, "--surface", dirtySurf, "--fail-on-hygiene", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(dirtySurfRes.status, 1, `Dirty surface must fail --fail-on-hygiene with exit 1: ${dirtySurfRes.stdout}`);
  const dirtySurfJson = JSON.parse(dirtySurfRes.stdout);
  assert.ok(dirtySurfJson.surface.adoptedBloat && dirtySurfJson.surface.adoptedBloat.lines === 220);
  assert.equal(dirtySurfJson.surface.reverseDeps.length, 2, `Expected 2 reverse deps (html link + js import), got: ${JSON.stringify(dirtySurfJson.surface.reverseDeps)}`);
  assert.equal(dirtySurfJson.surface.multiTokenHtml.length, 1, `Expected 1 multi-token HTML, got: ${JSON.stringify(dirtySurfJson.surface.multiTokenHtml)}`);
  assert.equal(dirtySurfJson.surface.importantHotspots.length, 1, `Expected 1 !important hotspot in candidate CSS, got: ${JSON.stringify(dirtySurfJson.surface.importantHotspots)}`);
  assert.equal(dirtySurfJson.surface.importantHotspots[0].count, 16);
  assert.equal(dirtySurfJson.surface.candidates.length, 2);

  const missingSurfRes = spawnSync(
    process.execPath,
    [tokenLint, "--surface", path.join(dirtySurf, "nope")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(missingSurfRes.status, 2, `Missing --surface dir must exit 2, got ${missingSurfRes.status}`);

  // 10. Full-page / CSS <feTurbulence> noise filter interception (with zero false positives on comments & small <=128px icons)
  const turbDir = await createTempDir("wf-token-lint-turb-");
  t.after(async () => cleanupTempDir(turbDir));
  const b64TurbSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.8"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`,
  ).toString("base64");

  await writeFile(path.join(turbDir, "tokens.css"), ":root { --c: #141923; }\n", "utf8");
  await writeFile(
    path.join(turbDir, "clean-turb.html"),
    `<!doctype html><head><style>
      /* url("data:image/svg+xml,<svg><feTurbulence/></svg>") commented out must not trigger */
      body { background: var(--c); }
    </style></head><body>
      <!-- <svg width="100%" height="100%"><filter id="c"><feTurbulence/></filter></svg> -->
      <svg width="48" height="48" viewBox="0 0 48 48"><defs><filter id="small-n"><feTurbulence baseFrequency="0.9"/></filter></defs><rect width="48" height="48" filter="url(#small-n)"/></svg>
      <img width="48" height="48" src="data:image/svg+xml;base64,${b64TurbSvg}" alt="icon">
    </body>`,
    "utf8",
  );
  const turbCleanRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(turbDir, "tokens.css"), "--fail-on-raw", "--json", path.join(turbDir, "clean-turb.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(turbCleanRes.status, 0, `Clean small <=128px SVG/img & commented feTurbulence must exit 0: ${turbCleanRes.stdout}${turbCleanRes.stderr}`);
  assert.deepEqual(JSON.parse(turbCleanRes.stdout).svgNoiseFilters, []);

  await writeFile(
    path.join(turbDir, "css-turb.css"),
    `body::before { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise'/%3E%3C/filter%3E%3C/svg%3E"); }\n`,
    "utf8",
  );
  const cssTurbRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(turbDir, "tokens.css"), "--fail-on-raw", "--json", path.join(turbDir, "css-turb.css")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(cssTurbRes.status, 1, `URL-encoded CSS data:image/svg+xml feTurbulence must fail --fail-on-raw: ${cssTurbRes.stdout}`);
  assert.equal(JSON.parse(cssTurbRes.stdout).svgNoiseFilters.length, 1);
  assert.equal(JSON.parse(cssTurbRes.stdout).svgNoiseFilters[0].kind, "css-data-uri");

  await writeFile(
    path.join(turbDir, "b64-turb.css"),
    `body::after { background-image: url("data:image/svg+xml;base64,${b64TurbSvg}"); }\n`,
    "utf8",
  );
  const b64TurbRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(turbDir, "tokens.css"), "--fail-on-raw", "--json", path.join(turbDir, "b64-turb.css")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(b64TurbRes.status, 1, `Base64 CSS data:image/svg+xml feTurbulence must fail --fail-on-raw: ${b64TurbRes.stdout}`);
  assert.equal(JSON.parse(b64TurbRes.stdout).svgNoiseFilters[0].kind, "css-data-uri");

  await writeFile(
    path.join(turbDir, "zero-svg.html"),
    `<!doctype html><body><svg width="0" height="0"><defs><filter id="hidden-n"><feTurbulence/></filter></defs></svg></body>`,
    "utf8",
  );
  const zeroSvgRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(turbDir, "tokens.css"), "--fail-on-raw", "--json", path.join(turbDir, "zero-svg.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(zeroSvgRes.status, 1, `Zero-sized hidden filter <svg width="0" height="0"> must fail --fail-on-raw: ${zeroSvgRes.stdout}`);
  assert.equal(JSON.parse(zeroSvgRes.stdout).svgNoiseFilters.length, 1);

  await writeFile(
    path.join(turbDir, "inline-ref.html"),
    `<!doctype html><body><svg width="48" height="48"><defs><filter id="in-n"><feTurbulence/></filter></defs></svg><main style="filter: url(#in-n)">x</main></body>`,
    "utf8",
  );
  const inlineRefRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(turbDir, "tokens.css"), "--fail-on-raw", "--json", path.join(turbDir, "inline-ref.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(inlineRefRes.status, 1, `Inline style filter:url(#id) referencing 48px <svg> must fail: ${inlineRefRes.stdout}`);
  assert.equal(JSON.parse(inlineRefRes.stdout).svgNoiseFilters[0].kind, "svg-filter-ref");

  await writeFile(
    path.join(turbDir, "pct-style.html"),
    `<!doctype html><body><svg width="64" height="64" style="width:100%;height:100%"><defs><filter id="p-n"><feTurbulence/></filter></defs><rect width="100%" height="100%" filter="url(#p-n)"/></svg></body>`,
    "utf8",
  );
  const pctStyleRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(turbDir, "tokens.css"), "--fail-on-raw", "--json", path.join(turbDir, "pct-style.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(pctStyleRes.status, 1, `Inline style width:100% overriding 64px attr must fail: ${pctStyleRes.stdout}`);

  await writeFile(
    path.join(turbDir, "img-turb.html"),
    `<!doctype html><body><img src="data:image/svg+xml;base64,${b64TurbSvg}" style="position:fixed;inset:0;width:100vw;height:100vh"></body>`,
    "utf8",
  );
  const imgTurbRes = spawnSync(
    process.execPath,
    [tokenLint, "--tokens", path.join(turbDir, "tokens.css"), "--fail-on-raw", "--json", path.join(turbDir, "img-turb.html")],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(imgTurbRes.status, 1, `Full-page <img> base64 feTurbulence must fail: ${imgTurbRes.stdout}`);
  assert.equal(JSON.parse(imgTurbRes.stdout).svgNoiseFilters[0].kind, "img-data-uri");

  await mkdir(path.join(turbDir, "prototype"), { recursive: true });
  await writeFile(
    path.join(turbDir, "prototype", "ext.css"),
    `.page { filter: url(#ext-grain); }\n`,
    "utf8",
  );
  await writeFile(
    path.join(turbDir, "prototype", "full-turb.html"),
    `<!doctype html><head><link rel="stylesheet" href="ext.css"></head><body>
      <svg width="48" height="48"><svg width="16" height="16"><circle cx="8" cy="8" r="4"/></svg><defs><filter id="ext-grain"><feTurbulence type="fractalNoise" baseFrequency="0.8"/></filter></defs></svg>
    </body>`,
    "utf8",
  );
  const surfTurbRes = spawnSync(
    process.execPath,
    [tokenLint, "--surface", turbDir, "--fail-on-hygiene", "--json"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(surfTurbRes.status, 1, `--surface --fail-on-hygiene must catch cross-file CSS url(#id) SVG feTurbulence: ${surfTurbRes.stdout}`);
  const surfTurbJson = JSON.parse(surfTurbRes.stdout);
  assert.equal(surfTurbJson.surface.svgNoiseFilters.length, 1);
  assert.equal(surfTurbJson.surface.svgNoiseFilters[0].kind, "svg-filter-ref");
});


test("AGY plugin install locks managed files read-only, detects drift, fails closed, resets, and uninstalls cleanly on Windows", async (t) => {
  const sandbox = await createTempDir("wf-skills-agy-");
  t.after(async () => cleanupTempDir(sandbox));

  const env = { AGY_CONFIG_DIR: sandbox };
  const pluginRoot = path.join(sandbox, "plugins", "project-workflow-skills");

  // 1. Dry-run install leaves filesystem untouched
  const dryRun = runCli(["install", "--all", "--host", "agy", "--dry-run", "--json"], env);
  assert.equal(dryRun.status, 0, dryRun.stderr);
  const dryData = JSON.parse(dryRun.stdout);
  assert.equal(dryData.dry_run, true);
  assert.equal(dryData.results.length, 5);
  assert.equal(await lstatOrNull(pluginRoot), null);

  // 2. Real install (default readonly=true)
  const installed = runCli(["install", "--all", "--host", "agy", "--json"], env);
  assert.equal(installed.status, 0, installed.stderr);
  const installData = JSON.parse(installed.stdout);
  assert.equal(installData.readonly, true);
  assert.equal(installData.results.length, 5);

  const handoffSkillMd = path.join(pluginRoot, "skills", "handoff", "SKILL.md");
  const handoffManifest = path.join(pluginRoot, "skills", "handoff", SKILL_MANIFEST_FILE);
  const pluginJsonDest = path.join(pluginRoot, "plugin.json");
  const pluginManifestDest = path.join(pluginRoot, PLUGIN_MANIFEST_FILE);

  // Managed files are read-only; direct write attempt fails
  assert.equal(await isFileReadOnly(handoffSkillMd), true);
  assert.equal(await isFileReadOnly(handoffManifest), true);
  assert.equal(await isFileReadOnly(pluginJsonDest), true);
  assert.equal(await isFileReadOnly(pluginManifestDest), true);
  await assert.rejects(
    () => writeFile(handoffSkillMd, "accidental edit\n", "utf8"),
    (err) => err && (err.code === "EPERM" || err.code === "EACCES"),
  );

  // 3. Status reports OK
  const statusOk = runCli(["status", "--host", "agy", "--json"], env);
  assert.equal(statusOk.status, 0, statusOk.stderr);
  assert.equal(JSON.parse(statusOk.stdout).ok, true);

  // 4. Clearing read-only bit is detected by status, and clean update re-locks it
  await chmod(handoffSkillMd, 0o666);
  const statusUnlocked = runCli(["status", "--host", "agy", "--json"], env);
  assert.equal(statusUnlocked.status, 1);
  const unlockedData = JSON.parse(statusUnlocked.stdout);
  assert.equal(unlockedData.ok, false);
  assert.ok(unlockedData.issues.some((i) => i.code === "readonly_lock_drift" && i.scope === "handoff"));

  // CRLF line ending conversion without text change still matches LF-normalized hash
  const lfText = await readFile(handoffSkillMd, "utf8");
  await writeFile(handoffSkillMd, lfText.replace(/\n/gu, "\r\n"), "utf8");

  const relockUpdate = runCli(["update", "handoff", "--host", "agy", "--json"], env);
  assert.equal(relockUpdate.status, 0, relockUpdate.stderr);
  assert.equal(await isFileReadOnly(handoffSkillMd), true);
  assert.equal(runCli(["status", "--host", "agy", "--json"], env).status, 0);

  // 5. Local edit + extra file triggers fail-closed on update with .agents/workflow/<skill>.md hint
  await chmod(handoffSkillMd, 0o666);
  await writeFile(handoffSkillMd, `${lfText}\n<!-- project tweak -->\n`, "utf8");
  const extraFile = path.join(pluginRoot, "skills", "handoff", "project-notes.md");
  await writeFile(extraFile, "should belong in .agents/workflow/handoff.md\n", "utf8");

  const blockedSingle = runCli(["update", "handoff", "--host", "agy"], env);
  assert.equal(blockedSingle.status, 1);
  assert.match(blockedSingle.stderr, /skill_modified/);
  assert.match(blockedSingle.stderr, /\.agents\/workflow\/handoff\.md/);
  assert.match(blockedSingle.stderr, /--reset/);

  const blockedBatch = runCli(["update", "--host", "agy"], env);
  assert.equal(blockedBatch.status, 1);
  assert.match(blockedBatch.stderr, /skill_modified_batch_blocked/);

  // 6. Dry-run reset shows exact changes without mutating
  const dryReset = runCli(["update", "handoff", "--host", "agy", "--reset", "--dry-run", "--json"], env);
  assert.equal(dryReset.status, 0, dryReset.stderr);
  const dryResetData = JSON.parse(dryReset.stdout);
  assert.deepEqual(dryResetData.results[0].changes.updated, ["SKILL.md"]);
  assert.deepEqual(dryResetData.results[0].changes.removed, ["project-notes.md"]);
  assert.notEqual(await lstatOrNull(extraFile), null);

  // 7. Real --reset restores upstream, removes extra file, and re-locks read-only
  const realReset = runCli(["update", "handoff", "--host", "agy", "--reset", "--json"], env);
  assert.equal(realReset.status, 0, realReset.stderr);
  assert.equal(await lstatOrNull(extraFile), null);
  assert.equal(await isFileReadOnly(handoffSkillMd), true);
  assert.equal(runCli(["status", "--host", "agy", "--json"], env).status, 0);

  // 8. Subset uninstall keeps remaining skills and updates plugin manifest; full uninstall cleans plugin root
  const partialUninstall = runCli(["uninstall", "handoff", "--host", "agy", "--json"], env);
  assert.equal(partialUninstall.status, 0, partialUninstall.stderr);
  const partialData = JSON.parse(partialUninstall.stdout);
  assert.equal(partialData.removed_plugin_root, false);
  assert.equal(await lstatOrNull(path.join(pluginRoot, "skills", "handoff")), null);
  assert.notEqual(await lstatOrNull(pluginJsonDest), null);

  const fullUninstall = runCli(["uninstall", "--all", "--host", "agy", "--json"], env);
  assert.equal(fullUninstall.status, 0, fullUninstall.stderr);
  const fullData = JSON.parse(fullUninstall.stdout);
  assert.equal(fullData.removed_plugin_root, true);
  assert.equal(await lstatOrNull(pluginRoot), null);
});

test("flat-skills host (Claude) coexists safely with third-party skills and fails closed on unmanaged collisions and symlinks", async (t) => {
  const sandbox = await createTempDir("wf-skills-claude-");
  t.after(async () => cleanupTempDir(sandbox));

  const claudeHome = path.join(sandbox, "claude-home");
  const skillsRoot = path.join(claudeHome, "skills");
  const env = { CLAUDE_HOME: claudeHome };

  // Pre-existing unrelated third-party skill
  const thirdPartyDir = path.join(skillsRoot, "playwright");
  await mkdir(thirdPartyDir, { recursive: true });
  await writeFile(path.join(thirdPartyDir, "SKILL.md"), "# Third-party skill\n", "utf8");

  // Pre-existing unmanaged same-name skill
  const unmanagedDir = path.join(skillsRoot, "durable-goal");
  await mkdir(unmanagedDir, { recursive: true });
  await writeFile(path.join(unmanagedDir, "SKILL.md"), "# User custom durable-goal\n", "utf8");

  // 1. Subset install of non-colliding skills succeeds and never touches third-party or unmanaged skills
  const subsetInstall = runCli(["install", "handoff", "solution-research", "--host", "claude", "--json"], env);
  assert.equal(subsetInstall.status, 0, subsetInstall.stderr);
  assert.equal(await readFile(path.join(thirdPartyDir, "SKILL.md"), "utf8"), "# Third-party skill\n");

  // 2. Install colliding with unmanaged durable-goal fails closed without --reset
  const collideInstall = runCli(["install", "durable-goal", "--host", "claude"], env);
  assert.equal(collideInstall.status, 1);
  assert.match(collideInstall.stderr, /skill_already_exists_unmanaged/);
  assert.equal(await readFile(path.join(unmanagedDir, "SKILL.md"), "utf8"), "# User custom durable-goal\n");

  // 3. Update & uninstall ALWAYS fail closed on unmanaged directory (even with --reset)
  const collideUpdate = runCli(["update", "durable-goal", "--host", "claude", "--reset"], env);
  assert.equal(collideUpdate.status, 1);
  assert.match(collideUpdate.stderr, /skill_unmanaged/);

  const collideUninstall = runCli(["uninstall", "durable-goal", "--host", "claude", "--reset"], env);
  assert.equal(collideUninstall.status, 1);
  assert.match(collideUninstall.stderr, /skill_unmanaged/);

  // 4. Symlink/Junction target is strictly refused
  const outsideDir = path.join(sandbox, "outside-design");
  await mkdir(outsideDir, { recursive: true });
  await writeFile(path.join(outsideDir, "SKILL.md"), "# Outside\n", "utf8");
  const junctionTarget = path.join(skillsRoot, "design-resource");
  await symlink(outsideDir, junctionTarget, process.platform === "win32" ? "junction" : "dir");

  const symlinkInstall = runCli(["install", "design-resource", "--host", "claude", "--reset"], env);
  assert.equal(symlinkInstall.status, 1);
  assert.match(symlinkInstall.stderr, /symlink_target_forbidden|skill_target_symlink_forbidden/);
  assert.equal(await readFile(path.join(outsideDir, "SKILL.md"), "utf8"), "# Outside\n");

  // 5. Uninstalling managed skills preserves third-party skill and unmanaged skill untouched
  const uninstallManaged = runCli(["uninstall", "handoff", "solution-research", "--host", "claude", "--json"], env);
  assert.equal(uninstallManaged.status, 0, uninstallManaged.stderr);
  assert.equal(await readFile(path.join(thirdPartyDir, "SKILL.md"), "utf8"), "# Third-party skill\n");
  assert.equal(await readFile(path.join(unmanagedDir, "SKILL.md"), "utf8"), "# User custom durable-goal\n");
});

test("--no-readonly installs writable files and passes status without read-only drift", async (t) => {
  const sandbox = await createTempDir("wf-skills-rw-");
  t.after(async () => cleanupTempDir(sandbox));

  const targetDir = path.join(sandbox, "custom-skills");
  const installed = runCli([
    "install",
    "development-execution",
    "--target",
    targetDir,
    "--no-readonly",
    "--json",
  ]);
  assert.equal(installed.status, 0, installed.stderr);
  const skillMd = path.join(targetDir, "development-execution", "SKILL.md");
  assert.equal(await isFileReadOnly(skillMd), false);

  const statusRes = runCli(["status", "--target", targetDir, "--json"]);
  assert.equal(statusRes.status, 0, statusRes.stderr);
  const statusData = JSON.parse(statusRes.stdout);
  assert.equal(statusData.ok, true);
});
