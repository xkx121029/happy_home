<script setup>
/**
 * 前台侧栏：按配置渲染已启用的小工具。
 *
 * 与旧 React 版的分工一致：本组件自取 widgets（原来由父级传，一旦没传就会
 * 在 .filter 上抛错）；最新评论部件自己去公开端点取，避免把它变成
 * 「只有管理员才看得到」的部件。
 */
import { useWidgets, useCategories, useTags } from '~/composables/useTaxonomy';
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
// 分类与标签部件的数据自取（匿名可读），不再要求宿主页准备
const { categories } = useCategories();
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
