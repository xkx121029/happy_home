<script setup>
/**
 * 页面标题区。标题用 22px / 600 字重：中文在 28px 以上加粗会显得笨重。
 */
defineProps({ title: { type: String, required: true }, description: { type: String, default: '' } });
</script>

<template>
  <div class="flex flex-wrap items-start justify-between gap-4 mb-6">
    <div class="min-w-0">
      <h1 class="text-xl font-semibold text-fg">{{ title }}</h1>
      <p v-if="description" class="text-sm text-muted mt-1">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="flex items-center gap-2 shrink-0">
      <slot name="actions" />
    </div>
  </div>
</template>
