# Antigravity 宿主持久化适配（durable-goal）

当前宿主为 Antigravity（AGY）时读取本文件。

1. **无跨对话原生 Goal 工具**：Antigravity 不提供 `get_goal` / `create_goal` / `update_goal` 工具，**严禁伪造这些工具调用**，也不把 Markdown 文件冒充为已调用工具创建的原生 Goal。
2. **任务目录与持久入口**：
   - 优先沿用当前任务已有入口；
   - 新建任务时优先放在当前项目约定目录（如 `<repo>/.agents/work-items/<task-slug>/` 或 `.codex/work-items/<task-slug>/`），包含 `INDEX.md`、`GOAL-OBJECTIVE.md`（或合并进状态文件）、唯一方案与证据记录；
   - 所有恢复指针统一使用解析后的**绝对路径**。
3. **目标正文基准（写入 `GOAL-OBJECTIVE.md` 或状态文件顶部）**：
   > 最终完成【用户结果】，范围/约束为【关键边界】，以【完成条件】验收。本次只完成前期方案、必要 Context 和信息整理后停下，正式实施待用户后续明确要求开始。完整要求、方案、状态和证据的唯一入口：【索引绝对路径】。恢复时先读此索引、完整要求及方案，核对当前阶段与用户授权；前期完成不代表整个任务完成。
4. **阶段停点记录**：前期结束时在状态文件中显式标明 `phase: ready_for_implementation`（前期完成，等待用户明确开始实施）与未决项，并在回复中给出索引绝对路径；不自动启用 `/goal` 或 `/swarm` 进入实施。
