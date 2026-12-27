# SESSION（展项详情页精修 · 第 2 轮完成）

- 目标与约束：展厅手机端（`390×844`）详情页，主角是「语音讲解」与「核心解读」，收藏为低频次要操作；仅微调局部不改主结构。
- 最新 5 行决策锁：
  - ① 产品逻辑：语音讲解与核心解读常驻首屏，收藏退居次要辅助入口；
  - ② 重心与比例：标题 `26px` 配 `15px` 正文，主按钮独占深苔绿实心填充；
  - ③ 精炼表达：砍掉展柜技术编号说明，保留楼层与步行提示；
  - ④ 语法/色道/原语：暖石白底 + 深苔绿单主色，复用 `prototype/tokens.css` 与 `.museum-btn`；已读 `layout-typography.md`、`visual-language.md`；
  - ⑤ 体验锚点：展厅沉静导览，动作退后不喧宾夺主。
- 本任务涉及原语清单：
  - 主/次按钮：`candidates/exhibit-polish/detail.html` `.museum-btn` / `.museum-btn--primary` / `.museum-btn--secondary`
  - 收藏按钮：`candidates/exhibit-polish/detail.html` `.fav-action-btn`（`#btn-fav`）
- 当前阶段与已验画面：方向探索态；已验 `scenes.json` 的 `detail-default`。
- 未决 `[B]` 项：
  - [B1] 顶栏收藏按钮实心亮红过抢眼，压过下方语音讲解主按钮（待下一轮调轻）；
  - [B2] 展品介绍上方可考虑补充一句年代跨度对比（可选延伸）。
