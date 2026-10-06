<script setup>
/**
 * 表单原语。颜色全部走语义 token，明暗两套值由 CSS 变量切换，不需要 dark: 前缀。
 * v-model 直接绑定（modelValue），与原生 input 行为一致。
 */
defineProps({
  modelValue: { type: [String, Number], default: '' },
  size: { type: String, default: 'md' },
});

const FIELD_BASE =
  'w-full bg-surface text-fg placeholder:text-muted/70 border border-line rounded-lg transition-colors duration-100 ease-entry focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger';
</script>

<template>
  <input
    :value="modelValue"
    class="h-9 px-3 text-sm"
    :class="[FIELD_BASE, size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-sm']"
    v-bind="$attrs"
    @input="$emit('update:modelValue', $event.target.value)"
  />
</template>
