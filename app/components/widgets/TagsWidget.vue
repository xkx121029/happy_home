<script setup>
/**
 * 侧栏「标签云」小工具。
 */
import { Tag } from 'lucide-vue-next';

const props = defineProps({
  tags: { type: Array, default: () => [] },
  config: { type: Object, default: () => ({}) },
});

const displayTags = computed(() => props.tags.slice(0, props.config.count || 20));
</script>

<template>
  <div class="bg-surface rounded-xl shadow-sm border border-line p-4">
    <h3 class="font-bold text-fg mb-4 flex items-center gap-2">
      <Tag class="w-4 h-4" />
      标签云
    </h3>
    <p v-if="displayTags.length === 0" class="text-muted text-sm">暂无标签</p>
    <div v-else class="flex flex-wrap gap-2">
      <NuxtLink
        v-for="tag in displayTags"
        :key="tag.id"
        :to="`/posts?tag=${tag.slug}`"
        class="px-3 py-1 text-sm bg-surface-2 text-fg rounded-full hover:bg-accent/12 hover:text-accent transition-colors"
      >
        {{ tag.name }}
      </NuxtLink>
    </div>
  </div>
</template>
