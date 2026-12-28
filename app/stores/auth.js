import { ref, computed } from 'vue';
import { defineStore } from 'pinia';
import { authAPI, setAuthToken, getAuthToken } from '~/services/api';
import { resetSessionCaches } from './utils/sessionRegistry';

/**
 * 认证状态唯一真源（Pinia）。
 * 鉴权只认 /auth/me 校验结果；用户资料只放内存，token 按既有 localStorage 机制持久化。
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref(null);
  const initializing = ref(true);

  let bootPromise = null;

  const isAuthenticated = computed(() => Boolean(user.value));
  const roleLabel = computed(
    () =>
      ({ administrator: '管理员', editor: '编辑', author: '作者', contributor: '贡献者', subscriber: '订阅者' })[
        user.value?.role
      ] || '访客'
  );
  const displayName = computed(() => user.value?.displayName || user.value?.username || '未登录');

  async function login(credentials) {
    const response = await authAPI.login(credentials);
    setAuthToken(response.token);
    resetSessionCaches();
    user.value = response.user || null;
    return response;
  }

  async function loginWithToken(token) {
    setAuthToken(token);
    try {
      const response = await authAPI.getMe();
      resetSessionCaches();
      user.value = response.user || null;
      return response;
    } catch (error) {
      setAuthToken(null);
      user.value = null;
      throw error;
    }
  }

  function logout() {
    setAuthToken(null);
    user.value = null;
    initializing.value = false;
    resetSessionCaches();
  }

  /** 由 http 层在携带 token 的请求收到 401 时回调（登录接口密码错误除外）。 */
  function handleUnauthorized({ endpoint } = {}) {
    if (endpoint === '/auth/login') return;
    user.value = null;
    initializing.value = false;
    resetSessionCaches();

    if (import.meta.client && window.location.pathname.startsWith('/admin')) {
      const redirect = window.location.pathname + window.location.search;
      window.location.assign(`/login?redirect=${encodeURIComponent(redirect)}&reason=expired`);
    }
  }

  function bootstrap() {
    if (bootPromise) return bootPromise;
    bootPromise = (async () => {
      if (!getAuthToken()) {
        initializing.value = false;
        return null;
      }
      try {
        const response = await authAPI.getMe();
        user.value = response.user || null;
      } catch {
        setAuthToken(null);
        user.value = null;
      } finally {
        initializing.value = false;
      }
      return user.value;
    })().finally(() => {
      bootPromise = null;
    });
    return bootPromise;
  }

  return {
    user,
    initializing,
    isAuthenticated,
    roleLabel,
    displayName,
    login,
    loginWithToken,
    logout,
    handleUnauthorized,
    bootstrap,
  };
});
