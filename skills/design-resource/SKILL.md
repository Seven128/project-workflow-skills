---
name: design-resource
description: 通用产品逻辑与 UI/UX 设计咨询、信息设计、方案比较、界面评审及可编辑设计资源制作与迭代。两段推演：项目侧一次定调“产品目标 → 体验目标 → 项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）”复用，Skill 内按“（产品目标 + 体验目标 + 项目设计程序）→ 抽象设计逻辑 → 设计经验”推演（共性定硬标准，体验目标选多解风格）；专业内核与执行调度双平面解耦（按节切片与三工位隔离保逻辑生效），设计系统作唯一取值源，脚本与断言兜底，交付完整可操作交互稿与最小开发源。普通还原已采用界面无需调用本技能。
---

# 产品逻辑与 UI/UX 设计资源

可从想法、截图或现稿切入。咨询/评审明判断、依据与代价；制作/修订交**完整新版稿（勿切片展板）**、导览与最小源。工具：[`slice-context.mjs`](scripts/slice-context.mjs)（[`slice-map.json`](scripts/slice-map.json)）、[`capture.mjs`](scripts/capture.mjs)、[`token-lint.mjs`](scripts/token-lint.mjs)（查参数跑 `--help` 勿读源码）、[`annotate.js`](scripts/annotate.js)。

