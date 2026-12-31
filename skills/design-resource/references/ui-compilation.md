# 下游交互稿编译层：结构化契约与机械核销

独立于上游五层推理链的**下游工程编译与纠偏层**（仅 Tier M/L 写交互稿时读），阻断两类编码失真：① 前端语料惯性（假状态栏、双深色砖、横排压竖堆、数字复述、非焦行铺平、无操作摆重钮）；② 散文复盘缺机械核销。

## 核心机制：两阶段解耦 + 编译 `ledger.json` 与真机销账

<!-- guard:ui-compilation-ir -->
严格遵守**两阶段解耦，不提前把未推敲的简陋单列骨架焊死成几何契约**：① Step 2 结束先只锁**产品与信息硬底线**（四权阶、核心事实唯一归属、无操作不摆重钮、零假状态栏、表征模型与光感基调）；② Step 3 在硬底线内做标杆拆解、2D 构图/表面拓扑探索（及按需 B 类构图靶子）并通过上游「脱字看骨」自检；③ Step 4 构图定案后、写第一行 HTML/CSS 前，将定案无损编译为跨品类通用 **`ledger.json`**（开发期放候选目录，定案升正随 `scenes.json` 留存表面根目录供二轮改稿防回归），分两步闭环：

1. **编码前静态自检（拦上游矛盾）**：运行 `node scripts/capture.mjs --ledger ledger.json --dry-run`，写代码前拦截 Schema 错漏与静态矛盾（如声明 `requiresAction: false` 却挂了 `solid-heavy` 动作槽位）。
2. **编码后真机机械核销与定向纠偏**：按 `ledger.json` 写出 `index.html` 与 `tokens.css`（关键节点挂 `data-slot` / 列表属性锚点），运行 `node scripts/capture.mjs --config scenes.json --ledger ledger.json` + `token-lint.mjs --fail-on-raw`。全部 `[A] ledger-*` 违规逐项修清，再进第 2 关审稿。

### 跨品类通用 7 块结构化契约（`ledger.json` Schema v1）

除 `version: 1` 外其余区块按页面需要声明，未声明区块默认跳过不误报；所有选择器直接对齐原型 DOM：

| 区块 | 锁定的编译契约（去组件黑话、锁视觉与交互原语） | 对应的 `capture.mjs --ledger` 机械规则 |
| --- | --- | --- |
| **1. `stage`** | `viewport`、`noScroll`（一屏免滚）、`polarity`（`light`/`dark`）、`forbidFakeStatusBar`（安全区纯留白禁画假系统栏）、可选 `maxEnclosedBoxes`（仅需限制**带四边可见边框或外投影**的圆角封闭盒时声明；纯净无框无外影的拓扑 A/B 浅色分组面不计入） | `[A] ledger-no-scroll`、`[A] ledger-fake-status-bar`、`[A] ledger-enclosed-boxes` |
| **2. `slots`** | 闭集可见区域登记：`{ id, selector, role: focus\|context\|action\|chrome, surface: canvas\|elevated\|tint\|sunken\|solid\|solid-heavy, scenes? }`；未登记装饰壳不擅自脑补 | `--dry-run` 预检动作槽位矛盾 + 闭集边界对齐 |
| **3. `geometry`** | 关键槽位空间排布：`{ relation: same-row\|right-of\|above\|left-aligned, a, b, required?, tolerance?, scenes?, why }`（方向约定：`right-of` 校验 `b` 位于 `a` 右侧，`above` 校验 `a` 位于 `b` 上方），封死横排被写成竖堆 | `[A] ledger-geometry`（真机 `getBoundingClientRect` 实测） |
| **4. `facts`** | 全屏核心事实唯一归属：`{ pattern, owner, minOccurrences?, maxOccurrences, forbidIn?, scenes?, why }`（支持同容器内联小号单位 `<span>` 拼接匹配），杜绝跨区复述 | `[A] ledger-fact-ownership`（全屏可见文本实扫） |
| **5. `focusGroups`** | 多对象同屏焦-背分离组：`{ name, container?, item, active, maxActive, forbidMiddotChain?, requireContrastDelta?, minContrastChannels?, maxInactiveLines?, maxActiveLines?, scenes? }`（固定列宽多列数据表保行高等齐，免设行展开上限） | `[A] ledger-focus-contrast`（实测底色 OKLCH 阶差 `≥0.030` + 主字明度/字重差 + 显式焦标，至少中 2 通道；**不以字数膨胀充对比**，`maxInactiveLines`/`maxActiveLines` 按真实渲染视觉行带计数，横排 flex 子标签计 1 行） |
| **6. `surfaces` 与 `charts`** | `surfaces: { forbidAdjacentDarkBlocks, minDarkBlockGapPx, maxFontWeight }`（暗色极性同步适配防双亮重块贴脸）；`charts: [{ selector, maxInteriorLabels, scenes?, why }]` 锁图腹净空、刻度归轴 | `[A] ledger-adjacent-dark-blocks`、`[A] ledger-font-weight`、`[A] ledger-chart-interior` |
| **7. `states`** | 各态动作门控与**分层锚点连续性**：`{ "<scene>": { requiresAction, polarity?, primaryCta?, allowScroll?, maxEnclosedBoxes?, anchors?, anchorBase?, maxAnchorShiftPx? } }`（`anchors` 仅锁上半屏身份与主舞台，下段展开与底区自然呼吸） | `[A] ledger-action-gating`（亮/暗极性自适应，无操作态拦重实底大钮）、`[A] ledger-anchor-continuity`（跨态核心锚点零跳位） |

