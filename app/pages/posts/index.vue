<script setup>
/**
 * 前台文章列表（SSR）。
 *
 * 走 /posts 的分页模式：分页、搜索、分类筛选都在服务端完成，
 * 每页条数来自「内容」页的 postsPerPage。同一个 /posts，匿名调用只返回已发布内容。
 *
 * 搜索词与分类从 URL query 取初值并跟随变化 —— 侧栏搜索 / 分类 / 标签部件
 * 都是用 ?search= / ?category= / ?tag= 链到这一页的，旧版不读 query，
 * 点过去等于什么都没发生（迁移方案记录的既有问题，本页是修复点）。
 */
import { Calendar, ChevronLeft, ChevronRight, FileText, Pin, Search, User } from 'lucide-vue-next';
import { postsAPI } from '~/services/api';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useUsedCategories } from '~/composables/useTaxonomy';
import { usePublicSeo } from '~/composables/usePublicSeo';
import { excerptFrom, formatDate } from '~/lib/format';

definePageMeta({ layout: 'public' });

const route = useRoute();
const { settings } = useSiteSettings();
const { categories } = useUsedCategories();

const page = computed(() => Math.max(Number(route.query.page) || 1, 1));
const search = computed(() => String(route.query.search || ''));
const category = computed(() => String(route.query.category || ''));
const tag = computed(() => String(route.query.tag || ''));
const searchInput = ref(search.value);

// query 变化（点侧栏部件、翻页）时同步搜索框显示
watch(search, (value) => {
  searchInput.value = value;
});

const { data, status, error } = await useAsyncData(
  'posts-list',
  () =>
    postsAPI.getPage({
      page: page.value,
      search: search.value || undefined,
      category: category.value || tag.value || undefined,
    }),
  { watch: [page, search, category, tag] }
);

const posts = computed(() => data.value?.data || []);
const total = computed(() => data.value?.total || 0);
const totalPages = computed(() => data.value?.totalPages || 1);
const isLoading = computed(() => status.value === 'pending');

const excerptLength = computed(() => Number(settings.value?.excerptLength) || 150);

const applySearch = () => {
  navigateTo({ path: '/posts', query: { ...route.query, search: searchInput.value.trim() || undefined, page: undefined } });
};

const changeCategory = (value) => {
  navigateTo({ path: '/posts', query: { ...route.query, category: value || undefined, page: undefined } });
};

const goToPage = (next) => {
  const target = Math.min(Math.max(next, 1), totalPages.value);
  navigateTo({ path: '/posts', query: { ...route.query, page: target > 1 ? target : undefined } });
  window.scrollTo({ top: 0 });
};

usePublicSeo({
  title: computed(() => settings.value?.seo?.siteTitle || '文章列表'),
  description: computed(() => settings.value?.seo?.siteDescription || '浏览我们最新的文章，发现有趣的内容。'),
  type: 'website',
});
</script>

