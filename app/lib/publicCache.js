/**
 * 通知 Nuxt 刷新指定 key 的 useAsyncData 缓存。
 * 桥接函数由 app/plugins/00.http.js 在客户端装配时注入，保持本模块可在 Node 单测中独立运行。
 */
export function invalidatePublicData(keys) {
  if (typeof globalThis.__hhRefreshNuxtData === 'function') {
    globalThis.__hhRefreshNuxtData(keys);
  }
}
