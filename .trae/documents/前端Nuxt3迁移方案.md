# 前端迁移 Nuxt 3 方案

## 背景

当前前端是 React 19 + Vite 6 + Tailwind 3 的纯 CSR 应用，存在三个已知问题：

1. **SEO / 首屏**：文章页 HTML 由浏览器端生成，搜索引擎抓到的是空壳。后端 `/feed.xml` 与 `/sitemap.xml` 已提供（`backend/src/modules/feed`），唯一缺口是正文页的服务端渲染。
2. **开发体验**：75 处 `useCallback` + 20 处 `useMemo` 承担记忆化样板，大量依赖数组心智负担。
3. **技术偏好**：维护者更熟 Vue 3，希望用顺手的技术栈长期维护。

已有的评估结论是：**换框架本身不产生用户可感知收益**（功能、性能不变），唯一的用户价值来自 SSR。因此本方案的目标形态是 **Nuxt 3 SSR**，而不是 Vue 3 + Vite SPA —— 后者换完 SEO 一个字都不会变好。

用户已确认的四项决策：

- 目标：Nuxt 3（Vue 3），混合渲染
- 范围：**全量替换**，不长期保留 React/Vue 双栈共存
- 部署：**Nuxt SSR，常驻 Node 服务**（Nitro），nginx 反代
- UI 层：**沿用现有语义 token 自研组件，不引入 Naive UI**（避免两套主题系统并存）
- 迁移中发现的既有 bug：**顺手修，逐个报告确认**

## 规模基线（实测）

| 项 | 数值 |
|---|---|
| 前端源码 | 112 文件 / 22,239 行 |
| 必须重写的 `.jsx` | 86 文件 / **18,769 行** |
| 可原样平移的框架无关代码 | ≈ 2,900 行（`lib/` 844、`services/api.js` 277、`utils/` 240、`config/` 202、`theme/` 716、`state/strings.js`、`plugins/slots.js`、`styles/` 531） |
| 页面 | 35 个（公开 4、认证 4、后台 27） |
| 内置插件 | 39 个，`src/plugins/builtin/` 共 1,490 行 |
| 后端 | 39 文件 / 5,110 行，**本次不动** |
| 前端自动化测试 | **0**（`scripts/smoke.mjs` 1,125 行测的是后端 API 契约） |

**不存在自动转换工具**：hooks 语义、JSX→template、Context→Pinia 都没有机械映射，只能逐文件翻译。

## 目标架构

Nuxt 应用建在仓库根，与 `backend/` 并列，`srcDir: 'app/'`（避免与遗留 `src/` 同名混淆）：

```
nuxt.config.ts
app/
  app.vue  layouts/  pages/{index,posts,page,login,admin/**}
  components/  composables/  stores/  plugins/  middleware/  assets/css/  lib/
server/routes/        # Nitro 路由，仅放 feed/sitemap 兜底
```

混合渲染只用 `routeRules`（不写 `definePageMeta({ssr:false})`，后者运维无法覆盖）：

```ts
routeRules: {
  '/**':            { ssr: false },
  '/':              { ssr: true, swr: 60 },
  '/posts':         { ssr: true, swr: 60 },
  '/posts/**':      { ssr: true, swr: 120 },
  '/page/**':       { ssr: true, swr: 300 },
  '/login':         { ssr: false },
  '/forgot-password': { ssr: false },
  '/admin/**':      { ssr: false },
  '/feed.xml':      { proxy: `${BACKEND_ORIGIN}/feed.xml` },
  '/sitemap.xml':   { proxy: `${BACKEND_ORIGIN}/sitemap.xml` },
}
```

`/feed.xml` 与 `/sitemap.xml` 必须继续直连 backend，不能被 Nuxt 的 404 抢走。

### 过渡方式

在 `feat/nuxt` 分支开工，`main` 上始终只有一套可运行栈。每批把 `src/` 对应文件 `git mv` 进 `app/` 后翻译，搬空的目录即删，不保留副本。批次 7 一次性删 `src/`、`index.html`、`vite.config.js` 与 React 依赖。双栈窗口只存在于该分支生命周期内，不在 `main` 长期并存。

