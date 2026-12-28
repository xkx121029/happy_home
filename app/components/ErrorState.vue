<script setup>
import { AlertCircle, RefreshCw, Home } from 'lucide-vue-next';
import Button from '~/components/ui/Button.vue';

const props = defineProps({
  title: { type: String, default: '加载失败' },
  message: { type: String, default: '数据加载失败了，请稍后重试' },
  error: { type: [Object, Error, null], default: null },
  showDetails: { type: Boolean, default: false },
  fullPage: { type: Boolean, default: false },
});

const emit = defineEmits(['retry', 'goHome']);
const detail = computed(() => props.error?.stack || props.error?.message || String(props.error || ''));
const isDev = import.meta.dev;
</script>

<template>
  <div :class="fullPage ? 'flex min-h-[70vh] items-center justify-center p-4' : 'px-4 py-12 sm:py-16'">
    <div class="mx-auto max-w-md text-center" role="alert">
      <div class="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-danger/10 text-danger">
        <AlertCircle class="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 class="text-lg font-semibold text-fg">{{ title }}</h2>
      <p class="mt-1.5 text-sm text-muted">{{ message }}</p>

      <details v-if="showDetails && isDev && error" class="mt-4 rounded-lg bg-surface-2 p-3 text-left">
        <summary class="cursor-pointer text-xs font-medium text-muted">技术详情</summary>
        <pre class="mt-2 max-h-40 overflow-auto font-mono text-xs text-danger whitespace-pre-wrap">{{ detail }}</pre>
      </details>

      <div class="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <slot name="actions">
          <Button v-if="$attrs.onRetry" :icon-left="RefreshCw" @click="emit('retry')">重试</Button>
          <Button v-if="$attrs.onGoHome" variant="outline" :icon-left="Home" @click="emit('goHome')">返回首页</Button>
        </slot>
      </div>
    </div>
  </div>
</template>
