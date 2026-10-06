<script setup>
/**
 * 结构化数据（JSON-LD）。批次 2 暂为客户端注入（插槽统一 ClientOnly），
 * 批次 6 会改造成走 useHead 的 SSR 安全实现。
 */
import { usePluginConfig } from '~/composables/usePlugins';
import { useSiteSettings } from '~/composables/useSiteSettings';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);
const { settings } = useSiteSettings();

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

const SCRIPT_ID = 'happyhome-structured-data';

function apply() {
  document.getElementById(SCRIPT_ID)?.remove();
  const post = props.post;
  if (!post?.title) return;

  const siteUrl = String(settings.value?.siteUrl || window.location.origin).replace(/\/$/, '');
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
    keywords: (post.tags || []).join(', ') || undefined,
  });

  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.id = SCRIPT_ID;
  script.textContent = JSON.stringify(payload);
  document.head.appendChild(script);
}

watch(
  () => [props.post, config.type, settings.value?.siteUrl, settings.value?.siteName],
  () => apply(),
  { flush: 'post' }
);

onMounted(apply);
onBeforeUnmount(() => document.getElementById(SCRIPT_ID)?.remove());
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