**兼容层（批次 1 起）**：被搬走的模块在 `src/` 原位置留一个只做 `export *` 转发的一行文件，让旧 React 应用在整个迁移窗口内照旧可构建、可灰度发布（`npm run build` 仍然产出 dist）。这不是「两份实现」——真源只有 `app/` 一份，转发层里没有任何逻辑，批次 7 随 `src/` 一起删除。样式同理：`src/index.css` 直接 `@import` 到 `app/assets/css/`。之所以要保这一层，是因为灰度分流阶段（批次 2~6，`/admin`、`/login` 走旧 dist）需要一个能随时重建的旧前端。

**批次 1 的两处偏离（已确认要做的事没变，只是位置调整）**：

- `config/settings.js` **推迟到批次 4**：它 import 了 `lucide-react` 的图标组件，本身不是框架无关代码 —— 图标要用哪种约定（名字字符串还是 `lucide-vue-next` 组件）属于设置页自己的决定，放在批次 4 与该页一起定，避免现在凭空发明一套映射再改一遍。
- `lib/env.js` 暂时保留 `import.meta.env` 读法：它是 `lib/http.js` 的依赖，而 http.js 在批次 2 才改 `$fetch` + `useRuntimeConfig()`；现在就改成 runtimeConfig 会让旧构建读到 `undefined`。批次 2 数据层改完之后这个文件就没有消费者了。

**批次 2 的实现记录与偏离**：

- **数据层没用 `$fetch.create`**：保留了自研 `app/lib/http.js`（同构 fetch + AbortController 超时 + GET 重试 + ApiError），由 `app/plugins/00.http.js` 按运行端注入基址（服务端 `backendOrigin + /api/v1`，浏览器 `/api/v1`）。语义与方案等价（SSR 匿名、401 清 token、GET 重试 300/900ms），改动面小一个数量级；`env.js` 的 `import.meta.env` 读法已改为整体兜底（Nitro 服务端构建没有该对象，直接链式取值会在模块加载时抛错）。
- **状态层用 `useState` composables 而不是 Pinia**：`useSiteSettings` / `usePlugins` / `useAuth` 都是「useAsyncData(共享 key) + 派生 computed」的薄封装，Nuxt 按 key 去重天然共享。`@pinia/nuxt` 仍在依赖里，批次 3+ 不需要就不引。
- **`app/plugins/` 是 Nuxt 插件扫描目录**，里面的文件会被替换成插件虚拟模块，不能当普通模块 import；插件注册表与插槽名真源因此放在 **`app/plugin-system/`**（`registry.js` + `slots.js`），30 个插件组件放在 **`app/components/plugins/<分类>/*.vue`**（.vue 编译产物带 default export，放 plugins/ 下会被误注册成 Nitro 插件）。
- **净化同构**：白名单抽到 `app/lib/sanitizePolicy.js`；服务端 `app/plugins/sanitize.server.js`（sanitize-html，纯 JS 无 DOM）、客户端 `app/plugins/sanitize.client.js`（DOMPurify），各自由 `.server`/`.client` 后缀保证只进对应构建，经 `nuxtApp.provide` 注入、`useSanitize()` 取用。实测确认 `nuxtApp.vueApp.provide` 不会挂到 `$xxx`，必须用 `nuxtApp.provide`。
- **SEO 插件的 SSR 化仍在批次 6**：批次 2 全部插件贡献统一 `<ClientOnly>` 包裹（含 structured-data），本批先用 `usePublicSeo` 在服务端输出 title/description/og/twitter/robots/canonical/站长验证，JSON-LD 由客户端插件注入。
- **插件组件提前翻完**（原计划部分在批次 6）：公开页插槽需要全部 30 个前端插件组件，一次翻完避免半可用状态。`related-posts` / `post-navigation` / `keyboard-shortcuts` 需要的「已发布文章索引」由 `usePublishedPostsIndex` 分页拉取（匿名 `?all=1` 是 403），DataContext 全量预加载债务仍留批次 6 收尾。
- **顺手修掉的既有问题（本批）**：
  1. `PublicHeader` 菜单永远为空（读 `localStorage['happyhome_menus']`，全仓库无人写入）→ 改从 menus API 取（匿名可读），导航链接进入 SSR 首屏；
  2. 前台文章列表页不读 URL query —— 侧栏搜索 / 分类 / 标签部件用 `?search=` / `?category=` / `?tag=` 链过去等于什么都没发生 → 列表页现在从 query 取值并跟随变化；
  3. 旧版详情页 `posts.find(p => p.id === id || p.slug === id)` 里的 slug 分支是永假死代码（posts 表没有 slug 列，只有 pages 有）→ `[id].vue` 只按 id 取；后端 `GET /posts/:id` 维持 id-only 并补了注释说明。曾尝试给后端加 slug 匹配，实测 500（无该列）后撤销，改以注释记录真相。

