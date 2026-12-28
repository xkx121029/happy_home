<script setup>
import { Tag } from 'lucide-vue-next';

const props = defineProps({
  tags: { type: Array, default: () => [] },
  config: { type: Object, default: () => ({}) },
});

const route = useRoute();
const displayTags = computed(() => props.tags.slice(0, props.config.count || 20));
const activeTag = computed(() => String(route.query.tag || ''));
</script>

<template>
  <section class="surface-card p-4 sm:p-5">
    <h3 class="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
      <Tag class="h-4 w-4 text-accent" aria-hidden="true" />标签云
    </h3>
    <p v-if="displayTags.length === 0" class="text-xs text-muted">暂无标签</p>
    <div v-else class="flex flex-wrap gap-1.5">
      <NuxtLink
        v-for="tag in displayTags"
        :key="tag.id"
        :to="{ path: '/posts', query: { tag: tag.slug || tag.name } }"
        class="rounded-full px-2.5 py-1 text-xs transition-colors"
        :class="activeTag === tag.slug || activeTag === tag.name ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-fg hover:bg-accent/12 hover:text-accent'"
      >
        {{ tag.name }}
      </NuxtLink>
    </div>
  </section>
</template>
