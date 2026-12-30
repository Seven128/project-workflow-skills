# Project Workflow Skills (`project-workflow-skills`)

跨项目复用的全局只读研发工作流技能套件，与仓库级记忆胶水层（如 `project-tiny-context-harness`）正交解耦。

- **全局只读插件本体**：安装一次到用户全局宿主目录（Antigravity 原生 Plugin / Claude Code / 自定义目录），**不拷入业务仓库 Git**。
- **业务仓库薄适配文件**：项目专属路径、命令、文案和禁令写在业务仓库的 `.agents/workflow/<skill>.md`（普通 Markdown，无 `SKILL.md` frontmatter，不占宿主 Skill 列表、不抢触发）。
- **防误改双重保险**：安装后默认开启文件只读位（`0o444` / Windows `ReadOnly`）+ 单 Skill 级 `.workflow-skill.json`（及 AGY 根目录 `.workflow-plugin.json`）LF 规范化 SHA-256 哈希校验，发现本地改动或未受管同名目录时 **fail-closed 拦截**。

## 内置 5 套自包含工作流 Skill

每套 Skill 目录 100% 自包含（无跨技能相对链接），可全量安装，也可按需子集安装：

| Skill | 职责 | 按需 L3 参考 |
| --- | --- | --- |
| `solution-research` | 问题定义核查、第一性原理根因、开局澄清硬卡点、2–3 版实质差异方案与 4 项固定结论槽位（一阶对比 / 5 维完整成本速核 / 最强反对者反证 / 存量历史来由） | `references/full-cost-framework.md` |
| `design-resource` | 两段式专家级产品与 UI/UX 推理：项目侧一次定调并持久化「产品目标 → 体验目标 → 项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）」（合法壳层可行域、表征模型与光感基调、立场反目标、关键帧感受、硬取舍尺与概念板，缺省停下请拍板），Skill 内每轮沿「（产品目标 + 体验目标 + 项目设计程序）→ 抽象设计逻辑 → 设计经验」按目标路由四阶推演（意图分权、信息→微视觉编码、极性中立表面分层拓扑 A/B/C、明度即强调三路主钮、实体纸面窄边界与小组件原子短词），经两阶段解耦、上游「脱字看骨」自检与下游 `ledger.json` 编译契约阻断前端语料惯性；以设计系统为唯一取值源、已拍板决定写自动断言、升正时补丁折回组件本体并留存 `ledger.json` 供二轮防回归；`Tier S/M/L` 与双门禁兜底（`capture.mjs` 机械 `[A]`/`[C]` 含 `--ledger` 契约与 `[data-artifact-zone]` 豁免 + `token-lint.mjs` 源码与卫生检查 + 原文透传 7 问双桶独立盲审、标杆并排与首次用户试用）。设计架构见 [`docs/design-resource-architecture.md`](docs/design-resource-architecture.md)，演进防劣化规范见 [`docs/design-resource-anti-degradation.md`](docs/design-resource-anti-degradation.md) | `references/framing-and-conflict.md`、`design-reasoning.md`、`design-reasoning-visual.md`、`layout-typography.md`、`visual-language.md`、`color-systems.md`、`color-palettes.md`、`patterns.md`、`patterns-data-forms.md`、`patterns-surfaces.md`、`motion.md`、`design-method.md`、`project-setup.md`、`adoption.md`、`ui-compilation.md`、`verification.md`、`reference-routing.md`、`sources.md`、`upstream/**`；随包零依赖工具 `scripts/capture.mjs`（批量截图 + `--ledger` 编译契约与机械 `[A]`/`[C]` 检查 + 决定断言 + 拼图）、`scripts/token-lint.mjs`（设计系统字面量、`<feTurbulence>` 与表面卫生检查）、`scripts/annotate.js`（默认关闭的批注浮层） |
| `durable-goal` | 建立唯一索引、完整要求、唯一可实施方案（含技术/AGY 必读约束、职责有界的结构化可判伪验收清单四元组、反有损压缩参考源 `git diff` 清点与并列一等事实源绑定、多波次 Wave 间闸门、存量改版对照表与视觉层级底线）与必要 Context 后按 4 项停点自检停在待实施确认点；严格方案修改授权边界与产品歧义协议 | `references/technical-implementation.md`、`host-antigravity.md` |
| `development-execution` | 机械规范前移秒级静态门禁 → 本地服务与受控批跑脚本驱动 `git diff` 运行态观测（Token→渲染链与参考源源码级逐项对账、空间/状态出口与非默认边界态完整、禁静默视觉降级、Stage 2/3 分工去重与 `SIMULATOR_ONLY` 边界、高渲染风险类按需触发帧级/内存回归）→ 真机/预发接力三阶闭环；按真实依赖 DAG 排程与拆分胖 Worker、并行防夹缝与全仓横切项单一清零、Coordinator 单一独占共享 GUI 与轻量 Wave 闸门；按改动复杂度/风险面自动触发独立只读 Verifier 并与长耗时 CI/部署强制并行（含异步等待纪律、回锚参考源 diff 查漏与未覆盖边界态单标 `UNVERIFIED`）；阻断量化/契约反向劣化与逐项核销 + 3 行汇总回执 | `references/engineering-boundaries.md`、`runtime-verification.md` |
| `handoff` | 全程业务代码只读不改，覆盖三类场景：单对话调研/设计定案增量落盘（含反有损压缩参考源 `git diff` 反向清点、并列一等事实源绑定、存量改版对照表、视觉层级底线与结构化验收清单）、开发中切对话落盘清理，以及**场景 3 多会话/多来源汇聚整理**（强制「先对齐、再汇总、后审计」：逐源建账、代码只读核对、冲突/联动暴露、4 段防漏映射输出与 100% 覆盖审计）；AGY 实施期先问 token 偏好再按矩阵定稿模式与斜杠防呆（明示省 token 不跳过交付前独立只读 Verifier），附 4 行执行回执输出续作提示词 | `references/host-antigravity.md`、`multi-source-consolidation.md` |

