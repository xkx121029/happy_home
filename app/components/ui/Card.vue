<script setup>
defineProps({
  as: { type: String, default: 'section' },
  padding: { type: String, default: 'md' },
  interactive: { type: Boolean, default: false },
  variant: { type: String, default: 'default' },
});

const paddings = {
  none: '',
  xs: 'p-3',
  sm: 'p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

const variants = {
  default: 'border border-line bg-surface shadow-xs',
  flat: 'border border-line/80 bg-surface-2/50',
  elevated: 'border border-line/80 bg-surface shadow-md',
  ghost: 'bg-transparent',
};
</script>

<template>
  <component
    :is="as"
    class="min-w-0 rounded-xl"
    :class="[
      variants[variant] || variants.default,
      paddings[padding] ?? paddings.md,
      interactive && 'surface-interactive',
    ]"
  >
    <slot />
    <div v-if="$slots.footer" class="mt-5 border-t border-line pt-4">
      <slot name="footer" />
    </div>
  </component>
</template>
