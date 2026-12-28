<script setup>
/**
 * 相关文章：标签重合为主、同分类为辅的轻量打分；配置 by=recent 时按时间倒序。
 */
import { Layers } from 'lucide-vue-next';
import { usePluginConfig } from '~/composables/usePlugins';
import { usePublishedPostsIndex } from '~/composables/usePublishedPostsIndex';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const { posts } = usePublishedPostsIndex();
const config = usePluginConfig(props.pluginId);
const limit = computed(() => Math.min(Math.max(Number(config.count) || 3, 1), 8));

const related = computed(() => {
  const post = props.post;
  if (!post) return [];

  const ownTags = new Set(Array.isArray(post.tags) ? post.tags : []);
  const others = posts.value.filter((item) => item.id !== post.id && item.status !== 'draft');

  const score = (item) => {
    if (config.by === 'recent') return 0;
    const itemTags = Array.isArray(item.tags) ? item.tags : [];
    const shared = itemTags.filter((tag) => ownTags.has(tag)).length;
    // 分类匹配只是「同一主题」的弱信号，所以权重远低于标签重合
    const sameCategory = item.category && item.category === post.category ? 1 : 0;
    if (config.by === 'category') return sameCategory * 10 + shared;
    return shared * 10 + sameCategory;
  };

  return others
    .map((item) => ({ item, value: score(item) }))
    .filter(({ value }) => config.by === 'recent' || value > 0)
    .sort(
      (a, b) =>
        b.value - a.value ||
        new Date(b.item.createdAt || 0) - new Date(a.item.createdAt || 0)
    )
    .slice(0, limit.value)
    .map(({ item }) => item);
});
</script>

<template>
  <section v-if="related.length > 0" class="mt-10 border-t border-line pt-6">
    <h2 class="mb-4 flex items-center gap-2 text-lg font-semibold text-fg">
      <Layers class="w-5 h-5 text-muted" />
      相关文章
    </h2>
    <ul class="space-y-2">
      <li v-for="item in related" :key="item.id">
        <NuxtLink
          :to="`/posts/${item.id}`"
          class="flex items-start justify-between gap-4 rounded-lg border border-line px-4 py-3 transition-colors duration-100 hover:bg-surface-2"
        >
          <span class="text-sm text-fg">{{ item.title }}</span>
          <span v-if="item.category" class="shrink-0 text-xs text-muted">{{ item.category }}</span>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
