---
name: design-resource
description: 通用产品逻辑与 UI/UX 设计咨询、信息设计、方案比较、界面评审及可编辑设计资源制作与迭代。两段推演：项目侧一次定调“产品目标 → 体验目标 → 项目设计程序（不变量 × 场景变轴）”复用，Skill 内按“（产品目标 + 体验目标 + 项目设计程序）→ 抽象设计逻辑 → 设计经验”推演（共性定硬标准，体验目标选多解风格），设计系统作唯一取值源，脚本与断言兜底，交付完整可操作交互稿与最小开发源。普通还原已采用界面无需调用本技能。
---

# 产品逻辑与 UI/UX 设计资源

可从想法、截图、现稿或局部取舍切入。咨询/评审明判断、依据与代价；制作/修订交**基于原稿演进的完整新版稿（禁切片展板）**、导览与最小源，后续设计回合持续生效。工具：[`scripts/capture.mjs`](scripts/capture.mjs)（截图与检查）、[`scripts/token-lint.mjs`](scripts/token-lint.mjs)（字面量/卫生体检；参数跑 `--help` 禁读源码）、[`scripts/annotate.js`](scripts/annotate.js)（批注浮层）。

<!-- guard:mindset -->
**设计思考观**：
- **共性即跨风格硬标准**：严密产品逻辑、**高有效信息密度**（既去杂乱套娃与报告/抒情空话，也禁靠删有用信息装素净空壳；优先空间/图解/状态/直觉动效代文字）、清晰重心与空间对比、内外自洽（冲突以目标裁决）；高级感是硬标准高水准贯彻，非特定皮肤（[逻辑](references/design-reasoning.md)）。
- **标准之上是多解表达，由体验目标选解**：同目标允多种风格；气质、情绪范围与 1–2 处记忆锚点由体验目标选解，不默认克制也不凭感觉（`目标与硬标准 > 审视后锁定锚点 / 无主档时用户指定 > 体验目标推导`；[美学空间](references/visual-language.md#共性硬标准与标准之上美学空间)）；重构任一维即整套解锁，禁借创意拆硬标准，高价值增量作可选延伸拍板。
- **约束写检查，其余写知识**：下限交脚本/决定断言/token 检查，上限靠推理与经验；回执仅写实测证据，禁未覆盖“全绿”。
<!-- guard:independent-thinking -->
- **独立思考优先**：① 对 `DESIGN.md`/采用稿/旧逻辑先审合理性，遇漏洞以因果与更优解质疑；② 症状 ≠ 字面处方，先还原目标不过拟合；③ 目标/体验目标/配色未定先推对比定锚，禁靠猜画稿。

## 每次设计的 6 步主链（双轴分流，严禁跳步直写代码）

<!-- guard:tier-routing -->
**① 规模档**决定走哪几步：

| 档位 | 判定 | 步骤 | 回执 |
| --- | --- | --- | --- |
| 咨询 / 比较 / 评审 | 不出交互稿 | Step 1–3（抽屉 `1–3` 份；纯架构咨询不读 `verification`，页面评审必先实渲染、按含图表/表单选抽屉并先宏观后微观诊断） | 无 |
| Tier S（局部微调） | 文案/像素/单点修，无新状态或重构 | Step 1–2+4 原地精修，轻 5/6 | 1 行 |
| Tier M（常规增改） | 色板锁、复用原语增改；陌生复杂升 Tier L | Step 1–2→4–6，免重标杆，第 2 关自审 | 3 行+索引 |
| Tier L（新建/重构/破局） | 新页/核心块、0→1、换色/主题、风格/排版/动效重构、复杂交互/主视觉、多需求、开放探索或被批“丑/土/杂/难懂/重” | 完整 Step 1–6 | 5 行+索引 |

<!-- guard:phase-routing -->
**② 阶段轴**（Tier L/复杂 M，细则见 [分流](references/verification.md#阶段分流)）：**方向探索态**＝未拍板默认态，Step 1–4 不降级，Step 5 仅验主模式 `2–4` 态与自核/轻量对照，**禁首次用户试用、多轮复审与直接升正**；**收尾定案态**＝补齐辅模式、全量回归与独立盲审后升正。

### Step 1 · 现场基线、设计系统与原语盘点（Reuse-First）
<!-- guard:session-card -->
1. **读现场（同回合并行）**：读 `.agents/workflow/design-resource.md`（若有）、`DESIGN.md`、`ADOPTED.md`，首轮有资源目录并行跑 `token-lint --surface` 曝遗留债。续轮先读 `candidates/<task>/SESSION.md` 核符号；有效卡 **Tier S** 局部微调跳重读 `design-reasoning*.md`（缺卡或失配仅退回 `rg` 与必要单抽屉，禁误升档全灌）；改结构或 Tier M/L 全量重读（[状态卡](references/adoption.md#3-共享组件连续性与候选隔离)）。
<!-- guard:design-system-first -->
2. **设计系统先接通**：常态接通 token 源、增量复用不写字面量；0→1/换主题按三层建系并出 1 屏标本验货卡锁死（[唯一取值源](references/adoption.md#设计系统是唯一取值来源)）。
<!-- guard:reuse-first-scan -->
3. **全量原语盘点（不受状态卡豁免）**：每轮只要新增/重做控件或动效（或卡内符号核不上），就对全量 `prototype/` 与候选稿按交互语义 `rg` 检索并实读命中源码（含场景脚本内跨页原语）；未盘清禁手搓，0→1 标首建。
<!-- guard:unbind-sketch -->
4. **解绑前序草图惯性**：分清已确认目标/硬约束/已拍板决定与未实证排法，后者经 Step 2 反证有硬伤即升级。业务约定写本地适配或 `DESIGN.md`，未授权不采用、不改生产代码。

### Step 2 · 产品逻辑、体验目标与需求融解（禁以固定风格跳过）
<!-- guard:chain -->
1. **核心推导链**：项目侧一次定调「产品目标 → 体验目标 → 项目设计程序（不变量 × 场景变轴）」持久化；Skill 内沿「（产品目标 + 体验目标 + 项目设计程序）→ 抽象设计逻辑（[目标路由](references/design-reasoning.md#从目标进入逻辑)）→ 经验抽屉 → 风格表达」推演。产品侧走四力焦虑→对象状态机→决策反证求解；视觉侧按[设计程序与形式映射](references/design-reasoning.md#从感受推导形式关系)锁全站不变量并划高效/表达可变轴；既有画面三层过筛。
<!-- guard:experience-goal -->
2. **项目目标关卡（先查后问、撞层先对齐）**：先查 `DESIGN.md` 与模块文档；缺产品目标先对齐并写回归属文档。第 2/3 层全站唯一主档，缺体验目标或仅剩形容词时，Tier L / 0→1 / 审美破局按[4 步推导](references/design-reasoning.md#从产品目标推导体验目标)出底盘、硬取舍与 2–3 立场方案（附示意）停下请选固化。需求撞前三层先辨错药方/可变轴与真撞车，真撞车停下双向核对按[冲突对齐](references/design-reasoning.md#前三层核对与冲突对齐)四路拍板。**凡面向用户的汇报与拍板一律转译为大白话与场景例子，禁直出内部术语或档位代号。**
<!-- guard:requirement-abc -->
3. **需求融解三栏分流**：先用空间/原位微态/手势/直觉动效消掉独立控件或说明，余项分入 `A. 默认常驻` / `B. 按需展开`（全量覆盖）/ `C. 手势或既有入口吸收`（画布见 [画布与 AI](references/patterns-surfaces.md#全屏沉浸与画布优先界面)）。

### Step 3 · 标杆调研、L4 工具与停点
<!-- guard:benchmark-research -->
- **标杆与靶子（薄/重）**：常态复看项目 `refs/` 与基线（新模式点查 1 例）；0→1/Tier L/质感破局按[寻参](references/reference-routing.md#高效寻参攻略)抓 `1–2` 张真图落盘，无贴切图用 `image-generator` 出 2 张氛围靶，记忆不作证据（[标杆](references/design-method.md#参考留存与经验积累)）。
<!-- guard:stop-points -->
- **L4 与停点**：特色动效/主视觉/破局按需调 L4 与 `image-generator`。停点：① 目标/体验/配色未定给 2–3 方向，或需求真撞前三层先四路拍板；② 结构 `≥2` 处分歧轻切片拍板；③ 登录墙图库二选一；④ 同块连 `≥2` 轮返工停补丁重锚；⑤ 单轮 `≥2` 大模块分轮出稿。

### Step 4 · 5 行决策锁、性能三灯与完整演进
<!-- guard:five-line-lock -->
1. **动笔前 5 行专家决策锁（先落盘锁清，未锁禁写代码；第 2 关按成品逐项核兑现）**：
   - ① **产品逻辑**：`目标 → 逻辑章 → 抽屉` 链、焦虑/状态机/冲突解、高频置顶、防盲选与 `A/B/C` 控件集；
   - ② **重心与比例尺**：`T1/T2/T3`（禁 T1/T2 等大）、主角跳级补偿、全元素比例尺与构图；
   - ③ **高有效信息密度**：靠空间/图解/状态/动效承接饱满信号且省掉冗余控件，删报告/抒情空话只留高信息熵短人话；
   - ④ **语法/不变量/token/复用锁**：统一控件语法（禁砖块墙）；锁全站不变量与 4 色道；全用 token；列实读抽屉与每项控件/动效「复用 `文件:符号`」或「全量检索无同类新建」；
   - ⑤ **体验与取舍追溯**：`关键帧/硬取舍尺 → 逻辑章 → 抽屉` 链、可变轴切换范围与对比兜底；高价值时单列延伸。
<!-- guard:perf-three-light -->
2. **运行基座性能三灯**：登记上限时按「红灯否决 / 黄灯标前提与降级边界 / 绿灯放行」分流，禁先画超限稿再盲砍。
<!-- guard:full-evolution -->
3. **完整演进与原地精修**：候选区演进完整新版（小改挂增量、重改/重构拷副本直改直删禁叠旧皮，升正折回或整替，[详见](references/adoption.md#3-共享组件连续性与候选隔离)）；修瑕原地精修，禁删层次/动效消错。

### Step 5 · 双门禁质检（细则见 [verification.md](references/verification.md)）
<!-- guard:gate1-capture -->
1. **第 1 关 · 机器先清零**：静筛 → 真浏览器主路径、多模式与两遍走查 → 复用/跨端复查。`≥3` 态跑 `scripts/capture.mjs`（新改块附 `clip` 2× 特写）与 `scripts/token-lint.mjs`；项目工具不替代；`[A]` 清零、`[C]` 修或豁免。**第 1 关全绿不代表审美可交付**。
<!-- guard:gate2-blind-review -->
2. **第 2 关 · 干净上下文盲审**：主代理先 7 问自核；收尾定案态 Tier L/复杂 M 派全新只读满血子代理（`Model: "inherit"`），喂单图、特写、基线、标杆、体验/硬取舍锚点与 `5 行锁` 摘要，**原文透传先宏观后微观 7 问**，限 `≤12 行` 双桶 `[A. 硬伤阻断]` / `[B. 体验与高级感提纯]`（`[B] ≥5` 且前 `≥2` 条宏观）；改核心流程/导航/主角并行派首次用户试用。
<!-- guard:no-swallow -->
3. **逐条交账禁吞项**：`[A]` 必清零，`[B]` 只许修掉或导览原话转交拍板，严禁吞结构性批评；修净复验截图再交付（[收敛](references/verification.md#收敛与逐条交账)）。

### Step 6 · 上下分区交付与定案升正闭环
<!-- guard:delivery-split -->
交付完整新版稿（批注默认关、外围控件置画面外），按 [交付标准](references/adoption.md#4-交互稿交付标准完整新版原型批注浮层与审查清单) 上下分区：
1. **上半区 · 导览与拍板**（大白话）：首行标阶段状态，列操作路径、核心改动、原样范围与待拍板项（盲审 `[B]` 原话、可选延伸）；
<!-- guard:tiered-receipt -->
2. **下半区 · 工程附录**：按档缩放明账（字段细则同上）——Tier L 5 行 + 增量索引；Tier M 3 行 + 索引；Tier S 1 行；更新 `SESSION.md`；
<!-- guard:adopt-closure -->
3. **定案升正闭环**：探索稿须先过收尾双门禁；获准后折回或整替本体（禁留日期覆盖层）、清废案，覆写 `ADOPTED.md`/`DESIGN.md`（含决定断言）并留存终稿与保鲜标杆图（[详见](references/adoption.md#1-权限状态与分范围采用)）。

## 知识库精准路由（分阶段严控预算，沾边不读、禁全库通读）

- **0→1 首轮定调（不写代码）**：只读两册逻辑引擎 + `design-method.md`（概念板节），禁预读 `verification`/`adoption`/`patterns*`/`motion`/`layout-typography`。
- **写代码落地（Tier L）**：必读两册逻辑 + `visual-language.md` + Step 5 `verification.md`，**下方其余抽屉按本题最核心难点只选 `2–3` 份**（纯咨询/评审 `1–3` 份）。

<!-- guard:drawer-routing -->
| 核心难点触发条件（沾边跳过；Step 4 写实读文件名） | 抽屉 |
| --- | --- |
| **产品与交互逻辑**（Tier M/L、咨询评审及首轮/改结构必读；有效卡 Tier S 跳过）：目标路由、产品逻辑、体验目标与交互分岔 | [产品逻辑](references/design-reasoning.md) |
| **视觉与空间逻辑**（UI/视觉/构图/配色/风格/表单 → 必读 `design-reasoning-visual.md`；纯架构跳过）：有效信息密度、重心与质感 | [视觉逻辑](references/design-reasoning-visual.md) |
| **视觉工艺底线**（新建/扩页/改版视觉落稿必选，纯架构跳过）：定调/材质表面/去模板/浮层精致 → 必读 `visual-language.md` | [视觉](references/visual-language.md) |
| 复杂多栏骨架/横滑轨/高密度单卡/流式字阶/中文混排难点 → 必读 `layout-typography.md` | [版式](references/layout-typography.md) |
| 多页导航拓扑/复杂弹窗抽屉/手势操控/跨端无障碍难点 → 必读 `patterns.md` | [交互模式](references/patterns.md) |
| 复杂表单/多维筛选与零结果/批量撤销/表格与数据图表 → 必读 `patterns-data-forms.md` | [表单数据](references/patterns-data-forms.md) |
| 全屏沉浸画布 HUD/集合轮播叠牌/AI 对话画布协作 → 必读 `patterns-surfaces.md` | [画布与 AI](references/patterns-surfaces.md) |
| 多模式/暗色/受限红光色系或数据色标难点 → 必读 `color-systems.md` | [配色](references/color-systems.md) |
| 特色手势物理/材质弹簧/滚数/背景同步演出（常规淡入跳过）→ 必读 `motion.md` | [动效](references/motion.md) |
| 制作进入 Step 5 → 必读 `verification.md`（纯咨询与首轮定调不读；Tier S 按需） | [验证](references/verification.md) |
| 0→1 概念板/业务杠杆/文案刮骨/标杆调研/三层评审 → 必读 `design-method.md` | [方法](references/design-method.md) |
| 既有系统多页演进/升正闭环/状态卡维护（无旧仓首稿仅按需查交付） | [采用](references/adoption.md) |
| 外部参考入口与许可（仅寻参受阻按需读） | [入口](references/reference-routing.md) · [来源](references/sources.md) |

### L4 扩展工具区（默认跳过，仅触发时读；宿主硬编码/数量/禁令/写记忆不继承）

| 客观触发条件 | 指南 |
| --- | --- |
| 连改仍显模板感需强破局构图/排版 | [前端](references/upstream/frontend-design/guide.md) |
| 需跨平台参考板或登录墙图库对照 | [寻参](references/upstream/frontend-reference-hunt/guide.md) |
| 特色动效且本仓无复用（先 CLI `search`） | [动效库](references/upstream/motion-prompt/guide.md) |
