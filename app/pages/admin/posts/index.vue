<script setup>
import { Plus, Search, Edit, Trash2, Eye, Pin, Clock, X, RotateCcw } from 'lucide-vue-next';
import { usePostsStore } from '~/stores/posts';
import { useTaxonomyStore } from '~/stores/taxonomy';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useModal, useToast } from '~/composables/useModal';
import { formatDateTime } from '~/lib/format';
import Button from '~/components/ui/Button.vue';
import StatusBadge from '~/components/ui/StatusBadge.vue';
import Pagination from '~/components/ui/Pagination.vue';
import Select from '~/components/ui/Select.vue';

definePageMeta({ layout: 'admin' });

const PER_PAGE = 20;
const route = useRoute();
const router = useRouter();
const postsStore = usePostsStore();
const taxonomyStore = useTaxonomyStore();
const { settings } = useSiteSettings();
const { confirm } = useModal();
const { showToast } = useToast();

const statusTabs = [
  { value: 'all', label: '全部' },
  { value: 'published', label: '已发布' },
  { value: 'draft', label: '草稿' },
  { value: 'future', label: '定时发布' },
];

const page = computed(() => Math.max(1, Number(route.query.page) || 1));
const statusFilter = computed(() => String(route.query.status || 'all'));
const categoryFilter = computed(() => String(route.query.category || 'all'));
const appliedSearch = computed(() => String(route.query.q || route.query.search || ''));

const searchInput = ref(appliedSearch.value);
watch(appliedSearch, (value) => { searchInput.value = value; });
let debounceTimer = null;
watch(searchInput, (value) => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    if (value.trim() !== appliedSearch.value) updateQuery({ q: value.trim() || undefined, page: undefined }, true);
  }, 320);
});
onBeforeUnmount(() => clearTimeout(debounceTimer));

const rows = ref([]);
const total = ref(0);
const totalPages = ref(1);
const loading = ref(true);
const refreshing = ref(false);
const loadError = ref(null);
const pendingIds = ref(new Set());
const pageCache = new Map();
let requestSeq = 0;

function cacheKey(params) {
  return JSON.stringify(params);
}

function remember(key, payload) {
  pageCache.delete(key);
  pageCache.set(key, { at: Date.now(), payload });
  while (pageCache.size > 30) pageCache.delete(pageCache.keys().next().value);
}

async function loadPosts({ force = false } = {}) {
  const params = {
    page: page.value,
    perPage: PER_PAGE,
    status: statusFilter.value === 'all' ? undefined : statusFilter.value,
    category: categoryFilter.value === 'all' ? undefined : categoryFilter.value,
    search: appliedSearch.value || undefined,
  };
  const key = cacheKey(params);
  const cached = pageCache.get(key);
  if (!force && cached && Date.now() - cached.at < 20_000) {
    rows.value = cached.payload.data;
    total.value = cached.payload.total;
    totalPages.value = cached.payload.totalPages;
    loading.value = false;
    return;
  }

  const seq = ++requestSeq;
  if (!rows.value.length) loading.value = true;
  else refreshing.value = true;
  loadError.value = null;

  try {
    const res = await postsStore.fetchPage(params);
    if (seq !== requestSeq) return;
    const payload = { data: res?.data || [], total: res?.total || 0, totalPages: res?.totalPages || 1 };
    remember(key, payload);
    rows.value = payload.data;
    total.value = payload.total;
    totalPages.value = payload.totalPages;
  } catch (err) {
    if (seq === requestSeq) loadError.value = err;
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
      refreshing.value = false;
    }
  }
}

watch([page, statusFilter, categoryFilter, appliedSearch], () => loadPosts(), { immediate: true });
onMounted(() => taxonomyStore.ensureCategories());

function updateQuery(patch, replace = false) {
  const query = { ...route.query };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === '' || value === null) delete query[key];
    else query[key] = String(value);
  }
  delete query.search; // 后台统一使用 q，兼容首次读入 search
  router[replace ? 'replace' : 'push']({ path: '/admin/posts', query });
}

function resetFilters() {
  searchInput.value = '';
  router.push({ path: '/admin/posts' });
}

const hasFilters = computed(() => statusFilter.value !== 'all' || categoryFilter.value !== 'all' || Boolean(appliedSearch.value));

function setPending(id, on) {
  const next = new Set(pendingIds.value);
  if (on) next.add(id);
  else next.delete(id);
  pendingIds.value = next;
}

const handleToggleSticky = async (post) => {
  if (pendingIds.value.has(post.id)) return;
  const nextValue = !post.sticky;
  post.sticky = nextValue; // 乐观反馈，失败回滚
  setPending(post.id, true);
  try {
    await postsStore.updatePost(post.id, { sticky: nextValue });
    pageCache.clear();
    showToast(nextValue ? '已置顶文章' : '已取消置顶', 'success');
  } catch (err) {
    post.sticky = !nextValue;
    showToast(err.message || '操作失败', 'error');
  } finally {
    setPending(post.id, false);
  }
};