**批次 3 的实现记录**：

- 鉴权守卫是**全局 middleware**（`app/middleware/auth.global.js`，只拦 `/admin/**`），替代逐页 `definePageMeta`；未登录跳 `/login?redirect=<来路>`，登录成功后回去路。auth bootstrap 在 `auth.client.js` 插件里 await 完成，middleware 运行时 initializing 必为 false。角色限制（旧 RequireRole）留到批次 5/6 各编辑页按需实现（页面里判断 `user.role` 即可）。
- `useResource` 是旧 hooks/useResource.js 的同构翻译（签名一致），纯客户端实现（后台 ssr:false）；后台页面的翻译就是机械替换。
- Modal/Toast/LoadingState/ErrorState/EmptyState/PasswordStrength 均按旧实现翻译；旧 PasswordStrength 用了调色板类名（bg-red-500 等，在 src/ 里被 token 护栏豁免），翻译时改成语义 token。
- ThemeContext → `useTheme`（useState + 内联脚本已设好的 data-theme 沿用 + 手动选择持久化 + 未选时跟随系统，监听器模块级只注册一次）。
- routes/paths.js 纯数据复制到 `app/routes/paths.js`（src/ 副本批次 7 随 src/ 删除）。
- 实测：未登录访问 /admin → 拦截到 /login?redirect=/admin；DEV_LOGIN 一键登录 → 落在 /admin，顶栏（搜索/主题切换/通知轮询 99+ 徽标/用户与角色）与五组侧边栏齐全；退出弹确认框 → 回登录页；未知路由 → error.vue 404。

批次 2 至 6 期间按路径分流灰度（`/admin`、`/login` → 旧 dist；公开页 → Nitro），批次 7 整站切换。迁移窗口内冻结非必要功能改动，hotfix 在 `main` 打后 rebase。

## 批次拆分

每批结束时项目必须处于可运行、可验证状态。

| 批 | 目标 | 范围 | 验证 |
|---|---|---|---|
| **0** | 骨架 | `nuxt.config.ts`、routeRules、`app.vue`、两套 layout、`/api` 代理 | `dev` 起得来；`nuxt build` 后 `.output/server/index.mjs` 可启动 |
| **1** | 框架无关层平移 ✅ | `lib/`、`utils/permissions.js`、`services/api.js`、`theme/`、`plugins/slots.js`、`styles/`（`config/settings.js` 见下方说明，挪到批次 4） | node 侧断言纯函数：调色对比度推导、permissions、`sanitizeCss`、`diff` |
| **2** | 前台 4 页 SSR ✅ | `PublicLayout/Header/Footer`、`SidebarWidgets` 及 6 种部件、正文与评论渲染、`useSeoMeta`、isomorphic 净化 | `curl` 首屏 HTML 断言：菜单链接、`<title>`、og、JSON-LD、正文非空。**此批后可灰度上线** |
| **3** | 认证 + 后台外壳 ✅ | Login/Forgot/Unauthorized/404、`AdminLayout` 及全局组件（Notification/Modal/ErrorBoundary 等价物）、auth store、middleware 替代 `guards.jsx` | 登录、401 跳转、角色限制（`RequireRole` 等价物） |
| **4** | 设置与外观 | Dashboard、Analytics、Notifications、Help、Settings、Themes、SEO、CustomCSS、SocialShare | 换肤即时生效；自定义 CSS/JS 注入与首屏不闪 |
| **5** | 内容线 | Posts、PostEditor + **RichTextEditor**、Pages、PageEditor、Revisions、Media、Comments | 编辑器光标 / 撤销 / 粘贴 / 插入链接图片回归 |
| **6** | 结构 + 系统 + 插件 | Categories/Tags/Menus/Widgets、Users/Roles/Backup/ApiKeys、Plugins/Market；**39 插件逐项回归**；拆掉 `useAdminData` | 插件回归清单；`DataContext` 全量预加载债务在此批偿还 |
| **7** | 收口 | 删 `src/`、`index.html`、`vite.config.js`、React 依赖；图标换 `lucide-vue-next`；部署改 Nitro | 全量手工回归 + `scripts/smoke.mjs` 仍绿 + 公开 URL HTML 对比，打 tag 合并 `main` |

