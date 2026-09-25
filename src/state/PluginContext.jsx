import { createContext, useContext, useMemo } from 'react';
import { useResource } from '../hooks/useResource';
import { pluginsAPI } from '../services/api';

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
const PluginContext = createContext(null);

export function PluginProvider({ children }) {
  const { data, isLoading, error, refetch } = useResource(
    () => pluginsAPI.getAll(),
    {
      initialData: { plugins: [], categories: [] },
      // 分类标签只在管理员的响应里（访客不需要），但一次取回来放在这里，
      // 后台插件页与市场页就不用各拉一次
      select: (res) => ({ plugins: res?.data || [], categories: res?.categories || [] }),
    }
  );
  const value = useMemo(() => {
    // 在 useMemo 内部取，而不是外面先算好两个数组：
    // 那样每次渲染都会产生新的数组引用，依赖数组必然每轮都变，记忆化就白做了
    const plugins = data?.plugins || [];
    const categories = data?.categories || [];

    const enabled = new Map();
    for (const plugin of plugins) {
      if (plugin.enabled !== false) enabled.set(plugin.id, plugin.config || {});
    }

    return {
      plugins,
      categories,
      isLoading,
      error,
      refresh: refetch,
      enabledIds: [...enabled.keys()],
      isEnabled: (id) => enabled.has(id),
      getConfig: (id) => enabled.get(id) || {},
    };
  }, [data, isLoading, error, refetch]);

  return <PluginContext.Provider value={value}>{children}</PluginContext.Provider>;
}

export function usePlugins() {
  const context = useContext(PluginContext);
  if (!context) {
    throw new Error('usePlugins must be used within a PluginProvider');
  }
  return context;
}

/**
 * 读某个插件的配置。插件组件都用它取设置，不要在组件里自己拼默认值。
 * 插件未启用时返回空对象 —— 未启用的插件组件本来也不会被渲染，
 * 这个兜底只是为了让它不会读到 undefined。
 */
export function usePluginConfig(pluginId) {
  return usePlugins().getConfig(pluginId);
}
