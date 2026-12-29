# 已采用页面与共享组件快照

- **已采用首页**：`prototype/index.html`（今日视图 `今天`，含左侧轻导航、今日任务流、即时完成与撤销条、右上新建任务入口及新建弹窗）。
- **共享样式源**：`prototype/tokens.css`（全站唯一色板、字号、圆角、间距与柔影变量源）。
- **共享基础组件**：
  - `prototype/primitives.css`：`.dn-app`、`.dn-sidebar`、`.dn-nav-item`、`.dn-main`、`.dn-btn`（含 `.dn-btn-primary` / `.dn-btn-ghost`）、`.dn-seg`、`.dn-pill`、`.dn-modal-backdrop`、`.dn-modal`、`.dn-field`、`.dn-toast`；
  - `prototype/primitives.js`：`DaynoteUI.openModal(id, triggerEl)`、`DaynoteUI.closeModal(id)`、`DaynoteUI.showUndoToast(message, onUndo)`。
