# 已采用页面与共享组件台账

## 当前已采用页面
- `prototype/index.html`：工坊总览与在修工单页（桌面端 `1280×800`，深橄榄炭暖铜体系）

## 共享样式与交互原语清单
| 用途 | 所在文件与符号 | 当前使用位置 |
| --- | --- | --- |
| 全站设计变量 | `prototype/tokens.css`（`:root` 语义变量） | `index.html`, `primitives.css` |
| 顶部导航与页面框架 | `prototype/primitives.css`（`.atelier-shell`, `.atelier-topbar`, `.atelier-nav`, `.atelier-nav-link`） | `index.html` |
| 按钮家族（主/次/幽灵） | `prototype/primitives.css`（`.atelier-btn`, `.atelier-btn--primary`, `.atelier-btn--ghost`） | `index.html` |
| 互斥分段切换条 | `prototype/primitives.css`（`.atelier-seg`, `.atelier-seg-btn`） | `index.html` |
| 状态徽章（同色相柔和底） | `prototype/primitives.css`（`.atelier-badge`, `--ok / --warn / --danger / --muted`） | `index.html` |
| 等宽数值与规格行 | `prototype/primitives.css`（`.atelier-num`, `.atelier-kv-row`） | `index.html` |
| 模态弹层与焦点闭环 | `prototype/primitives.css`（`.atelier-modal-backdrop`, `.atelier-modal`） + `prototype/primitives.js`（`AtelierUI.openModal`, `AtelierUI.showUndoToast`） | `index.html`（工单详情预览） |
