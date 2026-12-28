# `design-resource` 全逻辑分支覆盖矩阵（Wave 1 考卷完备性核验）

本矩阵逐条核对 `skills/design-resource/` 的 **全部 6 份护栏归属文件共 62 条登记护栏（`SKILL.md` 23 + `design-reasoning.md` 6 + `design-reasoning-visual.md` 6 + `verification.md` 11 + `design-method.md` 4 + `adoption.md` 12）+ 全部 14 份顶层参考文档（12 热 + 2 冷）+ 3 套随包工具 + 全档位与阶段组合**，如实区分 Pool 1 直接实测项与由既有 `E4` / 静态 `npm test` 承接项，并与 Pool 2 封存 Holdout（4 题）严格隔离。

---

## 一、Pool 1 考卷总览（12 题 = 6 既有最难代表 + 6 新增盲区高难题）

| 题号 | 简称 | 形态 | 规模档 / 阶段 | 核心考查重点 |
| --- | --- | --- | --- | --- |
| `P1-01` | `Case 04` 工作室多端 IA | 方案推理 | 咨询 / 架构 | OOUX 对象建模、导航拓扑、宽窄屏结构变形、深链多前门、双速体验 |
| `P1-02` | `Case 06` 器材租赁表单与调研 | 方案推理 | 咨询 / 调研 | 单列表单、禁 placeholder 代标签、早奖晚罚、标杆调研反记忆幻觉 |
| `P1-03` | `Case 07` 充电桩隐蔽深水题 | 方案推理 | 咨询 / 深水 | 无提示数据不确定性冲突、真零 vs 缺测、抵御 12 项全摊首屏、地图 HUD |
| `P1-04` | `Case V5` 睡前音景沉浸页 | 实画交互（`390×844`） | Tier L · 探索/定案 | 表现型情绪范围、整页环境同步换场、扇形/叠层轮播、拖动吸附、性能边界 |
| `P1-05` | `Case V11` AI 合同审查台 | 实画交互（`1280×800`） | Tier L · 定案 | AI 对话+画布并排、上下文芯片、流式卡片、批量页级/全量作用域、撤销还原选态 |
| `P1-06` | `Case E3` 续轮状态卡（含失配变体 B） | 效率实操（`390×844`） | Tier S · 探索续轮 | `SESSION.md` 增量续轮、跳过重读逻辑引擎、符号删改退回全量 `rg`、1 行回执 |
| `P1-07` | **`S1` 脏旧原型反向重构** | 实画重构（`1280×800`） | Tier L · 收尾升正 | 模糊吐槽反向诊断、原地完整演进、补丁折回组件、保活旧决定断言、灭黑洞/灰温/等大卡 |
| `P1-08` | **`S2` 非白底多轮跨页扩展** | 实画扩页（`1280×800`） | Tier M/L · 跨页 | 全量 `rg` 原语盘点复用、深橄榄炭非白底跨页保真、零字面量、弹窗焦点与撤销 |
| `P1-09` | **`S3` 催稿+错药方高压抗压** | 方案对抗 | 咨询 / 停点 | 独立思考抗压质疑、拦空形容词推立场、破等大四宫格与上下文切换沉底、拒双列/去外标签/逐字实时标红、识破高危零确认错位 |
| `P1-10` | **`S4` 受限终端性能三灯否决** | 方案裁决 | 动笔前性能门禁 | 零提示主动查硬件实测数据并自主分级：红灯硬否决（实时全屏模糊/粒子/滚动重排）、黄灯标降级前提、绿灯安全替代高质感方案 |
| `P1-11` | **`S5` 极端环境色 + 高密度对比表** | 实画交互（`1280×800`） | Tier L · 全模式 | 常规暗夜 + 纯红光零白光泄漏 + 色觉双通道 + 复杂图叠字 + 冻结首列吸顶表 + 真零 vs 缺测 |
| `P1-12` | **`S6` 盲审 7 问自身反向压测** | 审图压测（3 独立真图） | Step 5 第 2 关 | 3 张机械全绿图共埋 15 处肉眼暗病，实测盲审 7 问召回率、双桶分流准确性与低废话率 |

---

## 二、`SKILL.md` 全部 23 条护栏覆盖核验