### 最小可用骨架示例（通用抽象占位，零业务绑定）

```json
{
  "version": 1,
  "stage": { "viewport": { "width": 390, "height": 844 }, "noScroll": true, "polarity": "light", "forbidFakeStatusBar": true },
  "slots": [
    { "id": "hero-num", "selector": "[data-slot='hero-num']", "role": "focus", "surface": "canvas" },
    { "id": "hero-note", "selector": "[data-slot='hero-note']", "role": "focus", "surface": "canvas" },
    { "id": "primary-cta", "selector": "[data-primary-cta]", "role": "action", "surface": "solid-heavy", "scenes": ["2-preview", "3-alert"] }
  ],
  "geometry": [{ "relation": "right-of", "a": "[data-slot='hero-num']", "b": "[data-slot='hero-note']", "why": "结论与主数字同行配平" }],
  "facts": [{ "pattern": "120\\s*min", "owner": "[data-slot='meta']", "minOccurrences": 1, "maxOccurrences": 1, "why": "总时长唯一归属顶行" }],
  "focusGroups": [{ "name": "items", "item": "[data-item]", "active": "[data-item][data-active='true']", "maxActive": 1, "forbidMiddotChain": true, "requireContrastDelta": true, "maxInactiveLines": 1, "maxActiveLines": 2 }],
  "surfaces": { "forbidAdjacentDarkBlocks": true, "minDarkBlockGapPx": 18, "maxFontWeight": 600 },
  "charts": [{ "selector": "[data-slot='main-chart']", "maxInteriorLabels": 1, "why": "图腹净空，刻度归坐标轴" }],
  "states": {
    "1-normal": { "requiresAction": false, "primaryCta": "[data-primary-cta]", "anchors": ["[data-slot='hero-num']", "[data-slot='chart-box']"] },
    "2-preview": { "requiresAction": true, "primaryCta": "[data-primary-cta]", "anchorBase": "1-normal", "maxAnchorShiftPx": 2 }
  }
}
```

## 边界说明

- **机械下限 ≠ 审美终判**：`ledger.json` 全绿只证代码忠实还原已定构图并拦住语料惯性，不逼往激活卡灌字或画满宽彩砖；构图审美由上游把关，终判归真人肉眼。
