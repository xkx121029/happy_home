import { ref, computed } from 'vue';
import { registerSessionReset } from './sessionRegistry';

/**
 * 领域列表资源的通用缓存与 CRUD 切片（Pinia setup store 内部使用）。
 *
 * - TTL 内复用缓存，过期按需后台静默刷新（stale-while-revalidate 体验）；
 * - 并发 ensureLoaded 共享同一个 Promise；
 * - 编辑场景支持 fetchEntity(id) 单条拉取，不再为找一篇记录下载全表；
 * - 会话重置时递增 generation，使尚未返回的在途请求无法污染新会话状态。
 */
export function createSlice({
  fetchAll,
  fetchOne,
  create: createApi,
  update: updateApi,
  remove: removeApi,
  ttl = 45_000,
  detailTtl = 30_000,
  onMutate,
  mergeCreate,
  mergeUpdate,
  mergeDelete,
}) {
  const items = ref([]);
  const status = ref('idle'); // idle | pending | success | error
  const error = ref(null);
  const lastSyncedAt = ref(0);

  let inFlight = null;
  let generation = 0;
  const detailCache = new Map();
  const detailInFlight = new Map();

  const isLoading = computed(() => status.value === 'pending' && items.value.length === 0);
  const isRefreshing = computed(() => status.value === 'pending' && items.value.length > 0);
  const loaded = computed(() => lastSyncedAt.value > 0);

  async function load({ force = false } = {}) {
    if (!fetchAll) return items.value;
    if (!force && loaded.value && Date.now() - lastSyncedAt.value < ttl) return items.value;
    if (inFlight) return inFlight;

    const gen = generation;
    status.value = 'pending';
    error.value = null;

    const promise = (async () => {
      try {
        const response = await fetchAll();
        if (gen !== generation) return items.value;
        items.value = Array.isArray(response?.data) ? response.data : [];
        lastSyncedAt.value = Date.now();
        status.value = 'success';
        return items.value;
      } catch (err) {
        if (gen === generation) {
          error.value = err;
          status.value = 'error';
        }
        // 列表加载失败由页面 error ref 呈现，不制造未捕获 Promise rejection
        return items.value;
      } finally {
        if (inFlight === promise) inFlight = null;
      }
    })();

    inFlight = promise;
    return promise;
  }

  const ensureLoaded = (options = {}) => load(options);
  const refresh = () => load({ force: true });

  async function fetchEntity(id, { force = false } = {}) {
    const key = String(id);
    const cached = detailCache.get(key);
    if (!force && cached && Date.now() - cached.at < detailTtl) return cached.entity;

    if (!fetchOne) {
      await load();
      return items.value.find((item) => String(item.id) === key) || null;
    }
    if (detailInFlight.has(key)) return detailInFlight.get(key);

    const gen = generation;
    const promise = (async () => {
      try {
        const response = await fetchOne(id);
        const entity = response?.data ?? response ?? null;
        if (gen !== generation) return entity;
        if (entity) {
          detailCache.set(key, { entity, at: Date.now() });
          // 列表未加载时不把单条详情塞成「全量列表」的第一行
          if (lastSyncedAt.value > 0) upsertLocal(entity);
        }
        return entity;
      } finally {
        detailInFlight.delete(key);
      }
    })();

    detailInFlight.set(key, promise);
    return promise;
  }

  function upsertLocal(entity, preferred = null) {
    if (!entity?.id) return;
    const index = items.value.findIndex((item) => item.id === entity.id);
    if (index >= 0) {
      const next = [...items.value];
      next[index] = { ...next[index], ...(preferred || {}), ...entity };
      items.value = next;
    } else {
      items.value = [entity, ...items.value];
    }
    detailCache.set(String(entity.id), { entity, at: Date.now() });
  }

  async function createEntity(payload) {
    if (!createApi) throw new Error('当前资源不支持创建');
    const response = await createApi(payload);
    const raw = response?.data ?? response;
    const entity = mergeCreate ? mergeCreate(raw, payload, response) : raw;
    if (entity?.id) {
      detailCache.set(String(entity.id), { entity, at: Date.now() });
      items.value = [entity, ...items.value.filter((item) => item.id !== entity.id)];
    }
    lastSyncedAt.value = 0; // 关联实体（如分类计数）可能已变化，下次挂载按需校验
    onMutate?.('create', entity, payload);
    return entity;
  }

  async function updateEntity(id, patch) {
    if (!updateApi) throw new Error('当前资源不支持更新');
    const response = await updateApi(id, patch);
    const raw = response?.data ?? response ?? {};
    const previous = items.value.find((item) => item.id === id) || {};
    const merged = mergeUpdate
      ? mergeUpdate(previous, raw, patch, response)
      : { ...previous, ...patch, ...raw };
    if (previous.id !== undefined) upsertLocal(merged, patch);
    else {
      // 列表未加载时只更新详情缓存，不为单条编辑拉全表
      detailCache.set(String(id), { entity: merged, at: Date.now() });
    }
    onMutate?.('update', merged, patch);
    return merged;
  }

  async function removeEntity(id) {
    if (!removeApi) throw new Error('当前资源不支持删除');
    const response = await removeApi(id);
    items.value = mergeDelete ? mergeDelete(items.value, id) : items.value.filter((item) => item.id !== id);
    detailCache.delete(String(id));
    onMutate?.('delete', { id }, null, response);
    return response;
  }

  function patchLocal(id, patch) {
    items.value = items.value.map((item) => (item.id === id ? { ...item, ...patch } : item));
    const cached = detailCache.get(String(id));
    if (cached) cached.entity = { ...cached.entity, ...patch };
  }

  function reset() {
    generation += 1;
    items.value = [];
    status.value = 'idle';
    error.value = null;
    lastSyncedAt.value = 0;
    inFlight = null;
    detailCache.clear();
    detailInFlight.clear();
  }

  registerSessionReset(reset);

  // 兼容旧 *Crud 调用形状，但方法返回真实实体而非响应包装对象
  const crud = {
    getAll: async () => { await load({ force: true }); return { data: items.value }; },
    create: createEntity,
    update: updateEntity,
    delete: removeEntity,
  };

  return {
    items,
    status,
    error,
    lastSyncedAt,
    isLoading,
    isRefreshing,
    loaded,
    ensureLoaded,
    refresh,
    fetchEntity,
    createEntity,
    updateEntity,
    removeEntity,
    patchLocal,
    reset,
    crud,
  };
}
