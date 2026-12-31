---
name: design-resource
description: 通用产品逻辑与 UI/UX 设计咨询、信息设计、方案比较、界面评审及可编辑设计资源制作与迭代。两段推演：项目侧一次定调“产品目标 → 体验目标 → 项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）”复用，Skill 内按“（产品目标 + 体验目标 + 项目设计程序）→ 抽象设计逻辑 → 设计经验”推演（共性定硬标准，体验目标选多解风格），设计系统作唯一取值源，脚本与断言兜底，交付完整可操作交互稿与最小开发源。普通还原已采用界面无需调用本技能。
---

# 产品逻辑与 UI/UX 设计资源

可从想法、截图、现稿或局部取舍切入。咨询/评审明判断、依据与代价；制作/修订交**完整新版稿（禁切片展板）**、导览与最小源。工具：[`scripts/capture.mjs`](scripts/capture.mjs)、[`scripts/token-lint.mjs`](scripts/token-lint.mjs)（参数跑 `--help` 禁读源码）、[`scripts/annotate.js`](scripts/annotate.js)。

<!-- guard:mindset -->
**设计思考观**：
- **共性即跨风格硬标准**：严密产品逻辑、**高有效信息密度**（优先微视觉编码/空间/图解/动效代纯文字）、清晰重心与浅/深层次、内外自洽；高级感是硬标准贯彻，非特定皮肤（[逻辑](references/design-reasoning.md)）。
- **标准之上多解表达**：同目标允多种合法风格；气质、表征模型与表面拓扑由体验目标在合法壳层内选解（`硬标准 > 锁定锚点 / 用户指定 > 体验推导`；[美学空间](references/visual-language.md#共性硬标准与标准之上美学空间)）；重构任一维整套解锁，高价值增量单列拍板。
- **约束写检查，其余写知识**：下限交脚本/断言/token，上限靠推理经验；回执只写实测，禁未覆盖“全绿”。
<!-- guard:independent-thinking -->
- **独立思考优先**：① 先审现稿/旧逻辑合理性，有漏洞以因果质疑；② 症状 ≠ 处方，先还原目标；③ 目标/体验/配色未定先定锚，不靠猜画稿。

## 每次设计的 6 步主链（双轴分流，严禁跳步直写代码）

<!-- guard:tier-routing -->
**① 规模档**：

| 档位 | 判定 | 步骤 | 回执 |
| --- | --- | --- | --- |
| 咨询 / 比较 / 评审 | 不出交互稿 | Step 1–3（选 `1–3` 份抽屉，不读 `project-setup`/`adoption`/`verification`；评审先实渲染先宏观后微观） | 无 |
| Tier S（局部微调） | 文案/像素/单点修，无新状态或重构 | Step 1–2+4 原地精修，轻 5/6 | 1 行 |
| Tier M（常规增改） | 色板锁、复用原语增改；陌生复杂升 Tier L | Step 1–2→轻过 Step 3 脱字看骨→4–6，免重标杆，第 2 关自审 | 3 行+索引 |
| Tier L（新建/重构/破局） | 新页/0→1/换色重构/复杂交互或被批“丑/土/杂/重” | 完整 Step 1–6 | 5 行+索引 |

**② 阶段轴**（Tier L/复杂 M，[分流](references/verification.md#阶段分流)）：**方向探索态**（默认）验主模式 `2–4` 态与自核，禁试用/多轮复审/直升正；**收尾定案态**补辅模式、全量回归与独立盲审后升正。

### Step 1 · 现场基线、设计系统与原语盘点
1. **读现场（并行）**：读适配页、`DESIGN.md`、`ADOPTED.md` 并行跑 `token-lint --surface --fail-on-hygiene`。续轮先查 `SESSION.md` 核符号（有效卡 Tier S 跳重读逻辑，改结构或 M/L 全量重读，[状态卡](references/project-setup.md#任务状态卡-sessionmd)）。
<!-- guard:design-system-first -->
2. **设计系统先接通**：常态接 token 源不写字面量；0→1/换主题查[校准基准](references/color-palettes.md)按体验微调三层建系，多页/重锚先过 1 屏标本卡（[建系](references/project-setup.md#设计系统是唯一取值来源)）。
3. **全量原语盘点**：新增/重做控件或动效（或符号失配），对全量 `prototype/` 与候选稿 `rg` 并实读源码；未盘清不手搓，0→1 标首建。
<!-- guard:unbind-sketch -->
4. **解绑草图惯性**：分清已确认目标/决定与未实证排法，后者经 Step 2 反证升级；未授权不采用、不改生产代码。

### Step 2 · 产品逻辑、体验目标与产品硬底线
<!-- guard:chain -->
1. **核心推导链**：项目侧定调「产品目标 → 体验目标 → 项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）」复用；Skill 内走「（产品目标 + 体验目标 + 项目设计程序）→ 抽象设计逻辑（[四阶裁决](references/design-reasoning.md#从目标进入逻辑)）→ 经验抽屉 → 表达」，视觉连走[风格/微编码/拓扑](references/design-reasoning-visual.md)。
<!-- guard:experience-goal -->
2. **项目目标关卡**：先查 `DESIGN.md` 与模块文档；缺产品目标先对齐。第 2/3 层全站唯一主档，缺体验目标或只剩形容词按[4 步推导](references/framing-and-conflict.md#从产品目标推导体验目标)出底盘、表征模型与光感基调、硬取舍及 2–3 合法方案（附概念板）；撞前三层走[冲突对齐](references/framing-and-conflict.md#前三层核对与冲突对齐)。**对外一律大白话与场景例子，不出内部术语。**
3. **四权阶与产品硬底线**：先以微视觉/空间/微态消冗余控件，余项拆 `A1 焦点`/`A2 浅退`/`B 抽屉`/`C 吸收` + `A0 条件主控`，同层去重并锁核心事实归属（[信息设计](references/design-method.md#信息设计)）。**本步不提前写死简陋骨架。**

### Step 3 · 标杆萃取、构图探索与「脱字看骨」闸门
- **硬底线内探索**：常态复看 `refs/` 与基线；**Tier L · 0→1/破局/重构须先做真标杆萃取或硬底线后构图靶子**（[寻参](references/reference-routing.md#高效寻参攻略) · [标杆](references/design-method.md#参考留存与经验积累) · [两阶段解耦](references/framing-and-conflict.md#用预期效果图探索风格)），推透 2D 构图、表面拓扑与微视觉编码再进 Step 4。
<!-- guard:silhouette-gate -->
- **上游「脱字看骨」硬自检（编码与编译前必过）**：① 遮字后能否看出主次体量、浅/深面层起伏与 2D 节奏（非纯字横线+孤框）？② 表征模型是否落成微视觉编码（纯长文深读与多列审计表按纯排印直达豁免）？③ 面层与明度主色是否轻盈通透？任一答否退回 Step 2/3 重构。
<!-- guard:stop-points -->
- **L4 与停点**：特色动效/主视觉按需调 L4 与生图。停点：① 目标/体验/配色未定或撞前三层；② 结构 `≥2` 分歧轻切片拍板；③ 登录墙图库二选一；④ 同块连 `≥2` 轮返工重锚；⑤ 单轮 `≥2` 大模块分轮。

### Step 4 · 5 行决策锁、性能三灯、编译契约与完整演进
<!-- guard:five-line-lock -->
1. **动笔前 5 行决策锁（落盘，第 2 关核兑现）**：
   - ① **产品逻辑**：`目标→逻辑→抽屉`、焦虑/状态机/冲突解、跨端可达、防盲选与 `A1/A2/B/C+A0`；
   - ② **重心与构图**：表面拓扑 A/B/C、`T1/T2/T3`、2D 配重（常态无底坑/桌面图 `3.5–4.5:1`）与字重补偿；
   - ③ **表征与密度**：核心状态微视觉（单维互斥），小组件原子短词禁完整句与复读底栏；
   - ④ **程序/token/复用**：统一语法、三层程序、4 色道（明度净度自洽、正负语义隔离、三态归静）、全用 token 与复用依据；
   - ⑤ **体验媒介追溯**：`关键帧/表征/硬取舍→逻辑→抽屉`、光感基调与媒介诚实；高价值单列延伸。
<!-- guard:perf-three-light -->
2. **性能三灯与编译契约**：登记平台/渲染上限时按「红灯否决 / 黄灯标前提与降级边界 / 绿灯放行」分流（禁先画超限稿再盲砍）；Tier M/L 过「脱字看骨」编译 `ledger.json` 跑 `--dry-run` 再编码（[编译层](references/ui-compilation.md)）。
3. **完整演进**：候选区演进完整新版（小改增量、重改拷副本直改直删，[详见](references/adoption.md#2-共享组件连续性与候选隔离)）；原地精修不删有效层次。

### Step 5 · 双门禁质检（[verification.md](references/verification.md)）
1. **第 1 关 · 机器清零**：静筛 → 浏览器两遍走查 → 复用复查；`≥3` 态跑 `scripts/capture.mjs`（配 `clip` 特写，有 `ledger.json` 加 `--ledger`）与 `token-lint.mjs --fail-on-raw`，项目工具不替代；`[A]` 清零、`[C]` 修或豁免（**全绿不代表审美可交付**）。
2. **第 2 关 · 自由视觉自修与独立盲审**：第 1 关清零后，先脱开旧清单做 1 轮自由看图自修（并排标杆直抓最显原型味的前 2–3 处质感断层精修），再按任务锚点过精简 7 问；收尾态 Tier L/复杂 M 派只读满血子代理（`Model: "inherit"`），喂单图、特写、基线、标杆、锚点与 `5 行锁` 摘要，原文透传 7 问，限 `≤12 行` 双桶 `[A. 硬伤阻断]` / `[B. 体验与高级感提纯]`（`[B] ≥5` 且前 `≥2` 宏观）；改核心流程/导航/主角并行派试用。
3. **逐条交账**：`[A]` 清零，`[B]` 修掉或原话转拍板，复验截图再交（[收敛](references/verification.md#收敛与逐条交账)）。

### Step 6 · 上下分区交付与升正闭环
交完整新版稿（批注默认关、外围控件置画面外），按[交付标准](references/adoption.md#3-交互稿交付标准完整新版原型批注浮层与审查清单)分区：上区人话导览；下区工程附录（L 5/M 3/S 1 行 + 索引，更新 `SESSION.md`）。探索稿须过收尾双门禁再升正，获准后折回/整替本体、清废案、覆写 `ADOPTED.md`/`DESIGN.md` 并留 `.ref-shots/` 与保鲜 `refs/`（[升正](references/adoption.md#1-权限状态与分范围采用)）。

## 知识库精准路由（严控预算，沾边不读、禁通读全库）

- **0→1 定调（`≤35k`）**：读 `framing-and-conflict.md` + `design-reasoning*.md`。
- **纯视觉/色彩咨询（`≤35k`）**：读 `design-reasoning-visual.md` + `1–2` 份抽屉。
- **纯产品/架构咨询**：读 `design-reasoning.md` + `1–2` 份抽屉（0→1 或撞前三层加读 `framing-and-conflict.md`）。
- **Tier L 落码（分阶段加载 `≤60k`）**：先读 `design-reasoning*.md` + `visual-language.md` + `2–3` 份领域抽屉，Step 4 补读 `ui-compilation.md`，Step 5 补读 `verification.md`（0→1/建系加读 `framing-and-conflict.md` / `project-setup.md` / `color-palettes.md`）。

<!-- guard:drawer-routing -->
| 触发条件（沾边跳过；Step 4 写实读文件名） | 抽屉 |
| --- | --- |
| 0→1 定调/体验目标/表征模型/前三层冲突/概念板 | [必读 `framing-and-conflict.md`](references/framing-and-conflict.md) |
| 产品逻辑与交互（Tier M/L、产品咨询、改结构） | [必读 `design-reasoning.md`](references/design-reasoning.md) |
| 视觉/微视觉编码/表面拓扑/风格/构图/色彩/表单 | [必读 `design-reasoning-visual.md`](references/design-reasoning-visual.md) |
| 视觉工艺/反 AI 默认味/正面造形（写代码落稿必选） | [必读 `visual-language.md`](references/visual-language.md) |
| Tier M/L 交互稿编译契约 `ledger.json` 与机械核销 | [必读 `ui-compilation.md`](references/ui-compilation.md) |
| 移动 `390px` 构图/表面拓扑/桌面骨架/负外扩/CJK 字重 | [必读 `layout-typography.md`](references/layout-typography.md) |
| 导航拓扑/弹窗抽屉/搜索/长文阅读/手势/双速空态 | [必读 `patterns.md`](references/patterns.md) |
| 表单/设置页/筛选批量/密集表格/微视觉与纯 SVG 图形 | [必读 `patterns-data-forms.md`](references/patterns-data-forms.md) |
| 全屏画布 HUD/集合轮播叠牌/AI 对话画布 | [必读 `patterns-surfaces.md`](references/patterns-surfaces.md) |
| 新建主题/浅与暗 5 角色/三路明度主钮/光影与色标 | [必读 `color-systems.md`](references/color-systems.md) |
| 0→1 建系与换配色起跳基准 + 4 步派生 | [必读 `color-palettes.md`](references/color-palettes.md) |
| 微动效缓动/转场/手势弹簧/滚数/滚动驱动/环境同步 | [必读 `motion.md`](references/motion.md) |
| 信息设计/业务 4 杠杆/文案刮骨/标杆/三层评审 | [必读 `design-method.md`](references/design-method.md) |
| 0→1 建系与标本卡/`DESIGN.md` 模板/`SESSION.md` | [必读 `project-setup.md`](references/project-setup.md) |
| 演进/补丁折叠/上下分区交付/定案升正闭环 | [必读 `adoption.md`](references/adoption.md) |
| 制作进入 Step 5（咨询与首轮定调不读） | [必读 `verification.md`](references/verification.md) |
| 外部参考入口与许可（寻参受阻按需读） | [入口](references/reference-routing.md) · [来源](references/sources.md) |

### L4 扩展工具区（默认跳过，仅触发读；宿主硬编码/数量/禁令/写记忆不继承）

| 客观触发条件 | 指南 |
| --- | --- |
| 连改仍显模板感需强破局构图/排版 | [前端](references/upstream/frontend-design/guide.md) |
| 需跨平台参考板或登录墙图库对照 | [寻参](references/upstream/frontend-reference-hunt/guide.md) |
| 特色动效且本仓无复用（先 CLI `search`） | [动效库](references/upstream/motion-prompt/guide.md) |
