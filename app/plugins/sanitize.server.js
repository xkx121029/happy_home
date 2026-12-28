/**
 * 服务端净化实现（Nitro 专用）。
 *
 * 文件名带 .server 后缀：Nuxt 保证它只进服务端构建，客户端 bundle 里不存在。
 * dompurify 依赖浏览器 DOM（Node 下 sanitize 为 undefined，批次 1 实测），
 * 所以服务端必须换一个无 DOM 依赖的实现。sanitize-html 是纯 JS，不需要 jsdom。
 *
 * 标签与属性白名单与客户端共用 sanitizePolicy.js，两边产出才会一致。
 */
import sanitizeHtmlLib from 'sanitize-html';
import { ALLOWED_TAGS, ALLOWED_ATTR } from '~/lib/sanitizePolicy';
import { contentToHtml } from '~/lib/markdown';

const SCHEMES = ['http', 'https', 'mailto', 'tel'];

export function sanitizeHtml(dirty) {
  if (!dirty) return '';
  return sanitizeHtmlLib(contentToHtml(dirty), {
    allowedTags: ALLOWED_TAGS,
    // sanitize-html 按标签名建索引，「对所有标签生效」用 * 表示
    allowedAttributes: { '*': ALLOWED_ATTR },
    allowedSchemes: SCHEMES,
    allowProtocolRelative: false,
    // script / style 之类连同内容一起丢，而不是只剥标签留下正文
    disallowedTagsMode: 'discard',
  });
}

export function sanitizeText(dirty) {
  if (!dirty) return '';
  // 空白名单 = 只保留文本内容，等价于 DOMPurify 的 { ALLOWED_TAGS: [] }
  return sanitizeHtmlLib(String(dirty), { allowedTags: [], allowedAttributes: {} });
}

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.provide('sanitizeHtml', sanitizeHtml);
  nuxtApp.provide('sanitizeText', sanitizeText);
});
