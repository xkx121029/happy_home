<script setup>
import { ArrowLeft } from 'lucide-vue-next';
import { pagesAPI } from '~/services/api';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useSanitize } from '~/composables/useSanitize';
import { usePublicSeo } from '~/composables/usePublicSeo';
import { formatDate } from '~/lib/format';
import { htmlToPlainText } from '~/lib/sanitize';

definePageMeta({ layout: 'public' });

const route = useRoute();
const requestUrl = useRequestURL();
const { settings } = useSiteSettings();
const { html: sanitizeHtml } = useSanitize();

const { data: pageData, error: pageError } = await useAsyncData(
  `page-${route.params.slug}`,
  () => pagesAPI.getById(route.params.slug)
);

if (pageError.value || !pageData.value?.data) {
  throw createError({ statusCode: 404, statusMessage: '页面不存在', fatal: true });
}

const page = computed(() => pageData.value?.data || {});
const sanitizedContent = computed(() => sanitizeHtml(page.value.content));
const updatedLabel = computed(() => formatDate(page.value.updatedAt || page.value.createdAt, { style: 'date', timeZone: settings.value?.timezone }));

usePublicSeo({
  title: computed(() => page.value.title),
  description: computed(() => page.value.excerpt || htmlToPlainText(page.value.content, 160)),
  type: 'article',
  url: computed(() => requestUrl.origin + route.path),
});
</script>

<template>
  <div class="container-reading py-10 sm:py-16">
    <NuxtLink to="/" class="inline-flex items-center gap-2 rounded-lg py-1 text-sm text-muted transition-colors hover:text-accent">
      <ArrowLeft class="h-4 w-4" aria-hidden="true" />返回首页
    </NuxtLink>

    <article class="surface-card mt-6 p-5 sm:p-8 md:p-12">
      <header class="border-b border-line pb-8">
        <h1 class="text-balance text-3xl font-semibold leading-tight tracking-tight text-fg sm:text-4xl">{{ page.title }}</h1>
        <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted sm:text-sm">
          <span v-if="page.author">作者：{{ page.author }}</span>
          <time v-if="updatedLabel">更新于 {{ updatedLabel }}</time>
        </div>
      </header>

      <!-- eslint-disable-next-line vue/no-v-html —— sanitizedContent 已过白名单净化 -->
      <div class="rich-text mt-8" v-html="sanitizedContent" />
    </article>
  </div>
</template>
