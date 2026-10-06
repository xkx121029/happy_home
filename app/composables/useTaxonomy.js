import { widgetsAPI, categoriesAPI, tagsAPI } from '~/services/api';

/**
 * 侧栏小工具配置。
 *
 * 旧版由父级从 DataContext 传下来，一旦没传就会在 .filter 上抛错；
 * 现在部件数据由本组件自己取（匿名可读）。排序字段是 orderNum ——
 * 后端列名 order_num 经 api 层规整为 orderNum。
 */
export function useWidgets() {
  const { data, status, error, refresh } = useAsyncData(
    'widgets',
    async () => {
      const res = await widgetsAPI.getAll();
      return res?.data || [];
    },
    { default: () => [] }
  );

  const sidebarWidgets = computed(() =>
    (data.value || [])
      .filter((w) => w.location === 'sidebar' && w.enabled)
      .sort((a, b) => (a.orderNum ?? 0) - (b.orderNum ?? 0))
  );

  return { widgets: data, sidebarWidgets, isLoading: computed(() => status.value === 'pending'), error, refresh };
}

/**
 * 已被已发布文章用到的分类（前台列表下拉与侧栏用）。
 * 返回的是分类行对象，不是分类名数组。
 */
export function useUsedCategories() {
  const { data, status, error, refresh } = useAsyncData(
    'categories-used',
    async () => {
      const res = await categoriesAPI.getUsed();
      return res?.data || [];
    },
    { default: () => [] }
  );
  return { categories: data, isLoading: computed(() => status.value === 'pending'), error, refresh };
}

/** 全量分类（侧栏分类目录部件用，匿名可读）。 */
export function useCategories() {
  const { data, status, error, refresh } = useAsyncData(
    'categories',
    async () => {
      const res = await categoriesAPI.getAll();
      return res?.data || [];
    },
    { default: () => [] }
  );
  return { categories: data, isLoading: computed(() => status.value === 'pending'), error, refresh };
}

/** 全量标签（侧栏标签云用，匿名可读）。 */
export function useTags() {
  const { data, status, error, refresh } = useAsyncData(
    'tags',
    async () => {
      const res = await tagsAPI.getAll();
      return res?.data || [];
    },
    { default: () => [] }
  );
  return { tags: data, isLoading: computed(() => status.value === 'pending'), error, refresh };
}
