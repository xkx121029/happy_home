/**
 * 客户端净化实现（浏览器专用）。
 *
 * 与服务端实现（sanitize.server.js）共用 sanitizePolicy.js 的白名单，
 * 保证 SSR HTML 与 hydration 后一致。通过 provide 注入而不是直接 import，
 * 调用方才能用同一份代码在两种环境下拿到正确的实现。
 */
import { sanitizeHtml, sanitizeText } from '~/lib/sanitize';

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.provide('sanitizeHtml', sanitizeHtml);
  nuxtApp.provide('sanitizeText', sanitizeText);
});
