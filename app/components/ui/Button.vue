<script setup>
/**
 * 按钮。交互细节：按下时 scale(0.97) —— 用户按下按钮到松开之间必须有反馈。
 */
const props = defineProps({
  variant: { type: String, default: 'primary' },
  size: { type: String, default: 'md' },
  type: { type: String, default: 'button' },
  loading: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  fullWidth: { type: Boolean, default: false },
  iconLeft: { type: [Object, Function], default: null },
  iconRight: { type: [Object, Function], default: null },
});

const VARIANTS = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-700',
  secondary: 'bg-surface-2 text-fg hover:bg-line',
  outline: 'border border-line text-fg hover:bg-surface-2',
  ghost: 'text-muted hover:bg-surface-2 hover:text-fg',
  danger: 'bg-danger text-danger-fg hover:opacity-90',
  link: 'text-accent hover:opacity-80 underline-offset-4 hover:underline',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-11 px-5 text-base gap-2',
};

const isDisabled = computed(() => props.disabled || props.loading);
</script>

<template>
  <button
    :type="type"
    :disabled="isDisabled"
    class="inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[transform,background-color,color,opacity] duration-100 ease-entry active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none"
    :class="[VARIANTS[variant], SIZES[size], fullWidth && 'w-full']"
  >
    <span
      v-if="loading"
      aria-hidden="true"
      class="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin"
    />
    <component :is="iconLeft" v-else-if="iconLeft" class="w-4 h-4 shrink-0" />
    <slot />
    <component :is="iconRight" v-if="iconRight && !loading" class="w-4 h-4 shrink-0" />
  </button>
</template>
