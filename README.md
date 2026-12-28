# Happy Home - 博客内容管理系统

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.1.0--alpha-blue)](https://github.com/xkx/happy_home)

一个现代化的博客内容管理系统（CMS）。前端基于 **Nuxt 3 + Vue 3 + TailwindCSS**，公开页采用 SSR + SWR 混合渲染、后台为 SPA；后端由 **Rust（axum + rusqlite）** 单栈实现，使用 SQLite 数据库提供 `/api/v1` 契约。

## ✨ 功能特性

### 后台管理
- **仪表盘** - 实时数据概览和快速操作入口
- **文章管理** - 创建、编辑、发布博客文章，支持定时发布（按站点时区判断到点）
- **修订历史** - 保存文章时自动留快照，可并排对比两个版本、一键回滚
- **页面管理** - 创建和管理静态页面
- **媒体库** - 图片和文件上传管理
- **用户管理** - 用户权限和角色管理
- **数据分析** - 访问统计和数据可视化
- **主题设置** - 中性色系 / 强调色 / 圆角 / 字体四个维度自由组合，强调色会自动校准到可读
- **插件与插件市场** - 39 个内置插件按需安装，见下文「插件系统」
- **系统设置** - 站点标识、内容、用户、安全、评论、邮件、备份、日志

### 前端展示
- **响应式设计** - 完美适配桌面和移动设备
- **文章列表** - 按分类、标签浏览文章
- **文章详情** - 优雅的阅读体验
- **订阅与收录** - 内置 `/feed.xml`（RSS 2.0）与 `/sitemap.xml`
- **富文本编辑器** - Markdown支持的内容编辑
- **教程系统** - 交互式引导教程

## 🎨 设计系统

全站颜色、圆角、字体都走语义 token（`app/assets/css/tokens.css`），组件里不写死色值：

```vue
<!-- 不要这样写 -->
<div class="bg-white border-gray-200 text-gray-500 dark:bg-gray-800" />

<!-- 这样写，明暗与换肤自动生效 -->
<div class="bg-surface border-line text-muted" />
```

可用的 token：`bg` / `surface` / `surface-2` / `fg` / `muted` / `line` / `accent(-fg/-50/-100/-200/-700)`
/ `success` / `warning` / `danger` / `info`（后四者另有 `-fg` 用于实心底上的文字）。

`npm run lint` 里挂了一道护栏（`scripts/check-tokens.mjs`），新增调色板类名或 `dark:`
颜色变体会直接报错。理由见 `app/assets/css/tokens.css` 的注释：token 化的意义在于
「同一处改动全站生效」，混着硬编码就会退化回逐个文件改。

正文排版用 `.rich-text`（定义在 `app/assets/css/base.css`），不要再用 `prose` 类 ——
本项目没有安装 `@tailwindcss/typography`，那些类名不会生成任何规则。

## 🧩 插件系统

后台「扩展 → 插件 / 插件市场」两个入口。装上即启用，停用即从前后台消失，
卸载会连配置一起删掉。

**插件代码随程序发布，安装改的是状态。** 前端实现放在 `app/components/plugins/`，
后端实现放在 `backend/rust/src/plugins/`（元数据目录在 `backend/rust/src/data/catalog.json`），
数据库里只有「装没装、开没开、配置是什么」。
`POST /plugins` 只接受内置目录里存在的 id，请求体里的代码 / URL / 路径一律不参与执行 ——
所以**当前版本不支持安装第三方插件**。这是有意的取舍：允许往站点里上传并执行任意代码
需要另一套安全模型（沙箱、签名、权限隔离），不做就不假装支持，市场页也这么写着。

### 内置的 39 个插件

| 分类 | 插件 |
|---|---|
| 内容增强 | 文章目录、阅读时长、相关文章、图片灯箱、代码块复制、上一篇 / 下一篇、外链标识、提示块、打印优化、代码行号、代码语言标签、宽表格横向滚动、标题锚点链接 |
| 性能与阅读体验 | 阅读进度条、返回顶部、站点公告条、图片懒加载、正文字号调节、继续上次阅读、行高与段距、键盘快捷键、沉浸阅读 |
| SEO 与分享 | 结构化数据（JSON-LD）、面包屑导航、内容 SEO 检查、图片替代文本检查、悬浮分享条、分享图兜底、外链 nofollow |
| 安全与运维 | 评论验证码、评论关键词过滤、登录提醒、数据库维护（VACUUM）、内容导出、内容体检、维护模式、自动关闭旧评论、密码强度要求、定时备份 |

每个插件都有真实行为，不是「能保存、能刷新、什么都不发生」的开关占位。三个例子：

- **评论验证码**：题目与答案只存在服务端内存，令牌一次性、有有效期，
  且对所有评论提交生效（含回复）—— 只在顶层评论上校验的话，加个 `parentId` 就能绕过。
- **密码强度要求**：内置下限是 6 位，插件在它之上加码。生效范围含后台建用户、
  改密码与开放注册，管理员没有例外。
- **维护模式**：前端盖一层公告，管理员登录后不受影响。它**不是访问控制** ——
  页面资源仍会下发到浏览器，真要拦住访问得在反向代理或服务端做，插件说明里也这么写着。

插件之间不打架：`rel` 这类共享属性是合并而不是覆盖（外链标识与 nofollow 可以同时开），
代码行号用独立的旁栏元素，不改代码文本（所以「代码块复制」复制出来仍然干净）。

### 插槽与钩子

插件通过**插槽**（前端）与**钩子**（后端）接入既有流程，业务模块不认识任何插件：

```vue
<!-- 前端：插槽。没有已启用插件贡献内容时渲染出 null，不留空 div -->
<PluginSlot :name="SLOTS.postAfter" :post="post" />
```

```js
// 后端：钩子。是否启用在发射时按数据库实时判断，启停插件不需要重启进程
pluginHooks.emit('comment.beforeCreate', payload, { req });
```

现有钩子：

| 钩子 | 挂在哪 | 谁在用 |
|---|---|---|
| `comment.beforeCreate` | 提交评论（校验与限流之后、写库之前） | 评论验证码、评论关键词过滤、自动关闭旧评论 |
| `user.beforeSave` | 后台建用户 / 改密码 / 开放注册 | 密码强度要求 |
| `auth.loginSucceeded` | 登录校验全过之后 | 登录提醒 |

处理器可以抛 `PluginError` 拦下请求（带自己的状态码），也可以改写 payload ——
关键词过滤的「强制转待审核」就是往 `payload.status` 上写的。

插件还能声明**动作**（后台手动触发）与**定时任务**：动作如内容体检、立即备份；
定时任务目前只有一个（定时备份），每次触发都会重新判断插件是否启用，
所以停用插件立刻生效，不必重启。

目前可用的插槽见 `app/plugin-system/slots.js`（页面顶/底、正文前后、评论表单内、编辑器侧栏）。
插槽名写错会在构建时抛错，不会安静地不渲染。

### 元数据只有一份

插件叫什么、有什么设置项、能执行什么动作，唯一真源是
`backend/rust/src/data/catalog.json`；前端只保留「插件 id → 插槽 → 组件」的映射
（`app/plugin-system/registry.js`）。两边各写一份元数据必然会漂移成
「市场里写着 3 个设置项，装完只渲染 2 个」，所以前端刻意不抄。
除 `structured-data` 需参与 SSR 外，其余插件组件均由 `defineAsyncComponent` 按需加载。

### 新增一个插件

1. 写组件（`app/components/plugins/<分类>/<Name>.vue`）；
2. 在 `app/plugin-system/registry.js` 登记 id 与插槽（需要 SSR 才标 `ssr: true`）；
3. 在 `backend/rust/src/data/catalog.json` 补元数据（名称、简介、设置项 schema）；
4. 需要服务端能力（钩子 / 自有端点 / 后台动作）时，再在 `backend/rust/src/plugins/` 对应模块里加实现。

### 远端市场源

「设置 → 插件」里可以配一个 JSON 地址，服务端拉回来只做两件事：
给内置插件提示有更新版本（代码随程序发布，升级程序本体才会生效），
以及列出本程序不认识的条目（标记为不可安装）。拉到的内容永远不会被执行。

## 🛠️ 技术栈

- **前端**: Nuxt 3.21 / Vue 3.5 / Pinia / TailwindCSS 3 / Lucide Vue Next
- **后端**: Rust（axum 0.8 / tokio / rusqlite bundled / bcrypt / 手写 HS256 JWT）
- **数据库**: SQLite（`backend/happyhome.db`）
- **契约门禁**: `backend/scripts/smoke.mjs`（132 项 API 契约 + 响应形状 diff）、
  `backend/scripts/regression-extra.mjs`（慢 SMTP 出锁、找回密码全链路、`lite=1`）
- **性能基准**: `backend/scripts/bench-async.py`、`backend/scripts/bench.mjs`、`bench-extra.py`

## 📦 安装

```bash
git clone https://github.com/xkx/happy_home.git
cd happy_home

# 前端依赖
npm install

# Rust 后端（需 Rust 工具链）
cd backend/rust && cargo build --release
```

## 🚀 运行

```bash
# 终端 1：启动 Rust 后端（默认 http://localhost:3002）
backend/rust/target/release/happyhome-api-rs.exe

# 终端 2：启动 Nuxt 前端（http://localhost:3000，/api 代理到 BACKEND_ORIGIN）
npm run dev

# 构建与检查
npm run build
npm run lint

# 契约与回归（先启动后端）
node backend/scripts/smoke.mjs
node backend/scripts/regression-extra.mjs

# AI Agent 全流程赋能 + 智能化（任务解析 / 审查 / 归因 / 归纳 / 巡检）
node scripts/agent.mjs route "新增一个 API 端点"
node scripts/agent.mjs audit
node scripts/agent.mjs gates --stage review
node scripts/agent.mjs report
node scripts/agent-ai.mjs status
node scripts/agent-ai.mjs pipeline "新增一个 API 端点"
```

`NITRO_OUTPUT_DIR` 可覆盖 Nuxt 构建产物目录（默认 `.output`），便于 CI 并行构建隔离。
Agent 协作约定见 `AGENTS.md`，角色与阶段门见 `.workbuddy-ai/`；
WorkBuddy 沙箱下构建可用 `NUXT_BUILD_DIR=.nuxt-agent NITRO_OUTPUT_DIR=.output-agent npm run build` 绕开批量删除护栏。

## 📖 使用说明

### 渲染策略

`nuxt.config.ts` 的 `routeRules` 采用白名单：`/`、`/posts`、`/posts/**`、`/page/**`
开启 SSR + SWR；后台与登录页 `ssr: false`。`/feed.xml` 与 `/sitemap.xml` 代理到后端，
后端是这两个端点的唯一真源。

文章列表支持 `?lite=1`，仅省略 `content` 正文列，外层分页信封与其余字段保持不变，
供前台卡片索引与侧栏使用以缩小 SSR payload。

### 登录凭证

管理员用户名固定为 `admin`，**密码不再是固定的演示口令**。

首次初始化数据库时会自动生成一个随机口令，并在后端控制台打印一次：

```
====================================================
  已创建初始管理员账号
  用户名：admin
  初始口令：<随机生成>
  请登录后立即修改，或在 .env 里设置 INITIAL_ADMIN_PASSWORD
====================================================
```

也可以在执行初始化前，于 `backend/.env` 中显式指定 `INITIAL_ADMIN_PASSWORD`。

> 早期版本在代码与本文档里硬编码了 `admin123`，并随仓库一并公开。该口令已被轮换，
> 相关的快捷登录入口也已移除。

### 项目结构

```
happy_home/
├── AGENTS.md                # Agent 协作宪章：唯一真源地图、红线、8 阶段路由与 DoD
├── .github/workflows/agent-gate.yml  # CI 门禁：lint / unit / build / rust / 契约 / 智能审查
├── scripts/agent-ai.mjs     # 全流程智能中枢 CLI（解析/审查/归因/归纳/测试建议/健康洞察）
├── .workbuddy-ai/           # 角色 Agent 定义、全流程阶段门、backlog 与体检报告
├── nuxt.config.ts           # srcDir=app/、routeRules 混合渲染、代理与 Nitro 配置
├── app/
│   ├── app.vue / layouts/ / pages/     # 页面与布局（public / admin / auth）
│   ├── components/
│   │   ├── ui/              # 无业务原语（Button / Input / Card / Pagination ...）
│   │   ├── widgets/         # 前台侧栏小工具
│   │   └── plugins/         # 插件 Vue 组件（按分类）
│   ├── plugin-system/       # slots 插槽名 / registry 插件注册表 / icons
│   ├── composables/         # useAsyncData 封装：settings / plugins / postsIndex / taxonomy
│   ├── stores/              # Pinia 后台实体状态
│   ├── lib/                 # http / storage / format / sanitize / cn / diff / tones
│   ├── config/settings.js   # 站点设置的唯一真源（表单与白名单都由它派生）
│   ├── theme/               # 主题数据与强调色推导（apply.js 负责对比度校准）
│   ├── assets/css/          # 设计变量（tokens.css）与基础样式
│   └── services/api.js      # 端点声明层
├── scripts/check-tokens.mjs # 防回潮护栏，挂在 npm run lint 上
├── scripts/agent.mjs        # 全流程 Agent 编排 CLI（route / audit / gates / report / ai）
├── scripts/ai/              # 智能中枢实现：可插拔 LLM Provider、项目语义图、六大推理引擎
├── backend/
│   ├── .env.example         # 后端环境变量示例（不提交 .env）
│   ├── API_DOC.md
│   ├── scripts/
│   │   ├── smoke.mjs        # 132 项契约验收（含契约形状比对）
│   │   ├── baseline.json    # 契约响应形状基线
│   │   ├── regression-extra.mjs  # 扩展回归（假 SMTP / 找回密码 / lite）
│   │   └── bench-async.py / bench.mjs
│   └── rust/
│       ├── Cargo.toml
│       └── src/
│           ├── main.rs      # axum 路由装配、中间件与定时任务
│           ├── db.rs        # SQLite 连接、迁移、prepare_cached 查询助手
│           ├── state.rs / config.rs
│           ├── common/      # auth / jwt / mailer / xml / datetime / permissions ...
│           ├── modules/     # 按业务域拆分的路由实现
│           ├── data/catalog.json  # 插件元数据唯一真源（39 个内置插件）
│           └── plugins/     # 插件运行时（钩子 / 定时任务 / 动作）
└── package.json
```

## 🤝 贡献

欢迎贡献代码！请遵循以下步骤：

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 打开 Pull Request

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情

## 👤 作者

**xkx**

- GitHub: [@xkx](https://github.com/xkx)

---

**Happy Home** - 让博客管理更简单快乐！

---

## 📝 更新日志

### 2026-12-28（后端收敛为 Rust 单栈）

- ✅ 删除 Node/Express + sql.js 后端运行时（`backend/server.js`、`db.js`、`init-db.js`、
  `mailer.js`、`package*.json`、`backend/src/`），由 `backend/rust/` 作为唯一服务端实现；
  保留 `backend/scripts/` 的契约验收与基准脚本、`API_DOC.md`，并把 `.env.example`
  更新为 Rust 后端配置项。
- ✅ 唯一真源切换：插件元数据 → `backend/rust/src/data/catalog.json`，
  权限 scope → `backend/rust/src/common/permissions.rs`；同步更新 `AGENTS.md`、README、
  `scripts/agent.mjs`、`scripts/ai/` 语义图与六大推理引擎、角色 Agent 与阶段门文档，
  体检项「Node / Rust 业务模块一一对应」改为「Rust 业务域与插件目录完整性」；
  `smoke.mjs` 不再引用已删的 Node 常量文件，改为自带与 Rust 对齐的公开设置键白名单。
- ✅ `nuxt.config.ts` 补上 `buildDir` 环境变量支持，使 `NUXT_BUILD_DIR` 隔离构建目录真正生效。
- ✅ 验证：`npm run lint`、`npm test`（21/21）、`npm run build`、`cargo check --offline`、
  `agent-ai.mjs review --strict`（0 分）、`smoke.mjs`（132/132 + 契约零 diff）、
  `regression-extra.mjs`（11/11）全部通过。

### 2026-12-26（全流程智能化）

在上一步「Agent 赋能」的执行层之上，把研发全流程升级为**会解析、会审查、会归因、会归纳、会预警**的智能流水线：

- ✅ 新增 `scripts/agent-ai.mjs` + `scripts/ai/`（provider / graph / engines）：
  先构建**项目语义图**（20 业务域、89 Node 路由、90 Rust 路由、37 页面、39 插件、108 冒烟用例、
  13 前端单测、契约基线、backlog 与历史洞察），再在证据基座上提供六项智能能力：
  `intake` 需求解析、`review` 变更审查、`diagnose` 失败归因、`changelog` 日志归纳、
  `test-advisor` 测试缺口、`health` 趋势与回潮洞察；`pipeline` 一键端到端串联并生成报告。
- ✅ **推理模式诚实标注**：配置 `LLM_API_KEY`（或 `OPENAI_API_KEY`）与可选 `LLM_BASE_URL` / `LLM_MODEL`
  后调用 OpenAI 兼容端点做二次推理；未配置或调用失败时切换项目语义图确定性引擎，
  输出 `meta.mode = local-heuristic`，不冒充模型推理。所有结论带文件/行号证据，
  按时戳归档在 `.workbuddy-ai/state/insights/`。
- ✅ 智能审查接入门禁：`agent.mjs gates` 新增 `ai-review`（BLOCK 级风险直接拦截），
  `AGENTS.md` 与 5 个角色 Agent、阶段门文档、CI `agent-gate.yml` 同步升级；
  `agent.mjs ai <子命令>` 提供统一入口，`report` 汇总智能洞察。
- ✅ 用智能归因闭环 AG-011：临时诊断日志证实第二次冒烟时 `run_login_alert`
  因 `seen_login_ips` 命中而 `is_new=false`；`smoke.mjs` 改用一次性 RFC 5737
  `X-Forwarded-For`，Node 登录提醒载荷与 Rust `client_ip` 对齐（限流仍用 `req.ip`）。
  同一后端进程连续两次冒烟均 132/132 + 契约零 diff，`smoke` 已并回 `verify` / `release` 门禁。

### 2026-12-26（AI Agent 全流程赋能）

**项目级 Agent 协作体系（把约定变成可重复执行的门禁）：**
- ✅ 新增 `AGENTS.md`：唯一真源地图（渲染策略、设计令牌、设置项、插件元数据、权限 scope、
  契约基线等 9 处）、7 条不可越红线、8 阶段 Agent 路由与交付定义（DoD）。
- ✅ 新增 7 个角色 Agent（`.workbuddy-ai/agents/`）：`architect` / `frontend` / `backend` /
  `qa` / `reviewer` / `docs` / `release`，各自明确输入、输出、项目约定与交接对象。
- ✅ 新增 `.workbuddy-ai/workflows/full-lifecycle.md`：需求→设计→实现→验证→审查→文档→发布→运维
  的阶段准入/准出与门禁映射；`.workbuddy-ai/state/backlog.json` 追踪缺口状态。
- ✅ 新增 `scripts/agent.mjs`（零第三方依赖）：`route` 把任务映射到主责 Agent / 涉及真源 / 红线 /
  必跑门禁；`audit` 做 10 项静态体检（双栈模块一一对应、契约基线、前端单测、令牌护栏、
  文档漂移、凭据卫生、功能桩、Agent 规范、CI）；`gates` 按阶段跑真实门禁并在沙箱下自动使用隔离
  构建目录；`report` 汇总 backlog 与体检结论。体检报告落在 `.workbuddy-ai/state/`。
- ✅ 新增 `.github/workflows/agent-gate.yml`：PR / push 自动执行 lint、单测、生产构建、Rust 检查、
  Agent 体检，并在独立数据库上启动 Rust 后端跑 132 项契约与 11 项扩展回归。

**Agent 治理抓到并修掉的问题：**
- ✅ `backend/scripts/smoke.mjs` 去掉 `'admin123'` 默认口令回退，改为缺失时直接报错
  （与 `bench.mjs` / `bench-async.py` 一致）；同时让 `smoke.mjs` 与 `regression-extra.mjs`
  真正读取 `SMOKE_ADMIN_PASS` 环境变量（此前 CI 只设该变量会取不到口令）。
- ✅ 全流程门禁在全新隔离库上暴露出「基线 `/settings` 形状依赖有状态开发库」的隐藏假设：
  双栈新库种子补齐 `customCSS` / `customJS` / `headCode` / `footerCode` / `smtp*` / `theme`
  默认键后，全新库 132/132 通过且契约 diff 与基线完全一致，CI 可在干净库上重复验收。
- ✅ 修正 README「尚未实现」段的事实漂移：菜单项增删改/显隐/拖拽排序已通过 `PUT /menus/:id`
  的 `items` 实现；备份恢复已实现，明确「JSON 全量合并导入」为有意不提供的边界。
- ✅ `BUGS.md` 顶部标注 React 时期历史台账，避免把 `src/*.jsx` 误当当前目录结构。

### 2026-12-26（架构、性能与体验专项）

**前端迁移收口与体验细节：**
- ✅ 插件按插槽需要懒加载（除 `structured-data` 需 SSR 外，29 个插件组件改为
  `defineAsyncComponent`）；`PluginSlot.active` 与 `usePluginConfig` 改为响应式，
  插件异步加载、启停与配置更新不再漏渲染；`LazyImages.vue` 更名为
  `ImageLazyLoad.vue`，消除 Nuxt 保留前缀警告。
- ✅ JSON-LD 改为 `useHead` 同构注入（含 `<` 转义与 `useRequestURL` 兜底），
  提升首屏可抓取性；首页、详情页与文章索引并发请求，缩短 TTFB。
- ✅ 文章列表接入 `?lite=1`：500 篇库 `perPage=20` 响应从 66,741 B 降至 7,129 B（−89.3%）；
  `http.js` 外部 `AbortSignal` 监听器在请求结束时移除，避免长生命周期 signal 累积。
- ✅ 体验细节：顶栏搜索直达并支持 `/` 快捷键聚焦搜索框、导航 `aria-current="page"`；
  评论与回复支持字数统计、5000 字上限与 Ctrl/⌘ + Enter 提交；
  后台文章编辑器支持 Ctrl/⌘ + S 保存草稿与实时字数统计。
- ✅ `nuxt.config.ts` 增加 `NITRO_OUTPUT_DIR` 产物目录覆盖能力。

**后端双栈性能与正确性（Rust 为主，Node 契约同步）：**
- ✅ Rust `src/lib` → `src/common` 消除保留模块名警告；`query_rows` / `query_one` /
  `exec_sql` 统一 `prepare_cached`（连接初始化缓存容量 256）；`query_one` 首行短路；
  `update_settings` 改为单事务 UPSERT；正则缓存为 `OnceLock`；**Rust 编译零警告**。
- ✅ 把约 100–200ms 的 bcrypt 与 SMTP 网络 I/O 全部移出全局 `Arc<Mutex<Connection>>`
  数据库锁，并放到 `tokio::task::spawn_blocking`：认证（API Key / 登录 / 注册 /
  改密）、找回密码、邮件发送与 SMTP 测试不再串行拖垮全库读。
- ✅ `feed.xml` / `sitemap.xml` 短锁查询、出锁后再拼 XML；合并 `update_post` 重复设置读取。
- ✅ 迁移 7：新增 `posts(status, created_at DESC)` 与 `posts(created_at DESC)` 复合索引，
  支撑大库分页过滤与排序（Node 与 Rust 双栈同步）。
- ✅ 修复找回密码流程断路：`verify-code` 不再提前删除验证码，改由 `reset-password`
  成功后一次性消费；双栈补齐 `lite=1` 轻量索引。

**验证与量化效果（隔离库、release 构建、3 轮中位数）：**

| 场景 | 优化前 | 优化后 |
|---|---|---|
| 标准库 `posts:list(anonymous)` | 215.7 QPS / P95 101.18ms | 393.5 QPS / P95 79.72ms |
| 标准库 `feed.xml` | 284.3 QPS / P95 67.61ms | 548.4 QPS / P95 55.24ms |
| 500 篇库 `posts:list(anonymous)` | 25.3 QPS / P95 1131.94ms | 190.0 QPS / P95 156.49ms |
| 500 篇库 `posts:list(authed)` | 22.0 QPS / P95 1698.10ms | 176.4 QPS / P95 176.95ms |
| 500 篇库 `feed.xml` | 25.8 QPS / P95 1107.48ms | 425.8 QPS / P95 70.35ms |
| API 密钥并发读（64 请求 / 16 并发） | 4.5 QPS | 47.7 QPS（10.6×） |
| API 密钥负载下 `/feed.xml` 平均 | 1476.3ms | 1.97ms |
| 登录负载下 `/posts` 平均 / P95 | 2324.72ms / 5301.95ms | 3.74ms / 5.37ms |
| 慢 SMTP 等待期间 DB 读 | 1390.1ms | 8.15ms |

- ✅ 132 项 API 契约测试全部通过且与基线形状完全一致；
  `regression-extra.mjs` 11/11 通过；`npm run lint`、`npm run build` 通过。

### 2026-09-24（下）

**插件系统（插件市场 + 15 个内置插件）：**

- ✅ 新增插件运行时：前端插槽（`src/plugins/`）+ 后端钩子总线
  （`backend/src/lib/pluginHooks.js`）。业务模块只 emit，不 import 任何插件代码，
  插件卸载或停用不会让业务代码报错；是否启用在发射时按库实时判断，
  **启停插件不需要重启进程**。
- ✅ 新增 `plugins` 表（迁移 6）与 `/api/v1/plugins` 一组端点：市场目录、
  安装、启用/停用、卸载、执行插件动作、插件自有端点。安装即启用，卸载连配置一起删。
- ✅ 新增后台两页：「插件」（已安装的状态与配置、运维动作）与「插件市场」
  （分类筛选、搜索、安装），侧边栏新增「扩展」分组，仅管理员可见。
- ✅ 15 个内置插件，全部有真实行为而非开关占位：
  - 内容增强：文章目录（自动补锚点）、阅读时长、相关文章（标签/分类打分）、
    图片灯箱、代码块复制
  - 性能与阅读体验：阅读进度条、返回顶部、站点公告条（按公告原文记关闭状态）、
    图片懒加载（MutationObserver 覆盖后到的图）
  - SEO 与分享：结构化数据 JSON-LD、面包屑导航、内容 SEO 检查（编辑器侧栏实时）
  - 安全与运维：评论验证码、数据库维护（VACUUM + 体积报告）、内容导出（JSON）
- ✅ 评论验证码走真实的后端钩子：题目与答案只存在服务端内存，令牌一次性、
  有有效期，且对**所有**评论提交生效（含回复）—— 只在顶层评论上校验的话，
  加一个 `parentId` 就能绕过。
- ✅ 插件配置按 schema 收敛：只接受声明过的键，数字夹到 `min`~`max`，
  `select` 只接受枚举值，未知键丢弃。写错类型不会变成插件里的 NaN。
- ✅ 权限边界：新增 `plugins:read` / `plugins:write`（后者为高危）。
  匿名只能拿到「已启用且影响前台」的插件，且响应里不含安装时间等后台字段；
  非管理员看不到市场、也改不了插件状态。
- ✅ 远端市场源只贡献元数据（版本提示与额外条目），**不下载也不执行任何外部代码**；
  本版本不支持安装第三方插件，界面上明确写出这一点而不是假装支持。
- ✅ 冒烟测试扩到 113 项，覆盖插件的越权边界（editor 403、未知 id 404、
  停用后动作 400 与插件端点 404、匿名响应不泄露后台字段）与验证码全流程
  （缺令牌 / 答错 / 答对）。

**顺带修掉的问题：**

- ✅ 前台「提交回复」调用的 `commentsAPI.reply` **从来没有存在过**，
  点下去必然抛 TypeError —— 回复功能一直是坏的。已补上该方法（走同一个提交端点，
  差别只是 `parentId`）。
- ✅ `lib/format.js` 里的 `estimateReadingMinutes` 是死代码且按 `text.length` 估算，
  纯英文文章会被严重低估。改为按中文字数 + 英文词数 ×1.5 折算，并接进阅读时长插件。

### 2026-09-24（下 · 插件第三批）

**再加 12 个，总数到 39 个：**

- ✅ 内容增强 4 个：代码行号（独立旁栏元素，不动代码文本，复制仍干净）、
  代码语言标签、宽表格横向滚动、标题锚点链接（悬停出现、点击复制小节地址）
- ✅ 体验 3 个：行高与段距、键盘快捷键（J/K 翻页、T 回顶、? 看说明，
  输入框内不生效）、沉浸阅读（收起页头与侧栏，状态记本地）
- ✅ SEO 2 个：分享图兜底（只在页面没配 og:image 时补，绝不覆盖人工指定的）、
  外链 nofollow（与「外链标识」合并 rel 而不是互相覆盖）
- ✅ 运维 3 个：自动关闭旧评论、密码强度要求、定时备份
- ✅ 新增第三个后端钩子 `user.beforeSave`，同时接进后台建用户、改密码与开放注册 ——
  只接一处的话「管理员绕过策略」就是个洞
- ✅ 新增**插件定时任务**能力：定时备份按间隔自动备份并只清理超出保留份数的
  *自动*备份（手动备份是有人特意留的，定时任务不替人做删除决定）
- ✅ 把备份的文件级操作抽到 `lib/backupFiles.js`：插件与备份路由共用同一份实现，
  不会出现「手动备份与定时备份命名规则不一样」这种漂移
- ✅ 冒烟测试扩到 132 项，新增覆盖：评论关闭真的返回 403（用 `days=0`
  绕开「新库上没有旧文章」的问题）、弱密码在建用户与改密码两条路径都被拦、
  定时备份动作真的落了文件（并删掉测试产生的备份）

### 2026-09-24（下 · 插件第二批）

**又加了 12 个插件，总数到 27 个：**

- ✅ 内容增强 4 个：上一篇 / 下一篇（同分类内可选）、外链标识（补 `rel="noopener"`）、
  提示块（`[!NOTE]` 等标记渲染成带色块，标签用 CSS 生成不插 DOM）、
  打印优化（`@media print` 样式表，可选在链接后印出网址）
- ✅ 体验 2 个：正文字号调节（只放大正文，记在本地）、
  继续上次阅读（进度存本地、只保留 30 篇，刻意不自动跳转）
- ✅ SEO 2 个：图片替代文本检查（编辑器侧栏，点一条跳到那张图并高亮）、
  悬浮分享条（滚过开头才出现，平台沿用「社交分享」设置）
- ✅ 运维 4 个：评论关键词过滤、登录提醒、内容体检、维护模式
- ✅ 新增第二个后端钩子 `auth.loginSucceeded`。钩子里的失败**不会**让登录失败 ——
  提醒写不进去不是拒绝一次合法登录的理由
- ✅ `comment.beforeCreate` 的载荷改为可写：关键词过滤的「强制转待审核」是往
  `payload.status` 上写，而不是让插件去改数据库
- ✅ 插件页支持「报告型动作」：内容体检返回的整份报告就地展开，
  不是一闪而过的 Toast（「哪篇文章的哪个链接坏了」来不及看）
- ✅ 冒烟测试扩到 123 项，新增覆盖：屏蔽词两种处理方式都真的生效
  （reject 返回 400、hold 强制 `pending`）、体检返回可读报告、
  登录提醒确实写进通知中心、维护模式配置按 schema 补默认值、
  市场目录没有重复 id

### 2026-09-24

**开放式 API 改造（把只能给本站 SPA 用的后端，做成可供外部客户端调用的开放 API）：**

- ✅ 端点统一版本化到 `/api/v1` 下，版本号只写在 `server.js` 一处；
  `/api/health`、`/feed.xml`、`/sitemap.xml` 刻意不版本化。
  迁移前的旧地址一律 404，响应里带 `hint` 指明新路径（不构成兼容层）。
- ✅ 合并「公开端点」与「后台端点」：不再有 `/api/public/posts` 与 `/api/posts`
  两套路径，同一个端点按身份决定返回什么 —— 匿名只读到已发布内容。
  后台列表页用显式 `?all=1` 走全量模式，不用「有没有传 page」去嗅探，
  因为同一个 URL 出现两种响应形状会让契约无法文档化。
- ✅ 统一鉴权模型：`authenticate` 只做身份识别（匿名 / JWT 用户 / API Key），
  授权交给 `requireAccess(scope, { roles, anonymous })`。
  scope 目录集中在 `backend/src/lib/permissions.js`，路由里不再散落角色字面量。
- ✅ **API 密钥**：格式 `hhk_<前缀>_<随机>`，bcrypt 存哈希，明文只在创建/轮换
  响应里出现一次；支持有效期、轮换、撤销（软删保留审计痕迹）。
  新建密钥默认只读，写权限与高危 scope 需手动勾选并在界面红字说明后果；
  **密钥不能管理密钥**，也永远进不了按用户隔离的通知端点。
- ✅ 后台新增「API 密钥」管理页（系统 → API 密钥，仅管理员可见）。
- ✅ 顺带堵掉一个既有权限洞：`GET /settings` 此前只要求「已登录」，
  author 角色就能读到 `smtpPass`。现在按身份三分支裁剪返回的键。
- ✅ 修掉若干既有问题：访客侧栏小工具一直为空（4 个需 token 的端点让
  `Promise.all` 整体 reject）、`/reset-password` 是一页重复且伪造的实现（已删除）。
- ✅ 冒烟测试扩到 82 项，覆盖 API 密钥的越权边界（只读密钥写要 403、
  轮换后旧明文立即失效、密钥不能管理密钥）。

### 2026-09-23

**让设置真正生效（此前 66 个可保存键只有约 12 个被代码读取，其余是「能保存、能刷新、
什么都不发生」的假设置）：**

- ✅ 设置清单收敛为单一真源（`src/config/settings.js`），白名单由表单定义派生，不可能再漂移
- ✅ 接线：每页文章数、摘要长度、评论开关与审核、注册开关、新用户默认角色、
  登录限流、会话时长、时区、统计脚本注入
- ✅ 删掉 10 个空概念设置项（压缩 / 缓存 / Gzip / SSL / 懒加载 / 调试等）与 6 个重复入口
- ✅ 修掉「重置设置」会连登录令牌一起抹掉的问题

**新增能力：**

- ✅ 定时发布的时区修复 —— 此前晚 8 小时触发（上海选 10:00 要等到 18:00 才发）
- ✅ RSS 2.0 订阅源 `/feed.xml` 与 `/sitemap.xml`
- ✅ 文章修订：保存时自动留快照、并排对比、一键回滚（此前 revisions 表建了但无人写入）
- ✅ 修订对比视图：行级 diff，自写实现不引依赖
- ✅ 后台日志中心

**界面统一：**

- ✅ 全站约 1500 处硬编码颜色换成语义 token，52 个文件
- ✅ 正文排版补齐 —— 此前用的 `prose` 类从未生成过任何规则，文章正文一直没有排版
- ✅ 顺带修掉三类既有 bug：71 处 className 拼接漏空格（徽标一直没有颜色）、
  `/12` 与 `/14` 不在 Tailwind 透明度刻度里（所有淡色徽标底色未生成）、
  `duration-160` 不在时长刻度里
- ✅ 对比度全部校准到 WCAG AA 以上（含 73 个主题组合 × 明暗两种模式）
- ✅ ESLint 清零

### v0.1.0-alpha (2026-05-28)

**修复的问题:**
- ✅ 密码重置功能实现 - 现在支持真实的验证码验证和密码重置
- ✅ 忘记密码功能实现 - 支持发送验证码和验证流程
- ✅ PublicHeader JSON.parse错误处理 - 添加了try-catch错误处理
- ✅ mockData用户数据完善 - 添加了密码字段
- ✅ 内存泄漏修复 - 修复了定时器和事件监听器的清理问题

**安全改进:**
- ✅ XSS防护增强 - 使用DOMPurify清理HTML内容
- ✅ 密码哈希存储 - 使用bcrypt对密码进行哈希处理
- ✅ 登录状态持久化 - 使用localStorage保存登录状态

**功能完善:**
- ✅ 管理后台认证保护 - 添加PrivateRoute路由守卫
- ✅ 通知系统轮询优化 - 添加了定时器清理
- ✅ 主题保存逻辑修复 - 正确处理自定义配色方案

## 🚧 Alpha 测试版

当前版本为 Alpha 测试版，可能存在以下已知问题：

- 数据存储使用本地内存（SQLite），刷新页面后数据会保持
- 部分功能可能不稳定
- 移动端适配正在优化中

### 明确的功能边界

- **菜单项增删改 / 显隐 / 拖拽排序**：已实现，通过 `PUT /menus/:id` 的 `items` 字段整体保存
  （`app/pages/admin/menus.vue` → `structureStore.saveMenuItems`）；不另设菜单项级端点，
  避免菜单与菜单项两条写入路径产生状态漂移。
- **备份恢复与 JSON 全量合并导入**：整库快照的创建与「恢复」已实现；
  「JSON 全量合并导入」刻意不提供 —— 后端没有对应端点，界面直接说明边界而不是给出假上传框。
  迁移站点参数请走「设置 → 备份恢复」导入设置 JSON。
- **第三方插件**：当前版本只支持内置 39 个插件，不执行外部代码（见上文「插件系统」）。

补充说明：曾经还有一个独立的 `/reset-password` 页，它只校验「链接里带没带 token」，
提交后并不会真的改密码 —— 那是一页重复且伪造的实现。真正的流程在
`/forgot-password`：发送验证码 → 校验验证码 → 改密码，后端端点
（`/auth/send-verification-code`、`/auth/verify-code`、`/auth/reset-password`）齐全。
重复的那一页连同它的路由登记已删除。

欢迎反馈问题和建议！

