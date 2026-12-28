<script setup>
/**
 * 结构化数据（JSON-LD）：通过 useHead 同构注入 <head>。
 *
 * 本组件在 PluginSlot 中以 ssr: true 方式挂载（不包 ClientOnly），因此
 * 爬虫与首屏 HTML 里直接带有 application/ld+json，客户端导航与配置变更
 * 也由 useHead 自动增删/更新，卸载时自动回收。
 *
 * 安全：innerHTML 写入 JSON-LD 脚本前，将小于号转义为 Unicode 转义序列，
 * 防止正文或标题里的脚本闭合标签逃逸（该转义在 JSON 字符串中合法，
 * 解析后的 JSON-LD 值完全不变；注释内也不写闭合标签字面量，避免 SFC 提前截断）。
 */
import { computed } from 'vue';
import { useHead, useRequestURL } from '#imports';
import { usePluginConfig } from '~/composables/usePlugins';
import { useSiteSettings } from '~/composables/useSiteSettings';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);
const { settings } = useSiteSettings();
const requestUrl = useRequestURL();

/** 去掉空值字段：schema.org 里出现 null 会被判为无效数据。 */
function pruneEmpty(value) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined && item !== null && item !== '')
  );
}

/** 库里存的是 "2026-09-24 12:00:00"（UTC），schema.org 要 ISO 8601。 */
function toIso(value) {
  if (!value) return undefined;
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

const jsonLd = computed(() => {
  const post = props.post;
  if (!post?.title) return '';

  const siteUrl = String(settings.value?.siteUrl || requestUrl.origin).replace(/\/$/, '');
  const siteName = settings.value?.siteName || 'HappyHome';
  const url = `${siteUrl}/posts/${post.id}`;

  const payload = pruneEmpty({
    '@context': 'https://schema.org',
    '@type': config.type || 'BlogPosting',
    headline: post.title,
    description: post.excerpt || undefined,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished: toIso(post.createdAt),
    dateModified: toIso(post.updatedAt || post.createdAt),
    author: { '@type': 'Person', name: post.author || siteName },
    publisher: { '@type': 'Organization', name: siteName },
    articleSection: post.category || undefined,
    keywords: (Array.isArray(post.tags) ? post.tags.join(', ') : '') || undefined,
  });

  return JSON.stringify(payload).replace(/</g, '\\u003c');
});

useHead(() => ({
  script: jsonLd.value
    ? [
        {
          key: 'happyhome-structured-data',
          id: 'happyhome-structured-data',
          type: 'application/ld+json',
          innerHTML: jsonLd.value,
        },
      ]
    : [],
}));
</script>

<template>
  <!-- 无界面插件：不输出可见 DOM，元数据全部经 useHead 注入 -->
  <div v-if="false" />
</template>
