<script setup>
defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  eyebrow: { type: String, default: '' },
});
</script>

<template>
  <div class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-start sm:gap-6">
    <div class="min-w-0">
      <p v-if="eyebrow" class="mb-1.5 text-xs font-semibold tracking-wider text-accent">{{ eyebrow }}</p>
      <slot name="before-title" />
      <h1 class="text-balance text-2xl font-semibold tracking-tight text-fg sm:text-[28px]">{{ title }}</h1>
      <p v-if="description" class="mt-1.5 max-w-2xl text-sm text-muted">{{ description }}</p>
      <slot name="meta" />
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-2.5">
      <slot name="actions" />
    </div>
  </div>
</template>
