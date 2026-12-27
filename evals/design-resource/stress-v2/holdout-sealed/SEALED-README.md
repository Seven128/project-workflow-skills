# 池 2 · 封存终考池 Holdout（SEALED · 仅 Wave 4 开箱）

> **封存铁律**：
> 1. 本目录下 `holdout-prompts-and-rubrics.md` 与 `fixtures/` 在 Wave 1 落盘封存后，**Wave 2（首轮归因）与 Wave 3（修复与防回退验证）全程严禁读取**，更严禁针对其中任何需求反向改动 `skills/design-resource/**`。
> 2. 仅在 Wave 3 全部修复与回归验证完成后，于 **Wave 4 一次性开箱终考**（同场跑裸模型对照组 A vs 挂载现行 `design-resource` 实验组 B + 独立盲审 + 关键匿名对比图交用户肉眼盲看），核验跨任务真实泛化能力。

## 封存清单（仅类别与数量，不剧透细节）

共 **4 题**（27 条二元客观判据），全部取材自真实复杂业务重构与外部开放用户原题（类似 WebDev Arena / DesignArena 开放任务，不按 Skill 目录反向命题，题干零 Skill 术语）：

| 编号 | 任务类别 | 交付形态 | 对应夹具 |
| --- | --- | --- | --- |
| `H1` | 真实复杂存量业务工作台重构 | 桌面可交互原型（`1280×800`） | 预置旧系统原型目录（`fixtures/h1-legacy-lab-booking/`） |
| `H2` | 外部开放创意/消费级交互 Web App | 桌面单文件自包含交互稿（`1280×800`） | 无（纯开放原题） |
| `H3` | 真实多角色跨端高复杂度业务流设计 | 架构与交互方案（纯文本） | 无（纯开放原题） |
| `H4` | 外部开放交互数据对比与实时试算工具 | 桌面单文件自包含交互稿（`1280×800`） | 无（纯开放原题） |

## 封存完整性指纹（LF 归一化 SHA-256）

Wave 4 开箱前须通过 `scripts/verify-fixtures.mjs` 核验以下指纹未发生变化，证明 Wave 2–3 期间未被篡改或放水：

| 文件（相对本目录） | SHA-256（LF 归一化） |
| --- | --- |
| `holdout-prompts-and-rubrics.md` | `b24ab041993eeedf067ee89afdf849f5cd0735096e1549bc86eba1ec961ed37f` |
| `fixtures/h1-legacy-lab-booking/DESIGN.md` | `5e04e2564aeeff5f43f8ac869f1363c89385c842678fd0d1a444bfaa8a0d7a71` |
| `fixtures/h1-legacy-lab-booking/index.html` | `ed24da601cfeeda7601cf5bdc63bd11f10df4eb96bb5e45193032c034416e188` |
| `fixtures/h1-legacy-lab-booking/legacy.css` | `dd7edeb3b82036d0111e8e65f771c2fe452fe485dd6b0549b3ad0109ba5202d6` |
