<script setup>
import AppFeedback from '~/components/AppFeedback.vue';
import OfflineBanner from '~/components/OfflineBanner.vue';
import { globalThemeCss, resolveTheme } from '~/theme/apply';

const { settings } = useSiteSettings();

// 全站主题变量（前台 + 后台一致），明暗两套由层叠规则自然切换
const themeCss = computed(() => globalThemeCss(resolveTheme(settings.value)));
// tagPriority 高于打包 CSS 的默认权重，确保 SSR 首屏与后台 SPA 都应用站点自定义配色
useHead(() => ({
  style: [{ key: 'happyhome-theme', innerHTML: themeCss.value, tagPriority: 1000 }],
}));

const pageTransition = { name: 'page', mode: 'out-in' };
</script>

<template>
  <NuxtLoadingIndicator color="rgb(var(--c-accent))" :height="2" />
  <NuxtLayout>
    <NuxtPage :transition="pageTransition" />
  </NuxtLayout>
  <AppFeedback />
  <OfflineBanner />
</template>
