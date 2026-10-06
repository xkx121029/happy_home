<script setup>
/**
 * 前台独立页面详情（SSR）。
 *
 * :id 同时接受 id 与 slug —— 合并前 /pages/:id 与 /public/pages/:slug 是两条
 * 路径，后端已并成一个端点。公开层级只能看到已发布页面，草稿按 404 处理。
 */
import { pagesAPI } from '~/services/api';
import { useSanitize } from '~/composables/useSanitize';
import { usePublicSeo } from '~/composables/usePublicSeo';

definePageMeta({ layout: 'public' });

const route = useRoute();
const requestUrl = useRequestURL();
const { html: sanitizeHtml } = useSanitize();

const { data: pageData, error: pageError } = await useAsyncData(
  `page-${route.params.slug}`,
  () => pagesAPI.getById(route.params.slug)
);

if (pageError.value || !pageData.value?.data) {
  throw createError({ statusCode: 404, statusMessage: '页面不存在', fatal: true });
}

const page = computed(() => pageData.value?.data);

// v-html 护栏要求绑定 sanitized* 命名的变量
const sanitizedContent = computed(() => sanitizeHtml(page.value?.content));

usePublicSeo({
  title: computed(() => page.value?.title),
  description: computed(() => page.value?.excerpt || ''),
  type: 'article',
  url: computed(() => requestUrl.origin + route.path),
});
</script>

<template>
  <div class="min-h-screen bg-bg">
    <div class="max-w-4xl mx-auto px-4 py-12">
      <article class="bg-surface rounded-2xl shadow-sm overflow-hidden">
        <div class="p-8 md:p-12">
          <header class="mb-8">
            <h1 class="text-3xl md:text-4xl font-bold text-fg mb-4">
              {{ page.title }}
            </h1>
            <div class="flex items-center gap-4 text-sm text-muted">
              <span>作者: {{ page.author }}</span>
              <span>•</span>
              <span>更新于: {{ page.updatedAt }}</span>
            </div>
          </header>

          <!-- eslint-disable-next-line vue/no-v-html —— sanitizedContent 已过白名单净化 -->
          <div class="rich-text max-w-none" v-html="sanitizedContent" />
        </div>
      </article>

      <div class="mt-8 text-center">
        <NuxtLink
          to="/"
          class="inline-flex items-center gap-2 text-accent hover:text-accent font-medium"
        >
          ← 返回首页
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
