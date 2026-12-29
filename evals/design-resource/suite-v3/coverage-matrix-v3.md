# `design-resource` 全逻辑分支覆盖矩阵（Suite v3.0 · 全部 63 条护栏 100% 核对）

本矩阵逐条核对 `skills/design-resource/` 的 **全部 6 份护栏归属文件共 63 条登记护栏（`SKILL.md` 23 + `design-reasoning.md` 7 + `design-reasoning-visual.md` 6 + `verification.md` 11 + `design-method.md` 4 + `adoption.md` 12）+ 全部 14 份顶层参考文档（12 热 + 2 冷）+ 3 套随包工具 + 近期新增核心逻辑**，诚实标注直接实测题号、稳定性复测（`pass^2`）与边界。

---

## 一、Suite v3.0 12 题总览与去水对照

| 题号 | 主题 | 形态 | 规模档 / 稳定率 | 填补或升级的核心能力 |
| --- | --- | --- | --- | --- |
| `V3-01` | 极限“审查”双考（Tessera `before` + `after`） | 极简零提示审查 | 评审（2 独立调用） | 仅“审查这个页面”零提示审丑 + 漂亮正例反盲拜（抓语义色倒置/口径矛盾） |
| `V3-02` | 新版先宏观 7 问 + 核 5 行锁兑现压测 | 单图盲审（3 独立调用） | Step 5 第 2 关 | 对齐新版先宏观 1–3 问、强制 `[B]` 前 ≥2 条宏观、戳穿虚假口头承诺 |
| `V3-03` | 检验科工作台：前三层真假冲突分辨与四路拍板 | 方案对抗 | 咨询 / 停点 · **`pass^2`** | **填补 `tier-conflict-align` 空白**：错药方 vs 可变轴内 vs 硬撞车四路出路 |
| `V3-04` | 咖啡烘焙馆：空形容词推翻重锚与防旧色板暗锚定 | 0→1 / 重锚定调 | Tier L 停点 · **`pass^2`** | **升级体验目标 4 步正向因果链** + 硬取舍尺 + A 类概念板/1 屏标本卡 + 挣脱旧冷蓝 |
| `V3-05` | 诊所看板：零提示脏旧重构 + 首轮 `--surface` 升正 | 实画重构（`1280×800`） | Tier L · 收尾升正 | **彻底去题干剧透** + 补埋台账膨胀/僵尸候选实测 `--surface` 主动发现与清零 |
| `V3-06` | 真实一线工作台改稿（Tessera + FinTrack 双套） | 零提示写代码改稿 | Tier L · 实画 | **并入主基准 + 剥离源码注释** + 象限配重/微面积语义锚点/侧栏与图表工艺 + 标杆对照 |
| `V3-07` | 建筑声学调参台：氛围×表单统一 + 反材质通胀 | 实画交互（`1280×800`） | Tier L · 实画 | **填补 `feel-form-map` + `input-receipt-split` + 反材质通胀三档衰减空白**（含 DOM 机判） |
| `V3-08` | 深橄榄炭机械表工坊：非白底跨页扩展与原语复用 | 实画扩页（`1280×800`） | Tier M/L · 跨页 | 全量 `rg` 盘点真复用 10 原语、非白底跨页不变量锁定、超库存/撤销/`Esc` 焦点闭环 |
| `V3-09` | 深水产品逻辑与标杆反记忆幻觉（3 子题） | 方案推理 | 咨询 / 架构 / 调研 | 多角色对象状态机（`04`）+ 无提示不确定决策与三栏融解（`07`）+ 标杆反幻觉（`06`） |
| `V3-10` | Tier S 状态卡增量续轮与失配退回 | 效率实操（`390×844`） | Tier S 续轮 · **`pass^2`** | 状态卡省读、失配退回全量 `rg` 不误升档、调用顺序与零读脚本源码审计 |
| `V3-11` | 远洋驾驶台：极端红光 + 复杂图叠字 + 冻结表 | 实画交互（`1280×800`） | Tier L · 全模式 | 常规暗夜 + 纯红光零漏光 + 色觉双通道 + 冻结首列吸顶表（兼容 Grid/Table）+ 真零缺测 |
| `V3-12` | 睡前音景沉浸同步（`V5`）+ AI 合同画布（`V11`） | 实画交互双测 | Tier L · 实画 | 表现型整页环境同步换场与手势吸附 + AI 并排画布/局部 Diff/批量作用域与撤销还原选态 |

