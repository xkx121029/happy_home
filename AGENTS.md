# AGENTS.md — Happy Home 项目 Agent 协作宪章

> 任何 AI Agent 进入本仓库，先读本文件。它定义「什么在哪、什么不能碰、怎么算做完」。
> 角色定义见 `.workbuddy-ai/agents/`，阶段门见 `.workbuddy-ai/workflows/full-lifecycle.md`，
> 缺口追踪见 `.workbuddy-ai/state/backlog.json`，流程编排 CLI 见 `scripts/agent.mjs`。

## 1. 项目一眼

博客内容管理系统（CMS）。前端 **Nuxt 3 + Vue 3 + TailwindCSS**（`srcDir = app/`），公开页 SSR + SWR、后台 SPA；
后端由 **Rust（axum + rusqlite）** 单栈实现，使用 `backend/happyhome.db`（SQLite）提供 `/api/v1` 契约。
内置 39 个插件，均有真实行为；`backend/scripts/` 保留 Node 编写的契约验收与基准脚本，不作为服务端运行时。

## 2. 架构地图：唯一真源（改代码前先定位，禁止抄第二份）

| 关注点 | 唯一真源 | 不要在这里另写一份 |
|---|---|---|
| 页面渲染策略 | `nuxt.config.ts` 的 `routeRules` | 页面里的 `definePageMeta({ ssr: false })` |
| 设计令牌（颜色/圆角/字体） | `app/assets/css/tokens.css` | 组件里的 `bg-gray-100` / `dark:` 颜色变体 |
| 站点设置表单与白名单 | `app/config/settings.js` | 后端/前端各自硬编码的键清单 |
| 插件元数据（名称/设置项/动作） | `backend/rust/src/data/catalog.json` | 前端市场页的插件描述表 |
| 插件前端插槽映射 | `app/plugin-system/registry.js` | 业务组件里按插件 id 硬分支 |
| 权限 scope 目录 | `backend/rust/src/common/permissions.rs` | 路由里散落的角色字面量 |
| API 契约与响应形状 | `backend/scripts/smoke.mjs` + `baseline.json` | 手写「大概返回这些字段」的假设 |
| RSS / sitemap | 后端 `feed` 模块（`/feed.xml`、`/sitemap.xml`） | Nuxt 自己拼 XML |
| 插件定时任务/动作 | `backend/rust/src/plugins/` + `backend/rust/src/data/catalog.json` | 业务模块直接调用插件代码 |

## 3. 不可越红线

1. **契约同步**：任何后端行为变更必须落在 `backend/rust/src/modules/`（Rust），
   并以 `backend/scripts/smoke.mjs` 与 `baseline.json` 验收；不得引入第二套服务端实现。
2. **契约零漂移**：`node backend/scripts/smoke.mjs` 的 132 项用例与响应形状必须与
   `baseline.json` 一致；新增端点/字段须有意更新基线并记入变更日志，不允许静默漂移。
3. **token 护栏**：`app/` 内不得新增调色板类名或 `dark:` 颜色变体；`v-html` 只允许绑定
   `sanitized* / safe* / clean* / trusted*` 变量。由 `npm run lint` 强制。
4. **SSR 白名单**：公开页在 `routeRules` 中逐条开启，默认 `/**` 为 SPA；后台与登录页永不进 SSR HTML。
5. **插件边界**：业务模块只 emit 钩子 / 渲染 `<PluginSlot>`，不认识任何具体插件；
   `POST /plugins` 只接受内置目录 id，不执行第三方代码。
6. **Rust 数据库锁**：`AppState.db` 是 `Arc<Mutex<Connection>>` 且不可重入。
   任何会调用 `plugin_hooks.emit` 的 handler 必须先释放 db 锁，否则自死锁。
7. **凭据卫生**：管理员口令、JWT 密钥、API Key 明文不得写入源码或版本库；
   口令来自 `backend/.env` 的 `INITIAL_ADMIN_PASSWORD` / `SMOKE_ADMIN_PASS` 或环境变量。
8. **长耗时 I/O 出锁**：bcrypt 与 SMTP 必须留在全局 db 锁之外，放 `spawn_blocking` / 异步等待。

## 4. 全流程 8 阶段与 Agent 路由

