<script setup>
import { Search, FileText, X, RotateCcw } from 'lucide-vue-next';
import { postsAPI } from '~/services/api';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useUsedCategories } from '~/composables/useTaxonomy';
import { usePublicSeo } from '~/composables/usePublicSeo';
import { excerptFrom } from '~/lib/format';
import PostCard from '~/components/PostCard.vue';
import Pagination from '~/components/ui/Pagination.vue';
import Button from '~/components/ui/Button.vue';
import ErrorState from '~/components/ErrorState.vue';
import EmptyState from '~/components/EmptyState.vue';

definePageMeta({ layout: 'public' });

const route = useRoute();
const { settings } = useSiteSettings();
const { categories } = useUsedCategories();

const page = computed(() => Math.max(Number(route.query.page) || 1, 1));
const search = computed(() => String(route.query.search || ''));
const category = computed(() => String(route.query.category || ''));
const tag = computed(() => String(route.query.tag || ''));
const perPage = computed(() => Math.min(50, Math.max(1, Number(settings.value?.postsPerPage) || 10)));

const searchInput = ref(search.value);
watch(search, (value) => { searchInput.value = value; });

const { data, status, error, refresh } = await useAsyncData(
  'posts-list',
  async () => {
    const len = Number(settings.value?.excerptLength) || 150;
    const res = await postsAPI.getPage({
      page: page.value,
      perPage: perPage.value,
      search: search.value || undefined,
      category: category.value || undefined,
      tag: tag.value || undefined,
      lite: 1, // 卡片只用摘要与元数据，不拉正文，显著缩小 SSR payload
    });
    // 卡片只需要摘要：在服务端剥离正文 HTML，避免 payload 膨胀与客户端二次解析
    return {
      ...res,
      data: (res?.data || []).map((post) => ({
        id: post.id,
        title: post.title,
        excerpt: excerptFrom(post, len),
        category: post.category,
        author: post.author,
        sticky: post.sticky,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
        tags: Array.isArray(post.tags) ? post.tags : [],
      })),
    };
  },
  { default: () => ({ data: [], total: 0, totalPages: 1 }), watch: [page, search, category, tag, perPage] }
);

const posts = computed(() => data.value?.data || []);
const total = computed(() => data.value?.total || 0);
const totalPages = computed(() => data.value?.totalPages || 1);
const isLoading = computed(() => status.value === 'pending');
const hasFilters = computed(() => Boolean(search.value || category.value || tag.value));

const pushQuery = (patch) => {
  const query = { ...route.query };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === '' || value === null) delete query[key];
    else query[key] = String(value);
  }
  navigateTo({ path: '/posts', query });
};

const applySearch = () => pushQuery({ search: searchInput.value.trim() || undefined, page: undefined });
const changeCategory = (value) => pushQuery({ category: value || undefined, page: undefined });
const clearFilters = () => { searchInput.value = ''; navigateTo({ path: '/posts' }); };

// 顶栏搜索图标或 / 快捷键带 focus=search 过来时自动聚焦，随后移除一次性参数
async function focusSearch() {
  if (!import.meta.client) return;
  await nextTick();
  document.getElementById('posts-search-input')?.focus();
  if (route.query.focus === 'search') {
    const query = { ...route.query };
    delete query.focus;
    await navigateTo({ path: '/posts', query, replace: true });
  }
}
onMounted(() => { if (route.query.focus === 'search') focusSearch(); });
watch(() => route.query.focus, (value) => { if (value === 'search') focusSearch(); });

const goToPage = (next) => {
  const target = Math.min(Math.max(next, 1), totalPages.value);
  pushQuery({ page: target > 1 ? target : undefined });
  if (import.meta.client) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }
};

usePublicSeo({
  title: computed(() =>
    category.value ? `${category.value} · 文章` : tag.value ? `标签「${tag.value}」` : search.value ? `搜索：${search.value}` : '文章列表'
  ),
  description: computed(() => settings.value?.seo?.siteDescription || settings.value?.siteDescription || '浏览我们最新的文章，发现有趣的内容。'),
  type: 'website',
});
</script>

