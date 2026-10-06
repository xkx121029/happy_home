<script setup>
/**
 * 全局错误页（404 / 500 等），替代旧 NotFoundPage。
 * Nuxt 在未匹配路由与 fatal createError 时渲染本组件。
 */
import { AlertTriangle, Home, RefreshCw, FileQuestion } from 'lucide-vue-next';

const props = defineProps({ error: { type: Object, default: () => ({}) } });

const is404 = computed(() => Number(props.error?.statusCode) === 404);

const goHome = () => clearError({ redirect: '/' });
const retry = () => {
  if (import.meta.client) window.location.reload();
};
</script>

<template>
  <div class="min-h-screen bg-bg text-fg flex items-center justify-center p-4">
    <div class="max-w-md w-full bg-surface rounded-2xl shadow-xl overflow-hidden">
      <div class="bg-surface-2 px-8 py-10 text-center">
        <div class="w-20 h-20 bg-accent/12 rounded-full flex items-center justify-center mx-auto mb-4">
          <FileQuestion v-if="is404" class="w-10 h-10 text-accent" />
          <AlertTriangle v-else class="w-10 h-10 text-danger" />
        </div>
        <h1 class="text-4xl font-bold text-fg mb-2">{{ error?.statusCode || 500 }}</h1>
        <p class="text-muted text-sm">
          {{ is404 ? '您访问的页面不存在或已被移动' : '页面出了点问题，请稍后重试' }}
        </p>
      </div>

      <div class="p-8">
        <p v-if="error?.statusMessage || error?.message" class="text-sm text-muted text-center mb-6">
          {{ error.statusMessage || error.message }}
        </p>

        <div class="space-y-3">
          <button
            type="button"
            class="w-full flex items-center justify-center gap-2 px-6 py-3 bg-accent text-accent-fg rounded-xl font-medium hover:bg-accent-700 transition-colors"
            @click="goHome"
          >
            <Home class="w-4 h-4" />
            返回主页
          </button>

          <button
            type="button"
            class="w-full flex items-center justify-center gap-2 px-6 py-3 bg-surface-2 hover:bg-line text-fg rounded-xl font-medium transition-colors"
            @click="retry"
          >
            <RefreshCw class="w-4 h-4" />
            重新尝试
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
