# 参考入口与使用边界

当已有资源不足以回答具体设计问题时，按缺口类型选来源。先区分本次要借的是**交互模式、项目调性还是视觉表达**，不把一种用途的参考直接搬到另一种用途上；实际阅读范围与取舍见[来源与取舍](sources.md)。

## 1. 看模式与机制（只借结构、状态与交互逻辑，不硬抄调性）

| 需要解决的问题 | 可用入口 | 怎样使用 |
| --- | --- | --- |
| 画面觉得挤/平/糊/僵，想反查专业词和前后对比 | [Topinspo Design Vocabulary](https://www.topinspo.design/vocabulary) | 按 `Cramped / No focus / Muddy / Stiff / UI patterns / AI UI` 定位具体术语与交互对照；只借因果机制，不照抄示例里的固定色值或像素 |
| 组件叫什么、近似模式有何不同、哪些系统有实例 | [The Component Gallery](https://component.gallery/) | 定位名称/别名、相关模式和系统来源，再核所选系统的当前官方指南 |
| 真实成熟 App / 网页的流程、状态与交互细节 | [Mobbin](https://mobbin.com/discover/apps/ios/latest) · [Refero](https://refero.design) · [60FPS](https://60fps.design/pro) · [SEESAW](https://www.seesaw.website) | 查特定流程（校验、空/错态、筛选、导航、动效反馈）的成熟做法，聚焦模式而非皮肤；Mobbin（移动端为主）与 Refero（Web/移动端）亦适合**用户自行拖拽截图以图找相似真实产品**后挑 1–2 张发回给 Agent |
| 理解交互与动效为何有效，或提取案例机制 | [Rauno 交互拆解](https://rauno.me/craft/interaction-design) · [Emil 动效文章](https://emilkowal.ski/ui/great-animations) · [Jakub skills](https://github.com/jakubkrehel/skills) | 按反馈、意图、空间关系或层次机制查对应段落；区分观察与推断，不抄固定数值或测试工作台 |
| 查特定设计问题的上游技能与课程正文 | [Topinspo Design Skills](https://www.topinspo.design/skills) · [Denotes 课程](https://denotes.dev/learn) | 先查[已吸收的方法](sources.md#topinspo-设计技能)与[课程记录](sources.md#design-engineer-notes-与参考库)；仍有缺口再核实作者最新已发布正文 |

## 2. 看项目调性与构图（只借整体氛围、骨架与节奏，不照搬局部控件）

| 需要解决的问题 | 可用入口 | 怎样使用 |
| --- | --- | --- |
| 比较不同构图、品牌表达或交互动效案例 | [Topinspo](https://www.topinspo.design/) | 按 Web / Product / Motion / Branding / 3D 缩小范围，点进原帖看来源；区分骨架秩序与皮囊表达 |
| 查产品秩序、视觉竞争与系统改版经验 | [Anthony Hobday](https://anthonyhobday.com/blog/20260411) · [Linear 改版案例](https://linear.app/now/behind-the-latest-design-refresh) | 对照结构退后、任务领先与跨页一致性的处理思路，不复制具体尺寸与配色 |
| 参考双层拆解视角与分类灵感索引 | [Ian 的审美提升工作流](https://app.notion.com/p/ianneo/369e091a785680918a0ad7a712848405) | 仅借“骨架/皮囊拆解”与内含的灵感源索引；人类日常刷图训练习惯与个人固定数值不作为 Agent 流程 |

## 3. 看视觉表达、素材与工艺工具（拓宽构图、字体、图像与材质）

| 需要解决的问题 | 可用入口 | 怎样使用 |
| --- | --- | --- |
| 查完整网页上下文中的角色配色实例 | [Happy Hues](https://www.happyhues.co/) | 看 17 套配色在真实网页背景、标题、正文、按钮、卡片与描边上的角色分配；借角色比例与明度关系，不整套硬抄品牌色号 |
| 拓宽排版、字体搭配、图像与平面语言 | [Fonts In Use](https://fontsinuse.com) · [The Inspiration Grid](https://theinspirationgrid.com) · [审美开眼](https://ianneo.notion.site/taste) | 按主题或排版缺口看真实案例；无文字分析的图集须自行说明可迁移关系 |
| 探索配图风格、Logo 语境或方案表达 | [Ian 的 Figma 素材库](https://www.figma.com/design/MwD2VZ8EzMRVKMCht3ylmD/?node-id=0-1) | 借鉴目标/基线、方案比较、感受词到视觉手段的表达，不把样例指标当研究证据 |
| 查字体、OKLCH 色彩、对比度、缓动曲线或组件工艺工具 | [Topinspo Design Tools](https://www.topinspo.design/tools) · [伊恩日刊](https://iandaily.xyz/) | 按 Craft（含 OKLCH Color Picker、Color.review）/ Type / Motion / Components 定位工具，或从日刊摘要回溯原站核实真实能力 |

## 迁移原则与低成本人机分工

- **高 ROI 主动查优秀实践，萃取设计逻辑与经验（拒绝无意义耗 Token）**：不仅用于开放风格探索与丑稿重塑；**固定风格下新建页面、长对话新增子模块、复杂多控件交互或信息编码难题同样自动触发**（仅纯文案微调、已知修瑕或直接复用成熟组件时跳过，绝不费无意义 Token）。检索词必须源自核心逻辑链暴露的**具体设计障碍**（禁止搜宽泛空词凑大厂名字），先自动跑 1 轮精准检索拉 2–4 个免登录当代一流标杆，强制萃取 **`设计逻辑（解什么矛盾）/ 设计经验与成立条件 / 剥皮不搬项`** 后再落稿；若属丑稿重做、全新定调或陌生复杂形态且需要登录墙真实图库（Refero / Mobbin）或跨平台浏览器参考板（L4 `frontend-reference-hunt`），**严禁静默跳过**，主动用一句二选一把精准英文词与直达入口递给用户（10 秒挑回 1–2 张），或询问是否由 Agent 代跑免登录画廊参考板（撞登录墙即降级）。
- **先划借/不抄边界再动稿**：从参考中提取与当前任务相关的关系（主次、组距、图文比例、身份连续或状态反馈），放回本项目真实内容中判断。迁移前明确三件事：**只借哪种关系、明确不搬哪些元素（如原图深色底、无关多级菜单或品牌皮肤）、哪些资产/参数不能直接复制**。采用任何外部图片、字体或代码前，先核对目标平台能力与商业/开源许可。
