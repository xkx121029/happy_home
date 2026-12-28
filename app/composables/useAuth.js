import { storeToRefs } from 'pinia';
import { useAuthStore } from '~/stores/auth';

/**
 * 认证 composable 兼容层：底层已收敛到 Pinia auth store，保持既有调用签名。
 */
export function useAuth() {
  const store = useAuthStore();
  const { user, isAuthenticated, initializing, roleLabel, displayName } = storeToRefs(store);

  return {
    user,
    isAuthenticated,
    initializing,
    roleLabel,
    displayName,
    login: (...args) => store.login(...args),
    loginWithToken: (...args) => store.loginWithToken(...args),
    logout: () => store.logout(),
    bootstrap: () => store.bootstrap(),
  };
}
