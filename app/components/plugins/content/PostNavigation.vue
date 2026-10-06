<script setup>
/**
 * 上一篇 / 下一篇。把当前文章放回列表里再取邻居：分两次过滤（找更早的、
 * 找更晚的）在同一天发布多篇文章时会取错 —— 时间戳相同，谁在前谁在后不确定。
 */
import { usePluginConfig } from '~/composables/usePlugins';
import { usePublishedPostsIndex } from '~/composables/usePublishedPostsIndex';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const { posts } = usePublishedPostsIndex();
const config = usePluginConfig(props.pluginId);

const nav = computed(() => {
  const post = props.post;
  if (!post) return { previous: null, next: null };

  const ordered = posts.value
    .filter((item) => item.status !== 'draft')
    .filter((item) => !config.sameCategoryOnly || item.category === post.category)
    .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

  const index = ordered.findIndex((item) => item.id === post.id);
  if (index < 0) return { previous: null, next: null };

  return {
    previous: index > 0 ? ordered[index - 1] : null,
    next: index < ordered.length - 1 ? ordered[index + 1] : null,
  };
});

const hasAny = computed(() => nav.value.previous || nav.value.next);
</script>

<template>
  <nav v-if="hasAny" aria-label="文章导航" class="mt-10 flex gap-3 border-t border-line pt-6">
    <span v-if="!nav.previous" class="min-w-0 flex-1" />
    <NuxtLink
      v-else
      :to="`/posts/${nav.previous.id}`"
      class="group min-w-0 flex-1 rounded-lg border border-line px-4 py-3 transition-colors duration-100 hover:bg-surface-2"
    >
      <span class="block text-xs text-muted">上一篇</span>
      <span class="mt-1 block truncate text-sm text-fg transition-colors duration-100 group-hover:text-accent">
        {{ config.showTitles === false ? '更早的文章' : nav.previous.title }}
      </span>
    </NuxtLink>

    <span v-if="!nav.next" class="min-w-0 flex-1" />
    <NuxtLink
      v-else
      :to="`/posts/${nav.next.id}`"
      class="group min-w-0 flex-1 rounded-lg border border-line px-4 py-3 text-right transition-colors duration-100 hover:bg-surface-2"
    >
      <span class="block text-xs text-muted">下一篇</span>
      <span class="mt-1 block truncate text-sm text-fg transition-colors duration-100 group-hover:text-accent">
        {{ config.showTitles === false ? '更晚的文章' : nav.next.title }}
      </span>
    </NuxtLink>
  </nav>
</template>
