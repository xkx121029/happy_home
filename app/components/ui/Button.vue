<script setup>
import { NuxtLink } from '#components';

const props = defineProps({
  variant: { type: String, default: 'primary' },
  size: { type: String, default: 'md' },
  type: { type: String, default: 'button' },
  loading: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  fullWidth: { type: Boolean, default: false },
  iconLeft: { type: [Object, Function], default: null },
  iconRight: { type: [Object, Function], default: null },
  to: { type: [String, Object], default: null },
  href: { type: String, default: '' },
});

const VARIANTS = {
  primary: 'bg-accent text-accent-fg shadow-xs hover:bg-accent-700',
  secondary: 'bg-surface-2 text-fg hover:bg-surface-3',
  outline: 'border border-line bg-surface text-fg hover:border-line-strong hover:bg-surface-2',
  ghost: 'text-muted hover:bg-surface-2 hover:text-fg',
  soft: 'bg-accent/10 text-accent hover:bg-accent/15',
  danger: 'bg-danger text-danger-fg shadow-xs hover:opacity-90',
  'danger-outline': 'border border-danger/30 bg-surface text-danger hover:bg-danger/8',
  link: 'text-accent hover:underline underline-offset-4 h-auto px-0 py-0',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-md',
  md: 'h-10 px-4 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-[15px] gap-2 rounded-xl',
  icon: 'h-10 w-10 p-0 gap-0 rounded-lg',
  'icon-sm': 'h-8 w-8 p-0 gap-0 rounded-md',
};

const isDisabled = computed(() => props.disabled || props.loading);
const isLink = computed(() => Boolean(props.to));
// NuxtLink 必须通过组件对象传入：动态组件字符串 'NuxtLink' 在生产构建中不会被解析，
// 会退化成无功能的 <nuxtlink> 原生标签，导致所有 <Button to> 点击无反应。
const tag = computed(() => (isLink.value ? NuxtLink : props.href ? 'a' : 'button'));
</script>

<template>
  <component
    :is="tag"
    :to="isLink ? to : undefined"
    :href="tag === 'a' ? href : undefined"
    :type="tag === 'button' ? type : undefined"
    :disabled="tag === 'button' ? isDisabled : undefined"
    :aria-disabled="tag !== 'button' && isDisabled ? 'true' : undefined"
    :aria-busy="loading ? 'true' : undefined"
    class="inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-150 ease-entry focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg active:scale-[0.98] active:duration-75 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50"
    :class="[VARIANTS[variant] || VARIANTS.primary, variant === 'link' ? '' : SIZES[size] || SIZES.md, fullWidth && 'w-full']"
  >
    <span
      v-if="loading"
      aria-hidden="true"
      class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
    <component :is="iconLeft" v-else-if="iconLeft" class="h-4 w-4 shrink-0" aria-hidden="true" />
    <slot />
    <component :is="iconRight" v-if="iconRight && !loading" class="h-4 w-4 shrink-0" aria-hidden="true" />
  </component>
</template>