<template>
  <div class="container-public py-10 sm:py-14">
    <header class="max-w-2xl">
      <p class="text-xs font-semibold tracking-wider text-accent">ARCHIVE</p>
      <h1 class="mt-2 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">全部文章</h1>
      <p class="mt-2.5 text-sm leading-relaxed text-muted sm:text-base">按主题筛选，或搜索你感兴趣的关键词。</p>
    </header>

    <form class="surface-card mt-8 p-3 sm:p-4" role="search" aria-label="搜索与筛选文章" @submit.prevent="applySearch">
      <div class="flex flex-col gap-3 md:flex-row md:items-center">
        <div class="relative min-w-0 flex-1">
          <label for="posts-search-input" class="sr-only">搜索文章关键词</label>
          <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="posts-search-input"
            v-model="searchInput"
            type="search"
            placeholder="搜索标题或正文内容…"
            class="h-10 w-full rounded-lg border border-line bg-bg/50 pl-10 pr-3 text-sm text-fg transition-colors focus:border-accent/70 focus:bg-surface focus:outline-none focus:ring-[3px] focus:ring-accent/12"
          />
        </div>

        <div class="w-full md:w-56">
          <label for="posts-category-select" class="sr-only">按分类筛选</label>
          <select
            id="posts-category-select"
            :value="category"
            class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg focus:border-accent/70 focus:outline-none focus:ring-[3px] focus:ring-accent/12"
            @change="changeCategory($event.target.value)"
          >
            <option value="">全部分类</option>
            <option v-for="item in categories" :key="item.id" :value="item.name">{{ item.name }}</option>
          </select>
        </div>

        <Button type="submit" :loading="isLoading && posts.length === 0">搜索</Button>
      </div>

      <div v-if="hasFilters" class="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span class="text-xs text-muted">当前筛选：</span>
        <button
          v-if="search"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-full bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent/15"
          aria-label="清除搜索词筛选"
          @click="pushQuery({ search: undefined, page: undefined }); searchInput = ''"
        >
          关键词：{{ search }}<X class="h-3 w-3" />
        </button>
        <button
          v-if="category"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-full bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent/15"
          aria-label="清除分类筛选"
          @click="changeCategory('')"
        >
          分类：{{ category }}<X class="h-3 w-3" />
        </button>
        <button
          v-if="tag"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-full bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent/15"
          aria-label="清除标签筛选"
          @click="pushQuery({ tag: undefined, page: undefined })"
        >
          标签：{{ tag }}<X class="h-3 w-3" />
        </button>
        <button type="button" class="inline-flex items-center gap-1 px-2 py-1 text-xs text-muted hover:text-fg" @click="clearFilters">
          <RotateCcw class="h-3 w-3" />重置
        </button>
      </div>
    </form>

    <div class="mt-7 mb-5 flex items-center justify-between gap-4 text-xs text-muted">
      <p>共找到 <strong class="font-semibold text-fg tabular-nums">{{ total }}</strong> 篇文章</p>
      <p v-if="isLoading && posts.length" class="text-accent" role="status">正在更新结果…</p>
    </div>

    <div v-if="isLoading && !posts.length" class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="加载文章中">
      <div v-for="i in 6" :key="i" class="overflow-hidden rounded-2xl border border-line bg-surface">
        <div class="skeleton aspect-[16/10] rounded-none" />
        <div class="space-y-3 p-5">
          <div class="skeleton h-3 w-1/3" />
          <div class="skeleton h-5 w-4/5" />
          <div class="skeleton h-3 w-full" />
        </div>
      </div>
    </div>

    <ErrorState
      v-else-if="error && !posts.length"
      title="文章加载失败"
      :message="error.message || '请稍后重试'"
      :error="error"
      show-details
      @retry="refresh()"
    />

    <div v-else-if="posts.length === 0" class="surface-card">
      <EmptyState
        :icon="FileText"
        title="没有找到符合条件的文章"
        :message="hasFilters ? '试试更换关键词或清除部分筛选条件。' : '作者正在准备内容，过段时间再来看看吧。'"
        :action-label="hasFilters ? '查看全部文章' : ''"
        @action="clearFilters"
      />
    </div>

    <template v-else>
      <div class="grid grid-cols-1 gap-6 transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3" :class="isLoading && 'opacity-65'">
        <PostCard v-for="post in posts" :key="post.id" :post="post" />
      </div>

      <div class="surface-card mt-10">
        <Pagination :page="page" :page-size="perPage" :total="total" @change="goToPage" />
      </div>
    </template>
  </div>
</template>