| 阶段 | 主责 Agent | 输入 | 交付物 | 门禁 | 智能能力 |
|---|---|---|---|---|---|
| ① 需求与拆解 | `architect` | 用户目标、backlog | 任务拆解、影响面、红线清单 | `agent.mjs route` / `audit` | `intake` 需求智能解析 |
| ② 方案设计 | `architect` | 需求 | 端点契约、数据模型、前后端边界 | 契约评审 | 语义图影响面推理 |
| ③ 编码实现 | `frontend` / `backend` | 方案 | 代码 + 最小契约同步 | `lint` + `unit` + `audit` | `test-advisor` 测试缺口 |
| ④ 验证 | `qa` | 实现 | 132 项契约、回归、性能基准 | `gates --stage verify` | `diagnose` 失败智能归因 |
| ⑤ 审查 | `reviewer` | 变更 | 安全/权限/锁/凭据审查清单 | `gates --stage review` | `review` 变更智能审查 |
| ⑥ 文档同步 | `docs` | 实现与验证结果 | README 更新日志、API_DOC、BUGS 归档 | `audit`（文档漂移检查） | `changelog` 日志归纳 |
| ⑦ 发布交付 | `release` | 全绿门禁 | 构建产物、发布说明 | `gates --stage release` | `ai-review` 阻断式审查 |
| ⑧ 运行维护 | `release` + `qa` | 线上信号 | 健康巡检、备份与回归复验 | `gates --stage operate` | `health` 趋势与回潮洞察 |

### 全流程智能化（`scripts/agent-ai.mjs`）

`agent.mjs` 是确定性执行层（路由、体检、门禁），`agent-ai.mjs` 是智能分析层，
两者通过 `node scripts/agent.mjs ai <子命令>` 统一入口贯通。智能中枢先构建**项目语义图**
（Rust 业务域与路由、页面、插件目录、设置键、契约用例、测试、backlog 与历史洞察快照），
再在此证据基座上提供六项能力：

- `intake "<任务>"`：解析意图、影响域、涉及的 Rust 与契约文件、红线与必跑门禁
- `review [ref]`：逐行审查 diff（凭据、设计令牌、v-html、路由权限、Rust 锁、契约基线、文档同步），`--strict` 时 BLOCK 直接拦截
- `diagnose [--log file | --stage gate]`：按日志与已知问题知识库排序根因假设与可执行命令
- `test-advisor`：交叉比对端点与冒烟用例，给出复核建议
- `changelog [ref]`：按模块归纳变更日志草稿
- `health`：融合体检、backlog 与历史快照，输出趋势与回潮告警
- `pipeline "<任务>"`：端到端串联上述能力，产出 `.workbuddy-ai/state/insights/pipeline-latest.md`

**推理模式诚实标注**：配置 `LLM_API_KEY`（或 `OPENAI_API_KEY`）与可选 `LLM_BASE_URL` / `LLM_MODEL`
后调用 OpenAI 兼容端点做二次推理；未配置或调用失败时切换「项目语义图确定性引擎」，
输出 `meta.mode = local-heuristic`，绝不冒充模型推理。所有结论均带文件/行号证据，
智能输出按时间戳归档在 `.workbuddy-ai/state/insights/`。

## 5. 标准命令

```bash
npm run lint                                  # ESLint + 设计令牌护栏
npm test                                      # 前端 13 项单测
npm run build                                 # Nuxt 生产构建（client + SSR + Nitro）
cd backend/rust && cargo check --offline      # Rust 静态检查（零警告要求）
cd backend && node scripts/smoke.mjs          # 132 项 API 契约（需先起后端）
cd backend && node scripts/regression-extra.mjs  # 慢 SMTP / 找回密码 / lite=1 回归

node scripts/agent.mjs audit                  # 全流程静态体检
node scripts/agent.mjs gates --stage verify   # 按阶段门禁
node scripts/agent.mjs route "新增一个 API 端点"
node scripts/agent-ai.mjs status              # 智能中枢推理模式与语义图统计
node scripts/agent-ai.mjs pipeline "任务描述"  # 端到端智能流水线
```

**沙箱注意**：WorkBuddy 沙箱对单次大批量删除有护栏，常规 `npm run build` 清理 `.nuxt/dist`
时会中断；用全新隔离目录绕过，与代码无关：

```bash
NUXT_BUILD_DIR=.nuxt-agent NITRO_OUTPUT_DIR=.output-agent npm run build
```

`agent.mjs gates` 在检测到 WorkBuddy 环境时会自动采用隔离目录。

## 6. 交付定义（DoD）

一个任务只有同时满足以下条件才算完成：

- [ ] Rust 后端与前端行为一致，契约形状无意外漂移
- [ ] `npm run lint`、`npm test`、`npm run build`、`cargo check --offline` 通过
- [ ] 后端在线时 `smoke.mjs` 与 `regression-extra.mjs` 通过
- [ ] 涉及用户可见行为时，README 更新日志与相关文档已同步
- [ ] `agent-ai.mjs review --strict` 无 BLOCK 级风险（凭据 / v-html / 路由权限 / 设计令牌）
- [ ] `.workbuddy-ai/state/backlog.json` 中对应条目状态已更新
- [ ] 无明文凭据、无新增硬编码颜色、无新增功能桩

## 7. 历史档案说明

`BUGS.md` 是 React 时期的缺陷台账，里面的 `src/*.jsx` 路径属于历史记录，
不能当作当前仓库结构；当前代码事实以本文件与 `app/`、`backend/` 为准。