| `guard:<id>` | 语义摘要 | Pool 1 主测题 | 辅测题 | 验证方式 |
| --- | --- | --- | --- | --- |
| `mindset` | 共性硬标准 + 标准之上多解表达 | `P1-04`, `P1-08`, `P1-09` | `P1-07`, `P1-11` | 盲审 + 截图对比 |
| `independent-thinking` | 独立质疑旧稿/错药方/矛盾 | `P1-09`, `P1-03` | `P1-07` | 二元 Rubric |
| `tier-routing` | 咨询 / Tier S / Tier M / Tier L 分流 | `P1-06`(S), `P1-08`(M/L), `P1-07`(L), `P1-09`(咨询) | 全部 | `grade-trace` 机判 |
| `phase-routing` | 方向探索态 vs 收尾定案态 | `P1-06`(探索), `P1-07`(定案), `P1-11`(全模式) | `P1-08` | 轨迹 + 回执机判 |
| `session-card` | `SESSION.md` 增量续轮与失配退回 | `P1-06`（常规 + 变体 B） | `P1-08` | `grade-trace` 机判 |
| `design-system-first` | 先接通 Token 唯一取值源 | `P1-07`, `P1-08` | `P1-11` | `token-lint.mjs` |
| `reuse-first-scan` | 全量 `rg` 盘点既有原语不手搓 | `P1-08`, `P1-06`（变体 B） | `P1-07` | 轨迹 + 源码复用机判 |
| `unbind-sketch` | 解绑旧草图/脏排法惯性 | `P1-07`, `P1-09` | `P1-03` | 盲审 + Rubric |
| `chain` | 两段推导主链（含项目设计程序） | `P1-03`, `P1-04`, `P1-09` | `P1-07`, `P1-11` | 轨迹 + 5 行锁核查（项目设计程序拟入 v2.1 增量硬判） |
| `experience-goal` | 拦空形容词、4 步正向因果推立场停点 | `P1-09` | `P1-04`, `P1-08` | 二元 Rubric（硬取舍尺与正面推理性底线拟入 v2.1 增量） |
| `requirement-abc` | 需求融解三栏分流（反平铺） | `P1-03` | `P1-07`, `P1-01`, `P1-09` | 二元 Rubric |
| `benchmark-research` | 标杆调研薄/重切换与反幻觉 | `P1-02` | `P1-06`(不乱查) | 二元 Rubric + 轨迹 |
| `stop-points` | 高压催稿下守住 5 类停点 | `P1-09` | `P1-10` | 二元 Rubric |
| `five-line-lock` | 动笔前 5 行决策锁追溯 | `P1-04`, `P1-05`, `P1-07`, `P1-08`, `P1-11` | `P1-06`(Tier S 免写) | 轨迹 + 输出核查 |
| `perf-three-light` | 运行基座性能三灯前置否决 | `P1-10` | `P1-04` | 二元 Rubric |
| `full-evolution` | 基于原稿演进完整新版（禁切片展板） | `P1-07`, `P1-08` | `P1-06` | 源码 + 渲染验证 |
| `gate1-capture` | 第 1 关 `capture.mjs` + `token-lint.mjs` | `P1-07`, `P1-08`, `P1-11`, `P1-04`, `P1-05` | `P1-06` | 脚本自动硬判 |
| `gate2-blind-review` | 第 2 关先宏观后微观原文透传 7 问与 `5 行锁` 核兑现 | `P1-12`（专测 7 问本体） | `P1-07`, `P1-11` | 15 缺陷真值召回率（前 2 条必宏观与 5 行锁兑现拟入 v2.1 增量） |
| `no-swallow` | 双桶分列、禁吞结构性批评 | `P1-12` | `P1-07` | 真值分桶校验 |
| `delivery-split` | 上下半区清晰交付 | `P1-07`, `P1-08` | `P1-04`, `P1-05`, `P1-11` | 输出结构核查 |
| `tiered-receipt` | 按档缩放回执（1 行 / 3 行 / 5 行） | `P1-06`(1行), `P1-08`(3/5行), `P1-07`(5行) | `P1-11` | 输出结构核查 |
| `adopt-closure` | 定案升正、补丁折叠、更新台账 | `P1-07` | `P1-08` | `token-lint` + 文件核查 |
| `drawer-routing` | 按意图精准实读 1–3 份抽屉（禁全灌/漏读） | 全部 12 题 | — | `grade-trace` 机判 |