const handleCancelScheduled = async (post) => {
  if (!(await confirm({ title: '取消定时发布', message: `将《${post.title}》转为草稿并清空定时发布时间？` }))) return;
  try {
    await postsStore.updatePost(post.id, { status: 'draft', publishDate: null });
    showToast('已取消定时发布并转为草稿', 'success');
    await loadPosts({ force: true });
  } catch (err) {
    showToast(err.message || '操作失败', 'error');
  }
};

const handleDelete = async (post) => {
  const confirmed = await confirm({
    title: '删除文章',
    message: `确定删除《${post.title}》吗？关联的评论与修订记录也会被删除，此操作不可撤销。`,
    type: 'error',
    confirmText: '确认删除',
  });
  if (!confirmed) return;

  const snapshot = rows.value;
  const prevTotal = total.value;
  rows.value = rows.value.filter((item) => item.id !== post.id);
  total.value = Math.max(0, total.value - 1);
  try {
    await postsStore.deletePost(post.id);
    pageCache.clear();
    showToast('文章已删除', 'success');
    if (!rows.value.length && page.value > 1) updateQuery({ page: page.value - 1 });
    else if (!rows.value.length) await loadPosts({ force: true });
  } catch (err) {
    rows.value = snapshot;
    total.value = prevTotal;
    showToast(err.message || '删除失败', 'error');
  }
};

const statusBadge = (status) =>
  status === 'published'
    ? { tone: 'success', label: '已发布' }
    : status === 'future'
      ? { tone: 'info', label: '定时' }
      : { tone: 'neutral', label: '草稿' };
</script>