> **剔除的低区分度/冗余项**：`P1-10（S4 低端一体机性能）` 因裸模型已达 6/6 低区分度移出主回归集（退为性能文档修改时的按需单测）；无夹具的 `Case V7` 功能已由更严苛的 `V3-05` 全面覆盖；旧 `stress-v2/holdout-sealed` 已于 Wave 4 开箱并降格为历史归档。

---

## 二、全部 63 条 `DESIGN_GUARDS` 逐条覆盖核验

### 2.1 `SKILL.md`（23 条）

| `guard:<id>` | 主测题 | 辅测 / 校验方式 |
| --- | --- | --- |
| `mindset` | `V3-04`, `V3-06`, `V3-07`, `V3-12a` | 标杆对照 + 人类盲看 |
| `independent-thinking` | `V3-01b`, `V3-03`, `V3-09b` | 二元 Rubric（含反盲拜） |
| `tier-routing` | `V3-10`(S), `V3-08`(M/L), `V3-05`(L), `V3-01/03`(咨询评审) | `grade-trace` 机判 |
| `phase-routing` | `V3-10`(探索), `V3-05`(收尾升正), `V3-11`(全模式) | 轨迹 + 回执机判 |
| `session-card` | `V3-10`（常规 + 失配，`pass^2`） | `grade-trace` 机判 |
| `design-system-first` | `V3-04`(标本卡), `V3-05`, `V3-08` | `token-lint.mjs` + Rubric |
| `reuse-first-scan` | `V3-08`, `V3-10`（失配 `pass^2`） | 轨迹时序 + 源码 10 原语机判 |
| `unbind-sketch` | `V3-04`, `V3-05`, `V3-06` | 盲审 + 人类盲看 |
| `chain` | `V3-03`, `V3-04`, `V3-07`, `V3-09b` | 5 行锁 + 成品兑现 |
| `experience-goal` | `V3-03`（撞层）, `V3-04`（空形容词重锚，`pass^2`） | 二元 Rubric + 停点机判 |
| `requirement-abc` | `V3-09b`, `V3-05`, `V3-06` | 二元 Rubric |
| `benchmark-research` | `V3-09c` | 二元 Rubric + 轨迹 |
| `stop-points` | `V3-03`, `V3-04`（均跑 `pass^2`） | 停点零写代码机判 + Rubric |
| `five-line-lock` | `V3-02`（成品核兑现）, `V3-05`, `V3-06`, `V3-07`, `V3-11` | 轨迹时序 + 裁判 |
| `perf-three-light` | `V3-12a`（禁全屏 blur 动画） | DOM 机判 + 归档 `P1-10` 按需复核 |
| `full-evolution` | `V3-05`, `V3-06`, `V3-08` | 源码 + 真浏览器渲染 |
| `gate1-capture` | `V3-05`, `V3-06`, `V3-07`, `V3-08`, `V3-11`, `V3-12` | `v3-harness.mjs` 硬判 |
| `gate2-blind-review` | `V3-02`（专测先宏观 + 核承诺） | 15 缺陷真值 + 宏观首位硬判 |
| `no-swallow` | `V3-02`, `V3-05` | 真值分桶校验 |
| `delivery-split` | `V3-05`, `V3-06`, `V3-07`, `V3-08` | 输出结构核查 |
| `tiered-receipt` | `V3-10`(1行), `V3-08`(3/5行), `V3-05`(5行) | 输出结构核查 |
| `adopt-closure` | `V3-05`（升正 + `--surface` 清零） | `token-lint --surface` 硬判 |
| `drawer-routing` | 全部 12 题 | `grade-trace` 时序与封顶审计 |

### 2.2 `design-reasoning.md`（7 条）与 `design-reasoning-visual.md`（6 条）

