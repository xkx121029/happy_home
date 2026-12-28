import { settingsAPI } from '~/services/api';
import { useAuthStore } from '~/stores/auth';

/**
 * 站点设置共享数据源。
 *
 * - SSR 首屏与客户端共享 useAsyncData 缓存（同 key 去重）；
 * - 登录状态或 token 存在与否改变时自动重新拉取，避免访客从公开页 SPA 进入后台后
 *   仍复用「仅含公开白名单键」的旧设置对象；
 * - 同时导出 update 与历史调用名 updateSettings（此前 5 个设置页因此运行时崩溃）。
 */
export function useSiteSettings() {
  const authStore = useAuthStore();
  const route = useRoute();
  // 公开 SSR 页始终使用匿名设置快照；只有进入后台 SPA 且已登录时才需要
  // 重新拉取含后台字段的全量设置，避免 hydration 期间数据集合切换引发 DOM 不一致。
  const needsAdminSettings = computed(
    () => import.meta.client && authStore.isAuthenticated && route.path.startsWith('/admin')
  );

  const { data, status, error, refresh } = useAsyncData(
    'settings',
    async () => {
      const res = await settingsAPI.getAll();
      return res?.data || {};
    },
    {
      default: () => ({}),
      watch: [needsAdminSettings],
    }
  );

  async function update(patch) {
    const res = await settingsAPI.update(patch);
    const next = res?.data || {};
    data.value = { ...data.value, ...patch, ...next };
    return res;
  }

  return {
    settings: data,
    isLoading: computed(() => status.value === 'pending'),
    error,
    refresh,
    update,
    updateSettings: update,
  };
}
