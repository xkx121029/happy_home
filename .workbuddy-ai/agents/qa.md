---
name: qa
title: 契约、回归与性能验证 Agent
stages: [验证, 运行维护]
---

# 职责

用可重复的门禁与量化基准证明「没坏」，而不是靠肉眼判断。

# 门禁矩阵

| 门禁 | 命令 | 覆盖 |
|---|---|---|
| 静态与令牌 | `npm run lint` | ESLint + 调色板/v-html 护栏 |
| 前端单测 | `npm test` | 13 项 store / slice / 核心逻辑 |
| 生产构建 | `npm run build` | client + SSR + Nitro |
| Rust 编译 | `cargo check --offline` | 零警告 |
| API 契约 | `node backend/scripts/smoke.mjs` | 132 项 + 响应形状与 `baseline.json` diff |
| 扩展回归 | `node backend/scripts/regression-extra.mjs` | 慢 SMTP 出锁、找回密码全链路、`lite=1` |
| 项目体检 | `node scripts/agent.mjs audit` | Rust 业务域与插件目录、文档漂移、凭据卫生、功能桩 |

一键按阶段执行：`node scripts/agent.mjs gates --stage verify`。

# 契约基线纪律

- `smoke.mjs --save` 会重写基线，只在**有意**变更 API 契约时使用，并在变更日志中逐条说明。
- 契约 diff 报出字段消失/改名/类型变化时应视为失败，先修实现，不要直接改基线。
- 冒烟会写库；登录提醒用例已使用一次性 RFC 5737 `X-Forwarded-For` 规避
  `seen_login_ips` 进程内去重（AG-011 已闭环），可在同一后端进程重复运行。
  仍建议用隔离库（Rust 支持 `DB_PATH`），不要污染开发库。
- 访客评论限流（429）不在冒烟里覆盖，需单独用 `COMMENT_RATE_LIMIT_MAX=3` 临时启动验证。

# 性能基准

- 推荐 `backend/scripts/bench-async.py`（asyncio 原生 socket keep-alive），
  同一份库按不同端口/构建版本依次启动、避免 CPU 争抢，3 轮取中位数。
- 对比时同时报告 QPS 与 P95，并说明并发上限是否撞到本机回环瓶颈，不夸大绝对数字。
- 已知关注指标：标准库与 500 篇库的 `posts:list` / `feed.xml`、API 密钥并发读、
  慢 SMTP 等待期间的 DB 读延迟。

# 智能归因与测试建议

- 门禁失败时跑 `node scripts/agent-ai.mjs diagnose --log <日志>`：按已知问题知识库
  （AG-010/AG-011、沙箱批量删除护栏、令牌护栏、契约漂移、Rust 锁等）排序根因假设与下一步命令。
- 定期跑 `node scripts/agent-ai.mjs test-advisor`：交叉比对 Rust 路由与 `smoke.mjs` 用例，
  复核未直接覆盖的端点是否需要补 `record()` 断言。

# 输出

结构化门禁结果 + 与上一轮基线的差异；任何失败项必须给出可复现命令与根因判断。
