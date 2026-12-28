import { ref, toValue, watch, onMounted, onBeforeUnmount } from 'vue';

/**
 * 单个数据资源的加载状态（支持 enabled 响应式条件、竞态序列保护与卸载取消）。
 *
 * fetcher 可接收可选参数 { signal }（原无参函数不受影响）：
 *   useResource(({ signal } = {}) => api.get({ signal }))
 */
export function useResource(fetcher, options = {}) {
  const {
    enabled = true,
    initialData = null,
    select,
    deps = [],
    onError,
  } = options;

  const isEnabled = () => Boolean(toValue(enabled));
  const data = ref(initialData);
  const error = ref(null);
  const isLoading = ref(isEnabled());
  const isRefreshing = ref(false);

  let loadSeq = 0;
  let activeController = null;
  let started = false;

  async function load({ silent = false } = {}) {
    if (!isEnabled()) return undefined;
    const seq = ++loadSeq;
    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;

    if (silent) isRefreshing.value = true;
    else isLoading.value = true;
    error.value = null;

    try {
      const response = await fetcher({ signal: controller.signal });
      if (seq !== loadSeq) return undefined;
      const next = select ? select(response) : response?.data ?? response;
      data.value = next;
      return next;
    } catch (err) {
      if (err?.code === 'ABORTED' || controller.signal.aborted) return undefined;
      if (seq === loadSeq) {
        error.value = err;
        onError?.(err);
      }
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
    started = true;
    if (isEnabled()) load();
  });

  watch(
    () => [
      isEnabled(),
      ...deps.map((dep) => toValue(dep)),
    ],
    ([nowEnabled], [wasEnabled]) => {
      if (!started) return;
      if (!nowEnabled) {
        loadSeq += 1;
        activeController?.abort();
        isLoading.value = false;
        isRefreshing.value = false;
        return;
      }
      if (!wasEnabled || wasEnabled === undefined || deps.length) load();
    }
  );

  onBeforeUnmount(() => {
    loadSeq += 1;
    activeController?.abort();
  });

  return { data, error, isLoading, isRefreshing, refetch, setData: (v) => (data.value = v) };
}

export default useResource;
