<script setup>
import { AlertTriangle, House, RefreshCw, FileQuestion, ArrowLeft } from 'lucide-vue-next';
import Button from '~/components/ui/Button.vue';

const props = defineProps({ error: { type: Object, default: () => ({}) } });

const statusCode = computed(() => Number(props.error?.statusCode || props.error?.status || 500));
const is404 = computed(() => statusCode.value === 404);
const is401 = computed(() => statusCode.value === 401);

useHead({ title: is404.value ? '页面不存在' : '页面出现问题' });

const goHome = () => clearError({ redirect: '/' });
const goPosts = () => clearError({ redirect: '/posts' });
const retry = () => {
  if (import.meta.client) window.location.reload();
};
</script>

<template>
  <div class="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-bg px-4 py-12 text-fg">
    <div class="pointer-events-none absolute inset-0 bg-grid-subtle opacity-50" aria-hidden="true" />

    <div class="relative w-full max-w-lg rounded-3xl border border-line bg-surface p-7 text-center shadow-xl sm:p-10">
      <div
        class="mx-auto grid h-14 w-14 place-items-center rounded-2xl"
        :class="is404 ? 'bg-accent/10 text-accent' : 'bg-danger/10 text-danger'"
      >
        <FileQuestion v-if="is404" class="h-7 w-7" aria-hidden="true" />
        <AlertTriangle v-else class="h-7 w-7" aria-hidden="true" />
      </div>

      <p class="mt-6 font-mono text-5xl font-semibold tracking-tight text-fg tabular-nums">{{ statusCode }}</p>
      <h1 class="mt-3 text-xl font-semibold text-fg sm:text-2xl">
        {{ is404 ? '页面不存在或已被移动' : is401 ? '登录状态已失效' : '页面出了点问题' }}
      </h1>
      <p class="mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-muted">
        {{ error?.statusMessage || error?.message || (is404 ? '您访问的链接可能有误，或内容已被删除。' : '服务器暂时无法处理请求，请稍后重试。') }}
      </p>

      <div class="mt-8 flex flex-col justify-center gap-2.5 sm:flex-row">
        <Button :icon-left="House" @click="goHome">返回首页</Button>
        <Button variant="outline" :icon-left="is404 ? ArrowLeft : RefreshCw" @click="is404 ? goPosts() : retry()">
          {{ is404 ? '浏览文章' : '重新加载' }}
        </Button>
      </div>
    </div>
  </div>
</template>
