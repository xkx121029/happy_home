import { settingsAPI } from '~/services/api';

/**
 * 站点设置 —— 全站共享，且要作用到 <head> 与 CSS 变量上。
 *
 * 数据经 useAsyncData('settings') 获取：SSR 首屏就带在 payload 里，
 * 客户端不会二次请求；同 key 的调用点共享同一份数据（Nuxt 按 key 去重）。
 *
 * 同一个端点，后端按身份决定返回哪些键：访客拿前台白名单（主题、
 * 自定义代码、统计 ID 都在里面），管理员拿全量。
 */
export function useSiteSettings() {
  const { data, status, error, refresh } = useAsyncData(
    'settings',
    async () => {
      const res = await settingsAPI.getAll();
      return res?.data || {};
    },
    { default: () => ({}) }
  );

  /** 后台设置页保存后用它把新值写回共享状态，不必整站 refetch。 */
  async function update(patch) {
    const res = await settingsAPI.update(patch);
    const next = res?.data || {};
    // 写回共享实例：所有引用同一 key 的组件立即看到新值
    data.value = next;
    return res;
  }

  return { settings: data, isLoading: computed(() => status.value === 'pending'), error, refresh, update };
}
