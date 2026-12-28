<script setup>
import { FolderOpen } from 'lucide-vue-next';

const props = defineProps({
  categories: { type: Array, default: () => [] },
  config: { type: Object, default: () => ({}) },
});

const route = useRoute();
const displayCategories = computed(() => props.categories.slice(0, props.config.count || 10));
const activeCategory = computed(() => String(route.query.category || ''));
</script>

<template>
  <section class="surface-card p-4 sm:p-5">
    <h3 class="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
      <FolderOpen class="h-4 w-4 text-accent" aria-hidden="true" />分类目录
    </h3>
    <p v-if="displayCategories.length === 0" class="text-xs text-muted">暂无分类</p>
    <ul v-else class="space-y-1">
      <li v-for="category in displayCategories" :key="category.id">
        <NuxtLink
          :to="{ path: '/posts', query: { category: category.name } }"
          class="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors"
          :class="activeCategory === category.name ? 'bg-accent/10 font-medium text-accent' : 'text-fg hover:bg-surface-2'"
        >
          <span class="truncate">{{ category.name }}</span>
          <span class="ml-2 text-[11px] text-muted tabular-nums">{{ category.count || 0 }}</span>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
