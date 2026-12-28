/**
 * HTTP 基址注入 —— 必须在任何数据请求发生之前运行，所以排在最前（00 前缀）。
 *
 * 服务端 SSR 需要绝对地址（Node 的 fetch 不认相对路径），浏览器走同源相对路径。
 * token 仍然只在浏览器存在（见 app/lib/http.js），SSR 请求天然匿名，
 * 与「公开页 SSR 一律匿名请求」的约定一致。
 */
import { configureHttpBase } from '~/lib/http';

export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig();
  const base = import.meta.server
    ? `${config.backendOrigin}${config.public.apiBase}`
    : config.public.apiBase;
  const unversionedBase = import.meta.server
    ? `${config.backendOrigin}${config.public.apiUnversioned}`
    : config.public.apiUnversioned;

  configureHttpBase({ base, unversionedBase });

  // 供 Pinia 领域 store 在数据变更后精确失效公开页的 useAsyncData 缓存
  if (import.meta.client) {
    globalThis.__hhRefreshNuxtData = (keys) => refreshNuxtData(keys);
  }
});
