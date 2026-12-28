# 全流程阶段门（Full Lifecycle Workflow）

把 `AGENTS.md` 的 8 个阶段串成一条可执行的流水线。每个阶段有明确的**准入、主责、产出、准出**，
准出条件不满足就不进入下一阶段；`node scripts/agent.mjs gates --stage <阶段名>` 负责执行准出门禁。

---

## ① 需求与拆解 → `architect`

- **准入**：明确的用户目标或 backlog 条目
- **动作**：`node scripts/agent.mjs ai intake "<任务描述>"` → 语义图推理出影响域、Rust 与契约文件、红线与门禁 → 拆成前后端/契约/文档子任务
- **产出**：影响面清单、涉及文件、红线与验收标准
- **准出**：`audit` 基线已记录，任务已登记到 `backlog.json`

## ② 方案设计 → `architect`

- **准入**：拆解清单
- **动作**：确定端点契约、响应形状、Rust 落点、权限 scope、迁移策略
- **产出**：接口与数据模型说明；若改契约，预先声明 `baseline.json` 的预期变化
- **准出**：`reviewer` 复核权限与锁边界通过（设计阶段评审，不等到写完）

## ③ 编码实现 → `frontend` / `backend`

- **准入**：方案已确认
- **动作**：前端按 token 与插槽规范实现；后端 Rust 实现，最小契约同步
- **产出**：代码 + 必要单测 + `app/services/api.js` 端点声明更新
- **准出**：`lint` + `unit` + `audit` 通过；Rust 实现与契约用例一致

## ④ 验证 → `qa`

- **准入**：实现完成
- **动作**：`gates --stage verify`；必要时跑 `bench-async.py` 做性能对照（3 轮中位数）
- **产出**：132 项契约结果、11 项扩展回归、构建与编译结果、性能差异表
- **准出**：全部通过，契约形状与基线一致（或有意更新并留痕）

## ⑤ 审查 → `reviewer`

- **准入**：验证通过
- **动作**：先跑 `node scripts/agent-ai.mjs review --strict` 得到风险分与逐行证据，再按 `reviewer.md` 清单逐条核对权限、锁、凭据、假实现、契约漂移
- **产出**：审查结论 + 新增缺口（写入 backlog）
- **准出**：安全红线零命中

## ⑥ 文档同步 → `docs`

- **准入**：审查通过
- **动作**：更新 README 更新日志、API_DOC、backlog 状态；追加当日工作记忆
- **产出**：与代码一致的文档
- **准出**：`audit` 的 `docs-freshness` 项通过

## ⑦ 发布交付 → `release`

- **准入**：文档同步完成
- **动作**：`gates --stage release`；确认产物与 `.env` 卫生
- **产出**：client + SSR + Nitro 产物、Rust release 二进制、发布说明
- **准出**：全绿且可回滚（数据库快照 + 上一版产物）

## ⑧ 运行维护 → `release` + `qa`

- **准入**：已发布
- **动作**：`gates --only smoke` 探测契约、`node scripts/agent-ai.mjs health` 输出趋势与回潮告警；定期备份与性能回潮检查
- **产出**：巡检报告与回潮告警
- **准出**：健康探针与契约冒烟通过

---

## 阶段门与命令映射

| 阶段 | `gates --stage` 实际执行 |
|---|---|
| `plan` / `design` | `audit` |
| `implement` | `lint` + `unit` + `audit` |
| `verify` | `lint` + `unit` + `rust` + `smoke` + `build` |
| `review` | `lint` + `audit` + `ai-review` |
| `docs` | `audit` |
| `release` | `lint` + `unit` + `rust` + `audit` + `ai-review` + `smoke` + `build` |
| `operate` | `smoke` |

`smoke.mjs` 在登录提醒用例中使用一次性 RFC 5737 测试 IP，消除了同一后端进程重复运行时的
去重干扰（AG-011 已闭环）。CI 中 `api-contract` 仍保持独立 job 与独立 DB，便于并行与隔离。

`smoke` 需要后端在 `localhost:3002` 在线；未在线时该门禁标记 SKIP 并给出启动命令，不会伪造通过。
