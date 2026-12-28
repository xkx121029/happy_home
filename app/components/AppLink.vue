<script setup>
const props = defineProps({
  to: { type: [String, Object], default: '' },
  target: { type: String, default: undefined },
  external: { type: Boolean, default: false },
});

const isExternal = computed(() =>
  props.external || (typeof props.to === 'string' && /^https?:\/\//i.test(props.to)) || props.target === '_blank'
);
</script>

<template>
  <a
    v-if="isExternal"
    :href="typeof to === 'string' ? to : undefined"
    :target="target"
    :rel="target === '_blank' ? 'noopener noreferrer' : undefined"
  >
    <slot />
  </a>
  <NuxtLink v-else :to="to" :target="target">
    <slot />
  </NuxtLink>
</template>
