<script setup>
/**
 * 加载状态（spinner / 骨架屏）。从 src/components/StateViews.jsx 收敛而来，
 * 只保留后台页实际在用的两种形态。
 */
import { Loader2 } from 'lucide-vue-next';

const props = defineProps({
  type: { type: String, default: 'spinner' }, // 'spinner' | 'skeleton'
  message: { type: String, default: '加载中...' },
  fullPage: { type: Boolean, default: false },
  skeletonRows: { type: Number, default: 5 },
});

const containerClass = computed(() =>
  props.fullPage ? 'min-h-screen flex items-center justify-center' : 'flex items-center justify-center py-12'
);
</script>

<template>
  <div v-if="type === 'skeleton'" :class="containerClass">
    <div class="w-full max-w-4xl px-4 space-y-4">
      <div class="flex items-center gap-4 mb-6">
        <div class="w-32 h-8 bg-surface-2 rounded-lg animate-pulse" />
        <div class="w-24 h-8 bg-surface-2 rounded-lg animate-pulse" />
      </div>

      <div v-for="i in skeletonRows" :key="i" class="bg-surface rounded-xl p-4 shadow-sm">
        <div class="flex items-start gap-4">
          <div class="w-12 h-12 bg-surface-2 rounded-lg animate-pulse" />
          <div class="flex-1 space-y-3">
            <div class="h-4 bg-surface-2 rounded animate-pulse" :class="i % 2 === 0 ? 'w-3/4' : 'w-1/2'" />
            <div class="h-3 bg-surface-2 rounded animate-pulse w-full" />
            <div class="h-3 bg-surface-2 rounded animate-pulse w-2/3" />
          </div>
        </div>
      </div>
    </div>
  </div>

  <div v-else :class="containerClass">
    <div class="text-center">
      <Loader2 class="w-8 h-8 text-accent animate-spin mx-auto mb-3" />
      <p class="text-sm text-muted">{{ message }}</p>
    </div>
  </div>
</template>
