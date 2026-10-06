import { remove, STORAGE_KEYS } from '~/lib/storage';

/**
 * 浏览器端认证引导：应用装配时校验一次本地 token。
 *
 * 顺带清理历史遗留的本地鉴权标记（isLoggedIn / currentUser）——
 * 现在鉴权只信 /auth/me 的校验结果。
 */
export default defineNuxtPlugin(async () => {
  remove(STORAGE_KEYS.isLoggedIn);
  remove(STORAGE_KEYS.currentUser);

  const { bootstrap } = useAuth();
  await bootstrap();
});
