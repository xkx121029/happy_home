import { pluginsAPI } from '~/services/api';

/**
 * 插件状态 —— 全站共享「哪些插件开着、各自的配置是什么」。
 *
 * 数据来自 GET /plugins，同一个端点按身份返回不同内容：
 *   访客    只有「已启用且影响前台」的插件（前台据此渲染插槽）
 *   管理员  已安装的全部插件，含停用的（后台插件页据此渲染列表与开关）
 *
 * 因此判断「是否启用」必须显式看 enabled 字段，不能拿「在不在返回列表里」当依据 ——
 * 对管理员来说停用的插件也在列表里。这是这套东西最容易写错的一处。
 *
 * 插件配置由后端按 schema 补齐默认值后下发，前端不抄一份默认值，
 * 否则改了后端默认值而前端仍用旧的，两边算出来的结果会不一致。
 */
export function usePlugins() {
  const { data, status, error, refresh } = useAsyncData(
    'plugins',
    async () => {
      const res = await pluginsAPI.getAll();
      return {
        plugins: res?.data || [],
        // 分类标签只在管理员的响应里（访客不需要），但一次取回来放在这里，
        // 后台插件页与市场页就不用各拉一次
        categories: res?.categories || [],
      };
    },
    { default: () => ({ plugins: [], categories: [] }) }
  );

  // computed 内部建索引，避免每次调用都产生新的 Map
  const enabledMap = computed(() => {
    const map = new Map();
    for (const plugin of data.value.plugins || []) {
      if (plugin.enabled !== false) map.set(plugin.id, plugin.config || {});
    }
    return map;
  });

  return {
    plugins: computed(() => data.value.plugins || []),
    categories: computed(() => data.value.categories || []),
    isLoading: computed(() => status.value === 'pending'),
    error,
    refresh,
    isEnabled: (id) => enabledMap.value.has(id),
    getConfig: (id) => enabledMap.value.get(id) || {},
  };
}

/**
 * 读某个插件的配置。插件组件都用它取设置，不要在组件里自己拼默认值。
 * 插件未启用时返回空对象 —— 未启用的插件组件本来也不会被渲染，
 * 这个兜底只是为了让它不会读到 undefined。
 */
export function usePluginConfig(pluginId) {
  return usePlugins().getConfig(pluginId);
}
