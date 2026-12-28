<script setup>
const props = defineProps({
  tone: { type: String, default: 'neutral' },
  dot: { type: Boolean, default: false },
});

const TONES = {
  neutral: { chip: 'bg-surface-2 text-muted border-line/80', dot: 'bg-muted' },
  accent: { chip: 'bg-accent/10 text-accent border-accent/20', dot: 'bg-accent' },
  success: { chip: 'bg-success/10 text-success border-success/20', dot: 'bg-success' },
  warning: { chip: 'bg-warning/12 text-warning border-warning/25', dot: 'bg-warning' },
  danger: { chip: 'bg-danger/10 text-danger border-danger/20', dot: 'bg-danger' },
  info: { chip: 'bg-info/10 text-info border-info/20', dot: 'bg-info' },
};

const current = computed(() => TONES[props.tone] || TONES.neutral);
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5"
    :class="current.chip"
  >
    <span v-if="dot" class="h-1.5 w-1.5 rounded-full" :class="current.dot" aria-hidden="true" />
    <slot />
  </span>
</template>
