import { computed, toValue } from 'vue';
import { postsAPI } from '~/services/api';

const PAGE_SIZE = 100;
const MAX_PAGES = 5;

/**
 * 已发布文章轻量索引（仅供相关文章 / 上下篇 / 键盘快捷键等需要候选池的插件使用）。
 * 侧栏「最新文章」小工具已改为按需只取 N 条，不再触发本索引。
 */
export function usePublishedPostsIndex(options = {}) {
  const enabled = computed(() => (options.enabled === undefined ? true : Boolean(toValue(options.enabled))));
  const initialEnabled = enabled.value;

  const { data, status, error, refresh } = useAsyncData(
    'published-posts-index',
    async () => {
      const first = await postsAPI.getPage({ page: 1, perPage: PAGE_SIZE, lite: 1 });
      const posts = [...(first?.data || [])];
      const totalPages = Math.min(first?.totalPages || 1, MAX_PAGES);
      if (totalPages > 1) {
        const rest = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, i) =>
            postsAPI.getPage({ page: i + 2, perPage: PAGE_SIZE, lite: 1 })
          )
        );
        for (const res of rest) posts.push(...(res?.data || []));
      }
      // 只保留索引消费所需字段，进一步压缩响应式状态体积
      return posts.map((post) => ({
        id: post.id,
        title: post.title,
        excerpt: post.excerpt,
        category: post.category,
        author: post.author,
        status: post.status,
        sticky: post.sticky,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
        tags: Array.isArray(post.tags) ? post.tags : [],
      }));
    },
    { default: () => [], immediate: initialEnabled }
  );

  if (import.meta.client && !initialEnabled) {
    watch(enabled, (value) => {
      if (value && status.value === 'idle') refresh();
    });
  }

  return { posts: data, isLoading: computed(() => status.value === 'pending'), error, refresh };
}
