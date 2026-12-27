---
name: design-resource
description: 通用产品逻辑与 UI/UX 设计咨询、信息设计、方案比较、界面评审及可编辑设计资源制作与迭代。两段推演：“产品目标 → 体验目标”（项目沉淀复用）与“（产品目标 + 体验目标）→ 抽象设计逻辑 → 设计经验”（共性定硬标准，体验目标选多解风格），以设计系统为唯一取值源，脚本与断言兜底，交付完整可操作交互稿与最小开发源。普通还原已采用界面无需调用本技能。
---

# 产品逻辑与 UI/UX 设计资源

可从想法、截图、现稿或局部取舍切入。咨询/评审明判断、依据与代价；制作/修订交**基于原稿演进的完整新版稿（禁切片展板）**、导览与最小源，后续设计回合持续生效。工具：[`scripts/capture.mjs`](scripts/capture.mjs)（截图与检查）、[`scripts/token-lint.mjs`](scripts/token-lint.mjs)（字面量/覆盖层；参数跑 `--help` 禁读源码）、[`scripts/annotate.js`](scripts/annotate.js)（批注浮层）。

<!-- guard:mindset -->
**设计思考观**：
- **共性即跨风格硬标准**：严密产品逻辑、高信噪比（优先空间/状态/直觉动效代文字）、清晰重心与空间对比、内外自洽（冲突以目标裁决）；高级感是硬标准高水准贯彻，非特定皮肤（[逻辑](references/design-reasoning.md)）。
- **标准之上是多解表达，由体验目标选解**：同目标允多种风格；气质、情绪范围与 1–2 处记忆锚点由体验目标选解，不默认克制也不凭感觉（`目标与硬标准 > 审视后品牌骨架皮囊 / 用户指定 > 体验目标推导`；[美学空间](references/visual-language.md#共性硬标准与标准之上美学空间)）；重构任一维即整套解锁，禁借创意拆硬标准，高价值增量作可选延伸拍板。
- **约束写检查，其余写知识**：下限交脚本/决定断言/token 检查，上限靠推理与经验；回执仅写实测证据，禁未覆盖“全绿”。
<!-- guard:independent-thinking -->
- **独立思考优先**：① 对 `DESIGN.md`/采用稿/旧逻辑先审合理性，遇漏洞以因果与更优解质疑；② 症状 ≠ 字面处方，先还原目标不过拟合；③ 目标/体验目标/配色未定先推对比定锚，禁靠猜画稿。

## 每次设计的 6 步主链（双轴分流，严禁跳步直写代码）

<!-- guard:tier-routing -->
**① 规模档**决定走哪几步：

| 档位 | 判定 | 步骤 | 回执 |
| --- | --- | --- | --- |
| 咨询 / 比较 / 评审 | 不出交互稿 | Step 1–3（不读 `adoption`/`verification`，抽屉 `1–3` 份硬封顶） | 无 |
| Tier S（局部微调） | 文案/像素/单点修，无新状态或重构 | Step 1–2+4 原地精修，轻 5/6 | 1 行 |
| Tier M（常规增改） | 色板锁、复用原语增改；陌生复杂升 Tier L | Step 1–2→4–6，免重标杆，第 2 关自审 | 3 行+索引 |
| Tier L（新建/重构/破局） | 新页/核心块、0→1、换色/主题、风格/排版/动效重构、复杂交互/主视觉、多需求、开放探索或被批“丑/土/杂/难懂/重” | 完整 Step 1–6 | 5 行+索引 |

<!-- guard:phase-routing -->
**② 阶段轴**（Tier L/复杂 M）：**方向探索态**＝未拍板的首稿/大改默认态，Step 1–4 锁/三灯/Token 不降级，Step 5 仅验主模式 `2–4` 态与自核/轻量单轮对照（目标即辅模式/换肤必验），**禁跑首次用户试用与多轮级联复审**，早交真人拍板且**禁直接升正**；**收尾定案态**＝用户明示定稿/采纳/补模式，补齐辅模式、全量回归与独立盲审后升正（[分流](references/verification.md#阶段分流)）。

### Step 1 · 现场基线、设计系统与原语盘点（Reuse-First）
<!-- guard:session-card -->
1. **读现场（同回合并行）**：读 `.agents/workflow/design-resource.md`（若有）、`DESIGN.md`（目标与决定直接复用，不重推）、`ADOPTED.md`。续轮先读 `candidates/<task>/SESSION.md` 并用 `rg` 核实卡内相关原语符号仍在；若卡已有目标与 5 行锁且本轮为 **Tier S** 局部微调（不改结构），**跳过重读 `design-reasoning*.md`**（`verification.md`/`adoption.md` 按需查，核验不降级）；Tier S 遇卡缺失或符号失配时，**只退回全量原语 `rg` 检索与必要单抽屉核对，不将 Tier S 误升档全灌全套参考文档**；改结构或 Tier M/L 退回全量重读，**禁靠记忆跳过回查**（[状态卡](references/adoption.md#3-共享组件连续性与候选隔离)）。
<!-- guard:design-system-first -->
2. **设计系统先接通**：常态接通 token 源、增量复用不写字面量；0→1/换主题按三层建系并出 1 屏标本验货卡锁死（[唯一取值源](references/adoption.md#设计系统是唯一取值来源)）。
<!-- guard:reuse-first-scan -->
3. **全量原语盘点（不受状态卡豁免）**：每轮只要新增/重做控件或动效（或卡内符号核不上），就对全量 `prototype/` 与候选稿按交互语义 `rg` 检索并实读命中源码（含场景脚本内跨页原语）；未盘清禁手搓，0→1 标首建。
<!-- guard:unbind-sketch -->
4. **解绑前序草图惯性**：分清已确认目标/硬约束/已拍板决定与未实证排法，后者经 Step 2 反证有硬伤即升级。业务约定写本地适配或 `DESIGN.md`，未授权不采用、不改生产代码。

### Step 2 · 产品逻辑、体验目标与需求融解（禁以固定风格跳过）
<!-- guard:chain -->
1. **核心推导链**：项目侧一次定调 `产品目标 → 体验目标` 持久化；Skill 内沿 `（产品目标 + 体验目标）→ 抽象设计逻辑（[目标路由](references/design-reasoning.md#从目标进入逻辑)）→ 经验抽屉 → 品牌锚点或风格表达` 推演。产品侧拆 `决策成本 × 决策质量`、最小变量、反证与冲突求解；体验侧按[感受 → 形式](references/design-reasoning.md#从感受推导形式关系)定明暗色温/密度/字体/材质/动效；既有画面三层过筛。
<!-- guard:experience-goal -->
2. **项目目标关卡**：`DESIGN.md` 缺产品目标先问清写回；缺体验目标或仅剩形容词时，Tier L / 0→1 / 审美破局按[5 问推导](references/design-reasoning.md#从产品目标推导体验目标)出 2–3 立场方案（含时刻感受、回报预演、推动行为与反目标，附 1 张示意）先停下请选，写回 `DESIGN.md` 体验目标节并配参考/反例图复用；Tier S/M 沿用。
<!-- guard:requirement-abc -->
3. **需求融解三栏分流**：先用空间/原位微态/手势/直觉动效消掉独立控件或说明，余项分入 `A. 默认常驻` / `B. 按需展开`（全量覆盖）/ `C. 手势或既有入口吸收`（画布见 [画布与 AI](references/patterns-surfaces.md#全屏沉浸与画布优先界面)）。

### Step 3 · 标杆调研、L4 工具与停点
<!-- guard:benchmark-research -->
- **标杆与靶子（薄/重）**：常态复看项目 `refs/` 与基线（新模式点查 1 例）；0→1/Tier L/质感破局按[寻参](references/reference-routing.md#高效寻参攻略)抓 `1–2` 张真图落盘，无贴切图用 `image-generator` 出 2 张氛围靶，记忆不作证据（[标杆](references/design-method.md#参考留存与经验积累)）。
<!-- guard:stop-points -->
- **L4 与停点**：特色动效查 `motion-prompt`；主视觉/氛围靶用 `image-generator`；破局读 `frontend-design`。停点：① 目标/体验/配色未定给 2–3 方向；② 结构 `≥2` 处分歧轻切片拍板；③ 登录墙图库二选一；④ 同块连 `≥2` 轮返工停补丁重锚；⑤ 单轮 `≥2` 大模块分轮出稿。

### Step 4 · 5 行决策锁、性能三灯与完整演进
<!-- guard:five-line-lock -->
1. **动笔前 5 行专家决策锁（先落盘锁清，未锁禁写代码）**：
   - ① **产品逻辑与追溯**：`产品目标 → 逻辑章节 → 抽屉` 链、目标函数、冲突求解、高频切换/防盲选及 `A/B/C` 控件集；
   - ② **重心、比例尺与风格**：`T1/T2/T3`（禁 T1/T2 等大）、主角跳级倍数与字重/明度补偿、全元素比例尺、构图与风格；
   - ③ **高信噪比与直觉替代**：靠空间/状态/动效省掉的文案与控件，保留字为最短人话；
   - ④ **语法/色道/token/原语复用锁**：统一语法（不拍扁砖块墙）；锁主角、灰温与 4 色道；全用 token（新增列名）；列实读 1–3 份抽屉；每项新增交互/动效锁「复用 `文件:符号`」或「全量检索无同类新建」；
   - ⑤ **体验目标追溯**：`体验时刻/感受 → 逻辑章节 → 抽屉` 链、情绪范围（局部/容器/整页）与对比兜底；高价值时单列记忆锚点或延伸。
<!-- guard:perf-three-light -->
2. **运行基座性能三灯**：登记上限时按「红灯否决 / 黄灯标前提与降级边界 / 绿灯放行」分流，禁先画超限稿再盲砍。
<!-- guard:full-evolution -->
3. **完整演进与原地精修**：已有现行稿时在候选区演进完整新版（只改涉及处，按子区拆增量，升正折回组件本体，[详见](references/adoption.md#3-共享组件连续性与候选隔离)）；修瑕原地精修，禁删层次/动效消错。

### Step 5 · 双门禁质检（细则见 [verification.md](references/verification.md)）
<!-- guard:gate1-capture -->
1. **第 1 关 · 机器先清零**：静态快筛 → 真浏览器主路径、多模式与两遍走查 → 复用与跨端复查。`≥3` 态跑 `scripts/capture.mjs`（新改块切 1 张 `clip` 2× 特写，重档 1–2 张）出 `[A]`（贴边/横滑/决定断言）与 `[C]`（token/工艺），并跑 `scripts/token-lint.mjs`；项目工具不替代；`[A]` 清零、`[C]` 修或豁免。**第 1 关全绿不代表审美可交付**。
<!-- guard:gate2-blind-review -->
2. **第 2 关 · 干净上下文盲审**：主代理先 7 问自核；收尾定案态 Tier L/复杂 M 派全新只读满血子代理（`Model: "inherit"`），喂单图与特写 + 基线 + 标杆 + 体验锚点，**原文透传 7 问**，限 `≤12 行` 双桶 `[A. 硬伤阻断]` / `[B. 体验与高级感提纯]`（`[B] ≥5` 条）；改核心流程/导航/首屏主角并行派首次用户试用。
<!-- guard:no-swallow -->
3. **逐条交账禁吞项**：`[A]` 必清零，`[B]` 只许修掉或导览原话转交拍板，严禁吞结构性批评；修净复验截图再交付（[收敛](references/verification.md#收敛与逐条交账)）。

### Step 6 · 上下分区交付与定案升正闭环
<!-- guard:delivery-split -->
交付完整新版稿（批注默认关、外围控件置画面外），按 [交付标准](references/adoption.md#4-交互稿交付标准完整新版原型批注浮层与审查清单) 上下分区：
1. **上半区 · 导览与拍板**（大白话）：首行标阶段状态，列操作路径、核心改动、原样范围与待拍板项（盲审 `[B]` 原话、可选延伸）；
<!-- guard:tiered-receipt -->
2. **下半区 · 工程附录**：按档缩放明账——Tier L 5 行（逻辑与 5 行锁 / 原语复用与新建举证 / 标杆来源或跳过 / 需求融解与延伸 / 阶段、脚本与双桶处置）+ 增量索引；Tier M 3 行 + 索引；Tier S 1 行；更新 `SESSION.md`；
<!-- guard:adopt-closure -->
3. **定案升正闭环**：探索稿先过收尾双门禁；获准后增量折回组件归属文件（不留日期覆盖层）、清废案，更新 `ADOPTED.md` 与 `DESIGN.md`（含拍板决定与断言），留存终稿与项目标杆图（[详见](references/adoption.md#1-权限状态与分范围采用)）。

## 知识库精准路由（按意图实读 1–3 份经验抽屉硬封顶，禁全灌或跳过）

<!-- guard:drawer-routing -->
| 必读触发条件（Step 4 写明实读文件名） | 抽屉 |
| --- | --- |
| **产品与交互逻辑引擎**（Tier M/L、咨询评审及首轮/改结构必读；Tier S 有效卡续轮跳过）：目标路由、产品逻辑、体验目标、感受→形式与交互分岔 | [产品逻辑](references/design-reasoning.md) |
| **视觉与空间逻辑引擎**（UI 制作/评审、视觉/构图/配色/风格/表单编排 → 必读 `design-reasoning-visual.md`；纯架构咨询可跳过）：重心、输入/回执分层与一致精致 | [视觉逻辑](references/design-reasoning-visual.md) |
| 页面骨架/页边距安全区/横滑轨/对齐留白/字级与流式字阶/高密度单卡/微排印/中文混排 → 必读 `layout-typography.md` | [版式](references/layout-typography.md) |
| 风格定调与成套风格/材质表面/去模板感/控件图标圆角/症状反查 → 必读 `visual-language.md` | [视觉](references/visual-language.md) |
| 导航/弹窗抽屉/基础选态控件/空错反馈/手势操控/跨端无障碍 → 必读 `patterns.md` | [交互模式](references/patterns.md) |
| 表单录入/多维筛选与零结果自救/批量多选撤销/设置与对比页/表格与数据可视化 → 必读 `patterns-data-forms.md` | [表单数据](references/patterns-data-forms.md) |
| 全屏沉浸与画布 HUD/集合轮播叠牌/AI 对话与画布协作 → 必读 `patterns-surfaces.md` | [画布与 AI](references/patterns-surfaces.md) |
| 新建主题/改配色换肤/亮暗模式/复杂表面/APCA/微纹/多档色标/数据色带/单色红光 → 必读 `color-systems.md` | [配色](references/color-systems.md) |
| 转场/微动效/手势物理/材质弹簧/折叠/滚数/滚动叙事/首帧 Reflow/沉浸演出与背景同步 → 必读 `motion.md` | [动效](references/motion.md) |
| 制作/修订进入 Step 5 → 必读 `verification.md`（纯咨询/评审不读；Tier S 有效卡续轮按需查，核验不降级） | [验证](references/verification.md) |
| 业务杠杆/错药方症状还原/免责句与界面文案去报告体/标杆调研/视觉资产分工/三层评审与定位修正 → 必读 `design-method.md` | [方法](references/design-method.md) |
| 设计系统与 token、已拍板决定、原语台账、状态卡、补丁折叠、分区交付与升正（纯咨询/评审不读；Tier S 有效卡续轮按需查） | [采用](references/adoption.md) |
| 外部参考导航与许可边界（冷资料按需） | [入口](references/reference-routing.md) · [来源](references/sources.md) |

### L4 扩展工具区（仅参考，宿主硬编码/固定数量/风格禁令/自动写记忆不继承）

| 客观触发条件 | 指南 |
| --- | --- |
| 开放风格/换色破局，或固定风格大改仍显模板感需破局构图/排版 | [前端](references/upstream/frontend-design/guide.md) |
| 需跨平台参考板、登录墙图库对照或丑稿重塑气质 | [寻参](references/upstream/frontend-reference-hunt/guide.md) |
| 特色动效且本仓无复用（先 CLI `search`；多风格问 `pick`） | [动效库](references/upstream/motion-prompt/guide.md) |
