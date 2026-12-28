import DOMPurify from 'dompurify';
import { ALLOWED_TAGS, ALLOWED_ATTR, FORBID_TAGS, FORBID_ATTR } from './sanitizePolicy';
import { contentToPlainText, looksLikeHtml } from './markdown';

/**
 * HTML / CSS 净化 —— 全站唯一入口。
 *
 * 项目里原有 7 处 dangerouslySetInnerHTML，其中 6 处完全没有处理，
 * 唯一处理的那处是自研的「黑名单删除式」过滤：先删掉一批危险标签，再删掉
 * on* 事件属性。黑名单天然会漏（漏掉的标签、属性、协议、畸形嵌套都能绕过），
 * 而且它没处理 style 里的 url()、SVG 内的 script 等变体。
 * 这里改用 DOMPurify 的白名单实现。
 *
 * 本文件是**客户端**实现：dompurify 依赖浏览器 DOM，在 Node 下 sanitize 是
 * undefined（批次 1 实测确认）。SSR 页面走 Nuxt 插件注入的同名实现
 * （app/plugins/sanitize.server.js，用 sanitize-html），标签与属性白名单
 * 两边共用 sanitizePolicy.js，保证 SSR HTML 与 hydration 后一致。
 */

export function sanitizeHtml(dirty) {
  if (!dirty) return '';
  return DOMPurify.sanitize(String(dirty), {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS,
    FORBID_ATTR,
  });
}

/**
 * 纯文本净化 —— 用于标题、摘要等不该含标签的字段。
 */
export function sanitizeText(dirty) {
  if (!dirty) return '';
  return DOMPurify.sanitize(String(dirty), { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
}

/**
 * 自定义 CSS 净化。站点外观设置允许管理员填写 CSS，而 <style> 里的内容
 * 不受 DOMPurify 管辖，所以单独处理：剔除能引入外部资源或触发表达式求值的写法，
 * 保留正常的选择器与属性声明。
 */
export function sanitizeCss(css) {
  if (!css) return '';
  return String(css)
    // IE 时代的表达式求值
    .replace(/expression\s*\(/gi, '')
    // 内联脚本协议
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    // 只允许图片类 data URI，其余（尤其 text/html）一律去掉
    .replace(/data\s*:(?!image\/(png|jpe?g|gif|webp|svg\+xml))/gi, '')
    // @import 会悄悄拉取第三方样式表
    .replace(/@import[^;]*;?/gi, '')
    // 老版本浏览器用 behavior 绑定脚本
    .replace(/behavior\s*:/gi, '');
}

/**
 * 把富文本内容压成纯文本摘要，用于列表页的 excerpt 展示。
 */
export function htmlToPlainText(html, maxLength = 0) {
  return contentToPlainText(html, maxLength);
}

/**
 * HTML → 带换行结构的纯文本，返回按行切好的数组。
 *
 * 不能直接用 htmlToPlainText：它把 `\s+` 全压成空格，整篇正文会变成一行，
 * 行级 diff 就退化成「整段替换」，对比视图也就没意义了。
 * 这里把块级标签换成换行、行内标签直接去掉，保留段落结构。
 */
export function htmlToLines(html) {
  if (!html) return [];
  // Markdown 原文按行切分即可，避免把 # / ** 等标记带进 diff 对比
  if (!looksLikeHtml(html)) {
    return String(html).split('\n').map((line) => line.trim()).filter(Boolean);
  }

  return String(html)
    .replace(
      /<\s*\/?\s*(br|p|div|h[1-6]|li|ul|ol|blockquote|pre|tr|table|figure|figcaption|section|article)\b[^>]*>/gi,
      '\n'
    )
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    // &amp; 必须最后解，否则 &amp;lt; 会被解成 < 而不是 &lt;
    .replace(/&amp;/gi, '&')
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter((line) => line.length > 0);
}

export default sanitizeHtml;