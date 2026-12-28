/**
 * 全站唯一的 HTTP 封装。
 *
 * 取代两套并存且互不知晓的实现：
 *   - services/api.js：简单 fetch，无超时、无重试、错误只保留 message
 *   - services/enhancedApi.js：有超时/重试/离线队列，但全项目只有一处动态引用，
 *     其余是死代码，而且离线队列的 key 与另外两处读写的地方对不上，
 *     队列永远不会被真正消费
 * 现在能力与实现都收敛在这里，services/api.js 只负责声明路径与方法。
 */
import { REQUEST_TIMEOUT } from './env';
import { STORAGE_KEYS, readRaw, remove } from './storage';

/**
 * 统一错误类型。相比原始 Error 多带了状态码与错误码，
 * 调用方可以据此区分「未授权」「校验失败」「网络不通」等情况。
 */
export class ApiError extends Error {
  constructor(message, { status = 0, code = 'UNKNOWN', details = null, isNetworkError = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.isNetworkError = isNetworkError;
  }
}

/*
 * 基址由 Nuxt 插件（app/plugins/00.http.js）在应用装配时注入：
 *   服务端  backendOrigin + /api/v1（内网直连，fetch 需要绝对地址）
 *   浏览器  /api/v1（同源相对路径，开发由 devProxy 转发，生产由 nginx 反代）
 *
 * 本文件保持框架无关，不 import 任何 Nuxt API —— admin 页、插件组件都直接用它。
 */
let configuredBase = null;
let configuredUnversionedBase = null;
let unauthorizedHandler = null;

// 并发相同只读请求合并为一个底层网络请求（无外部 signal 时启用）
const inflightGet = new Map();

export function configureHttpBase({ base, unversionedBase }) {
  configuredBase = base || null;
  configuredUnversionedBase = unversionedBase || configuredUnversionedBase || null;
}

/** 注册全局 401 处理器（由客户端认证插件注入，避免 http 层反向依赖 Vue/Pinia）。 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

function resolveBase(unversioned) {
  if (unversioned) {
    return configuredUnversionedBase || '/api';
  }
  return configuredBase || '/api/v1';
}

// token 缓存在模块内，避免每次都读 localStorage。
// 服务端没有 localStorage：SSR 发出的请求一律匿名，这正好与「公开页 SSR
// 一律匿名请求（后端对匿名只给已发布内容）」的约定一致。
let authToken = null;

export function setAuthToken(token) {
  authToken = token || null;
  if (typeof localStorage === 'undefined') return;
  if (token) {
    localStorage.setItem(STORAGE_KEYS.authToken, token);
  } else {
    remove(STORAGE_KEYS.authToken);
  }
}

export function getAuthToken() {
  if (!authToken && typeof localStorage !== 'undefined') {
    authToken = readRaw(STORAGE_KEYS.authToken, null);
  }
  return authToken;
}

function clearAuthState() {
  authToken = null;
  remove(STORAGE_KEYS.authToken);
  remove(STORAGE_KEYS.isLoggedIn);
}

const STATUS_CODE_MAP = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

// 只读且为网络错误/服务端错误时才重试：写操作重试可能造成重复提交
const RETRY_DELAYS = [300, 900];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function rawRequest(
  endpoint,
  { method = 'GET', body, headers = {}, auth = true, signal, unversioned = false, timeoutMs } = {}
) {
  const controller = new AbortController();
  // SSR 端更短的超时上限：后端不可达时避免浏览器首屏被长重试拖住十几秒
  const effectiveTimeout = timeoutMs || (typeof window === 'undefined' ? Math.min(REQUEST_TIMEOUT, 4500) : REQUEST_TIMEOUT);
  const timeoutId = setTimeout(() => controller.abort('timeout'), effectiveTimeout);

  // 外部传入的 signal 也要能取消（例如组件卸载）。
  // 请求结束后必须移除监听：长生命周期的 signal（如组件级 abort controller）
  // 若每次请求只 add 不 remove，会累积监听器（Node 还会触发 MaxListeners 告警）。
  let onExternalAbort = null;
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      onExternalAbort = () => controller.abort();
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const finalHeaders = { ...headers };
  if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getAuthToken();
    if (token) {
      finalHeaders.Authorization = `Bearer ${token}`;
    }
  }

  // 存活探针这类端点刻意不版本化，走不带版本号的基址
  const base = resolveBase(unversioned);

  try {
    const response = await fetch(`${base}${endpoint}`, {
      method,
      headers: finalHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await response.text();
    let payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { message: text };
      }
    }

    if (!response.ok) {
      // 401 说明 token 已失效：清掉它，避免后续请求继续带着废 token 空转。
      // 跳转登录交给路由守卫处理，这里不直接动 location。
      if (response.status === 401) {
        const hadAuthToken = Boolean(finalHeaders.Authorization);
        clearAuthState();
        // 登录接口本身的「密码错误 401」不触发会话过期跳转
        if (hadAuthToken && !endpoint.startsWith('/auth/login')) {
          unauthorizedHandler?.({ endpoint, hadAuthToken, status: 401 });
        }
      }
      throw new ApiError(payload?.message || `请求失败（HTTP ${response.status}）`, {
        status: response.status,
        code: payload?.error?.code || STATUS_CODE_MAP[response.status] || 'HTTP_ERROR',
        details: payload?.details || null,
      });
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;

    const externalAborted = Boolean(signal?.aborted);
    const timedOut = !externalAborted && error.name === 'AbortError';
    throw new ApiError(
      externalAborted
        ? '请求已取消'
        : timedOut
          ? '请求超时，请检查网络后重试'
          : '网络连接失败，请检查后端服务是否已启动',
      {
        code: externalAborted ? 'ABORTED' : timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
        isNetworkError: !externalAborted,
      }
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal && onExternalAbort) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function requestWithRetry(endpoint, options, method) {
  const retryable = method === 'GET';
  // 只重试网关/服务暂不可用（502–504）与网络瞬断；确定性 500 不再双倍放大尾延迟
  const delays = typeof window === 'undefined' ? [250] : RETRY_DELAYS;
  let lastError;

  for (let attempt = 0; attempt <= (retryable ? delays.length : 0); attempt += 1) {
    if (attempt > 0) {
      const jitter = Math.floor(Math.random() * 80);
      await sleep(delays[attempt - 1] + jitter);
    }
    if (options.signal?.aborted) {
      throw new ApiError('请求已取消', { code: 'ABORTED', isNetworkError: false });
    }
    try {
      return await rawRequest(endpoint, options);
    } catch (error) {
      lastError = error;
      if (error.code === 'ABORTED') throw error;
      const worthRetrying =
        error.isNetworkError || error.status === 502 || error.status === 503 || error.status === 504;
      if (!retryable || !worthRetrying) throw error;
    }
  }

  throw lastError;
}

export async function request(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const canDedupe = method === 'GET' && !options.signal && options.dedupe !== false;
  if (!canDedupe) return requestWithRetry(endpoint, options, method);

  const tokenPart = options.auth === false || !getAuthToken() ? 'anon' : 'auth';
  const key = `${options.unversioned ? 'v0' : 'v1'}:${endpoint}:${tokenPart}`;
  if (inflightGet.has(key)) return inflightGet.get(key);

  const promise = requestWithRetry(endpoint, options, method).finally(() => {
    inflightGet.delete(key);
  });
  inflightGet.set(key, promise);
  return promise;
}

export const http = {
  get: (endpoint, options) => request(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) => request(endpoint, { ...options, method: 'POST', body }),
  put: (endpoint, body, options) => request(endpoint, { ...options, method: 'PUT', body }),
  patch: (endpoint, body, options) => request(endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options) => request(endpoint, { ...options, method: 'DELETE' }),
};

export default http;