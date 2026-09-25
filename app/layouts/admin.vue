<script setup lang="ts">
/*
 * 后台外壳：顶栏 + 侧边栏 + 内容区。
 *
 * 与旧 React 版本的重大差异：旧代码在组件体内定义 AdminXxx 组件，
 * 每次渲染都产生新的组件类型，导致整棵子树卸载重建（输入框失焦、状态丢失）。
 * Nuxt 用 layouts + <NuxtPage> 从机制上消除了这种写法。
 *
 * 批次 0 只搭结构；Header / Sidebar 在批次 3 接入。
 */
</script>

<template>
  <div class="min-h-screen bg-bg text-fg">
    <div class="flex">
      <main class="flex-1 min-w-0 overflow-auto">
        <slot />
      </main>
    </div>
  </div>
</template>