## 快速安装与日常管理（要求 Node.js 24+，零外部依赖）

```sh
# 1. 安装到 Antigravity 全局插件目录（默认开启只读锁）
node bin/wf-skills.mjs install --all --host agy

# 2. 按需安装到 Claude Code 或自定义目录（仅管理这 5 个技能目录，绝不触碰同级其他全局 Skill）
node bin/wf-skills.mjs install solution-research handoff --host claude

# 3. 检查完整性与只读锁状态
node bin/wf-skills.mjs status --host agy

# 4. 升级已安装技能（fail-closed：有本地误改时拦截并提示迁入 .agents/workflow/<skill>.md）
node bin/wf-skills.mjs update --host agy [--dry-run] [--reset]

# 5. 安全卸载（自动解锁只读位后再清理）
node bin/wf-skills.mjs uninstall --all --host agy
```

> **Windows 只读锁说明**：默认 `--readonly` 会给已安装的受管文件加上 Windows 只读属性，从源头阻止业务仓库中的 Agent 顺手修改全局本体。因 Windows 只读位会阻止第三方直接删除文件，**更新或卸载请统一通过 `wf-skills update` / `wf-skills uninstall`**（如需兼容 Antigravity UI 直接卸载，安装时传入 `--no-readonly`）。

## 消费仓库接入方式（极薄适配 + 显式路由）

1. 在业务仓库按需创建 `.agents/workflow/<skill>.md`（建议 ≤ 40 行：只写本项目路径、工具命令、文案/禁令覆盖和指向 `project_context/**` 的链接，不重复抄写工程规则）。
2. 在业务仓库根 `AGENTS.md`（Tiny Context 托管块之外）添加显式点名路由（只写 Skill 名称和相对路径，不写本机绝对路径）：

```markdown
## Workflow skills routing
- 方案调研/选型：使用 `solution-research`（项目补充见 `.agents/workflow/solution-research.md`）
- UI/UX 设计与交互稿：使用 `design-resource`（项目补充见 `.agents/workflow/design-resource.md`）
- 任务立项与唯一方案：使用 `durable-goal`（项目补充见 `.agents/workflow/durable-goal.md`）
- 授权开发与验证闭环：使用 `development-execution`（项目补充见 `.agents/workflow/development-execution.md`）
- 定案落方案 / 多会话汇聚整理 / 切对话交接：使用 `handoff`（项目补充见 `.agents/workflow/handoff.md`）
```
