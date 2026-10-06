<script setup lang="ts">
/**
 * 后台占位首页 —— 批次 4 会被真正的 Dashboard 替换。
 * 它现在的作用：让 '/admin' 落到 admin 布局上，验证顶栏、侧边栏与鉴权守卫。
 */
definePageMeta({ layout: 'admin' })
</script>

<template>
  <div class="p-6">
    <h1 class="text-xl font-semibold">后台</h1>
    <p class="mt-2 text-muted">后台外壳已就绪（顶栏、侧边栏、鉴权守卫批次 3 接入）。仪表盘在批次 4 接入。</p>
  </div>
</template>
