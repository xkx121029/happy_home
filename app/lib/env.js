/**
 * 环境配置的唯一读取点。
 *
 * 原来 api.js 与 enhancedApi.js 各自硬编码了 http://localhost:3002/api，
 * 部署到任何其它机器上都会全站请求失败。
 *
 * API 基址不再在这里读：它由 Nuxt 插件按运行端注入（见 app/lib/http.js 的
 * configureHttpBase）。这里只保留与「请求行为」相关的常量。
 *
 * 注意 import.meta.env 的读法必须整体兜底：客户端构建是 Vite，有 import.meta.env；
 * 服务端构建是 Nitro（rollup），该对象不存在 —— 直接链式取值会在模块加载时
 * 就抛 TypeError，整个 SSR 全挂。Nuxt 侧的等价物是 import.meta.dev。
 */

function readViteEnv(key) {
  try {
    return import.meta.env?.[key];
  } catch {
    return undefined;
  }
}

// 少数端点（如下载备份）由浏览器直接打开，仍然需要知道基址；
// 浏览器端永远走同源相对路径，与旧构建一致。
export const API_BASE_URL = readViteEnv('VITE_API_BASE_URL') || '/api/v1';
export const API_UNVERSIONED_URL = readViteEnv('VITE_API_UNVERSIONED_URL') || '/api';

export const IS_DEV = import.meta.dev ?? Boolean(readViteEnv('DEV'));
export const IS_PROD = !IS_DEV;

// 请求超时（毫秒）
export const REQUEST_TIMEOUT = Number(readViteEnv('VITE_REQUEST_TIMEOUT')) || 15000;
