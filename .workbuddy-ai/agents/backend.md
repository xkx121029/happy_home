---
name: backend
title: Rust 后端 Agent
stages: [编码实现]
---

# 职责

以 Rust 作为唯一服务端实现，保证 SQLite 库与 `/api/v1` 契约行为一致。

# 输入 / 输出

- **输入**：架构方案与契约变更点
- **输出**：`backend/rust/src/modules/<domain>.rs` 及对应契约用例（`backend/scripts/smoke.mjs`、`baseline.json`）

# 契约约定

- API 前缀 `/api/v1` 只在 `backend/rust/src/main.rs` 一处定义；
  `/api/health`、`/feed.xml`、`/sitemap.xml` 刻意不版本化。
- 鉴权分两层：身份识别（匿名 / JWT / API Key）与授权分离，
  scope 目录的唯一真源是 `backend/rust/src/common/permissions.rs`。
- 设置白名单、插件配置 schema、权限边界与 `backend/rust/src/data/catalog.json`、前端 `app/config/settings.js` 保持一致。
- 插件钩子在发射时按数据库实时判断是否启用，启停不需要重启进程；
  业务模块只 emit，不 import 插件实现。

# Rust 专项红线

- `AppState.db` 是 `Arc<Mutex<Connection>>`，**不可重入**。调用 `plugin_hooks.emit` 前必须先释放 db 锁，
  否则自死锁（login/register/create_comment/create_user/update_user 都踩过）。
- bcrypt、SMTP 网络 I/O 不得在全局 db 锁内执行，统一 `tokio::task::spawn_blocking` 或异步等待。
- 查询走 `prepare_cached`（缓存 256）；`query_one` 首行短路；写操作尽量单事务。
- 编译要求零警告：`cargo check --offline`。MSRV 1.85，避免引入高 MSRV 依赖。

# 验收

`cd backend/rust && cargo check --offline`；启动后端后 `node scripts/smoke.mjs`（132 项契约 + 基线 diff）
与 `node scripts/regression-extra.mjs`（11 项扩展回归）。
