import { menusAPI } from '~/services/api';

/**
 * 前台导航菜单。
 *
 * 旧版 PublicHeader 读的是 localStorage['happyhome_menus']，而全仓库没有任何
 * 一处写这个键（迁移方案里记录的既有 bug）—— 菜单永远是空的。现在改从
 * menus API 取（匿名可读），导航链接因此也能进 SSR 首屏 HTML。
 */
export function useMenus() {
  const { data, status, error, refresh } = useAsyncData(
    'menus',
    async () => {
      const res = await menusAPI.getAll();
      return res?.data || [];
    },
    { default: () => [] }
  );

  const headerMenu = computed(() => {
    const menus = data.value || [];
    return menus.find((m) => m.location === 'header') || null;
  });

  return { menus: data, headerMenu, isLoading: computed(() => status.value === 'pending'), error, refresh };
}