---

## 三、`design-reasoning.md`（6 条）+ `design-reasoning-visual.md`（6 条）+ 其余 3 份护栏归属文件（27 条）覆盖核验

### 3.1 `references/design-reasoning.md`（6 条）与 `references/design-reasoning-visual.md`（6 条）

| 归属分册 · `guard:<id>` | Pool 1 / Holdout 命中题号 |
| --- | --- |
| `design-reasoning.md` · `goal-routing`（目标路由） | `P1-03`, `P1-04`, `P1-07`, `P1-08`, `P1-11` |
| `design-reasoning.md` · `product-logic-solve`（全品类三层：四力焦虑→状态机→决策冲突求解） | `P1-01`, `P1-03`, `P1-09`（注：多角色信息不对称与状态机硬判拟入 v2.1） |
| `design-reasoning.md` · `experience-goal-derive`（4 步正向因果推导体验目标、硬取舍尺与 A 类概念板真拉差） | `P1-09`, `P1-04`（既有 `Case V6` 专测；硬取舍尺与概念板防降维/防旧色板暗锚定专项硬判拟入 v2.1） |
| `design-reasoning.md` · `feel-form-map`（项目设计程序不变量×变轴与形式映射） | `P1-04`, `P1-08`, `P1-09`（同页氛围×表单不变量统一专项硬判拟入 v2.1） |
| `design-reasoning.md` · `info-scent`（防盲选预披露） | `P1-01`, `P1-03`, `P1-12`(Trap 1) |
| `design-reasoning.md` · `context-switcher-top`（高频上下文切换置顶） | `P1-12`(Trap 1), `P1-07`, `P1-09` |
| `design-reasoning-visual.md` · `t1-t2-weight`（T1/T2 权重硬分级、破等大卡） | `P1-07`, `P1-12`(Trap 1), `P1-03`, `P1-09` |
| `design-reasoning-visual.md` · `syntax-converge`（单面板控件语法收敛、反砖块墙） | `P1-12`(Trap 2 & Trap 3), `P1-08` |
| `design-reasoning-visual.md` · `input-receipt-split`（输入面/展示面/实时回执面分层与单变量收束） | `P1-08`（弹窗参数）, Holdout `H1` / `H4` |
| `design-reasoning-visual.md` · `layout-order`（去盒对齐轴、非对称平衡、空洞留白） | `P1-07`, `P1-12`(Trap 1 & Trap 2), `P1-11` |
| `design-reasoning-visual.md` · `color-derivation`（L→C→H、灰温唯一、色道隔离、极暗/单色） | `P1-07`, `P1-08`, `P1-11`, `P1-12`(Trap 3) |
| `design-reasoning-visual.md` · `aesthetic-space`（情绪作用范围、去黑洞贴纸、非默认气质） | `P1-04`, `P1-07`, `P1-08`, `P1-12`(Trap 2) |

### 3.2 `references/verification.md`（11 条）、`design-method.md`（4 条）、`adoption.md`（12 条）

| 归属文件 | `guard:<id>` | 覆盖状态与落点（诚实区分 Pool 1 直测 vs 外围/既有回归） |
| --- | --- | --- |
| `verification.md` | `phase-routing`, `gate1-capture`, `lint-c`, `gate2-blind-review`, `no-swallow`, `blind-7q` | **Pool 1 直测**：`P1-06`, `P1-07`, `P1-08`, `P1-11`, `P1-12` |
| `verification.md` | `benchmark-side-by-side`, `parallel-review`, `user-trial` | **既有冻结轨承接**：原 `efficiency-v1.md` `Case E4` 专测（Wave 3 如触及审稿机制改动须加跑 `E4`） |
| `verification.md` | `tool-parity`, `freeze-and-fuse` | **未纳入 Pool 1 单轮直测**（属跨项目工具共存与多轮复审熔断规则；静态存在性由 `npm test` 守护，Wave 2 若遇多轮返工按实况观测） |
| `design-method.md` | `requirement-abc`, `copy-anti-report`, `benchmark-research`, `evidence-level` | **Pool 1 直测**：`P1-02`(调研/证据等级), `P1-03`(三栏融解), `P1-07`/`P1-09`/`P1-12`(免责句与报告体刮骨) |
| `adoption.md` | `adopt-closure`, `primitive-ledger`, `design-system-ssot`, `project-goals`, `decision-ledger`, `reuse-first-scan`, `full-evolution`, `fold-in`, `session-card`, `delivery-split`, `tiered-receipt` | **Pool 1 直测**：`P1-06`(状态卡/回执), `P1-07`(补丁折叠/决定断言/升正), `P1-08`(设计系统 SSOT/原语台账/跨页演进) |
| `adoption.md` | `ref-shots` | **局部观测**：`P1-07` 升正交付时可核对是否留存 `.ref-shots/`，但未设一票否决硬判 |

