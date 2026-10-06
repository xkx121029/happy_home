<script setup>
/**
 * 前台外壳。
 *
 * 设置驱动的部分分两类：
 *   - SSR 就该有的（主题变量、自定义 CSS、feed 自动发现、站点名标题）走 useHead，
 *     不存在「先闪默认样式再切换」的问题；
 *   - 只在浏览器有意义的（统计脚本、headCode/footerCode/customJS —— 前两者
 *     经常是外部 <script>）走客户端注入，复用 lib/injectCode.js。
 *
 * 本布局同时是 settings / menus / plugins 三份共享数据的取数点：
 * useAsyncData 同 key 去重，页面与插件组件里再调用不会重复请求。
 */
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useSanitize } from '~/composables/useSanitize';
import PublicHeader from '~/components/PublicHeader.vue';
import PublicFooter from '~/components/PublicFooter.vue';
import PluginSlot from '~/components/PluginSlot.vue';
import { SLOTS } from '~/plugin-system/slots';
import { globalThemeCss, resolveTheme } from '~/theme/apply';
import { injectAnalytics, injectHtml, injectScript } from '~/lib/injectCode';

const { settings } = useSiteSettings();
const { css: sanitizeCss } = useSanitize();

// 主题（中性色系 / 强调色 / 圆角 / 字体）。生成 :root 与暗色两条规则交给层叠
// 决定，明暗切换才能继续正常工作 —— 刻意不用内联 style，理由见旧版
// SiteSettingsContext 的注释：内联样式优先级高于样式表，会把暗色覆盖永久压掉。
const themeCss = computed(() => globalThemeCss(resolveTheme(settings.value)));

// 自定义 CSS 是唯一要净化的注入项（@import 之类会让整站样式失效）；
// JS 与 HTML 信任管理员（权限等价于改模板文件），净化反而会破坏脚本本身。
const safeCustomCss = computed(() => sanitizeCss(settings.value?.customCSS || ''));

useHead(() => ({
  title: settings.value?.siteName || undefined,
  // 订阅自动发现：订阅器靠这个 <link> 找到 feed，不必让用户手动粘贴地址。
  // 用相对路径，免得 siteUrl 没配好时指向错误的域名。
  link: [{ rel: 'alternate', type: 'application/rss+xml', title: settings.value?.siteName || 'HappyHome', href: '/feed.xml' }],
  style: [
    { key: 'happyhome-theme', innerHTML: themeCss.value },
    { key: 'happyhome-custom-css', innerHTML: safeCustomCss.value },
  ],
}));

// 统计脚本只在前台注入 —— 后台不需要统计自己
const analytics = computed(() => settings.value?.seo);

onMounted(() => {
  injectHtml(document.head, 'head-code', settings.value?.headCode);
  injectScript(document.body, 'custom-js', settings.value?.customJS);
  injectHtml(document.body, 'footer-code', settings.value?.footerCode);
  injectAnalytics(analytics.value);
});

// 设置在客户端被后台页改过时（同源回前台），跟随更新
watch(analytics, (value) => injectAnalytics(value));
watch(() => settings.value?.headCode, (value) => injectHtml(document.head, 'head-code', value));
watch(() => settings.value?.customJS, (value) => injectScript(document.body, 'custom-js', value));
watch(() => settings.value?.footerCode, (value) => injectHtml(document.body, 'footer-code', value));
</script>

<template>
  <div class="min-h-screen bg-bg text-fg flex flex-col">
    <!-- 插件插槽。没有已启用插件贡献内容时什么都不渲染，不会留下空 div。 -->
    <PluginSlot :name="SLOTS.layoutTop" />
    <PublicHeader />
    <main class="flex-1 min-w-0">
      <slot />
    </main>
    <PublicFooter />
    <PluginSlot :name="SLOTS.layoutBottom" />
  </div>
</template>
