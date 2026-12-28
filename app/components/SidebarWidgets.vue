<script setup>
import { useWidgets, useUsedCategories, useTags } from '~/composables/useTaxonomy';
import RecentPostsWidget from '~/components/widgets/RecentPostsWidget.vue';
import CategoriesWidget from '~/components/widgets/CategoriesWidget.vue';
import TagsWidget from '~/components/widgets/TagsWidget.vue';
import SearchWidget from '~/components/widgets/SearchWidget.vue';
import RecentCommentsWidget from '~/components/widgets/RecentCommentsWidget.vue';
import MetaWidget from '~/components/widgets/MetaWidget.vue';

defineProps({
  posts: { type: Array, default: () => [] },
  settings: { type: Object, default: () => ({}) },
});

const { sidebarWidgets } = useWidgets();
// 公开侧栏只展示已发布文章实际用到的分类，避免空分类或草稿专属分类外露
const { categories } = useUsedCategories();
const { tags } = useTags();
</script>

<template>
  <div v-if="sidebarWidgets.length > 0" class="space-y-4">
    <template v-for="widget in sidebarWidgets" :key="widget.id">
      <RecentPostsWidget v-if="widget.type === 'recent_posts'" :posts="posts" :config="widget.config" />
      <CategoriesWidget v-else-if="widget.type === 'categories'" :categories="categories" :config="widget.config" />
      <TagsWidget v-else-if="widget.type === 'tags'" :tags="tags" :config="widget.config" />
      <SearchWidget v-else-if="widget.type === 'search'" />
      <RecentCommentsWidget v-else-if="widget.type === 'recent_comments'" :config="widget.config" />
      <MetaWidget v-else-if="widget.type === 'meta'" :settings="settings" />
    </template>
  </div>
</template>
