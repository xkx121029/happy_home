<script setup lang="ts">
/*
 * 骨架占位后台首页 —— 批次 3 会被真正的 Dashboard 替换。
 * 它现在的作用只有一个：让 '/admin' 落到 admin 布局上，验证后台外壳可用。
 */
definePageMeta({ layout: 'admin' })
</script>

<template>
  <div class="p-6">
    <h1 class="text-xl font-semibold">后台</h1>
    <p class="mt-2 text-muted">后台外壳已就绪。顶栏与侧边栏在批次 3 接入。</p>
  </div>
</template>