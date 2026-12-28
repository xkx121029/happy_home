<script setup>
const props = defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], required: true },
  hint: { type: String, default: '' },
  tone: { type: String, default: 'default' },
  icon: { type: [Object, Function], default: null },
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
    <div class="mb-2 flex items-center justify-between gap-2">
      <p class="truncate text-xs font-medium text-muted">{{ label }}</p>
      <component :is="icon" v-if="icon" class="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
    </div>
    <p class="text-2xl sm:text-[28px] font-semibold leading-none tracking-tight tabular-nums" :class="toneClass">{{ value }}</p>
    <p v-if="hint" class="mt-2 text-xs text-muted">{{ hint }}</p>
  </div>
</template>