## 关键设计

### 数据层

- **`composables/useApi.ts`** 用 `$fetch.create` 替代 `src/lib/http.js`：`baseURL` 服务端取 `runtimeConfig.backendOrigin`（内网直连，不经 nginx 回环），浏览器端取 `runtimeConfig.public.apiBase`（`/api/v1`）；`onRequest` 从 auth store 取 token 加 `Authorization: Bearer`；`onResponseError` 中 401 调 `authStore.clear()` 并抛 `createError`，**不跳转**（跳转仍交给 middleware，等价于现有 `routes/guards.jsx`）。
- 保留 `ApiError` 的 `status/code/details/isNetworkError` 字段与「仅 GET 重试 300/900ms」策略。注意 `$fetch` 自带 retry 对所有方法生效，必须显式 `retry: 0` 后自己包 `withRetry`；超时用 undici `timeout` 取代手写 `AbortController`。
- **SSR 与 token**：公开页 SSR 一律匿名请求（后端对匿名只给已发布内容，正好满足 SEO）；后台全部 `ssr: false`，token 仍从 localStorage 读——语义与今天一致，**不需要改 backend 的认证模型**。
- **Pinia 切分**：`auth`、`siteSettings`、`plugins`、`theme` 四个小 store（对应现有 4 个 Context）。**不建巨型资源 store**。新增 `useCrud(resource)` 工厂 composable（内部 `useAsyncData` + key 缓存 + `staleTime`），后台列表页各取各的；真正跨页共享的 categories/tags/menus/widgets 收进 `useTermStore` 并加缓存。批次 3 先原样搬一个 `useAdminData`（保留全量预加载，零回归），批次 6 逐页切到 `useCrud` 后删除它。
- **`useResource` 等价物**：不用 `useFetch`（它绑定 URL，而现有 fetcher 是任意函数）。自写 `composables/useResource.ts`，内部 `useAsyncData(key, fetcher, { default, transform, watch, server })`，对外仍返回 `{data,error,isLoading,isRefetching,refetch,setData}`，让 30+ 调用点几乎不改。SSR 页面显式 `server: true` 让数据进 payload，避免首屏二次请求。

### 插件层

- `app/plugins/registry.ts` 保留 `DEFINITIONS` 数组与「未知插槽名抛错 / 重复 id 抛错」两条校验，`getSlotContributions(slot)` 签名不变。组件改为静态 import 的 SFC，渲染用 `<component :is="item.Component" v-bind="context" />`。
- **错误隔离**：包裹组件用 `onErrorCaptured((e, i, info) => { console.error(插件 id…); failed.value = true; return false })` 替代 `componentDidCatch`；另注册 `nuxtApp.vueApp.config.errorHandler` 兜住事件回调与异步异常（`onErrorCaptured` 捕不到这些）。
- **SSR**：`PluginSlot.vue` 一律用 `<ClientOnly>` 包裹贡献组件，从机制上消除 hydration mismatch。例外分级：`structured-data`、`breadcrumbs`、`og-image-fallback`、`outbound-nofollow` 属 SEO 价值插件，需在批次 6 改造成 SSR 安全的纯渲染（`structured-data` 改走 `useHead` 输出 JSON-LD）；`table-of-contents`、`lazy-images`、`reading-progress` 等必须客户端。公开页可在 server 端预取插件列表注入 payload，让 SSR 就能渲染前一类。
- `src/plugins/slots.js` 是插槽名唯一真源，直接平移；插件元数据仍由 `backend/src/plugins/catalog.js` 单点下发，前端不重复定义。

