<script setup>
import { Loader2 } from 'lucide-vue-next';

const props = defineProps({
  type: { type: String, default: 'spinner' }, // spinner | skeleton
  message: { type: String, default: '加载中…' },
  fullPage: { type: Boolean, default: false },
  skeletonRows: { type: Number, default: 5 },
});

const containerClass = computed(() =>
  props.fullPage ? 'flex min-h-[60vh] items-center justify-center' : 'flex items-center justify-center py-14'
);
</script>

<template>
  <div v-if="type === 'skeleton'" class="w-full py-2" role="status" :aria-label="message">
    <span class="sr-only">{{ message }}</span>
    <div class="mb-5 flex gap-3 px-1" aria-hidden="true">
      <div class="skeleton h-6 w-32" />
      <div class="skeleton h-6 w-20" />
    </div>
    <div class="space-y-3" aria-hidden="true">
      <div v-for="i in skeletonRows" :key="i" class="surface-card flex items-center gap-4 p-4">
        <div class="skeleton h-11 w-11 shrink-0 rounded-lg" />
        <div class="flex-1 space-y-2.5">
          <div class="skeleton h-3.5" :class="i % 2 === 0 ? 'w-2/3' : 'w-1/2'" />
          <div class="skeleton h-3 w-4/5" />
        </div>
      </div>
    </div>
  </div>

  <div v-else :class="containerClass" role="status" aria-live="polite">
    <div class="text-center">
      <Loader2 class="mx-auto mb-3 h-6 w-6 animate-spin text-accent" aria-hidden="true" />
      <p class="text-sm text-muted">{{ message }}</p>
    </div>
  </div>
</template>