<template>
  <div class="admin-container">
    <div class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">文章管理</h1>
        <p class="mt-1 text-sm text-muted">按页加载，支持状态、分类与关键词筛选</p>
      </div>
      <Button to="/admin/posts/new" :icon-left="Plus">新建文章</Button>
    </div>

    <section class="surface-card overflow-hidden" aria-label="文章列表">
      <!-- 状态分段筛选 -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 pt-3 sm:px-5">
        <div role="group" aria-label="按状态筛选" class="scrollbar-hide -mb-px flex max-w-full gap-5 overflow-x-auto">
          <button
            v-for="tab in statusTabs"
            :key="tab.value"
            type="button"
            :aria-pressed="statusFilter === tab.value"
            class="shrink-0 border-b-2 pb-3 text-sm font-medium transition-colors"
            :class="statusFilter === tab.value ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-fg'"
            @click="updateQuery({ status: tab.value === 'all' ? undefined : tab.value, page: undefined })"
          >
            {{ tab.label }}
          </button>
        </div>
        <span class="hidden pb-3 text-xs text-muted tabular-nums sm:block">共 {{ total }} 篇</span>
      </div>

      <!-- 搜索与分类 -->
      <div class="flex flex-col gap-3 border-b border-line bg-surface px-4 py-4 md:flex-row md:items-center sm:px-5">
        <div class="relative min-w-0 flex-1">
          <label for="admin-posts-search" class="sr-only">搜索文章</label>
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="admin-posts-search"
            v-model="searchInput"
            type="search"
            placeholder="搜索标题或正文…"
            class="h-10 w-full rounded-lg border border-line bg-bg/30 pl-9 pr-9 text-sm text-fg focus:border-accent focus:bg-surface focus:outline-none focus:ring-[3px] focus:ring-accent/12"
          />
          <button v-if="searchInput" type="button" class="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-fg" aria-label="清空搜索词" @click="searchInput = ''">
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="w-40">
            <label for="admin-posts-category" class="sr-only">筛选分类</label>
            <Select id="admin-posts-category" :model-value="categoryFilter" @update:model-value="updateQuery({ category: $event === 'all' ? undefined : $event, page: undefined })">
              <option value="all">全部分类</option>
              <option v-for="cat in taxonomyStore.categories" :key="cat.id || cat.name" :value="cat.name">{{ cat.name }}</option>
            </Select>
          </div>
          <Button v-if="hasFilters" variant="ghost" size="sm" :icon-left="RotateCcw" @click="resetFilters">重置</Button>
          <span class="text-xs text-muted tabular-nums" :class="refreshing && 'text-accent'">
            {{ refreshing ? '更新中…' : `第 ${page} / ${totalPages} 页` }}
          </span>
        </div>
      </div>

      <!-- 加载骨架 -->
      <div v-if="loading" class="divide-y divide-line">
        <div v-for="i in 6" :key="i" class="flex items-center gap-4 px-5 py-4">
          <div class="skeleton h-8 w-8" />
          <div class="flex-1 space-y-2"><div class="skeleton h-3.5 w-1/3" /><div class="skeleton h-3 w-1/2" /></div>
          <div class="skeleton h-5 w-16" />
        </div>
      </div>

      <ErrorState v-else-if="loadError && !rows.length" title="文章加载失败" :message="loadError.message" :error="loadError" @retry="loadPosts({ force: true })" />

      <EmptyState
        v-else-if="!rows.length"
        :icon="Plus"
        title="没有找到文章"
        :message="hasFilters ? '没有符合当前筛选条件的文章，可以重置筛选试试。' : '点击右上角新建您的第一篇文章。'"
        :action-label="hasFilters ? '清除筛选' : '新建文章'"
        @action="hasFilters ? resetFilters() : router.push('/admin/posts/new')"
      />

      <template v-else>
        <!-- 桌面表格 -->
        <div class="hidden overflow-x-auto md:block">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col" class="w-12 text-center">置顶</th>
                <th scope="col">标题</th>
                <th scope="col">分类</th>
                <th scope="col">状态</th>
                <th scope="col">更新时间</th>
                <th scope="col" class="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="post in rows" :key="post.id">
                <td class="text-center">
                  <button
                    type="button"
                    class="grid h-8 w-8 place-items-center rounded-lg transition-colors"
                    :class="post.sticky ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-surface-2 hover:text-accent'"
                    :aria-label="post.sticky ? `取消置顶：${post.title}` : `置顶：${post.title}`"
                    :aria-pressed="Boolean(post.sticky)"
                    :disabled="pendingIds.has(post.id)"
                    @click="handleToggleSticky(post)"
                  >
                    <Pin class="h-4 w-4" />
                  </button>
                </td>
                <td class="max-w-md">
                  <NuxtLink :to="`/admin/posts/${post.id}/edit`" class="line-clamp-1 font-medium text-fg hover:text-accent">{{ post.title }}</NuxtLink>
                  <p v-if="post.excerpt" class="mt-1 line-clamp-1 text-xs text-muted">{{ post.excerpt }}</p>
                </td>
                <td><span class="rounded-md bg-surface-2 px-2 py-1 text-xs text-fg">{{ post.category || '未分类' }}</span></td>
                <td>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <StatusBadge :tone="statusBadge(post.status).tone">{{ statusBadge(post.status).label }}</StatusBadge>
                    <span v-if="post.status === 'future' && post.publishDate" class="inline-flex items-center gap-1 text-[11px] text-muted">
                      <Clock class="h-3 w-3" />{{ formatDateTime(post.publishDate, settings?.timezone) }}
                    </span>
                  </div>
                </td>
                <td class="whitespace-nowrap text-xs text-muted">{{ formatDateTime(post.updatedAt || post.createdAt, settings?.timezone) }}</td>
                <td>
                  <div class="flex items-center justify-end gap-1">
                    <button v-if="post.status === 'future'" type="button" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-warning/10 hover:text-warning" :aria-label="`取消定时：${post.title}`" title="取消定时发布" @click="handleCancelScheduled(post)">
                      <X class="h-4 w-4" />
                    </button>
                    <a :href="`/posts/${post.id}`" target="_blank" rel="noopener noreferrer" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg" :aria-label="`预览：${post.title}`" title="在新窗口预览">
                      <Eye class="h-4 w-4" />
                    </a>
                    <NuxtLink :to="`/admin/posts/${post.id}/edit`" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-accent/10 hover:text-accent" :aria-label="`编辑：${post.title}`" title="编辑">
                      <Edit class="h-4 w-4" />
                    </NuxtLink>
                    <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger" :aria-label="`删除：${post.title}`" title="删除" @click="handleDelete(post)">
                      <Trash2 class="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 移动卡片 -->
        <ul class="divide-y divide-line md:hidden">
          <li v-for="post in rows" :key="post.id" class="p-4">
            <div class="flex items-start justify-between gap-3">
              <NuxtLink :to="`/admin/posts/${post.id}/edit`" class="line-clamp-2 min-w-0 flex-1 text-sm font-medium text-fg">{{ post.title }}</NuxtLink>
              <StatusBadge :tone="statusBadge(post.status).tone">{{ statusBadge(post.status).label }}</StatusBadge>
            </div>
            <p class="mt-1.5 text-xs text-muted">{{ post.category || '未分类' }} · {{ formatDateTime(post.updatedAt || post.createdAt, settings?.timezone) }}</p>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                :class="post.sticky ? 'bg-accent/10 text-accent' : 'bg-surface-2 text-muted'"
                @click="handleToggleSticky(post)"
              >
                <Pin class="h-3.5 w-3.5" />{{ post.sticky ? '已置顶' : '置顶' }}
              </button>
              <div class="flex items-center gap-1">
                <Button :to="`/posts/${post.id}`" target="_blank" rel="noopener noreferrer" variant="ghost" size="icon-sm" aria-label="预览" :icon-left="Eye" />
                <Button :to="`/admin/posts/${post.id}/edit`" variant="ghost" size="icon-sm" aria-label="编辑" :icon-left="Edit" />
                <Button variant="ghost" size="icon-sm" class="text-danger" aria-label="删除" :icon-left="Trash2" @click="handleDelete(post)" />
              </div>
            </div>
          </li>
        </ul>
      </template>

      <div v-if="!loading && total > PER_PAGE" class="border-t border-line">
        <Pagination :page="page" :page-size="PER_PAGE" :total="total" @change="(p) => updateQuery({ page: p > 1 ? p : undefined })" />
      </div>
    </section>
  </div>
</template>
