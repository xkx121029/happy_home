<script setup>
/**
 * 统计数字块。刻意不用「彩色图标方块 + 大数字」的通用模板：
 * 数字本身用 28px 等宽字形承担视觉重量，靠排版层级区分。
 */
const props = defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], required: true },
  hint: { type: String, default: '' },
  tone: { type: String, default: 'default' },
});

const toneClass = computed(
  () =>
    ({
      default: 'text-fg',
      accent: 'text-accent',
      success: 'text-success',
      warning: 'text-warning',
      danger: 'text-danger',
    })[props.tone] || 'text-fg'
);
</script>

<template>
  <div class="min-w-0">
    <p class="text-xs text-muted mb-1">{{ label }}</p>
    <p class="text-2xl font-semibold tabular-nums leading-none" :class="toneClass">{{ value }}</p>
    <p v-if="hint" class="text-xs text-muted mt-1.5">{{ hint }}</p>
  </div>
</template>
