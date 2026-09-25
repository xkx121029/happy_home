<script setup lang="ts">
/*
 * 前台外壳。
 *
 * 批次 0 只搭出结构骨架（min-h-screen + flex 列布局 + main 撑满）。
 * 以下内容在后续批次接入，顺序不要颠倒：
 *
 *   批次 2：PublicHeader / PublicFooter / 插件插槽（SLOTS.layoutTop / layoutBottom）
 *   批次 4：settings 驱动的自定义 CSS / JS / headCode / footerCode 注入、
 *           feed 自动发现 <link>、统计脚本、站点名驱动文档标题
 */
</script>

<template>
  <div class="min-h-screen bg-bg text-fg flex flex-col">
    <main class="flex-1 min-w-0">
      <slot />
    </main>
  </div>
</template>