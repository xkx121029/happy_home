<script setup>
/** 卡片头：标题 + 描述 + 右侧动作区。 */
defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
});
</script>

<template>
  <div class="flex items-start justify-between gap-4 mb-4">
    <div class="min-w-0">
      <h2 class="text-base font-semibold text-fg truncate">{{ title }}</h2>
      <p v-if="description" class="text-xs text-muted mt-1">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="flex items-center gap-2 shrink-0">
      <slot name="actions" />
    </div>
  </div>
</template>