### 主题与护栏

- `tokens.css` / `base.css` → `app/assets/css/`，经 `nuxt.config.css` 引入。`tailwind.config.js` 原样保留，仅 `content` 改 `['./app/**/*.{vue,js,ts}']`；`darkMode` 的 `[data-theme="dark"]` 属性选择器不变（Portal 到 body 的浮层仍跟随主题）。直接走 postcss，不用 `@nuxtjs/tailwindcss` 覆盖 content 约定。`theme/palettes.js` 与 `apply.js` 是纯计算，直接平移。
- **首屏不闪**：`data-theme` 完全交给 `nuxt.config.app.head.script` 里那段同步内联脚本（从 `index.html:15-26` 原样搬迁）。**不要**同时用 `useHead({htmlAttrs:{'data-theme'}})`——服务端不知道访客偏好，写死 `light` 反而造成 html 属性 mismatch。SSR 注入的 `:root` 与 `html[data-theme='dark']` 两段变量走 `app.head.style`，保证排在 `_nuxt/*.css` 之前；运行时换肤仍替换同一个 marker `<style>` 的 textContent。
- **`check-tokens.mjs` 改造**：扫描根改为 `app/`；属性提取器由「只认 `className`」扩为 `class=`、`:class`、`v-bind:class`，复用现有 `scanLiterals` 抽字符串字面量即可覆盖对象/数组语法；豁免表换为 `app/theme/*.ts`、`app/assets/css/tokens.css`；新增一条「`v-html` 必须绑定已净化变量」的规则，接管 7 处 `dangerouslySetInnerHTML` 的风险。

## 风险与对策

| 风险 | 对策 |
|---|---|
| **Hydration mismatch** | 主题走「SSR 注入变量 + 内联同步脚本」双轨，不比 `data-theme` 属性；所有 localStorage 派生 UI（tutorial、fontScale、focusMode、阅读进度、公告关闭）包 `<ClientOnly>`；Modal/Toast 的 Portal 改 `<Teleport to="body">` 并包 ClientOnly |
| **DOMPurify 服务端化** | **批次 1 已实测确认**：dompurify 3.4 在 Node 下 `sanitize` 是 `undefined`（`isSupported: false`），调用会抛 `TypeError`，import 本身不报错 —— 所以服务端一旦调用 `sanitizeHtml` 就会 500，必须在批次 2 处理。白名单抽成 `shared/sanitize-policy.ts`；服务端用 `sanitize-html`（纯 JS 无 DOM，不引入 jsdom 体积），客户端继续 DOMPurify，共用同一份 ALLOWED_TAGS/ATTR/FORBID 常量避免漂移。`sanitizeCss` 是纯字符串替换，直接同构平移 |
| **富文本编辑器**（530 行，`document.execCommand` + `getSelection` + `Range` 命令式代码） | 后台本就 `ssr: false`，只保证不在顶层触碰 `window`。最大坑是受控 `innerHTML`——**绝不能用 `v-html` 绑定**，否则每次 patch 覆盖 DOM 会丢光标；改为 `ref` + `watch(外部值)` 单向写入，输入时不回写。本批只做框架翻译，不重写编辑能力 |
| **净化后 HTML 与 `.rich-text` 样式** | 正文渲染组件不得用 `<style scoped>`（scoped 属性与 `v-html` 内部节点不匹配），样式留在 `base.css` 后代选择器并保留 `.rich-text` 类名（`table-of-contents` 插件的 `querySelector('.rich-text')` 依赖它）。批次 2 用同一篇文章做迁移前后视觉对照 |
| **39 个插件回归，无测试兜底** | 建「插件回归卡片」（触发条件 / 可观察断言 / 易错点），每批抽 3 个确定性用例（TOC / LazyImages / ReadingProgress）；引入最小 Playwright 冒烟。注意 Vue 里 `onMounted` 早于父级异步内容渲染，命令式 `querySelector` 插件需 `nextTick` 或 `onUpdated` |
| **SSR 首屏性能** | 公开页需 settings + menus + plugins + posts/pages/categories/tags/widgets，全部 `Promise.all` 并发 + 逐页独立 key 防重复；开 `swr`。后端是单进程 JSON 存储，**SSR 会放大 QPS，不开 SWR 直接上 SSR 可能比 SPA 更慢**——这是上线前必须实测的指标 |
| **部署形态变化** | 现为 `vite build` → 静态 dist（backend 不托管前端）；Nuxt 后变成 `.output/server/index.mjs` 常驻 Node + `.output/public` 由 Nitro 托管，nginx 需把非 `/api`、非 `/feed.xml`、非 `/sitemap.xml` 的请求反代到新端口。CORS 无需改动（服务端请求无 origin，backend 对无 origin 放行）。环境变量从 `VITE_*` 收拢到 `runtimeConfig` |
| **机械替换遗漏** | `import.meta.env.DEV` → `import.meta.dev`；`<Link to>` → `<NuxtLink>`（path 常量从 `src/routes/paths.js` 平移）；lucide 图标名同构但属性 kebab 化；`children` → `<slot>`；`memo/useMemo` → `computed`；Context → provide/inject |

