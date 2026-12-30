# 能力来源、适用边界与许可

这里记录原始方法、阅读范围和取舍。外部目录、技能和文章提供线索，进入经验层的内容按[经验收录条件](design-method.md#参考留存与经验积累)筛选。

| 来源 | 使用方式 | 明确不继承 |
| --- | --- | --- |
| [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | 原文随插件保留在 `upstream/frontend-design/guide.md`；主题驱动的视觉方向、排版与实际画面修订 | 通用审美偏好不能覆盖已采用系统/产品范围 |
| [LucasSantana-Dev frontend-reference-hunt](https://github.com/LucasSantana-Dev/frontend-reference-hunt) | 原文及 2 份参考随插件保留；真实参考、借鉴/避开与跨方向比较 | 固定数量、硬编码 `.claude` 目录、全局风格禁令、自动写记忆 |
| [Emil skills](https://github.com/emilkowalski/skills) | `animate/choreograph/gestures` 的触发、连续、编排与直接操控方法已适配进 `motion.md`；`ui-research` 的“先定决策问题、4 类异源取材、记忆只指路不作证据、齐口径深剖（含故意没做什么与什么不动）、共识/分裂/孤例三态研判与外部内容仅作数据”已适配进 `design-method.md` | 固定曲线/频率与 4–6 标杆硬门槛、禁止用户所需探索、强制脚本/录屏实测竞品、独立 Handoff 模板、开场白话术及外部 Skill/宿主命名 |
| [Motion Prompt](https://github.com/showheyohtaki/motion-prompt/tree/683ecca0548a1754ada141d10dc3a009d4c59bef) | `upstream/motion-prompt`：guide、porting、单文件 CLI 与 MIT 许可；按需搜索/取代码/kit | 强制用户挑选、视频优先、整库复制、自动循环即交互 |
| [Motion](https://github.com/motiondivision/motion) 及 [AI kit](https://github.com/motiondivision/ai-kit/tree/1e424943582cbbdb6e3f410687e39f96451447bb/plugins/motion) | Web 原型需要时核官方文档/API；免费库可实现弹簧与编排 | 自动安装 MCP、付费 Motion+ 组件/源码、默认性能审计 |
| [Impeccable](https://github.com/pbakaus/impeccable/tree/d41d9860b0094dcb68030657da63461212835aaa) | 借鉴从主题/文化语境寻找不同视觉方向、保产品事实、查看真实结果 | 固定七候选/随机分配方向、额外二进制/hook/PRODUCT.md/页面 brief 体系 |
| [Taste](https://github.com/Leonxlnx/taste-skill/tree/f6b76575f949707b4e3c37cd86cb44b0b98643e8)、[Elaya](https://github.com/elayadesign/ai-design-skills) | 主题素材、图文关系、完整状态作为可参考思想 | 每屏固定高度、强制标签揭示、禁用大量字体/布局、广告页结构泛化到产品 UI |

前两个并非都来自 Anthropic：Frontend Design 来自 Anthropic，Reference Hunt 来自 LucasSantana-Dev。保留原有两个技能的实际内容，不把来源混称。

## 专业方法与模式依据

以下为已核读正文的公开专业指南，提供问题框定、模式选择及结果观察依据。`design-method`、`patterns`、`visual-language`、`color-systems` 与 `motion` 中的判断方法是综合转述和通用适配；不是唯一的“专家流程”，也不使来源中的平台规则自动成为具体项目要求。

| 来源 | 吸收的判断方法 | 未直接采用的部分 |
| --- | --- | --- |
| [Design Council：Framework for Innovation](https://www.designcouncil.org.uk/resources/framework-for-innovation/) | 分清对问题的探索和对解法的探索，发散与收敛可回返 | 固定阶段交付、每次重开研究 |
| [IBM：Enterprise Design Thinking](https://www.ibm.com/training/enterprise-design-thinking/framework) | 用户结果区别于功能清单；观察、反思、制作形成反馈 | 企业工作坊、角色制度、指标套餐 |
| [NN/g：10 Usability Heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) | 从反馈、熟悉概念、控制/恢复和一致性定位问题 | 启发式总分、把专家推断当真实用户证据 |
| [GOV.UK：Patterns](https://design-system.service.gov.uk/patterns/)、[Accordion](https://design-system.service.gov.uk/components/accordion/)、[Details](https://design-system.service.gov.uk/components/details/) | 模式按用户任务组织；折叠、tab、内联展示有不同条件和隐藏成本 | 政府网站外观、固定服务步骤、额外研究门槛 |
| [Apple HIG：Sheets / Tab Bars / Navigation Bars / Gestures / Haptics / Materials](https://developer.apple.com/design/human-interface-guidelines/materials) | 模态与非模态底部面板 `.medium/.large` 多档、Tab 独立栈状态保留与再点回顶、Large Title 随滚收拢、边缘手势避让、`selection/impact/notification` 触觉因果映射；Liquid Glass 限用于浮层导航而非内容层、`thin/ultraThin` 材质裁掉最弱四级灰字并响应 `Reduce Transparency` / `Increase Contrast` | 将 Apple 原生 API/手势或 Liquid Glass 专属材质直接套到非 Apple 平台与密集长文内容区 |
| [Material 3：Expressive Motion / Color Roles / Bottom Sheets / Shape / Layout / Symbols](https://m3.material.io/styles/motion/overview/how-it-works) · [Color Roles](https://m3.material.io/styles/color/roles) | Spatial（位置/缩放可微过冲 `ζ 0.6–0.9`）与 Effects（色/透明临界阻尼 `ζ=1.0` 绝不过冲）弹簧双轨；`primaryContainer / onPrimaryContainer` 彩色容器同色相前景配对与明暗极性翻转；`0–28/full` 圆角、`4/8dp`、`16/24dp` 布局与 Material Symbols 光学轴 | Android 专属实现、Compose API 绑定与品牌固定值；文档示例不证明目标项目运行能力 |
| [Apple WWDC 2018：Designing Fluid Interfaces](https://developer.apple.com/videos/play/wwdc2018/803/)；[MDN：Scroll-driven Animations](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scroll-driven_animations) · [View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API) | 橡皮边界阻力、松手速度投影落点与打断速度接管；FLIP 逆缩放与 View Transitions 文字独立淡变防形变拉伸；原生合成层 `scroll()`/`view()` 叙事与 `prefers-reduced-motion` 静态回落 | 固定减速常量、强制所有按钮套物理弹性、劫持原生滚动（Scroll-jacking）或把正文藏在 `opacity: 0` |
| [Baymard：Zero Results Recovery](https://baymard.com/blog/zero-search-results)；[NN/g：Comparison Tables](https://www.nngroup.com/articles/comparison-tables/)；[Shape of AI](https://www.shapeof.ai/) | 分面筛选保条件与一键放宽零结果自救；多选批量作用域明示与撤销连选态还原；设置页即时/显式保存分界；方案对比“仅看差异”开关；AI 对话+画布并排协作、划选局部改写、流式结构化卡片与按版本无损回滚 | 电商专有类目模板、把 AI 聊天框硬套给普通 CRUD 工具或无边界把任意样式当通用规范 |
| [Carbon：Motion & Data Table](https://www.carbondesignsystem.com/) | Productive vs Expressive 双性格动效；数据密集表格行高密度档（`32/40/48px`）、吸顶表头与数值右对齐 | IBM 品牌固定曲线与专属组件库绑定 |
| [NN/g：Response Times / Tone of Voice / Onboarding / Infinite Scroll vs Pagination](https://www.nngroup.com/) | `0.1/1/10s` 响应三阈值；语气四维度；Active User Paradox（克制强推教程，就地按需提示）；分页/加载更多/无限滚动按任务意图选型 | — |
| [Mailchimp Content Style Guide（Voice & Tone）](https://styleguide.mailchimp.com/voice-and-tone/)；[Scott Hurff：UI Stack](https://www.scotthurff.com/posts/why-your-user-interface-is-awkward-youre-ignoring-the-ui-stack/)；[deceptive.design](https://www.deceptive.design/) | 声音稳定而语气随成功/报错情境滑动；五态全集（Ideal/Blank/Loading/Partial/Error）一等设计；知情引导与欺骗模式（Dark Patterns）红线 | Mailchimp 幽默品牌个性本身 |
| [WAI-ARIA APG：Dialog (Modal)](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)；[WCAG 2.2](https://www.w3.org/TR/WCAG22/)（`2.4.11` / `2.5.7` / `2.5.8`）；[MDN VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport) | 模态弹层初始聚焦、Focus Trap 与关闭回焦；焦点不被吸顶/浮层完全遮挡、拖拽提供单点替代、目标底线 `24px`；软键盘 `visualViewport` 与安全区适配 | — |
| [Josh Comeau：Designing Beautiful Shadows](https://www.joshwcomeau.com/css/designing-beautiful-shadows/)；[Andreas Larsen：Easing Linear Gradients](https://css-tricks.com/easing-linear-gradients/) | 2–4 层递增偏移/模糊的同源色温自然阴影；多停点非线性缓动渐变消除图上遮罩与深浅接缝硬边 | 固定阴影生成器具体像素值 |
| Apple MapKit（`displayPriority` / `collisionMode`）、Google Maps（`collisionBehavior`）、Mapbox GL（`symbol-sort-key`） | 无数字聚合气泡下的地图标点密度管理：业务优先级排序 + 屏幕空间碰撞避让（降级圆点或隐藏，放大渐现，焦点必显） | 各 SDK 专属配置字段名与私有渲染管线 |
| [Material 3：Carousel](https://m3.material.io/components/carousel/guidelines)；[CSS Scroll Snap](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll_snap) | 集合浏览按 multi-browse / uncontained / hero / full-screen 区分；露出下一项作线索；强吸附与就近吸附的适用条件 | M3 具体尺寸与 Android 实现；扇形叠牌与景深堆叠为本技能按同一逻辑补充 |
| Apple Music 播放页取色背景、tvOS 顶部焦点背景、Apple Weather 全页天气背景（产品实观察） | 沉浸类情绪靠环境随焦点同步换场，而非把演出关在单个容器内 | 具体动画参数、平台专属材质与实时模糊实现 |

另核 [Impeccable Operate](https://github.com/pbakaus/impeccable/blob/main/skill/reference/operate.md) 与 [Critique](https://github.com/pbakaus/impeccable/blob/main/skill/reference/critique.md)：任务界面重视熟悉性，修改建议联系具体用户影响；不引入固定字号/时长、自动检测、评分、人设矩阵或远端上传。专业文档仅作选择依据，图示/字体/样例的生产使用权须另核；详细规范和 API 仅在任务需要时查当前官方源。

## Design Engineer Notes 与参考库

按问题使用的外部参考入口归 [reference-routing.md](reference-routing.md)。已吸收的审美判断与交互细节来源包括：

- **Denotes 审美判断 01–12 课**：[判断依据](https://denotes.dev/learn/judgment-01)、[从目标推导](https://denotes.dev/learn/judgment-02)、[内容组织](https://denotes.dev/learn/judgment-03)、[视觉品质与产品特点](https://denotes.dev/learn/judgment-04)、[《说不出哪里不对，是因为缺词》](https://denotes.dev/learn/judgment-05)、[《靠眼睛判断的活，留给自己》](https://denotes.dev/learn/judgment-06)（规则可验项与靠眼拍板项分工、4 步视觉修正闭环、异形标志视觉等重校准）、[《好用的交互，都满足这四条》](https://denotes.dev/learn/judgment-07)（任务起止闭环、反馈重量匹配、按代价分层退路、犹豫时就地递话、两遍走查法）、[《判断一个界面好不好，分三层看》](https://denotes.dev/learn/judgment-08)（由下往上三层评审与分层止损、断连降级/超限补救/离散微调兜底、跨页成套复用、表里一致且顶层巧思不拆底层台）、[《AI 做不对，先看你说清楚没》](https://denotes.dev/learn/judgment-09)（转为 Agent 侧机制：宽泛需求最小三前提、参考材料借/不抄边界拆解、复杂页三步分阶段自建与验一眼、脏上下文止损重锚；**不继承**面向人类用户的开新窗口/改写提示词话术教程）、[《先做能点的原型，让坏点子早点露馅》](https://denotes.dev/learn/judgment-10)（先立标准再按需探路、同切换条拉齐完成度多思路对比、用压力真内容逼出结构隐患、拍板只带采纳结论与淘汰理由进正式开发）、[《好体验都绕不开这四点》](https://denotes.dev/learn/judgment-11)（有用→顺手→公平→舒服四阶权重：先防“好看顺手却没解决真问题”的假好体验，补齐弱光/单手/非纯色双编码/弱网文字优先等非理想环境兜底，高频产品在稳住前 3 阶后再靠克制的“多想半步”拉好感；**不继承**固定评分表与面向人类自查话术）、[《哪些业务问题，改体验才管用》](https://denotes.dev/learn/judgment-12)（改版前置核查体验的业务边界：区分增长/成交/降本/提效 4 杠杆里“进门后的体验摩擦”与流量/真需求/定价/底层流程等体验外根因，以及先体验后登录与人话自助排障模式；**不继承**商业增长案例原文）。
- **[Topinspo Design Vocabulary](https://www.topinspo.design/vocabulary)**：吸收按肉眼症状（`Cramped / No focus / Muddy / Stiff`）反查设计词汇的诊断框架，以及同心圆角、减少嵌套卡片、留白代分割线、发丝描边、多层阴影、Scrim、边缘渐隐、平衡断行、中间截断、Inline Code、`Switch vs. Checkbox`、来源感知与退场动效及按需 AI UI 模式；**不继承**示例里写死的具体色值或像素参数。
- **[Notion《审美提升工作流》](https://app.notion.com/p/ianneo/369e091a785680918a0ad7a712848405)**：吸收“骨架（信任/不乱）+ 皮囊（统一/出彩）”双层锚定与拆解视角、参考取材三分法（体验模式 / 项目调性 / 视觉表达）及高质外部参考源；**不继承**人类日常刷图训练习惯、临摹流程、“绝不用 `#000` / 间距必须 4px 倍数”等个人绝对数值规定。
- **[Notion《没开 Figma 也没写长提示词，怎么用 Gemini 4 Neon 磨出这套界面》](https://app.notion.com/p/ianneo/20-Figma-Gemini-4-Neon-42be091a7856807c8728e036f7e82799)**：吸收关键区 200% 局部放大自查、严禁靠删细节/删动效“退化性修复”、首屏选型看扩页延展性、同源续写防后页滑回平庸卡片并先查领域常识穿帮、无色线框/白模纯比构图与同源多视角素材一致、静稿稳后再补微动效；**不继承**固定开局三版、绑定单文件 HTML 或特定模型、21:9 作品集过程拼图与人类日常刷图习惯。

资源是作者的课程、策展或实例来源，不作为统一设计规范，不复制付费材料、参考作品或个人数据。

## Topinspo 设计技能

从 [Topinspo Design Skills 目录](https://www.topinspo.design/skills) 筛选吸收的通用增量：

| 用在什么判断上 | 具体取舍 | 对应原文 |
| --- | --- | --- |
| 分析点错的原因 | 区分想对却按错、按对却预期了另一种结果。前者看操控，后者看用户如何理解动作和结果。 | [design-everyday-things](https://github.com/wondelai/skills/blob/c5265583b1a9740f06831e1d3e89b35bba3eb430/design-everyday-things/SKILL.md) · [Don Norman 说明](https://jnd.org/preface-design-of-everyday-things-revised-edition/) |
| 窄容器与真实内容 | 用容易混淆的长名称、允许缺省的值暴露布局冲突，由内容开始放不下的位置决定重排。 | [break-ui](https://github.com/emilkowalski/skills/blob/64eb3deb9a5fbfa041faf783e0bc3fd635872e9c/skills/break-ui/SKILL.md) · [better-layout](https://github.com/jakubkrehel/skills/blob/672ae44ace6aaed65b86cbb1e2fd6fbea0e79578/skills/better-layout/SKILL.md) |
| 变化读数 | 对需比较或持续变化的数字，检查字形宽度、位数和符号怎样影响相邻内容位置。 | [better-typography](https://github.com/jakubkrehel/skills/blob/672ae44ace6aaed65b86cbb1e2fd6fbea0e79578/skills/better-typography/SKILL.md) |
| 数据配色和透明叠加 | 连续色阶突变会夸大局部差异；以 ColorBrewer 核对类别/顺序/发散色标条件，核对透明前景与亮暗实际背景合成。 | [color-expert](https://github.com/meodai/skill.color-expert/blob/5bf7c7704d56bccc6aeea38c36bcf449abe56a6c/SKILL.md) · [ColorBrewer](https://colorbrewer2.org/learnmore/schemes_full.html) · [better-colors](https://github.com/jakubkrehel/skills/blob/672ae44ace6aaed65b86cbb1e2fd6fbea0e79578/skills/better-colors/SKILL.md) |
| 多元素动效 | 按主次和参照分配变化；同义动作可延续同一风格，节奏随尺寸调整。 | [Carbon 动效编排](https://www.carbondesignsystem.com/building-blocks/foundations/motion/choreography) · [motion-art-direction](https://github.com/iart-ai/motion-design-skills/blob/b85e50c4cef5ff17aa2187a10d49d2dae9226c74/skills/motion-art-direction/SKILL.md) |
| 同组图标的视觉重量 | 以同尺寸视觉重量为判断依据，兼顾过密线条；修形幅度随使用尺寸和图标家族决定。 | [IBM 图标设计](https://www.ibm.com/design/language/iconography/ui-icons/design/) · [icon-set-generator](https://github.com/jezweb/claude-skills/blob/1260fa7439b36b18dbf16648ccc7fb44783f6c23/plugins/design-assets/skills/icon-set-generator/SKILL.md) |

## 设计师与开源方法的增量

下列只保留对后续设计选择有用的机制增量；热门程度、指令完整和开源许可均不证明设计质量。

| 一手来源 | 吸收的机制 | 不直接继承 |
| --- | --- | --- |
| [Rauno：Invisible Details of Interaction Design](https://rauno.me/craft/interaction-design)；[Emil：Great Animations](https://emilkowal.ski/ui/great-animations) | 反馈起点与提交时机分开，按可逆性/明确意图选动作时机，考虑触点遮挡、熟悉隐喻和使用频率 | 固定频率/时长阈值、录像逐帧、把单一平台细节硬套到其他平台 |
| [Jakub：explain-interface](https://github.com/jakubkrehel/skills/blob/main/skills/explain-interface/SKILL.md)、[variant](https://github.com/jakubkrehel/skills/blob/main/skills/variant/SKILL.md)、[state-machine](https://github.com/jakubkrehel/skills/blob/main/skills/state-machine/SKILL.md) | 从数值读出走到感知机制；明确比较问题；在实际内容、周边和适用状态中看候选 | 固定三候选、禁止主动推荐、临时生产路由/测试工作台、每次遍历全部状态 |
| [Interface Design](https://github.com/Dammyjay93/interface-design/blob/main/.claude/skills/interface-design/SKILL.md)；[Impeccable](https://github.com/pbakaus/impeccable/blob/main/skill/SKILL.src.md) | 按具体使用片段而非行业标签判断任务、密度和表达；主题取材与共享系统延续已有方法 | 每组件强制表格、固定色彩/字级/深度规则、以独特性压过熟悉控件 |
| [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/.claude/skills/ui-ux-pro-max/SKILL.md) | 按任务结果/问题域组织知识检索，核命中对象与适用平台 | 关键词命中等同推理、按行业自动选配色、新建 MASTER.md、跨平台照搬框架规则 |
| [OpenDesign](https://github.com/nexu-io/open-design) | 绑定已有系统、只补重要缺口；拆分参考中保留的关系、要改的内容及不可复制项 | 闭合风格词表/硬编码默认、固定文件包/阶段/评分、HTML 固定载体 |
| [gstack design-consultation](https://github.com/garrytan/gstack/blob/main/design-consultation/SKILL.md.tmpl) | 分开成熟约定、流行表达与本产品有依据的偏离；给有理由的建议 | 强制固定竞品数、外部代理审批、字体禁令、自动写记忆 |
| [Anthony Hobday：Notes on visual design](https://anthonyhobday.com/blog/20260411)；[Linear：A calmer interface](https://linear.app/now/behind-the-latest-design-refresh) | 分别考虑结构秩序和表现个性；信息量与视觉竞争分开，结构退后、任务内容领先 | 个人审美当普适事实、复制 Linear 尺寸/色调、每个项目建调色器 |
| [Transitions.dev](https://github.com/Jakubantalik/transitions.dev)（`transitions-ds` / `transitions-polish` 规则） | 瞬时响应清单（焦点/菜单/首绘/筛选/禁用态等）、非对称退场零延迟无回弹与对称可逆切换例外、通道节制与浮层微缩放下限、加载延迟与最短驻留、列表删前淡出与容器缩前淡出、错峰封顶、`transition` 可中断与减动效保留透明度/色变 | 复制或再分发其 CSS 片段库与 `_root.css`（受其 LICENSE 明确禁止）、写死一套毫秒/像素/曲线标尺、`0–100` 动效评分、Radix/Tailwind 专属适配、`transitions-ui-generation` 描边特效与付费 CLI 流程 |
| 拟物控件交互机理拆解（旋钮 / 机械按键 / 16 格音序器） | 视觉表意形态与人体工学手势解耦及按下保值防跳变、瞬时按压 vs 锁定保持与同源多线索物理联动、单控件正交多状态视觉通道分离 | 将拟物材质作为默认视觉风格、面向人类用户的 AI 提示词写法教学 |

## 光学间距与原则到方案

- [Material Components 按钮样式](https://github.com/material-components/material-components-android/blob/master/lib/java/com/google/android/material/button/res/values/styles.xml)：`Widget.Material3.Button.Icon` 按图标位置调整留白以取得视觉平衡，后置图标对应调整另一侧。
- [Adobe Spectrum：Using icons](https://spectrum.adobe.com/foundations/icons-and-illustrations/using-icons)：区分图标画布与实际图形、预留安全空间，并按所用字体调整图标与文字垂直位置。
- [NN/g 启发式](https://www.nngroup.com/articles/ten-usability-heuristics/)：原则、模式与实际观察相互校准，不能只靠推演证明方案有效。

## 抽象设计逻辑与经验的重新组织

经验层解释条件下“做什么、达到什么效果、为什么有效、怎样做”；抽象逻辑层（0→1 定调与冲突对齐分册 [framing-and-conflict.md](framing-and-conflict.md) + 产品与交互分册 [design-reasoning.md](design-reasoning.md) + 视觉与空间分册 [design-reasoning-visual.md](design-reasoning-visual.md)）指导“为达成产品或风格美感目的，沿哪些思路展开”，综合自 Denotes、NN/g、Impeccable（[Shape](https://github.com/pbakaus/impeccable/blob/main/skill/reference/shape.md)、[New visual work](https://github.com/pbakaus/impeccable/blob/main/skill/reference/new-work-world.md)）、Anthony Hobday、Linear、[Don Norman：Affordances and Design](https://jnd.org/affordances-and-design/)、[Apple：Designing Fluid Interfaces](https://developer.apple.com/videos/play/wwdc2018/803/)、Jakub 与 OpenDesign。思考方向按当前目的使用，持续接受经验和反例修正。

### 体验目标、全品类产品逻辑、项目设计程序与审稿防劣化依据

[严密产品逻辑](design-reasoning.md#用严密产品逻辑推导分层与冲突求解)、[体验目标 4 步推导与冲突对齐](framing-and-conflict.md#从产品目标推导体验目标)、[三层项目设计程序与多轴风格推导](design-reasoning-visual.md#从感受推导形式关系与风格边界)及[先宏观后微观盲审](verification.md#盲审-7-问先宏观后微观原文透传禁缩写丢项)综合自以下经典设计方法论与 AI Agent 评测工程实证：

| 来源 | 吸收的推导与治理机制 | 明确不继承 |
| --- | --- | --- |
| Alan Cooper《About Face》；Kim Goodwin《Designing for the Digital Age》；Don Norman《Emotional Design》；Marc Hassenzahl《Experience Design》；Jesse James Garrett《The Elements of User Experience》 | 区分行为/任务层（End/Do-goals）、体验层与反思/意义层（Life/Be-goals）及层间张力；核心路径理性基调由任务与错判代价正面推出；交互框架先于界面皮囊 | 重型人物画像模板、学术问卷量表或瀑布式固定阶段文档 |
| Bob Moesta / Clayton Christensen（JTBD 四力模型）；Sophia Prater（OOUX）；Ryan Singer（Shape Up） | 用四力（推/拉/焦虑/惯性）正面暴露跨品类隐藏焦虑与信任缺口；用核心对象与生命周期状态机覆盖交易、协作与创作工作流，再按需叠加不确定决策反证 | 完整访谈工作坊流程、固定 6 周研发排期或重型实体矩阵表 |
| Airbnb Project Snow White（Brian Chesky / Katie Dill）；Flighty（Ryan Jones）；Superhuman（Rahul Vohra） | 按线上线下旅程关键帧与痛点情绪分段分配感受权重；高光情感回报落于非决策/达成节点；借成熟现实器物建立世界观 | 特定游戏化机制、外包手绘故事板或固定状态数量 |
| Medium（Dustin Senos）与 Matthew Ström（`Even Over`）；Linear（Karri Saarinen）；Stripe（Katie Dill）；Dieter Rams；原研哉；深泽直人；Jony Ive | 用「宁可 A，也不 B」硬取舍尺淘汰正确废话；鲜明立场（Opinionated POV）与狠心删减；形式由对象本质、真实动作与留空长出 | 照搬某家公司原则原文或将工业极简泛化为全品类唯一解 |
| Karl Gerstner《Designing Programmes》（Morphological Box）；Lavie & Tractinsky（2004, *IJHCS*, Classical vs. Expressive Aesthetics）`[E1]`；Alan Cooper《About Face》（Metaphoric vs. Idiomatic UI）`[E1]`；Don Norman《DOET》（Conceptual Models）`[E1]`；Dieter Rams 10 Principles（Material Honesty）`[E1]`；Material Design Digital Material & Apple HIG PassKit / Wallet `[E2/E4]`；Anthropic `frontend-design` AI-default clusters `[E4]`；Massimo Vignelli；Alla Kholmatova；Nathan Curtis | 分离全局惯用数字壳层（App Shell）与有界局部领域物件（Bounded Local Artifact Zone）及 4 问判伪；以经典秩序底盘 + 前置壳层合法可行域闸门 + 4 输入→6 正交视觉形式轴替代封闭皮肤表；升级三层项目设计程序（全站不变量 × 场景可变轴 × 有界局部领域物件豁免区）；正面造形 4 杠杆与 AI 默认味 7 聚类防撞校准 | 死守固定栏数、单一平台皮肤、封闭行业皮肤菜单或把静态物理材质无条件扩为动态工具全局壳层 |
| Adam Connor & Aaron Irizarry《Discussing Design》；Julie Zhuo；Anthropic（*Effective Context Engineering* / *Agent Skills* / *Demystifying Evals*）；Hamel Husain / Eugene Yan | 评审强制先宏观后微观防“抠小刺逃避大局（Bikeshedding）”；拆分原子判据防清单过载；验成品（Outcome）不轻信口头宣称（Transcript）；三层渐进披露防 Context Rot；分清能力评测与轻量定向回归探针（含 `pass^k` 稳定率意识） | 拆成过多串联裁判子代理、英文 500 行宽松入口或把昂贵大模型跑分塞进秒级离线单测 |

## 界面配色逻辑与场景体系

[色彩与视觉力学上层逻辑](design-reasoning-visual.md#用色彩建立秩序情绪与焦点)、10 组因果配色经验图谱（[color-systems.md](color-systems.md)）及形态多样性映射（[patterns-data-forms.md](patterns-data-forms.md#数据可视化与仪表盘)）综合自以下一手实证文献、官方设计系统与产品观察（证据分级：**`[E1]` 一手视知觉/人因论文与标准**、**`[E2]` 一手官方设计系统/工程源码**、**`[E3]` Oklab 实算复核**、**`[E4]` 一线产品观察拆解**）：

| 来源类别 | 吸收的机制与架构（含证据级别） | 明确不继承 |
| --- | --- | --- |
| **显示极性与暗底色貌** `[E1]`：Piepenbrock, Mayr, Mund & Buchner（2013 *Ergonomics*；2014 *Human Factors*）；Mark D. Fairchild *Color Appearance Models*（Stevens / Hunt / Bartleson-Breneman）；Fairchild & Pirrotta (1991)、Nayatani (1998)、Hellwig, Stolitzka & Fairchild (2022 *Color Research & Application*) | 强光环境反射眩光与亮底瞳孔收缩景深优势；暗环绕中间对比/鲜艳度压缩与瞳孔扩张散光晕边（Halation）；Helmholtz-Kohlrausch（H-K）效应色相双峰（蓝/红/紫强、黄/黄绿弱）指导暗底 5 角色补偿与按色相校准 `L` | 科研色貌复杂原式、或无条件把暗底强调色降彩 `20–30%` 的绝对化旧规 |
| **色彩关系、相互作用与色系耦合** `[E1/E2/E3]`：Josef Albers *Interaction of Color* (1963) & Wilhelm von Bezold；Johannes Itten *The Art of Color* (1961) & 歌德固有明度比；小林重顺 *Color Image Scale* (1990) & 日本色研 PCCS；Material Color Utilities `Blend.harmonize()`（`min(ΔH/2, 15°)`）& M3 Dark Surface Tones；Radix Colors Natural Pairing & Steps 1–12；Apple HIG Dynamic System Colors `[E2+E3]`；Stripe CIELAB (2019) & Linear LCH 3-Input Engine (2024)；Wise Design System `[E2+E3]`；[APCA](https://apcacontrast.com/)；[Evil Martians OKLCH & Display P3](https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl)；Erik Kennedy（Hue Shifting） | 大面同时对比排斥 vs 高空间频率细线/图标 Bezold 色度同化；7 大对比拓扑与固有明度面积倒数张力；三轴心理象限与 PCCS 同色调包络；四色道耦合（中性自然配对、`≤15°` 语义向心调和、同级彩度极差比 `≤1.35`、容器-前景同源三元组）；APCA `Lc 90/75/60/45` 极性纠偏；OKLCH 默认 sRGB + Display P3 渐进增强与明暗色相偏移 | 在抽象逻辑层堆砌作者名或写死单一品牌色号；脱离受众与背景跨品类硬抄孤立色盘；放弃 WCAG 合规底线或把中性底推入广色域 |
| **图底、视觉力学与对比通道** `[E1]`：Edgar Rubin (1915) & Wagemans et al. (2012 *Psychological Bulletin*)；Rudolf Arnheim *Art and Visual Perception* (1954/1974)；Wendell Garner *The Processing of Information and Structure* (1974) & Colin Ware *Information Visualization*；Donis Dondis；王无邪；Emil Ruder | Gestalt 图底分离条件与表面分层秩序；Arnheim 七力重量方程（含内在兴趣与上/右各向异性）；Garner 可分离维度零正交干扰（分派独立 UI 层级）vs 整合维度正交冲突与同向冗余增益；严密底盘中极少数特异立焦点的重点总量守恒律 | 纯艺术构图教条或僵硬黄金比例公式 |
| **前注意弹出、特征拥堵与告警收敛** `[E1]`：Anne Treisman FIT (1980) & Wolfe & Horowitz (2017 *Nature Human Behaviour*)；Rosenholtz, Li & Nakano (2007 *Journal of Vision*, Feature Congestion)；FAA 14 CFR § 25.1322 / Dark Cockpit Philosophy | 前注意弹出与高背景方差下的弹出崩溃/虚幻联合机理；低唤醒常态韵脚（`3–5` 微点）与高唤醒异常态暗座舱单点收敛（`1–2` 处、禁止告警色装饰化）严格分治 | 将航空硬编码红/琥珀规范泛化为普通营销/品牌色禁令 |
| **视觉变量与图表实证** `[E1]`：Jacques Bertin *Semiology of Graphics* (1967)；Tamara Munzner *Visualization Analysis and Design* (2014)；Skau & Kosara (2016 EuroVis *"Arcs, Angles, or Areas"*)；Spence & Lewandowsky (1991 *Applied Cognitive Psychology*) | Bertin 7 变量感知属性与 Munzner 量级/身份通道分工；推翻“饼图靠圆心角且限 `≤3` 项”旧教条，确立消费总览 `3–5` 项环形占比（弧长/面积 + 时钟锚）与精密比对共轴条图的任务分流及跨模块几何形态交替 | 为装饰强插无关图表或画无基准线的假波浪曲线 |
| **纯内联 SVG 微图形与媒介诚实光影工程** `[E1/E2/E3/E4]`：Fritsch & Carlson（1980, *SIAM J. Numer. Anal.*）`[E1]`；Node 弧端三工况与样条两遍单调圆盘钳位实算 `[E3]`；CSS `backdrop-filter` 2D 高斯滤波 vs 3D 光学折射边界 & CSS `mask-composite: exclude`（Chrome 120+/Safari 15.4+/Firefox 53+）`[E1/E2]`；Linear / Stripe / Vercel 暗底表面阶梯与渐变发丝边 `[E4]`；Josh Comeau Layered Shadows `[E4]` | 四类纯内联 SVG 精确数学防错（圆端弧形三工况、两遍 Fritsch-Carlson 单调三次样条圆盘钳位消 `+7.41%` 过冲与 `-0.19` 假负值、环形微缝、连通节点轨）；概念图→CSS 媒介诚实光影 4 公理（材质-密度守恒、色度-光影分离反 2010 塑料 CTA、亮/暗极性分治统一暗底顶高光 `6–10%` 与亮底边界 `≤0.08` 及全 Token 化、3D 折射/棉纸/金属诚实降级转译表） | 裸用普通 Catmull-Rom 或残缺一遍样条、无极性区分滥用深黑凹槽、给高饱和彩色 CTA 叠白高光渐变、硬仿 3D 折射毛玻璃或铺全屏实时 `<feTurbulence>` 噪点 |
| **一线产品观察拆解与上下文参考** `[E2/E4]`：Airbnb、Flighty (2023 ADA)、Copilot Money、Monzo、Braun / Teenage Engineering OP-1、Aesop、Notion/Figma、Calm/Headspace、Things 3、Apple Weather / Music / Maps、Stripe、Linear、Wise、天文/夜航暗适应红光模式、[Happy Hues](https://www.happyhues.co/) | 10 组正向因果配色经验图谱（感知效果 × 适用背景/目的 × 四色道耦合与翻车边界）及表外纯红光/强光导航特种分支；上下文角色对照而非孤立色卡 | 把 `[E4]` 观察色号冒充官方设计规范、跨品类硬套皮或复制品牌专属色板 |

## 版式构图、排版与产品架构依据

[空间构图与排版逻辑](design-reasoning-visual.md#用空间构图与排版建立秩序平衡与张力)、8 套场景布局骨架与中文排版工艺（[layout-typography.md](layout-typography.md)）及信息架构/跨端/表单与可视化/专项形态经验（[patterns.md](patterns.md) · [patterns-data-forms.md](patterns-data-forms.md) · [patterns-surfaces.md](patterns-surfaces.md)）综合自：

| 来源类别 | 吸收的机制与架构 | 明确不继承 |
| --- | --- | --- |
| 经典感知、网格与留白理论：Rudolf Arnheim《艺术与视知觉》、Josef Müller-Brockmann《平面设计中的网格系统》、Emil Ruder《排版造型》、格式塔心理学（共同区域/连续/接近）、NN/g 眼动扫视（Layer-Cake）、Anthony Hobday | 画布结构骨架与视觉重量跷跷板配平、隐形对齐轴收束、80/20 受控破格（有意错位 vs 伪错位红线）、微观/宏观留白分工与消灭受困空洞（Trapped Whitespace）、非对半比例与层蛋糕扫视节奏 | 纯艺术或固定印刷页幅的僵硬栏宽、把黄金比例螺旋或“永远禁用居中/必须 8px 倍数”当教条 |
| **移动端竖屏人体工学与中文/暗底光学字重** `[E1/E2/E3]`：Steven Hoober（2013/2017 *UXmatters*, *How Do Users Really Hold Mobile Devices* & *Design for Fingers, Touch, and People*）`[E1]`；Apple HIG iOS Layout & Safe Area（`390×844` `47/34pt`、`393×852` `59/34pt`）`[E2]`；Irradiation Illusion on Dark Polarity `[E1]`；Windows `msyh/msyhbd/msyhl.ttc` & macOS `PingFang SC` 离散字重本机核验 `[E2/E3]` | 移动端三区人体工学（顶一瞥 / 中高精读控 / 底拇指热区避极角与 `34pt` 条）、单主重力井与 4 套 `390px` 移动竖屏构图骨架；文种×字号×极性×屏显光学字重补偿矩阵（中文大字亮 `500–600`/暗 `400–500`、中文暗底正文守 `400` 避 Windows ClearType 断笔、纯数字亮 `500–600`/暗 `400–500` 且守跨端相对字重单调） | 机械套用拉丁 `≥40px → 300–500` 教条、在移动顶角塞高频切换小钮或跨平台盲写小数可变字重 |
| 排版与中文标准：Robert Bringhurst《字体排印风格要素》、Matthew Butterick《Practical Typography》、[W3C CLReq 中文排版需求](https://www.w3.org/TR/clreq/)、[MDN：`@font-face/size-adjust`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@font-face/size-adjust)、[Adrian Roselli：Responsive Type and Zoom](https://adrianroselli.com/2019/12/responsive-type-and-zoom.html)、[Smashing Magazine：Fluid Type & WCAG 1.4.4](https://www.smashingmagazine.com/2023/11/addressing-accessibility-concerns-fluid-type/)、[Utopia](https://utopia.fyi/)、Tim Brown《Modular Scale》、Refactoring UI | 字体气质与 1–2 族搭配、列表行内焦态增量封顶与负外扩防锯齿（5+ 全量归独立详情抽屉）、数字/货币/单位/时间（`tabular-nums` + 轻单位不换行粘连 + 真连接号）、大字负字距与禁改西文小写正文字距、`text-wrap: balance/pretty`、`size-adjust` 中英字重视觉等重、`clamp()` 守 `max ≤ 2.5×min` 与 `rem+vw` 防 `200%` 缩放锁死、中文行宽/行高/禁假斜体 | 照搬某套字库商业授权方案、长段落套 `text-wrap: balance`、无条件给所有正文强设 `tabular-nums` 或强行固定整站唯一字号梯队 |
| 信息架构、表单与跨端体系：Sophia Prater《OOUX》、Dan Brown《信息架构八大原则》、[Baymard Institute 表单可用性研究](https://baymard.com/blog/form-field-usability)、Luke Wroblewski / Adam Silver、[Material 3 Layout](https://m3.material.io/foundations/layout)、[Apple HIG Adaptivity & Navigation](https://developer.apple.com/design/human-interface-guidelines/layout) | 对象先于页面的心智对齐、导航拓扑按深度/对象数/频率选型与多前门自洽、单列/外置顶标签/早奖晚罚校验与宽容输入、跨端结构变形（Sidebar↔Rail↔Tab Bar、List-Detail↔钻取）与无 Hover 兜底 | 电商结账专属字段模板、平台原生 API 硬编码或脱离产品设计的纯组织管理条目 |
| 数据可视化与仪表盘：Tamara Munzner《Visualization Analysis and Design》、Edward Tufte《数据墨水比》、Stephen Few《Information Dashboard Design》 | 人眼视觉通道精度排序（共轴位置 > 长度 > 角度 > 面积 > 明度）、高数据墨水比与直标线尾、仪表盘核心读数必配参照上下文（Delta / 基准 / Sparkline） | 学术制图复杂统计公式、或禁用一切轻量表现性图形的绝对教条 |

## 许可与版本

- `upstream/frontend-design` 与 `upstream/frontend-reference-hunt` 为 Apache-2.0，随附各自 LICENSE；入口文件命名为 `guide.md` 以避免被宿主误扫为嵌套独立 Skill。
- `upstream/motion-prompt` 随附 MIT 许可与单文件 CLI；CLI 检索的目录随远端更新，实际借用元素须保留其许可、编号与当次代码。
- Emil 适配方法随附 [MIT 许可](upstream/emil/LICENSE)。Impeccable 为 Apache-2.0，Taste/Elaya/Motion 为 MIT（未复制其工具与完整框架）。
- Skill 与代码许可不授予参考图片、字体、音乐、品牌标志或受限示例的生产使用权。


## 上游核心推理链增强来源（表征模型、行内微编码、浅色表面拓扑与按钮轻重分治）

- **表征模型与自然映射**：Alan Cooper et al., *About Face: The Essentials of Interaction Design*（Implementation Model vs. Mental Model vs. Represented Model，界定用数字惯用表征而非笨重字面拟物桥接心智模型）；Don Norman, *The Design of Everyday Things*（Conceptual Models、Natural Mapping、Perceptual Signifiers 与 Gulf of Evaluation / Gulf of Execution）。
- **行内微视觉编码 vs 文本**：Jacques Bertin, *Sémiologie Graphique*（位置、长度、面积、明度、彩度、色相、形状视觉变量及其关联/选择/有序/定量属性）；Edward Tufte, *Beautiful Evidence*（Sparklines 字高微图形：去边框网格坐标轴、与文字同行流动）；Stephen Few, *Information Dashboard Design* & *Show Me the Numbers*（Bullet Graph 线性余量+目标刻线机理，反对孤立裸大数字与高数据墨水损耗）。
- **浅色表面分层拓扑与 2D 构图节奏**：Material Design 3 Surface Container Roles（`surfaceContainerLowest` T100 / `Low` T96 / `Default` T94 / `High` T92 / `Highest` T90，凭纯净明度阶而非厚重外影建深度）与 Button Emphasis Hierarchy（`Filled` / `Filled Tonal` / `Elevated` / `Outlined` / `Text` 动作权重分治）；Apple Human Interface Guidelines（Light `systemBackground` vs `systemGroupedBackground` / `secondarySystemGroupedBackground` 双拓扑、8pt 网格与布局分层）；Adam Wathan & Steve Schoger, *Refactoring UI*（Fewer Borders、Surface Color Hierarchy 与视觉重量平衡）；Josef Müller-Brockmann, *Grid Systems in Graphic Design*（从字阶推导比例网格、功能性非对称与负空间配重）。
- **校准色阶基准与语义角色映射**：Radix Colors v3 12-Step Functional Scale（`1–2` 背景、`3–5` 组件/悬停/激活浅底、`6–8` 轻边界与聚焦环、`9–10` 清透实底、`11–12` 次/主高对比文字）与公开 Light/Dark 实值色板（`slate` / `gray` / `sand` / `blue` / `red` / `green` / `amber`），在 `references/color-palettes.md` 中明确作为可按体验目标微调的起跳基准而非死板皮肤。
