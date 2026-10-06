<script setup>
/**
 * 侧栏「最新文章」小工具。
 */
import { FileText } from 'lucide-vue-next';

const props = defineProps({
  posts: { type: Array, default: () => [] },
  config: { type: Object, default: () => ({}) },
});

const count = computed(() => props.config.count || 5);

const recentPosts = computed(() =>
  props.posts
    .filter((p) => p.status === 'published')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, count.value)
);
</script>

<template>
  <div class="bg-surface rounded-xl shadow-sm border border-line p-4">
    <h3 class="font-bold text-fg mb-4 flex items-center gap-2">
      <FileText class="w-4 h-4" />
      最新文章
    </h3>
    <p v-if="recentPosts.length === 0" class="text-muted text-sm">暂无文章</p>
    <ul v-else class="space-y-3">
      <li v-for="post in recentPosts" :key="post.id">
        <NuxtLink
          :to="`/posts/${post.id}`"
          class="text-fg hover:text-accent text-sm line-clamp-2 transition-colors"
        >
          {{ post.title }}
        </NuxtLink>
        <span class="text-xs text-muted">{{ post.createdAt }}</span>
      </li>
    </ul>
  </div>
</template>
