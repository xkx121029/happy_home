<script setup lang="ts">
/*
 * 应用根组件。
 *
 * 这里只做一件事：把页面放进布局里。
 *
 * 全局浮层（引导教程 TutorialSystem、离线横幅 NetworkStatus）不写在这层 ——
 * 它们在路由之外，一调用路由 API 就崩。它们挂在 layouts 的最外层，
 * 与旧 React 版本的 RootLayout 保持同一层级。
 *
 * Provider 也全部不在这层：旧 providers.jsx 里那七个 Provider 在 Nuxt 里
 * 一一对应 Pinia store（auth / siteSettings / plugin / theme）与
 * plugins/*.ts（反馈类全局状态），不需要嵌套组件树。
 */
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>