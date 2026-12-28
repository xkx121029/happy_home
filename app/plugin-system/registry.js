import { defineAsyncComponent } from 'vue';
import { SLOTS } from './slots';
import StructuredData from '~/components/plugins/seo/StructuredData.vue';

/**
 * 前端插件注册表（Vue 版）。
 *
 * 这里只负责一件事：**插件 id → 它往哪些插槽里渲染什么组件**。
 * 插件叫什么名字、有什么设置项、能执行什么动作，全部由后端 /plugins 端点下发
 * （唯一真源是 backend/rust/src/data/catalog.json）。两边各写一份元数据必然会漂移，
 * 所以这里刻意不抄。
 *
 * 一个插件可以同时贡献多个插槽，也可以只做后端的事（如数据库维护）——
 * 后者在这里没有条目，装上之后由插件页的「动作」按钮驱动。
 *
 * 包体与按需加载：除 StructuredData（走 useHead 同构注入 <head>，需随 SSR 同步就绪）
 * 之外，组件一律用 defineAsyncComponent 动态 import —— 以前 29 个组件静态打进共享
 * chunk，无论插件有没有启用，每个公开页与后台编辑器都要下载并执行。改成懒加载后，
 * 只有「已启用且插槽真正渲染」的插件才会拉取自己的小 chunk；外层 <ClientOnly> 与
 * <PluginBoundary> 原样保留，加载与渲染失败隔离行为不变。
 *
 * 新增插槽请先加到 slots.js；下面会校验插槽名，拼错的话构建时就会抛错，
 * 而不是安静地永远不渲染。
 */
const DEFINITIONS = [
  // 内容增强
  { id: 'reading-time', slots: { [SLOTS.postBefore]: defineAsyncComponent(() => import('~/components/plugins/content/ReadingTime.vue')) } },
  { id: 'table-of-contents', slots: { [SLOTS.postBefore]: defineAsyncComponent(() => import('~/components/plugins/content/TableOfContents.vue')) } },
  { id: 'related-posts', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/RelatedPosts.vue')) } },
  { id: 'image-lightbox', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/ImageLightbox.vue')) } },
  { id: 'code-copy', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/CodeCopy.vue')) } },
  { id: 'post-navigation', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/PostNavigation.vue')) } },
  { id: 'external-link-icon', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/ExternalLinkIcon.vue')) } },
  { id: 'callout-blocks', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/CalloutBlocks.vue')) } },
  { id: 'print-friendly', slots: { [SLOTS.layoutBottom]: defineAsyncComponent(() => import('~/components/plugins/content/PrintFriendly.vue')) } },
  { id: 'code-line-numbers', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/CodeLineNumbers.vue')) } },
  { id: 'code-language-badge', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/CodeLanguageBadge.vue')) } },
  { id: 'table-scroll', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/TableScroll.vue')) } },
  { id: 'heading-anchors', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/content/HeadingAnchors.vue')) } },

  // 性能与阅读体验
  { id: 'reading-progress', slots: { [SLOTS.layoutBottom]: defineAsyncComponent(() => import('~/components/plugins/experience/ReadingProgress.vue')) } },
  { id: 'back-to-top', slots: { [SLOTS.layoutBottom]: defineAsyncComponent(() => import('~/components/plugins/experience/BackToTop.vue')) } },
  { id: 'announcement-bar', slots: { [SLOTS.layoutTop]: defineAsyncComponent(() => import('~/components/plugins/experience/AnnouncementBar.vue')) } },
  { id: 'lazy-images', slots: { [SLOTS.layoutBottom]: defineAsyncComponent(() => import('~/components/plugins/experience/ImageLazyLoad.vue')) } },
  { id: 'font-size-control', slots: { [SLOTS.layoutBottom]: defineAsyncComponent(() => import('~/components/plugins/experience/FontSizeControl.vue')) } },
  { id: 'reading-position-restore', slots: { [SLOTS.postBefore]: defineAsyncComponent(() => import('~/components/plugins/experience/ReadingPositionRestore.vue')) } },
  { id: 'reading-density', slots: { [SLOTS.layoutBottom]: defineAsyncComponent(() => import('~/components/plugins/experience/ReadingDensity.vue')) } },
  { id: 'keyboard-shortcuts', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/experience/KeyboardShortcuts.vue')) } },
  { id: 'focus-mode', slots: { [SLOTS.layoutBottom]: defineAsyncComponent(() => import('~/components/plugins/experience/FocusMode.vue')) } },

  // SEO 与分享
  { id: 'structured-data', ssr: true, slots: { [SLOTS.postAfter]: StructuredData } },
  { id: 'breadcrumbs', slots: { [SLOTS.postBefore]: defineAsyncComponent(() => import('~/components/plugins/seo/Breadcrumbs.vue')) } },
  { id: 'seo-audit', slots: { [SLOTS.postEditorSidebar]: defineAsyncComponent(() => import('~/components/plugins/seo/SeoAudit.vue')) } },
  { id: 'image-alt-audit', slots: { [SLOTS.postEditorSidebar]: defineAsyncComponent(() => import('~/components/plugins/seo/ImageAltAudit.vue')) } },
  { id: 'floating-share', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/seo/FloatingShare.vue')) } },
  { id: 'og-image-fallback', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/seo/OgImageFallback.vue')) } },
  { id: 'outbound-nofollow', slots: { [SLOTS.postAfter]: defineAsyncComponent(() => import('~/components/plugins/seo/OutboundNofollow.vue')) } },

  // 安全与运维（评论验证码与维护模式之外都是纯后端插件：钩子、动作或定时任务）
  { id: 'comment-captcha', slots: { [SLOTS.commentForm]: defineAsyncComponent(() => import('~/components/plugins/ops/CommentCaptcha.vue')) } },
  { id: 'maintenance-mode', slots: { [SLOTS.layoutTop]: defineAsyncComponent(() => import('~/components/plugins/ops/MaintenanceMode.vue')) } },
];

const VALID_SLOTS = new Set(Object.values(SLOTS));

/** slot → [{ pluginId, Component, ssr }]，按注册顺序渲染。 */
const slotMap = new Map();

/** plugin id → 定义（排查用）。 */
const definitionMap = new Map();

for (const definition of DEFINITIONS) {
  const { id, slots = {}, ssr = false } = definition;

  if (!id) {
    throw new Error('插件注册项缺少 id');
  }
  if (definitionMap.has(id)) {
    throw new Error(`插件 id 重复：${id}`);
  }
  definitionMap.set(id, definition);

  for (const [slot, Component] of Object.entries(slots)) {
    if (!VALID_SLOTS.has(slot)) {
      // 拼错的插槽名不会有任何报错，只会永远不渲染 —— 那是最难查的一类问题
      throw new Error(`插件「${id}」声明了未知插槽「${slot}」，可用插槽见 app/plugin-system/slots.js`);
    }
    if (!slotMap.has(slot)) slotMap.set(slot, []);
    slotMap.get(slot).push({ pluginId: id, Component, ssr });
  }
}

/** 取某个插槽上的全部贡献。 */
export function getSlotContributions(slot) {
  return slotMap.get(slot) || [];
}

/** 取某个插件的定义。 */
export function getPluginDefinition(id) {
  return definitionMap.get(id) || null;
}

/** 所有在前端有实现的插件 id。 */
export const CLIENT_PLUGIN_IDS = [...definitionMap.keys()];

export { SLOTS };
