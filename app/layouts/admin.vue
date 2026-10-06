<script setup lang="ts">
/**
 * 后台外壳：顶栏 + 侧边栏 + 内容区。
 *
 * 旧 React 版曾是 28 个「在组件体内定义的 AdminXxx 组件」各自调用
 * renderAdminLayout()，每次渲染都产生新组件类型导致整棵子树卸载重建
 * （输入框失焦、状态丢失）；布局路由从机制上消除这类问题。
 *
 * 认证守卫由 auth.global.js 承担（/admin/** 未登录一律去登录页）。
 */
</script>

<template>
  <div class="min-h-screen bg-bg text-fg">
    <AdminHeader />
    <div class="flex">
      <AdminSidebar />
      <main class="flex-1 min-w-0 overflow-auto">
        <slot />
      </main>
    </div>
  </div>
</template>
