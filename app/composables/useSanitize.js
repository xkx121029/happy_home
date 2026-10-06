/**
 * 净化函数的同构入口。
 *
 * 实际实现由 Nuxt 插件按运行端注入：
 *   服务端  app/plugins/sanitize.server.js（sanitize-html）
 *   浏览器  app/plugins/sanitize.client.js（DOMPurify）
 * 两边共用 sanitizePolicy.js 的白名单。
 *
 * CSS 净化是纯字符串替换，无需 DOM，直接用 lib 里的实现。
 */
import { sanitizeCss } from '~/lib/sanitize';

export function useSanitize() {
  const nuxtApp = useNuxtApp();
  return {
    html: nuxtApp.$sanitizeHtml,
    text: nuxtApp.$sanitizeText,
    css: sanitizeCss,
  };
}
