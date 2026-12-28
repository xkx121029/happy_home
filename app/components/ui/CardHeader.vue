<script setup>
defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
});
</script>

<template>
  <div class="mb-4 flex flex-wrap items-start justify-between gap-3 sm:mb-5">
    <div class="min-w-0">
      <h2 class="text-base font-semibold text-fg">{{ title }}</h2>
      <p v-if="description" class="mt-1 text-xs sm:text-sm text-muted">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>