<!-- guard:mindset -->
**设计思考观**：
- **共性即硬标准**：严密产品逻辑、**高有效信息密度**（优先微视觉/空间/图解/动效代纯文字）、清晰重心与浅/深层次、内外自洽；高级感源于硬标准贯彻，非特定皮肤（[逻辑](references/design-reasoning.md)）。
- **标准之上多解**：同目标允多种合法风格；气质、表征与拓扑由体验目标在合法壳层内选解（`硬标准 > 锁定锚点/用户指定 > 体验推导`；[美学空间](references/visual-language.md#共性硬标准与标准之上美学空间)）；重构任一维整套解锁，高价值增量单列拍板。
- **检查归脚本，知识归内核**：下限交脚本/断言/token，上限靠推理经验；回执只写实测，勿未覆盖报“全绿”。
<!-- guard:independent-thinking -->
- **独立思考优先**：① 因果质疑旧稿漏洞；② 症状 ≠ 处方，先还原目标；③ 目标/体验/配色未定先定锚，不靠猜画稿。

<!-- guard:decoupled-execution -->
**解耦执行层（保主体逻辑生效性，[调度协议](references/execution-flow.md)）**：本总控台与 `scripts/slice-context.mjs` 独立于专业内核，专治上下文过大稀释注意力、跨品类串味、流程杂音堆叠与写码护短——咨询与 `Tier S` 单人直通；`Tier L`/复杂 `Tier M` 走**三工位隔离**（`Model: "inherit"`）：① 工位 1 定调（`frame ~12.5k`）交简报退场；② 工位 2 一体化落码（`build ~15–20k`）并本地过第 1 关；③ 工位 3 零源码零规则看图挑刺（`critique ~1k`），改稿单交原工位 2 续修复拍（无子代理则单人分阶段调切片器）。

## 每次设计的 6 步主链（双轴分流，按序推进勿跳步直写代码）

<!-- guard:tier-routing -->
**① 规模档**：

| 档位 | 判定 | 步骤与调度 | 回执 |
| --- | --- | --- | --- |
| 咨询 / 比较 / 评审 | 不出交互稿 | 单人直通：Step 1–3（`consult-*` 切片或 `1–3` 抽屉，跳过建系/交付/验证） | 无 |
| Tier S（局部微调） | 文案/像素/单点修，无新状态或重构 | 单人直通：Step 1–2+4 原地精修，轻 5/6 | 1 行 |
| Tier M（常规增改） | 色板锁、复用原语增改；陌生复杂升 Tier L | Step 1–2→轻脱字看骨→4–6，免重标杆，按需单轮工位 3 挑刺 | 3 行+索引 |
| Tier L（新建/重构/破局） | 新页/0→1/换色重构/复杂交互或被批“丑/土/杂/重” | 完整 Step 1–6（三工位隔离 + 按节切片，[协议](references/execution-flow.md)） | 5 行+索引 |

**② 阶段轴**（Tier L/复杂 M，[分流](references/verification.md#阶段分流)）：**方向探索态**（默认）验主模式 `2–4` 态与单轮挑刺，暂不跑试用/多轮复审与升正；**收尾定案态**补辅模式、全量回归与独立盲审后升正。

### Step 1 · 现场基线、设计系统与原语盘点（主代理）
1. **读现场**：并行读适配页、`DESIGN.md`、`ADOPTED.md` 并跑 `token-lint --surface --fail-on-hygiene`。续轮查 `SESSION.md` 核符号（有效卡 Tier S 跳重读逻辑，改结构或 M/L 全读，[状态卡](references/project-setup.md#任务状态卡-sessionmd)）。
<!-- guard:design-system-first -->
2. **接通设计系统**：常态接 token 源；0→1/换主题查[校准基准](references/color-palettes.md)按体验三层建系，多页/重锚先过 1 屏标本卡（[建系](references/project-setup.md#设计系统是唯一取值来源)）。
3. **原语盘点**：新增/重做控件或动效先对 `prototype/` 与候选稿全量 `rg` 实读源码再复用，0→1 标首建。
<!-- guard:unbind-sketch -->
4. **解绑草图惯性**：区分已确认决定与未实证排法，后者经 Step 2 反证升级；未授权不采用、不改生产代码。

### Step 2 · 产品逻辑、体验目标与产品硬底线（工位 1）
<!-- guard:chain -->
1. **核心推导链**：项目侧定调「产品目标 → 体验目标 → 项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）」复用；Skill 内走「（产品目标 + 体验目标 + 项目设计程序）→ 抽象设计逻辑（[四阶裁决](references/design-reasoning.md#从目标进入逻辑)）→ 经验抽屉 → 表达」，视觉连走[风格/微编码/拓扑](references/design-reasoning-visual.md)。
<!-- guard:experience-goal -->
2. **目标关卡**：先查 `DESIGN.md` 与模块文档；缺产品目标先对齐。第 2/3 层全站唯一主档，缺体验目标或只剩形容词走[4 步推导](references/framing-and-conflict.md#从产品目标推导体验目标)出底盘、表征/光感、硬取舍与 2–3 方案（附概念板）；撞前三层走[冲突对齐](references/framing-and-conflict.md#前三层核对与冲突对齐)。**对外用大白话与场景例子。**
3. **四权阶与硬底线**：先以微视觉/空间消冗余控件，余项拆 `A1/A2/B/C + A0`，同层去重并锁事实归属（[信息设计](references/design-method.md#信息设计)），**暂不写死简陋骨架**；Tier L 落盘 6 格简报含切片标签。

### Step 3 · 标杆萃取、构图探索与「脱字看骨」（工位 2 前置）
- **硬底线内探索**：常态复看 `refs/` 与基线；**Tier L · 0→1/破局/重构先做标杆萃取或构图靶子**（[寻参](references/reference-routing.md#高效寻参攻略) · [标杆](references/design-method.md#参考留存与经验积累) · [两阶段解耦](references/framing-and-conflict.md#用预期效果图探索风格)），推透构图、拓扑与微编码再进 Step 4。
<!-- guard:silhouette-gate -->
- **上游「脱字看骨」硬自检**：① 遮字后能否看出主次体量、面层起伏与 2D 节奏？② 表征是否落成微视觉编码（纯长文深读与多列审计表豁免）？③ 面层与明度主色是否轻盈通透？任一答否退回重构。
<!-- guard:stop-points -->
- **L4 与停点**：特色动效/主视觉按需调 L4 与生图。停点：① 目标/体验/配色未定或撞前三层；② 结构 `≥2` 分歧；③ 登录墙图库二选一；④ 同块连 `≥2` 轮返工重锚；⑤ 单轮 `≥2` 大模块分轮。

### Step 4 · 5 行决策锁、性能三灯、编译契约与演进（工位 2）
<!-- guard:five-line-lock -->
1. **5 行决策锁（落盘，第 2 关核兑现）**：① **产品逻辑**（`目标→逻辑→抽屉`、状态机、跨端可达与 `A1/A2/B/C+A0`）；② **重心构图**（拓扑 A/B/C、`T1/T2/T3`、2D 配重与字重补偿）；③ **表征密度**（单维微视觉、微组件短词与底栏零复读）；④ **程序/token/复用**（三层程序、4 色道正负隔离/三态归静、全用 token 与复用依据）；⑤ **体验追溯**（`关键帧/表征/硬取舍→逻辑→抽屉`、光感与媒介诚实；高价值延伸单列）。
<!-- guard:perf-three-light -->
2. **性能三灯与编译契约**：有平台/渲染上限先按「红灯否决 / 黄灯标降级边界 / 绿灯放行」分流；Tier M/L 过脱字看骨编译 `ledger.json` 过 `--dry-run` 再编码（[编译层](references/ui-compilation.md)）。
3. **完整演进**：候选区演进完整新版（小改增量、重改拷副本直改直删，[详见](references/adoption.md#2-共享组件连续性与候选隔离)）；原地精修保留有效层次。

### Step 5 · 双门禁质检（[verification.md](references/verification.md)）
1. **第 1 关 · 机器清零**：静筛 → 两遍走查 → 复用复查；`≥3` 态跑 `scripts/capture.mjs`（配 `clip` 特写，有 `ledger.json` 加 `--ledger`）与 `token-lint.mjs --fail-on-raw`，项目工具不替代；`[A]` 清零、`[C]` 修或豁免（**全绿不代表审美可交付**）。
2. **第 2 关 · 零规则挑刺与续修**：Tier L / 复杂 M 派只读工位 3（`Model: "inherit"`，不看源码与规则库，喂真图/特写/基线/标杆/简报底线/`5 行锁` + 原文 7 问），裸眼抓前 2–3 处断层再补盲，限 `≤12` 行 `[A. 硬伤阻断]` / `[B. 体验与高级感提纯]`（`[B] ≥5`、前 `≥2` 宏观），交原工位 2 续修；收尾改核心流程并行派试用（单人自修 1 轮核 7 问）。
3. **逐条交账**：`[A]` 清零，`[B]` 修掉或原话转拍板，复拍清零再交（[收敛](references/verification.md#收敛与逐条交账)）。

### Step 6 · 上下分区交付与升正（主代理）
交完整新版稿（批注默认关、外围控件置画面外），按[交付标准](references/adoption.md#3-交互稿交付标准完整新版原型批注浮层与审查清单)分区：上区人话导览；下区工程附录（L 5/M 3/S 1 行+索引，更新 `SESSION.md`）。探索稿过收尾双门禁再升正，获准后折回/整替、清废案、覆写 `ADOPTED.md`/`DESIGN.md` 并留 `.ref-shots/` 与 `refs/`（[升正](references/adoption.md#1-权限状态与分范围采用)）。

## 知识库精准路由（优先切片控预算，沾边跳过、勿全读）

- **首选 `scripts/slice-context.mjs`**：`frame ≤18k`、`build ≤22k`（自带目录逃生口）、`critique ≤2k`、`consult-* ≤18k`；下表供单查与逃生口点读：

<!-- guard:drawer-routing -->
| 触发条件（优先切片；单查沾边跳过，Step 4 写切片/实读清单） | 抽屉 |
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
| Tier L / 复杂 M 主代理启动三工位调度与简报契约（下游不读） | [必读 `execution-flow.md`](references/execution-flow.md) |
| 外部参考入口与许可（寻参受阻按需读） | [入口](references/reference-routing.md) · [来源](references/sources.md) |

### L4 扩展工具区（默认跳过，仅触发读；宿主硬编码/数量/禁令/写记忆不继承）

| 客观触发条件 | 指南 |
| --- | --- |
| 连改仍显模板感需强破局构图/排版 | [前端](references/upstream/frontend-design/guide.md) |
| 需跨平台参考板或登录墙图库对照 | [寻参](references/upstream/frontend-reference-hunt/guide.md) |
| 特色动效且本仓无复用（先 CLI `search`） | [动效库](references/upstream/motion-prompt/guide.md) |
