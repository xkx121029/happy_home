/**
 * 同构 Markdown 解析 —— 服务端（Nitro）与浏览器共用同一份实现。
 *
 * 文章正文以 Markdown 原文存储；历史文章是富文本编辑器产出的 HTML。
 * 为了平滑兼容两类内容，渲染入口统一走 contentToHtml()：
 *   - 识别为 HTML 的内容直接交给净化器；
 *   - 其余内容先由 marked 解析（GFM：表格、任务列表、删除线、自动链接），再交给净化器。
 * 安全边界仍在 sanitize 插件，本模块只负责「标记 → HTML」，不做安全承诺。
 */
import { marked } from 'marked';

marked.setOptions({
  gfm: true,
  breaks: false,
});

// 外链补安全属性；站内路径（/ 或 #）不强制新窗口打开。
const renderer = {
  link({ href, title, tokens }) {
    const text = this.parser.parseInline(tokens);
    const safeHref = String(href || '').replace(/"/g, '&quot;');
    const titleAttr = title ? ` title="${String(title).replace(/"/g, '&quot;')}"` : '';
    const external = /^https?:\/\//i.test(safeHref);
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${safeHref}"${titleAttr}${attrs}>${text}</a>`;
  },
  image({ href, title, text }) {
    const safeHref = String(href || '').replace(/"/g, '&quot;');
    const titleAttr = title ? ` title="${String(title).replace(/"/g, '&quot;')}"` : '';
    const alt = String(text || '').replace(/"/g, '&quot;');
    return `<img src="${safeHref}" alt="${alt}"${titleAttr} loading="lazy">`;
  },
  // GFM 任务列表默认输出 <input type="checkbox">，而全站净化白名单禁用了 input。
  // 渲染成语义化 span，既保留勾选状态又无需放宽安全策略。
  listitem({ text, task, checked }) {
    if (!task) return `<li>${text}</li>`;
    const box = checked
      ? '<span class="task-box is-checked" aria-hidden="true">✓</span>'
      : '<span class="task-box" aria-hidden="true"></span>';
    return `<li class="task-item">${box}<span>${text}</span></li>`;
  },
};

marked.use({ renderer });

const HTML_BLOCK_RE = /<\/?(p|div|h[1-6]|ul|ol|li|blockquote|pre|table|thead|tbody|tfoot|tr|td|th|section|article|figure|figcaption|hr|br|img|video|audio|iframe)\b[^>]*>/i;
const MARKDOWN_HINT_RE = /^\s*(#{1,6}\s|>\s|[-*+]\s|\d+[.)]\s|```|~~~|\[[^\]]+\]\([^)]+\)|!\[[^\]]*\]\([^)]+\))/m;

/**
 * 判断内容是否是旧版富文本编辑器产出的 HTML。
 * 只有当内容出现块级 HTML 标签、且不具备明显的 Markdown 行首语法时才判为 HTML，
 * 避免把 Markdown 里的行内 <kbd> 之类误判成整篇 HTML。
 */
export function looksLikeHtml(raw) {
  const text = String(raw || '').trim();
  if (!text) return false;
  return HTML_BLOCK_RE.test(text) && !MARKDOWN_HINT_RE.test(text);
}

/** Markdown（或旧 HTML）→ 未净化的 HTML，调用方必须再经 sanitizeHtml。 */
export function contentToHtml(raw) {
  const text = String(raw || '');
  if (!text.trim()) return '';
  if (looksLikeHtml(text)) return text;
  return marked.parse(text);
}

export function markdownToHtml(raw) {
  return marked.parse(String(raw || ''));
}

/** 内容 → 纯文本，供摘要、字数与阅读时长统计使用。 */
export function contentToPlainText(raw, maxLength = 0) {
  const html = contentToHtml(raw);
  const text = String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return maxLength > 0 && text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

/** 编辑器状态栏用的文本统计（中文字符 + 英文词）。 */
export function markdownStats(raw) {
  const text = String(raw || '');
  const lines = text ? text.split('\n').length : 0;
  const plain = contentToPlainText(text);
  const cjk = (plain.match(/[\u4e00-\u9fa5]/g) || []).length;
  const words = (plain.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[A-Za-z0-9_'-]+/g) || []).length;
  return { words: cjk + words, chars: plain.length, lines };
}

export default contentToHtml;
