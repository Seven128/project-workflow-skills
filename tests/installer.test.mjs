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
  const designSkillPre = readSkillFile("design-resource", "SKILL.md");
  const designAdoptionPre = readSkillFile("design-resource", "references/adoption.md");
  assert.match(designSkillPre, /改动页终稿图覆写留存至本地参考图目录/u);
  assert.match(designAdoptionPre, /留存改动页终稿视觉锚点/u);
  assert.match(designAdoptionPre, /\.ref-shots\//u);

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

  // 4. design-resource/SKILL.md causal ordering, thinking mindset, three-tier routing & pure-visual blind-review contracts
  const designSkill = readSkillFile("design-resource", "SKILL.md");
  const designReasoning = readSkillFile("design-resource", "references/design-reasoning.md");
  const designMethod = readSkillFile("design-resource", "references/design-method.md");
  const designVisual = readSkillFile("design-resource", "references/visual-language.md");
  const designLayout = readSkillFile("design-resource", "references/layout-typography.md");
  const designPatterns = readSkillFile("design-resource", "references/patterns.md");
  const designColors = readSkillFile("design-resource", "references/color-systems.md");
  const designAdoption = readSkillFile("design-resource", "references/adoption.md");
  const designMotion = readSkillFile("design-resource", "references/motion.md");

  const step2Match = designSkill.match(/### Step 2[\s\S]*?(?=### Step 3)/u);
  const step3Match = designSkill.match(/### Step 3[\s\S]*?(?=### Step 4)/u);
  const step4Match = designSkill.match(/### Step 4[\s\S]*?(?=### Step 5)/u);
  const step6Match = designSkill.match(/### Step 6[\s\S]*?(?=## 知识库精准路由)/u);
  assert.ok(step2Match && step3Match && step4Match && step6Match, "Missing Step 2/3/4/6 sections in design-resource/SKILL.md");
  const step2Text = step2Match[0];
  const step3Text = step3Match[0];
  const step4Text = step4Match[0];
  const step6Text = step6Match[0];

  // Causal chain: Step 2 deduces logic & dissolves requirements -> Step 3 researches & stops for unanchored/fork decisions -> Step 4 locks 5-line decision & 3-light performance gate before coding
  assert.match(step2Text, /绝不以“固定风格”跳过/u);
  assert.match(step2Text, /决策成本 × 决策质量/u);
  assert.match(step2Text, /误判影响面/u);
  assert.match(step2Text, /同样构成 100% 需求覆盖，禁为怕漏全摊首屏/u);

  assert.match(step3Text, /提案请拍板前与 Tier L 动笔前均必执行/u);
  assert.match(step3Text, /纯微调或直接复用本仓成熟组件跳过/u);
  assert.match(step3Text, /纯咨询\/评审.*请用户定锚/u);

  assert.match(step4Text, /动笔前 5 行专家决策锁/u);
  assert.match(step4Text, /严禁内心一笔带过，未锁清禁止写第一行代码/u);
  assert.match(step4Text, /严禁把 T1 主角与 T2 配角塞进等大卡片格平起平坐/u);
  assert.match(step4Text, /绝不把不同语义角色与 T1\/T2 权重拍扁成等宽“砖块墙”/u);
  assert.match(step4Text, /全元素比例尺/u);
  assert.match(step4Text, /写明本轮按需实读的 1–3 份经验抽屉/u);
  assert.match(step4Text, /运行基座性能上限三灯前置门禁/u);
  assert.match(step4Text, /红灯直接否决/u);
  assert.match(step4Text, /黄灯显式标注前提与降级边界/u);
  assert.match(step4Text, /绿灯放行/u);
  assert.match(step4Text, /严禁先画超上限理想稿再等开发卡顿后盲砍/u);

  assert.match(step6Text, /上半区/u);
  assert.match(step6Text, /下半区/u);
  assert.match(step6Text, /定案升正闭环/u);

  // Thinking mindset (universal shared logic standards -> multi-solution expression space -> adding detail to product goal on demand), three-tier split & dual-bucket review
  assert.match(designSkill, /好的逻辑有共性，共性即跨一切风格的底层硬标准/u);
  assert.match(designSkill, /高级感 ≠ 某一种特定视觉风格/u);
  assert.match(designSkill, /标准之上是多解表达空间/u);
  assert.match(designSkill, /给产品目标增添细节/u);
  assert.match(designSkill, /独立思考最高优先级/u);
  assert.match(designSkill, /先审合理性/u);
  assert.match(designSkill, /敢于拿因果逻辑/u);
  assert.match(designSkill, /Tier S（纯局部微调）/u);
  assert.match(designSkill, /Tier M（既有系统常规增改）/u);
  assert.match(designSkill, /Tier L（实质新建 \/ 重构 \/ 审美破局）/u);
  assert.match(designSkill, /直觉动效/u);
  assert.match(designSkill, /解绑前序聊天草图惯性/u);
  assert.match(designSkill, /原文透传完整 7 问/u);
  assert.match(designSkill, /\[A\. 硬伤阻断\]/u);
  assert.match(designSkill, /\[B\. 体验与高级感提纯\]/u);
  assert.match(designSkill, /保底占\s*≥5\s*条/u);

  assert.match(designReasoning, /## 用严密产品逻辑推导分层与冲突求解/u);
  assert.match(designReasoning, /决策成本.*决策质量/u);
  assert.match(designReasoning, /误杀半径|误判影响面/u);
  assert.match(designReasoning, /## 用空间构图与排版建立秩序、平衡与张力/u);
  assert.match(designReasoning, /防盲选预披露（Information Scent）/u);
  assert.match(designReasoning, /高频上下文切换器前置到首屏视线顶部/u);
  assert.match(designReasoning, /T1 决定去留的唯一主角/u);
  assert.match(designReasoning, /控件语法强收敛/u);
  assert.match(designReasoning, /克制绝不等于压糊功能性对比/u);

  assert.match(designMethod, /去工程报告体与等价冗余/u);
  assert.match(designMethod, /记忆只指路，从不作证据/u);
  assert.match(designMethod, /显而易见却被他们故意砍掉的功能/u);
  assert.match(designMethod, /全员共识/u);
  assert.match(designMethod, /原文透传下方全部 7 问/u);
  assert.match(designMethod, /\[A\. 硬伤阻断\]/u);
  assert.match(designMethod, /\[B\. 体验与高级感提纯\]/u);
  const blindBlockMatch = designMethod.match(/### 交付前毒舌视觉减法自审[\s\S]*?(?=\*\*由下往上三层评审)/u);
  assert.ok(blindBlockMatch, "Missing verbatim blind-review 7-question block in design-method.md");
  assert.match(blindBlockMatch[0], /7\.\s*\*\*整体审美气韵与去模板感一票否决/u);
  assert.doesNotMatch(
    blindBlockMatch[0],
    /\]\([^)]*\.md/u,
    "Verbatim blind-review 7 questions must not embed markdown doc links that tempt the image-only critic to break its 2-step budget",
  );

  assert.match(designVisual, /## 共性硬标准与标准之上美学空间/u);
  assert.match(designVisual, /土 \/ 杂 \/ 模板感/u);
  assert.match(designLayout, /## 8 套场景布局构图骨架/u);
  assert.match(designLayout, /受控破格/u);
  assert.match(designLayout, /受困留白/u);
  assert.match(designLayout, /W3C CLReq/u);
  assert.match(designPatterns, /## 信息架构与导航拓扑/u);
  assert.match(designPatterns, /## 表单与录入人体工学/u);
  assert.match(designPatterns, /## 数据可视化与仪表盘/u);
  assert.match(designPatterns, /## 跨端拓扑变换与双速体验/u);
  assert.match(designPatterns, /高频上下文切换与防盲选预披露/u);
  assert.match(designPatterns, /单面板控件语法收敛与正向列表信号/u);
  assert.match(designColors, /克制前提下的相邻档位功能性对比/u);
  assert.match(designColors, /## 角色阶梯与 OKLCH 定量标尺/u);
  assert.match(designColors, /## 已有界面改配色（4 步联动重构法）/u);
  assert.match(designColors, /贴膏药式换色/u);
  assert.match(designColors, /油漆桶式泼色/u);
  assert.match(designColors, /先做去色灰度体检/u);
  assert.match(designColors, /4 条色道整套联动重写/u);

  // Leaf-drawer task-intent routing, single-dimension refactor Tier L & unlock, Step 4 color lock, and regular UI color blind review
  assert.match(designSkill, /用户明确要求重构配色\/排版\/风格\/动效时显式解锁对应维度整套重推/u);
  assert.match(designSkill, /全页或系统级改配色\/换主题、风格\/排版\/动效手感重构/u);
  assert.match(step4Text, /涉及配色\/换主题须同步锁主角与架构、冷暖灰温及 4 条色道分工/u);
  assert.match(designSkill, /新建主题\/改配色与换肤\/亮暗模式\/多档色标\/数据色带\/单色红光 → 必读 `color-systems\.md`/u);
  assert.match(designSkill, /页面骨架\/排布\/对齐留白\/字体字级行高\/中文混排 → 必读 `layout-typography\.md`/u);
  assert.match(designSkill, /风格定调\/材质表面\/去模板感\/控件图标圆角\/症状反查 → 必读 `visual-language\.md`/u);
  assert.match(designSkill, /导航\/弹窗抽屉\/筛选表单\/反馈空错态\/可视化\/跨端\/画布 HUD\/AI 交互 → 必读 `patterns\.md`/u);
  assert.match(designSkill, /转场\/微动效手感\/跟手拖动\/弹簧\/折叠过渡\/滚数\/首帧 Reflow → 必读 `motion\.md`/u);
  assert.match(designReasoning, /当在既有界面上改配色或重构主题时，必须先查灰度骨架再整套色道联动/u);
  assert.match(designReasoning, /三要素推导顺序/u);
  assert.match(designReasoning, /自由度锁定/u);
  assert.match(designReasoning, /物理光影与固有明度律/u);
  assert.match(designReasoning, /主色寄生/u);
  assert.match(designReasoning, /反“色彩通胀”律/u);
  assert.match(designMethod, /全站中性灰温是否统一/u);
  assert.match(designMethod, /只换主按钮像贴膏药/u);
  assert.match(designMethod, /亮底按钮配白字发飘/u);

  // Reuse-First closed-loop guardrails (full-prototype primitive scan, per-widget lock, code-level audit, negative-proof receipt & catalog)
  assert.match(designSkill, /暂存于具体场景脚本里的跨页\/跨形态交互与动效原语/u);
  assert.match(step4Text, /逐控件原语复用锁/u);
  assert.match(step4Text, /全量原型符号检索无同类原语/u);
  assert.match(designSkill, /代码级复用复查/u);
  assert.match(designSkill, /既有组件\/原语复用与新建举证/u);
  assert.match(designAdoption, /共享组件与跨页交互\/动效原语台账/u);
  assert.match(designAdoption, /新建举证倒置/u);
  assert.match(designAdoption, /定案升正闭环/u);
  assert.match(designAdoption, /上半区/u);
  assert.match(designAdoption, /下半区/u);
  assert.match(designMethod, /代码级复用复查/u);
  assert.match(designMotion, /暂存于具体场景脚本中的跨页动效原语/u);

  // Anti-regression execution-enforcement locks (prevent future slimming from clipping anti-bypass guardrails)
  assert.match(designSkill, /严禁跳步直写代码/u);
  assert.match(designSkill, /症状 ≠ 字面处方/u);
  assert.match(designSkill, /绝不字面过拟合单句要求/u);
  assert.match(designSkill, /长对话必重读/u);
  assert.match(designSkill, /重新现读本地适配文件与台账/u);
  assert.match(designSkill, /含长对话中后段/u);
  assert.match(designSkill, /严禁靠开场记忆跳过回查/u);
  assert.match(designSkill, /严禁把前序草图排法当圣旨机械直译/u);
  assert.match(designSkill, /第 1 关全绿不代表审美可交付/u);
  assert.match(designSkill, /逐条交账禁吞项/u);
  assert.match(designSkill, /严禁只挑轻松样式小修而悄悄吞掉结构性批评/u);
  assert.match(designSkill, /主代理修净并复验截图后才交付用户/u);
  assert.match(designSkill, /逐行明账，禁压缩成一句话/u);
  assert.match(designSkill, /禁凭记忆挂大厂名/u);
  assert.match(designSkill, /精准路由/u);
  assert.match(designSkill, /必读 `layout-typography\.md`/u);
  assert.match(designSkill, /必读 `visual-language\.md`/u);
  assert.match(designSkill, /必读 `patterns\.md`/u);
  assert.match(designSkill, /必读 `color-systems\.md`/u);
  assert.match(designSkill, /必读 `motion\.md`/u);

  assert.match(designReasoning, /严禁为求整齐把不同权重选项拍扁成等宽“砖块墙”/u);
  assert.match(designReasoning, /边界表达按视觉墨水由轻到重选/u);
  assert.match(designReasoning, /全元素比例尺/u);
  assert.match(designReasoning, /表观体积（尺寸 × 底图明度反差 × 填充实度）/u);
  assert.match(designPatterns, /Wall of Pills/u);
  assert.match(designMethod, /绝不字面过拟合单句要求/u);
  assert.match(designMethod, /判断能否折叠看用户何时需要以及到时能否找到/u);
  assert.match(designMethod, /警惕“看着很完整”时悄悄放低检查标准/u);
  assert.match(designMethod, /逐条交账禁吞项/u);
  assert.match(designMethod, /常规 Tier M 直接复用本仓成熟组件且无交互分歧时坚决跳过/u);
  assert.match(designMethod, /无分布含义的装饰直方图柱/u);
  assert.match(designMethod, /壳内图标塞满（`>55%`）/u);
  assert.match(designMethod, /纯中文紧凑胶囊\/按钮有无因西文降部导致汉字肉眼偏下/u);
  assert.match(designVisual, /内部留白足但外廓不肥肿/u);
  assert.match(designVisual, /热区与视壳严格分离/u);
  assert.match(designVisual, /壳内图标留气 `45%–52%`/u);
  assert.match(designVisual, /边界墨水梯度、去嵌套与软抬升/u);
  assert.match(designVisual, /标签切换权重失衡/u);
  assert.match(designLayout, /纯中文紧凑控件去拉丁降部光学居中/u);
  assert.match(designAdoption, /严禁合并压缩成一句话/u);
  assert.match(designAdoption, /严禁凭记忆挂大厂名/u);
  assert.match(designAdoption, /严禁悄悄吞掉结构性批评/u);

  // Efficiency & orthogonal phase-routing guardrails (exploratory vs final polish, batch capture, parallel grouped blind review, modular candidates)
  assert.match(designSkill, /方向探索态/u);
  assert.match(designSkill, /收尾定案态/u);
  assert.match(designSkill, /严禁直接升正/u);
  assert.match(designSkill, /≥3`?\s*画面\/状态优先用单次批量取证脚本/u);
  assert.match(designSkill, /禁\s*LLM\s*串行手点截屏循环/u);
  assert.match(designSkill, /收尾\s*`?≥6`?\s*图\/多群组可并行派\s*`?2–3`?\s*个同类子代理拆审/u);
  assert.match(designSkill, /修后仅复审受影响分组/u);
  assert.match(designSkill, /拆最小增量文件防单文件巨石/u);
  assert.match(designSkill, /长对话必重读，同回合并行/u);
  assert.match(designSkill, /同任务已实查同题续轮复用/u);
  assert.match(designSkill, /先跑秒级语法\/断链快筛/u);
  assert.match(designSkill, /内置溢出\/遮挡\/破图等机械断言、支持局部子集重拍/u);
  assert.match(designSkill, /Tier L 未经用户看图拍板方向的首稿\/大改途中默认本态/u);
  assert.match(designSkill, /≥6`?\s*图主代理先看拼图总览、仅单读异常图防爆上下文/u);
  assert.match(designSkill, /第 2 轮复审起冻结\s*`\[B\]`\s*大改/u);
  assert.match(designSkill, /残余\s*`1–2`\s*图单点复核/u);
  assert.match(designSkill, /同\s*`\[A\]`\s*连修 2 轮未收敛即熔断问用户/u);
  assert.match(designSkill, /单轮含\s*`≥2`\s*个独立大模块重构默认按模块分轮出稿/u);

  assert.match(designMethod, /迭代阶段分流/u);
  assert.match(designMethod, /方向探索态/u);
  assert.match(designMethod, /收尾定案态/u);
  assert.match(designMethod, /Tier L 未经用户看图拍板方向的首稿及多轮大改途中默认本态/u);
  assert.match(designMethod, /单轮若同时涉及\s*\*\*≥2 个独立大页面或重子系统重构\*\*/u);
  assert.match(designMethod, /主模式\s*vs\s*收尾辅模式清单/u);
  assert.match(designMethod, /收尾必跑专项自动断言/u);
  assert.match(designMethod, /可复用批量取证脚本路径与调用命令/u);
  assert.match(designMethod, /零耗时守住性能三灯红线、语义类名与主题\s*Token\s*切口/u);
  assert.match(designMethod, /严禁将探索稿直接定案升正/u);
  assert.match(designMethod, /秒级静态快筛清零\s*JS\s*语法、本地资源断链与关键\s*ID\s*拼写错/u);
  assert.match(designMethod, /优先编写或复用单次批量自动化取证脚本/u);
  assert.match(designMethod, /内置毫秒级机械\s*`\[A\]`\s*断言/u);
  assert.match(designMethod, /合理逻辑清晰度输出截图/u);
  assert.match(designMethod, /带编号拼图总览供主代理扫视/u);
  assert.match(designMethod, /按画面\/状态过滤以便局部微修仅重拍受影响子集/u);
  assert.match(designMethod, /单回合并行\s*`read_file`\s*看图定位/u);
  assert.match(designMethod, /禁止主模型在浏览器\s*MCP\s*上串行循环/u);
  assert.match(designMethod, /按页面\/主题群组并行派发\s*`2`\s*个（最多\s*`3`\s*个）/u);
  assert.match(designMethod, /第 2 轮复审起冻结\s*`\[B\]`\s*大改/u);
  assert.match(designMethod, /仅重测受改动影响的画面与对应分组/u);
  assert.match(designMethod, /仅喂该\s*`1–2`\s*张图单点复核/u);
  assert.match(designMethod, /若同一\s*`\[A\]`\s*硬伤连修 2 轮仍反复冲突未收敛，立刻熔断停循环/u);
  assert.match(designMethod, /多张无依赖配图同回合一次并行生图/u);
  assert.match(designMethod, /同任务续轮复用/u);

  assert.match(designAdoption, /处于方向探索态的候选稿严禁直接升正/u);
  assert.match(designAdoption, /候选原型模块化轻装与长会话维护/u);
  assert.match(designAdoption, /按独立子区域或职责拆分最小增量样式与脚本文件/u);
  assert.match(designAdoption, /适时压缩上下文或按阶段切新会话进入收尾定案/u);
  assert.match(designAdoption, /当前为方向探索稿（已验主模式核心画面，辅模式与全量终审将在方向定锚后收尾集中补齐）/u);
  assert.match(designAdoption, /写明复用前轮已实查结论/u);
  assert.match(designAdoption, /严禁拿探索自检冒充全量终审/u);

  // Core reasoning chain, SKILL.md & drawer conciseness budgets + root AGENTS.md alignment gate
  assert.match(designSkill, /产品目标与期望感受 → 上层抽象设计逻辑/u);
  for (const stepNum of [1, 2, 3, 4, 5, 6]) {
    assert.match(designSkill, new RegExp(`### Step ${stepNum}\\b`, "u"), `Missing Step ${stepNum} in design-resource/SKILL.md`);
  }
  const countNonWs = (s) => [...s.replace(/\s+/gu, "")].length;
  const designSkillLines = designSkill.trimEnd().split(/\r?\n/u).length;
  assert.ok(
    designSkillLines <= 120,
    `design-resource/SKILL.md has ${designSkillLines} lines (> 120); move detailed logic/experience into references/ or explicitly align with maintainer first`,
  );
  assert.ok(
    countNonWs(designSkill) <= 6000,
    `design-resource/SKILL.md has ${countNonWs(designSkill)} non-whitespace chars (> 6000 budget)`,
  );
  assert.ok(
    countNonWs(designReasoning) <= 12000,
    `design-resource/references/design-reasoning.md has ${countNonWs(designReasoning)} non-whitespace chars (> 12000 budget)`,
  );
  assert.ok(
    countNonWs(designMethod) <= 12000,
    `design-resource/references/design-method.md has ${countNonWs(designMethod)} non-whitespace chars (> 12000 budget)`,
  );

  const repoAgentsMd = await readFile(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
  assert.match(repoAgentsMd, /核心架构与护栏变更门禁/u);
  assert.match(repoAgentsMd, /动手修改前必须先向迭代者说清改动原因/u);
  assert.match(repoAgentsMd, /产品目标与期望感受 → 抽象设计逻辑 → 设计经验/u);
  assert.match(repoAgentsMd, /共性即跨风格硬标准/u);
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
