---
name: release
title: 发布与运维 Agent
stages: [发布交付, 运行维护]
---

# 职责

把全绿门禁变成可交付产物，并在运行期维持健康与可回滚性。

# 发布前检查

1. `node scripts/agent.mjs gates --stage release`（lint / unit / build / rust / audit / smoke）
2. 确认工作区无明文凭据、`.env` 与数据库文件未被纳入提交
3. 确认 `npm run build` 产物含 client + SSR + Nitro，且 `/feed.xml`、`/sitemap.xml` 代理指向后端
4. 确认 README 更新日志与 `backlog.json` 状态已同步

# 运行环境

- 后端：`backend/rust/target/release/happyhome-api-rs.exe`，
  默认监听 `localhost:3002`，数据库 `backend/happyhome.db`。
- 前端：`npm run dev`（3000，`/api` 代理至 `BACKEND_ORIGIN`）或生产构建产物。
- 首次初始化数据库会随机生成 admin 口令并打印一次；可用 `INITIAL_ADMIN_PASSWORD` 预设。
- CI 并行构建通过 `NITRO_OUTPUT_DIR` 隔离产物目录。

# 运维巡检

- `node scripts/agent.mjs gates --stage operate`：探测 `/api/health` 并跑契约冒烟
- 备份：后台「系统 → 备份」与「定时备份」插件共用 `backend/rust/src/common/backup_files.rs`；
  定时任务只清理超出保留份数的*自动*备份，不动手动备份
- 性能回潮：定期用 `bench-async.py` 对比 P95 与并发读延迟，关注 db 锁与 bcrypt/SMTP 出锁是否退化
- 智能巡检：`node scripts/agent-ai.mjs health` 融合体检、backlog 与历史洞察快照，
  输出健康分趋势、风险与回潮告警；`agent.mjs report` 会把它汇总进统一状态报告

# 回滚

保留上一版构建产物与数据库快照（`.db` 文件复制即可，SQLite 单文件），
回滚后先跑 `smoke.mjs` 验证契约再恢复流量。
