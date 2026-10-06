import { SLOTS } from './slots';

import ReadingTime from '~/components/plugins/content/ReadingTime.vue';
import TableOfContents from '~/components/plugins/content/TableOfContents.vue';
import RelatedPosts from '~/components/plugins/content/RelatedPosts.vue';
import ImageLightbox from '~/components/plugins/content/ImageLightbox.vue';
import CodeCopy from '~/components/plugins/content/CodeCopy.vue';
import PostNavigation from '~/components/plugins/content/PostNavigation.vue';
import ExternalLinkIcon from '~/components/plugins/content/ExternalLinkIcon.vue';
import CalloutBlocks from '~/components/plugins/content/CalloutBlocks.vue';
import PrintFriendly from '~/components/plugins/content/PrintFriendly.vue';
import CodeLineNumbers from '~/components/plugins/content/CodeLineNumbers.vue';
import CodeLanguageBadge from '~/components/plugins/content/CodeLanguageBadge.vue';
import TableScroll from '~/components/plugins/content/TableScroll.vue';
import HeadingAnchors from '~/components/plugins/content/HeadingAnchors.vue';
import ReadingProgress from '~/components/plugins/experience/ReadingProgress.vue';
import BackToTop from '~/components/plugins/experience/BackToTop.vue';
import AnnouncementBar from '~/components/plugins/experience/AnnouncementBar.vue';
import LazyImages from '~/components/plugins/experience/LazyImages.vue';
import FontSizeControl from '~/components/plugins/experience/FontSizeControl.vue';
import ReadingPositionRestore from '~/components/plugins/experience/ReadingPositionRestore.vue';
import ReadingDensity from '~/components/plugins/experience/ReadingDensity.vue';
import KeyboardShortcuts from '~/components/plugins/experience/KeyboardShortcuts.vue';
import FocusMode from '~/components/plugins/experience/FocusMode.vue';
import StructuredData from '~/components/plugins/seo/StructuredData.vue';
import Breadcrumbs from '~/components/plugins/seo/Breadcrumbs.vue';
import SeoAudit from '~/components/plugins/seo/SeoAudit.vue';
import ImageAltAudit from '~/components/plugins/seo/ImageAltAudit.vue';
import FloatingShare from '~/components/plugins/seo/FloatingShare.vue';
import OgImageFallback from '~/components/plugins/seo/OgImageFallback.vue';
import OutboundNofollow from '~/components/plugins/seo/OutboundNofollow.vue';
import CommentCaptcha from '~/components/plugins/ops/CommentCaptcha.vue';
import MaintenanceMode from '~/components/plugins/ops/MaintenanceMode.vue';

/**
 * 前端插件注册表（Vue 版）。
 *
 * 这里只负责一件事：**插件 id → 它往哪些插槽里渲染什么组件**。
 * 插件叫什么名字、有什么设置项、能执行什么动作，全部由后端 /plugins 端点下发
 * （唯一真源是 backend/src/plugins/catalog.js）。两边各写一份元数据必然会漂移，
 * 所以这里刻意不抄。
 *
 * 一个插件可以同时贡献多个插槽，也可以只做后端的事（如数据库维护）——
 * 后者在这里没有条目，装上之后由插件页的「动作」按钮驱动。
 *
 * 新增插槽请先加到 slots.js；下面会校验插槽名，拼错的话构建时就会抛错，
 * 而不是安静地永远不渲染。
 */
const DEFINITIONS = [
  // 内容增强
  { id: 'reading-time', slots: { [SLOTS.postBefore]: ReadingTime } },
  { id: 'table-of-contents', slots: { [SLOTS.postBefore]: TableOfContents } },
  { id: 'related-posts', slots: { [SLOTS.postAfter]: RelatedPosts } },
  { id: 'image-lightbox', slots: { [SLOTS.postAfter]: ImageLightbox } },
  { id: 'code-copy', slots: { [SLOTS.postAfter]: CodeCopy } },
  { id: 'post-navigation', slots: { [SLOTS.postAfter]: PostNavigation } },
  { id: 'external-link-icon', slots: { [SLOTS.postAfter]: ExternalLinkIcon } },
  { id: 'callout-blocks', slots: { [SLOTS.postAfter]: CalloutBlocks } },
  { id: 'print-friendly', slots: { [SLOTS.layoutBottom]: PrintFriendly } },
  { id: 'code-line-numbers', slots: { [SLOTS.postAfter]: CodeLineNumbers } },
  { id: 'code-language-badge', slots: { [SLOTS.postAfter]: CodeLanguageBadge } },
  { id: 'table-scroll', slots: { [SLOTS.postAfter]: TableScroll } },
  { id: 'heading-anchors', slots: { [SLOTS.postAfter]: HeadingAnchors } },

  // 性能与阅读体验
  { id: 'reading-progress', slots: { [SLOTS.layoutBottom]: ReadingProgress } },
  { id: 'back-to-top', slots: { [SLOTS.layoutBottom]: BackToTop } },
  { id: 'announcement-bar', slots: { [SLOTS.layoutTop]: AnnouncementBar } },
  { id: 'lazy-images', slots: { [SLOTS.layoutBottom]: LazyImages } },
  { id: 'font-size-control', slots: { [SLOTS.layoutBottom]: FontSizeControl } },
  { id: 'reading-position-restore', slots: { [SLOTS.postBefore]: ReadingPositionRestore } },
  { id: 'reading-density', slots: { [SLOTS.layoutBottom]: ReadingDensity } },
  { id: 'keyboard-shortcuts', slots: { [SLOTS.postAfter]: KeyboardShortcuts } },
  { id: 'focus-mode', slots: { [SLOTS.layoutBottom]: FocusMode } },

  // SEO 与分享
  { id: 'structured-data', slots: { [SLOTS.postAfter]: StructuredData } },
  { id: 'breadcrumbs', slots: { [SLOTS.postBefore]: Breadcrumbs } },
  { id: 'seo-audit', slots: { [SLOTS.postEditorSidebar]: SeoAudit } },
  { id: 'image-alt-audit', slots: { [SLOTS.postEditorSidebar]: ImageAltAudit } },
  { id: 'floating-share', slots: { [SLOTS.postAfter]: FloatingShare } },
  { id: 'og-image-fallback', slots: { [SLOTS.postAfter]: OgImageFallback } },
  { id: 'outbound-nofollow', slots: { [SLOTS.postAfter]: OutboundNofollow } },

  // 安全与运维（评论验证码与维护模式之外都是纯后端插件：钩子、动作或定时任务）
  { id: 'comment-captcha', slots: { [SLOTS.commentForm]: CommentCaptcha } },
  { id: 'maintenance-mode', slots: { [SLOTS.layoutTop]: MaintenanceMode } },
];

const VALID_SLOTS = new Set(Object.values(SLOTS));

/** slot → [{ pluginId, Component }]，按注册顺序渲染。 */
const slotMap = new Map();

/** plugin id → 定义（排查用）。 */
const definitionMap = new Map();

for (const definition of DEFINITIONS) {
  const { id, slots = {} } = definition;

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
    slotMap.get(slot).push({ pluginId: id, Component });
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
