<script setup>
/**
 * 侧栏「分类目录」小工具。
 */
import { Folder } from 'lucide-vue-next';

const props = defineProps({
  categories: { type: Array, default: () => [] },
  config: { type: Object, default: () => ({}) },
});

const displayCategories = computed(() => props.categories.slice(0, props.config.count || 10));
</script>

<template>
  <div class="bg-surface rounded-xl shadow-sm border border-line p-4">
    <h3 class="font-bold text-fg mb-4 flex items-center gap-2">
      <Folder class="w-4 h-4" />
      分类目录
    </h3>
    <p v-if="displayCategories.length === 0" class="text-muted text-sm">暂无分类</p>
    <ul v-else class="space-y-2">
      <li v-for="category in displayCategories" :key="category.id">
        <NuxtLink
          :to="`/posts?category=${category.slug}`"
          class="flex items-center justify-between text-fg hover:text-accent text-sm transition-colors"
        >
          <span>{{ category.name }}</span>
          <span class="text-xs text-muted">({{ category.count }})</span>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
