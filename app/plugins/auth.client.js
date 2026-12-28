import { remove, STORAGE_KEYS } from '~/lib/storage';
import { setUnauthorizedHandler } from '~/lib/http';
import { initTheme } from '~/composables/useTheme';
import { useAuthStore } from '~/stores/auth';

/**
 * 浏览器端认证引导：应用装配时校验一次本地 token。
 *
 * 顺带清理历史遗留的本地鉴权标记（isLoggedIn / currentUser）——
 * 现在鉴权只信 /auth/me 的校验结果。
 */
export default defineNuxtPlugin(async () => {
  remove(STORAGE_KEYS.isLoggedIn);
  remove(STORAGE_KEYS.currentUser);
  initTheme();

  const authStore = useAuthStore();
  setUnauthorizedHandler((payload) => authStore.handleUnauthorized(payload));

  // SSR 公开页首屏是匿名快照：若此时先校验 token 再 mount，客户端头部/设置
  // 会与服务端 DOM 不一致而触发 hydration mismatch。等 app:mounted 之后再补全登录态。
  const hydratingSSR = Boolean(document.querySelector('#__nuxt')?.childElementCount);
  if (hydratingSSR) {
    useNuxtApp().hook('app:mounted', () => { authStore.bootstrap(); });
  } else {
    await authStore.bootstrap();
  }
});
