<script setup>
/**
 * 面包屑导航。路径由路由推导，不手工维护 —— 手写的路径迟早会和路由改动脱节。
 */
import { usePluginConfig } from '~/composables/usePlugins';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);
const route = useRoute();

// 列表页也在 /posts 下：没有 post 上下文时视为「文章列表」的面包屑
const isList = computed(() => route.path.startsWith('/posts') && !props.post);
const mark = computed(() => config.separator || '/');

const crumbs = computed(() => [
  ...(config.showHome !== false ? [{ label: '首页', to: '/' }] : []),
  { label: '文章', to: isList.value ? null : '/posts' },
  ...(props.post?.title ? [{ label: props.post.title, to: null }] : []),
]);

const visible = computed(() => crumbs.value.length >= 2);
</script>

<template>
  <nav v-if="visible" aria-label="当前位置" class="mb-4">
    <ol class="flex flex-wrap items-center gap-1.5 text-sm">
      <li
        v-for="(crumb, index) in crumbs"
        :key="`${crumb.label}-${index}`"
        class="flex min-w-0 items-center gap-1.5"
      >
        <span v-if="index > 0" class="shrink-0 text-muted">{{ mark }}</span>
        <NuxtLink v-if="crumb.to" :to="crumb.to" class="text-muted transition-colors duration-100 hover:text-accent">
          {{ crumb.label }}
        </NuxtLink>
        <span v-else class="truncate text-fg">{{ crumb.label }}</span>
      </li>
    </ol>
  </nav>
</template>
