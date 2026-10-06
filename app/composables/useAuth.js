import { authAPI, setAuthToken, getAuthToken } from '~/services/api';

/**
 * 认证状态 —— 全站唯一真源。
 *
 * 与旧 React AuthContext 相同的三条纪律：
 * 1. 鉴权只信 /auth/me 的校验结果，不信任何 localStorage 布尔标记；
 * 2. 用户信息只存在内存（useState），不落 localStorage；
 * 3. token 失效时 api 层收到 401 已把它清掉，这里只负责同步状态。
 *
 * SSR 期间一律未登录（服务端没有 token）；浏览器端的引导校验由
 * app/plugins/auth.client.js 在应用装配时执行一次。
 */
export function useAuth() {
  const user = useState('auth-user', () => null);
  const initializing = useState('auth-initializing', () => true);

  const isAuthenticated = computed(() => Boolean(user.value));

  async function login(credentials) {
    const response = await authAPI.login(credentials);
    setAuthToken(response.token);
    user.value = response.user || null;
    return response;
  }

  /**
   * 用已有 token 完成登录。注册与邮箱验证成功后，后端会直接返回一个 token，
   * 不能把它当成用户名密码再走一遍 /auth/login。
   */
  async function loginWithToken(token) {
    setAuthToken(token);
    try {
      const response = await authAPI.getMe();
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
  }

  /** 浏览器端引导：校验本地 token 是否仍然有效。 */
  async function bootstrap() {
    const token = getAuthToken();
    if (!token) {
      initializing.value = false;
      return;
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
  }

  return { user, isAuthenticated, initializing, login, loginWithToken, logout, bootstrap };
}
