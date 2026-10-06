/**
 * 单个数据资源的加载状态。
 *
 * 与旧 React 版 hooks/useResource.js 签名同构（{ data, error, isLoading,
 * isRefreshing, refetch, setData }），后台页面的翻译就是机械替换。
 * 管理后台全部 ssr:false，这里是纯客户端实现，不涉及 payload。
 *
 * @param {Function} fetcher 返回 Promise 的函数
 * @param {object}   options
 * @param {boolean}  [options.enabled=true]  条件请求（例如未登录时不请求）
 * @param {any}      [options.initialData]   首次渲染的占位值
 * @param {Function} [options.select]        把响应裁剪成想要的形状
 * @param {Array}    [options.deps=[]]       变化时自动重新请求（ref / getter 数组）
 * @param {Function} [options.onError]
 */
export function useResource(fetcher, options = {}) {
  const {
    enabled = true,
    initialData = null,
    select,
    deps = [],
    onError,
  } = options;

  const data = ref(initialData);
  const error = ref(null);
  const isLoading = ref(Boolean(enabled));
  const isRefreshing = ref(false);

  let loadSeq = 0;

  async function load({ silent = false } = {}) {
    const seq = ++loadSeq;
    if (silent) isRefreshing.value = true;
    else isLoading.value = true;
    error.value = null;

    try {
      const response = await fetcher();
      if (seq !== loadSeq) return undefined; // 已被更新的请求或卸载超越
      const next = select ? select(response) : response?.data ?? response;
      data.value = next;
      return next;
    } catch (err) {
      if (seq === loadSeq) error.value = err;
      onError?.(err);
      return undefined;
    } finally {
      if (seq === loadSeq) {
        isLoading.value = false;
        isRefreshing.value = false;
      }
    }
  }

  const refetch = () => load({ silent: true });

  onMounted(() => {
    if (enabled) load();
  });

  watch(
    () => deps.map((dep) => (isRef(dep) ? dep.value : typeof dep === 'function' ? dep() : dep)),
    () => {
      if (enabled) load();
    }
  );

  return { data, error, isLoading, isRefreshing, refetch, setData: (v) => (data.value = v) };
}

export default useResource;
