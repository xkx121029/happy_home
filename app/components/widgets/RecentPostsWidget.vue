<script setup>
/**
 * 侧栏「最新文章」：只需要 N 条，就只请求 N 条 lite 摘要（不再拉全站 500 篇索引）。
 * 使用 useAsyncData 同 key 缓存，SSR 直接渲染进 HTML。
 */
import { FileText, ArrowRight } from 'lucide-vue-next';
import { postsAPI } from '~/services/api';
import { formatDate } from '~/lib/format';

const props = defineProps({
  posts: { type: Array, default: () => [] },
  config: { type: Object, default: () => ({}) },
});

const count = computed(() => Math.min(20, Math.max(1, Number(props.config.count) || 5)));
const route = useRoute();

const { data } = useAsyncData(
  `widget-recent-posts-${count.value}`,
  () => postsAPI.getPage({ page: 1, perPage: count.value, lite: 1 }),
  { default: () => ({ data: [] }), immediate: props.posts.length === 0 }
);

const recentPosts = computed(() => {
  const source = props.posts.length
    ? [...props.posts].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, count.value)
    : data.value?.data || [];
  return source;
});
</script>

<template>
  <section class="surface-card p-4 sm:p-5">
    <h3 class="mb-3.5 flex items-center gap-2 text-sm font-semibold text-fg">
      <FileText class="h-4 w-4 text-accent" aria-hidden="true" />最新文章
    </h3>
    <p v-if="recentPosts.length === 0" class="text-xs text-muted">暂无文章</p>
    <ul v-else class="space-y-3">
      <li v-for="post in recentPosts" :key="post.id" class="border-b border-line/60 pb-3 last:border-0 last:pb-0">
        <NuxtLink
          :to="`/posts/${post.id}`"
          class="line-clamp-2 text-xs font-medium leading-relaxed transition-colors"
          :class="String(route.params.id) === String(post.id) ? 'text-accent' : 'text-fg hover:text-accent'"
        >
          {{ post.title }}
        </NuxtLink>
        <time class="mt-1 block text-[11px] text-muted">{{ formatDate(post.createdAt, { style: 'date' }) }}</time>
      </li>
    </ul>
    <NuxtLink to="/posts" class="mt-4 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
      浏览全部 <ArrowRight class="h-3 w-3" />
    </NuxtLink>
  </section>
</template>
