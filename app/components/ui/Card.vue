<script setup>
/**
 * 卡片容器。层次靠半透明阴影与极轻的分隔线表达，而不是深色实线边框。
 */
defineProps({
  as: { type: String, default: 'section' },
  padding: { type: String, default: 'md' },
  interactive: { type: Boolean, default: false },
});

const paddings = { none: '', sm: 'p-3', md: 'p-4', lg: 'p-6' };
</script>

<template>
  <component
    :is="as"
    class="bg-surface border border-line rounded-lg shadow-sm"
    :class="[paddings[padding], interactive && 'transition-shadow duration-160 ease-entry hover:shadow-md']"
  >
    <slot />
  </component>
</template>
