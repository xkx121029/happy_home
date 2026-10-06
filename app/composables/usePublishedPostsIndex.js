import { postsAPI } from '~/services/api';

/**
 * 已发布文章索引（related-posts / post-navigation / keyboard-shortcuts 插件用）。
 *
 * 旧版这三个插件从 DataContext 拿全量文章（含后台草稿字段的全表预加载）。
 * 现在匿名只能走分页端点（?all=1 对匿名是 403），这里按每页 100 篇翻页拉齐
 * 已发布文章，最多 5 页 —— 与旧行为的差距只是「超过 500 篇的文章站上，
 * 最早的几篇不参与相关推荐」，那本身就是极端情况。
 *
 * 这是迁移方案里记录的「DataContext 全量预加载债务」的一部分，
 * 批次 6 拆 useAdminData 时一并偿还（改为后端提供轻量索引端点）。
 */
const PAGE_SIZE = 100;
const MAX_PAGES = 5;

export function usePublishedPostsIndex() {
  const { data, status, error, refresh } = useAsyncData(
    'published-posts-index',
    async () => {
      const first = await postsAPI.getPage({ page: 1, perPage: PAGE_SIZE });
      const posts = first?.data || [];
      const totalPages = Math.min(first?.totalPages || 1, MAX_PAGES);
      for (let page = 2; page <= totalPages; page += 1) {
        const next = await postsAPI.getPage({ page, perPage: PAGE_SIZE });
        posts.push(...(next?.data || []));
      }
      return posts;
    },
    { default: () => [] }
  );

  return { posts: data, isLoading: computed(() => status.value === 'pending'), error, refresh };
}