<template>
  <div class="min-h-screen bg-bg py-12">
    <div class="max-w-6xl mx-auto px-6">
      <div class="text-center mb-12">
        <h1 class="text-3xl font-semibold text-fg mb-3">文章列表</h1>
        <p class="text-muted max-w-2xl mx-auto">浏览我们最新的文章，发现有趣的内容。</p>
      </div>

      <form
        class="bg-surface rounded-lg border border-line p-4 mb-8 flex flex-col md:flex-row gap-3"
        @submit.prevent="applySearch"
      >
        <div class="relative flex-1">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
          <input
            v-model="searchInput"
            type="text"
            placeholder="搜索文章…"
            class="w-full h-10 pl-10 pr-3 rounded-lg bg-surface text-fg placeholder:text-muted/70 border border-line focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
          />
        </div>
        <select
          :value="category"
          class="h-10 px-3 rounded-lg bg-surface text-fg border border-line focus:outline-none focus:ring-2 focus:ring-accent"
          @change="changeCategory($event.target.value)"
        >
          <option value="">全部分类</option>
          <!-- 分类现在是行对象（合并前这个端点在 public 下返回的是名字字符串数组，
               同一个路径两种形状没法写文档，已统一成行对象）。
               value 用 name，因为文章表里存的分类就是名字。 -->
          <option v-for="item in categories" :key="item.id" :value="item.name">
            {{ item.name }}
          </option>
        </select>
        <button
          type="submit"
          class="h-10 px-5 rounded-lg bg-accent text-accent-fg font-medium active:scale-[0.97] transition-colors duration-100 ease-entry"
        >
          搜索
        </button>
      </form>

      <p v-if="isLoading" class="text-center text-muted py-20">正在加载…</p>

      <div v-else-if="error" class="text-center py-20">
        <h3 class="text-lg font-semibold text-fg mb-2">文章加载失败</h3>
        <p class="text-muted">{{ error.message || '请稍后重试' }}</p>
      </div>

      <div v-else-if="posts.length === 0" class="text-center py-20">
        <FileText class="w-12 h-12 text-muted/60 mx-auto mb-4" />
        <h3 class="text-lg font-semibold text-fg mb-2">没有找到文章</h3>
        <p class="text-muted">尝试调整搜索条件或分类筛选</p>
      </div>

      <template v-else>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <article
            v-for="post in posts"
            :key="post.id"
            class="bg-surface rounded-lg border border-line overflow-hidden transition-shadow duration-160 ease-entry hover:shadow-md"
          >
            <NuxtLink :to="`/posts/${post.id}`" class="block">
              <div class="bg-surface-2 aspect-video flex items-center justify-center text-muted">
                <FileText class="w-10 h-10" />
              </div>
              <div class="p-5">
                <div class="flex flex-wrap items-center gap-2 mb-3">
                  <span
                    v-if="post.sticky"
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/12 text-accent text-xs font-medium"
                  >
                    <Pin class="w-3 h-3" />
                    置顶
                  </span>
                  <span
                    v-if="post.category"
                    class="px-2 py-0.5 rounded-full bg-accent/12 text-accent text-xs font-medium"
                  >
                    {{ post.category }}
                  </span>
                  <span class="inline-flex items-center gap-1 text-xs text-muted">
                    <Calendar class="w-3 h-3" />
                    {{ formatDate(post.createdAt) }}
                  </span>
                </div>
                <h2 class="text-lg font-semibold text-fg mb-2 line-clamp-2">{{ post.title }}</h2>
                <p class="text-sm text-muted line-clamp-2 mb-4">
                  {{ excerptFrom(post, excerptLength) }}
                </p>
                <div class="flex items-center gap-2">
                  <span class="w-6 h-6 rounded-full bg-surface-2 grid place-items-center">
                    <User class="w-3 h-3 text-muted" />
                  </span>
                  <span class="text-xs text-muted">{{ post.author }}</span>
                </div>
              </div>
            </NuxtLink>
          </article>
        </div>

        <div v-if="totalPages > 1" class="mt-10 flex items-center justify-center gap-3">
          <button
            type="button"
            :disabled="page <= 1"
            class="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-line text-sm text-fg disabled:opacity-40 disabled:pointer-events-none hover:bg-surface-2 transition-colors duration-100 ease-entry"
            @click="goToPage(page - 1)"
          >
            <ChevronLeft class="w-4 h-4" />
            上一页
          </button>
          <span class="text-sm text-muted tabular-nums">
            第 {{ page }} / {{ totalPages }} 页 · 共 {{ total }} 篇
          </span>
          <button
            type="button"
            :disabled="page >= totalPages"
            class="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-line text-sm text-fg disabled:opacity-40 disabled:pointer-events-none hover:bg-surface-2 transition-colors duration-100 ease-entry"
            @click="goToPage(page + 1)"
          >
            下一页
            <ChevronRight class="w-4 h-4" />
          </button>
        </div>
      </template>
    </div>
  </div>
</template>
