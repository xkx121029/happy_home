<script setup>
/**
 * 错误状态组件（列表加载失败等场景）。技术详情只在开发环境展示。
 */
import { AlertCircle, RefreshCw, Home } from 'lucide-vue-next';

const props = defineProps({
  title: { type: String, default: '加载失败' },
  message: { type: String, default: '数据加载失败了，请稍后重试' },
  error: { type: [Object, Error, null], default: null },
  showDetails: { type: Boolean, default: false },
  fullPage: { type: Boolean, default: false },
});

defineEmits(['retry', 'goHome']);

const containerClass = computed(() => (props.fullPage ? 'min-h-screen flex items-center justify-center p-4' : 'py-12 px-4'));
const detail = computed(() => props.error?.stack || props.error?.message || String(props.error || ''));
// 模板表达式里不能写 import.meta，提到这里
const isDev = import.meta.dev;
</script>

<template>
  <div :class="containerClass">
    <div class="text-center" :class="fullPage ? '' : 'max-w-md mx-auto'">
      <div class="w-20 h-20 mx-auto mb-6 bg-danger/12 rounded-full flex items-center justify-center">
        <AlertCircle class="w-10 h-10 text-danger" />
      </div>

      <h2 class="text-xl font-bold text-fg mb-2">{{ title }}</h2>
      <p class="text-muted mb-6">{{ message }}</p>

      <div
        v-if="showDetails && isDev && error"
        class="mb-6 text-left bg-surface-2 rounded-lg p-4 max-h-40 overflow-auto"
      >
        <p class="text-xs font-mono text-danger break-all">{{ detail }}</p>
      </div>

      <div class="flex flex-col sm:flex-row gap-3 justify-center">
        <slot name="actions">
          <button
            v-if="$attrs.onRetry"
            type="button"
            class="inline-flex items-center justify-center gap-2 px-6 py-3 bg-accent hover:bg-accent-700 text-accent-fg rounded-xl font-medium transition-colors"
            @click="$emit('retry')"
          >
            <RefreshCw class="w-4 h-4" />
            重试
          </button>

          <button
            v-if="$attrs.onGoHome"
            type="button"
            class="inline-flex items-center justify-center gap-2 px-6 py-3 bg-surface-2 hover:bg-line text-fg rounded-xl font-medium transition-colors"
            @click="$emit('goHome')"
          >
            <Home class="w-4 h-4" />
            返回首页
          </button>
        </slot>
      </div>
    </div>
  </div>
</template>
