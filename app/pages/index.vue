<script setup lang="ts">
/*
 * 骨架占位首页 —— 批次 2 会被真正的 PublicHome 替换。
 * 它现在的作用只有一个：让 '/' 这条 ssr: true 规则可被 curl 验证。
 */
definePageMeta({ layout: 'public' })
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-16">
    <h1 class="text-2xl font-semibold">HappyHome</h1>
    <p class="mt-2 text-muted">Nuxt 3 骨架已就绪。前台首页在批次 2 接入。</p>
  </div>
</template>