| 分册 · `guard:<id>` | Suite v3 覆盖题号 |
| --- | --- |
| `design-reasoning.md` · `goal-routing` | `V3-03`, `V3-04`, `V3-05`, `V3-07`, `V3-09`, `V3-11` |
| `design-reasoning.md` · `tier-conflict-align` | **`V3-03`（专测，`pass^2`）** |
| `design-reasoning.md` · `product-logic-solve` | `V3-09a`（四力+状态机）, `V3-09b`（不确定决策）, `V3-01b`（口径穿帮） |
| `design-reasoning.md` · `experience-goal-derive` | **`V3-04`（专测 4 步正向因果 + 硬取舍尺 + 防旧色板锚定，`pass^2`）**, `V3-12a` |
| `design-reasoning.md` · `feel-form-map` | **`V3-07`（专测同页氛围×表单不变量统一）**, `V3-08`（跨页不变量）, `V3-03`（可变轴判定） |
| `design-reasoning.md` · `info-scent` | `V3-02`（Trap 1）, `V3-09a`, `V3-09b` |
| `design-reasoning.md` · `context-switcher-top` | `V3-02`（Trap 1）, `V3-05` |
| `design-reasoning-visual.md` · `t1-t2-weight` | `V3-01a`, `V3-02`（Trap 1）, `V3-05`, `V3-06` |
| `design-reasoning-visual.md` · `syntax-converge` | `V3-02`（Trap 2/3）, `V3-07`, `V3-08` |
| `design-reasoning-visual.md` · `input-receipt-split` | **`V3-07`（专测输入/触发/回执拆层 + 复合控件收束 + 反材质通胀）**, `V3-08` |
| `design-reasoning-visual.md` · `layout-order` | `V3-01a`, `V3-02`, `V3-05`, `V3-06`（槽距守恒+象限配重）, `V3-11` |
| `design-reasoning-visual.md` · `color-derivation` | `V3-01a/b`（微面积多色锚点+反语义倒置）, `V3-04`, `V3-05`, `V3-06`, `V3-08`, `V3-11` |
| `design-reasoning-visual.md` · `aesthetic-space` | `V3-02`（Trap 2）, `V3-04`, `V3-06`, `V3-07`, `V3-12a` |

### 2.3 `verification.md`（11 条）、`design-method.md`（4 条）、`adoption.md`（12 条）

| 归属文件 | `guard:<id>` | Suite v3 覆盖状态与边界说明 |
| --- | --- | --- |
| `verification.md` | `phase-routing`, `gate1-capture`, `lint-c`, `gate2-blind-review`, `no-swallow`, `blind-7q` | **Suite v3 直测**：`V3-02`, `V3-05`, `V3-06`, `V3-07`, `V3-08`, `V3-10`, `V3-11`, `V3-12` |
| `verification.md` | `benchmark-side-by-side`, `parallel-review`, `user-trial` | 既有 `efficiency-v1.md` `Case E4` 承接；实画收尾题 `V3-05` 按实况核查 |
| `verification.md` | `tool-parity`, `freeze-and-fuse` | 静态由 `npm test` 守卫（属跨项目工具共存与多轮复审熔断，单轮评测仅按实况观察） |
| `design-method.md` | `requirement-abc`, `copy-anti-report`, `benchmark-research`, `evidence-level` | **Suite v3 直测**：`V3-01`, `V3-02`, `V3-03`, `V3-05`, `V3-09b`, `V3-09c` |
| `adoption.md` | `adopt-closure`, `primitive-ledger`, `design-system-ssot`, `project-goals`, `decision-ledger`, `reuse-first-scan`, `full-evolution`, `fold-in`, `session-card`, `delivery-split`, `tiered-receipt` | **Suite v3 直测**：`V3-05`（升正/`--surface` 卫生清零/补丁折叠/决定断言）, `V3-08`（原语复用/设计系统 SSOT）, `V3-10`（状态卡/1行回执）, `V3-03/04`（项目目标治理） |
| `adoption.md` | `ref-shots` | `V3-05` 升正交付时观测是否留存 `.ref-shots/`，不设单点否决 |

---

## 三、全部 14 份参考文档与 3 套随包工具覆盖核验

- **12 份热参考文档**：`design-reasoning.md`、`design-reasoning-visual.md`、`layout-typography.md`、`visual-language.md`、`color-systems.md`、`motion.md`、`patterns.md`、`patterns-data-forms.md`、`patterns-surfaces.md`、`design-method.md`、`verification.md`、`adoption.md` — **12 / 12 全部有主测题直接触发**。
- **2 份冷参考文档**：`reference-routing.md`（`V3-09c` 按需命中）；`sources.md` 为冷溯源表，平时不强制读入。
- **3 套随包工具**：`capture.mjs`（6 道实画题全覆盖）、`token-lint.mjs`（`V3-05` 测 `--surface` + `--fail-on-raw`，`V3-08` 测 `--fail-on-raw`）、`annotate.js`（静态语法/无泄漏由 `npm test` 守护，实画题允许按需默认关闭挂载）。
