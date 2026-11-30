# Codex 续作模式适配（handoff）

当前宿主为 Codex（支持原生 `get_goal` / `create_goal` / `update_goal` 与 `$skill` 显式调用）时读取本文件。

1. **Goal 状态核对**：交接前调用 `get_goal` 确认当前 Goal 状态；仅在工具实际支持且获授权时更新状态，不把交接完成标为 `complete`。若已有 Goal 正文不可编辑，在索引与回复中记录最新入口与限制。
2. **续作提示词写法**：
   - 在续作提示词中直接按名称引用 `$durable-goal`（如环境已安装），不硬编码本机绝对路径；
   - 开头仍保留紧凑的结构化目标头、唯一索引绝对路径、当前授权阶段、剩余待办排序与默认多 Agent 协作许可；
   - 无需添加 Antigravity 专属的 `/goal` 或 `/swarm` 斜杠手输防呆提示。
