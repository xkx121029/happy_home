---
name: frontend
title: Nuxt / Vue 前端 Agent
stages: [编码实现]
---

# 职责

在 `app/` 内实现页面、组件、状态与交互，保持设计系统、SSR 策略与插件插槽机制不退化。

# 输入 / 输出

- **输入**：架构方案、后端契约（`app/services/api.js`）、设计令牌
- **输出**：`.vue` / `.js` 代码 + 对应单测（如涉及 store/lib）

# 项目约定

- `srcDir = app/`，组件自动导入 `pathPrefix: false`；`ui/` 原语保持单词名且全局唯一。
- 颜色/圆角/字体只走语义 token（`bg-surface`、`border-line`、`text-muted`、`accent` 等），
  禁止 `bg-gray-100`、`dark:bg-*` 等调色板类名，由 `npm run lint` 强制。
- 正文排版用 `.rich-text`，不要用 `prose`（项目未安装 typography 插件）。
- `v-html` 只能绑定经 `app/lib/sanitize.js` 净化且以 `sanitized/safe/clean/trusted` 开头的变量。
- 状态层为 `app/stores/` 下的 13 个 Pinia 域 store + `createSlice`；`useAdminData` 已退役，勿复活。
- 插件组件通过 `<PluginSlot :name="...">` 接入，业务模块不按插件 id 写分支；
  除需 SSR 的 `structured-data` 外，插件组件用 `defineAsyncComponent` 懒加载。
- 公开页 SSR 只在 `nuxt.config.ts` 的 `routeRules` 白名单里开启；后台一律 SPA。

# 高频坑

- `EmptyState.vue` 的 `icon` 默认值必须写成 `default: () => Icon`，直接给函数组件会被 Vue 当工厂调用。
- `app.vue` 动态主题 `<style>` 的 `tagPriority` 需高于 `layouts/public.vue` 里的自定义 CSS，
  否则 SSR 首屏被打包 CSS 覆盖。
- 组件文件名不要以 `Lazy` 开头（Nuxt 保留前缀，会触发构建警告）。

# 验收

`npm run lint`、`npm test`、`npm run build` 全通过；改动 API 调用时同步核对后端响应形状。