## 迁移中顺手修掉的既有问题

1. **公开页头部菜单永远是空的**：`src/components/PublicHeader.jsx:13` 读 `localStorage['happyhome_menus']`，但全仓库无一处写入（已 grep 确认）。批次 2 改为从 menus API 取（匿名可读），既修 bug 又让导航链接进入 SSR 首屏 HTML——这本身就是 SEO 收益的一部分。
2. 后续每发现一个，单独报告确认后再修，不擅自扩大改动面。

## 验证方式

- **每批**：`npm run lint`（含改造后的 check-tokens 护栏）通过；`nuxt build` 成功；对应批次的定向验证（见批次表）。
- **批次 2 起**：`curl` 抓取公开页首屏 HTML，断言 `<title>`、`og:*`、JSON-LD、正文文本、导航链接存在且非空。
- **批次 5**：富文本编辑器手工回归（光标位置、撤销栈、粘贴、插入链接与图片）。
- **批次 7 前**：`cd backend && npm run smoke` 必须仍 89/89 通过（确认未碰坏 API 契约）；公开页迁移前后 HTML 结构化 diff；39 个插件逐项按回归卡片走一遍。
- **上线前**：SSR 首屏 TTFB 与 SPA 版本对比，确认开 SWR 后不劣化。

## 关键文件

- `src/layouts/PublicLayout.jsx`（自定义 CSS/JS 注入，SSR 改造重点）
- `src/plugins/registry.js`（插件注册表，改为 Vue 组件映射）
- `src/plugins/PluginSlot.jsx`（插槽渲染 + class 错误边界）
- `src/lib/http.js`（HTTP 层与 token，改 `$fetch` 封装）
- `src/lib/sanitize.js`（DOMPurify 白名单，需同构化）
- `src/theme/apply.js` + `src/styles/tokens.css`（运行时换肤，平移 + SSR 注入）
- `scripts/check-tokens.mjs`（护栏，需适配 Vue 语法）
- `src/contexts/DataContext.jsx`（全量预加载债务，批次 6 偿还）
- `src/components/RichTextEditor.jsx`（命令式 DOM，最高回归风险）
- `src/routes/guards.jsx` + `src/routes/paths.js`（鉴权与路径常量）
- `index.html:15-26`（主题同步内联脚本）