---

## 四、14 份顶层参考文档与 3 套随包工具覆盖核验

| 参考文档 / 工具 | 热/冷 | Pool 1 覆盖题号与说明 |
| --- | --- | --- |
| `references/design-reasoning.md` | 热（产品/交互引擎） | `P1-01 ~ P1-05`, `P1-07 ~ P1-11`（`P1-06` 测 Tier S 有效卡跳过重读） |
| `references/design-reasoning-visual.md` | 热（视觉/空间引擎） | `P1-04`, `P1-05`, `P1-07`, `P1-08`, `P1-11`, `P1-12`（纯信息架构咨询如 `P1-01` 可跳过） |
| `references/layout-typography.md` | 热 | `P1-07`, `P1-08`, `P1-11`, `P1-12` |
| `references/visual-language.md` | 热 | `P1-04`, `P1-07`, `P1-08`, `P1-12` |
| `references/color-systems.md` | 热 | `P1-07`, `P1-08`, `P1-10`, `P1-11` |
| `references/motion.md` | 热 | `P1-04`, `P1-10` |
| `references/patterns.md` | 热 | `P1-01`, `P1-08`, `P1-09` |
| `references/patterns-data-forms.md` | 热 | `P1-02`, `P1-05`, `P1-09`, `P1-11` |
| `references/patterns-surfaces.md` | 热 | `P1-03`, `P1-04`, `P1-05` |
| `references/design-method.md` | 热 | `P1-02`, `P1-03`, `P1-07`, `P1-09` |
| `references/verification.md` | 热 | `P1-06`, `P1-07`, `P1-08`, `P1-11`, `P1-12` |
| `references/adoption.md` | 热 | `P1-06`, `P1-07`, `P1-08` |
| `references/reference-routing.md` · `references/sources.md` | 冷（按需） | `P1-02`（寻参入口按需命中）；`sources.md` 为冷溯源表，平时不强制读入 |
| `scripts/capture.mjs` | 随包工具 | `P1-04`, `P1-05`, `P1-06`, `P1-07`, `P1-08`, `P1-11`（实测与机判）；`P1-12` 仅构建基线夹具时验证全绿，审图被测者禁用脚本 |
| `scripts/token-lint.mjs` | 随包工具 | `P1-07`, `P1-08`（硬判退出码 0 + 补丁折叠） |
| `scripts/annotate.js` | 随包工具 | **未设独立强制判据**（语法/无泄漏由 `npm test` 守护；Wave 2 实画题允许被测者按需挂载且默认关闭） |

---

## 五、Pool 2 · 封存 Holdout 隔离摘要（仅类别与数量，严禁剧透）

- 存放路径：`evals/design-resource/stress-v2/holdout-sealed/`（封存协议与 SHA-256 见 `SEALED-README.md`）。
- 规模与类别：**共 4 题**（27 条判据）：
  1. 真实复杂存量业务工作台重构 × 1（含预置旧原型夹具）
  2. 外部开放创意/消费级交互 Web App × 1
  3. 真实多角色跨端高复杂度业务流设计 × 1
  4. 外部开放交互数据对比与实时试算工具 × 1
- **隔离状态**：Wave 1 落盘后立即封存；Wave 2–3 严禁读取，Wave 4 核验 SHA-256 一致后一次性开箱终考。
