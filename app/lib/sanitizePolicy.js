/**
 * HTML 净化白名单 —— 客户端（DOMPurify）与服务端（sanitize-html）共用的一份常量。
 *
 * 两边各写一份必然会漂移：某天客户端放开了 video、服务端不知道，
 * 同一篇文章 SSR 出来的 HTML 和 hydration 后的不一致。所以标签与属性
 * 只在这一处声明，两套实现都从这里取。
 */

// 富文本编辑器会产出的标签集合；DOMPurify 默认白名单已覆盖大部分，
// 这里显式放开表格、代码块与媒体相关的标签，避免正常内容被误删。
export const ALLOWED_TAGS = [
  'p', 'br', 'hr', 'span', 'div',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'mark', 'sub', 'sup', 'small',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'blockquote', 'pre', 'code', 'kbd', 'samp',
  'a', 'img', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  'video', 'audio', 'source', 'iframe',
];

export const ALLOWED_ATTR = [
  'href', 'title', 'target', 'rel',
  'src', 'alt', 'width', 'height', 'loading',
  'class', 'id', 'colspan', 'rowspan', 'start', 'reversed',
  'controls', 'poster', 'allowfullscreen', 'frameborder', 'allow',
];

export const FORBID_TAGS = [
  'script', 'style', 'form', 'input', 'button', 'select', 'textarea',
  'object', 'embed', 'link', 'meta', 'base',
];

export const FORBID_ATTR = ['onerror', 'onload', 'onclick', 'style', 'formaction', 'srcdoc'];
