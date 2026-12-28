<script setup>
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useSanitize } from '~/composables/useSanitize';
import PublicHeader from '~/components/PublicHeader.vue';
import PublicFooter from '~/components/PublicFooter.vue';
import PluginSlot from '~/components/PluginSlot.vue';
import { SLOTS } from '~/plugin-system/slots';
import { injectAnalytics, injectHtml, injectScript } from '~/lib/injectCode';

const { settings } = useSiteSettings();
const { css: sanitizeCss } = useSanitize();

// 全站主题变量由 app.vue 统一注入；这里仅处理前台自定义 CSS / 代码与订阅发现
const safeCustomCss = computed(() => sanitizeCss(settings.value?.customCSS || ''));
const analytics = computed(() => settings.value?.seo);

useHead(() => ({
  titleTemplate: (title) => (title && title !== settings.value?.siteName ? `${title} · ${settings.value?.siteName || 'HappyHome'}` : settings.value?.siteName || 'HappyHome'),
  link: [{ rel: 'alternate', type: 'application/rss+xml', title: settings.value?.siteName || 'HappyHome', href: '/feed.xml' }],
  style: [{ key: 'happyhome-custom-css', innerHTML: safeCustomCss.value, tagPriority: 1001 }],
}));

onMounted(() => {
  injectHtml(document.head, 'head-code', settings.value?.headCode);
  injectScript(document.body, 'custom-js', settings.value?.customJS);
  injectHtml(document.body, 'footer-code', settings.value?.footerCode);
  injectAnalytics(analytics.value);
});

watch(analytics, (value) => injectAnalytics(value));
watch(() => settings.value?.headCode, (value) => injectHtml(document.head, 'head-code', value));
watch(() => settings.value?.customJS, (value) => injectScript(document.body, 'custom-js', value));
watch(() => settings.value?.footerCode, (value) => injectHtml(document.body, 'footer-code', value));
</script>

<template>
  <div class="relative flex min-h-[100dvh] flex-col bg-bg text-fg">
    <a href="#main-content" class="skip-link">跳到主要内容</a>
    <PluginSlot :name="SLOTS.layoutTop" />
    <PublicHeader />
    <main id="main-content" tabindex="-1" class="min-w-0 flex-1 outline-none">
      <slot />
    </main>
    <PublicFooter />
    <PluginSlot :name="SLOTS.layoutBottom" />
  </div>
</template>
