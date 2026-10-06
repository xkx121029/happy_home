<script setup>
/**
 * 文章管理列表。数据走 useAdminData（全量列表，后台含草稿）。
 */
import { Plus, Search, Filter, Edit, Trash2, Eye, Pin, Clock, X } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import Toast from '~/components/Toast.vue';
import { useModal, useToast } from '~/composables/useModal';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useAdminData } from '~/composables/useAdminData';
import { formatDateTime } from '~/lib/format';

definePageMeta({ layout: 'admin' });

const { confirm, isOpen: isModalOpen, modalConfig, closeModal } = useModal();
const { showToast, isOpen: isToastOpen, toastConfig, closeToast } = useToast();
const { posts, postsCrud, categories, ensureLoaded } = useAdminData();
const { settings } = useSiteSettings();

const searchQuery = ref('');
const filterStatus = ref('all');
const filterCategory = ref('all');

onMounted(() => ensureLoaded());

const openPost = (post) => {
  window.open(`/posts/${post.id}`, '_blank');
};

const sortedPosts = computed(() =>
  [...posts.value].sort((a, b) => {
    if (a.sticky && !b.sticky) return -1;
    if (!a.sticky && b.sticky) return 1;
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  })
);

const filteredPosts = computed(() =>
  sortedPosts.value.filter((post) => {
    const matchesSearch =
      (post.title || '').toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      (post.excerpt || '').toLowerCase().includes(searchQuery.value.toLowerCase());
    const matchesStatus = filterStatus.value === 'all' || post.status === filterStatus.value;
    const matchesCategory = filterCategory.value === 'all' || post.category === filterCategory.value;
    return matchesSearch && matchesStatus && matchesCategory;
  })
);

const handleToggleSticky = async (post) => {
  try {
    await postsCrud.update(post.id, { sticky: !post.sticky });
    showToast(post.sticky ? '已取消置顶' : '已置顶', 'success');
  } catch (err) {
    showToast(err.message || '操作失败', 'error');
  }
};

const handleCancelScheduled = async (post) => {
  const confirmed = await confirm({ title: '确认取消', message: '确定要取消定时发布吗？' });
  if (confirmed) {
    try {
      await postsCrud.update(post.id, { status: 'draft', publishDate: null });
      showToast('已取消定时发布', 'success');
    } catch (err) {
      showToast(err.message || '操作失败', 'error');
    }
  }
};

const handleDelete = async (post) => {
  const confirmed = await confirm({ title: '确认删除', message: `确定要删除《${post.title}》吗？` });
  if (!confirmed) return;
  try {
    await postsCrud.delete(post.id);
    showToast('文章已删除', 'success');
  } catch (err) {
    showToast(err.message || '删除失败', 'error');
  }
};
</script>

<template>
  <div class="p-6">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-bold text-fg">文章管理</h1>
        <p class="text-muted mt-1">管理您网站的所有文章内容</p>
      </div>
      <NuxtLink
        to="/admin/posts/new"
        class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
      >
        <Plus class="w-4 h-4" />
        新建文章
      </NuxtLink>
    </div>

    <div class="bg-surface rounded-xl shadow-sm border border-line">
      <div class="p-4 border-b border-line">
        <div class="flex flex-col md:flex-row gap-4">
          <div class="relative flex-1">
            <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="搜索文章..."
              class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div class="flex gap-3">
            <div class="relative">
              <Filter class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <select
                v-model="filterStatus"
                class="pl-10 pr-8 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent appearance-none cursor-pointer"
              >
                <option value="all">全部状态</option>
                <option value="published">已发布</option>
                <option value="draft">草稿</option>
                <option value="future">定时发布</option>
              </select>
            </div>

            <select
              v-model="filterCategory"
              class="px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent cursor-pointer"
            >
              <option value="all">全部分类</option>
              <option v-for="cat in categories || []" :key="cat.id || cat.name" :value="cat.name || cat">
                {{ cat.name || cat }}
              </option>
            </select>
          </div>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full">
          <thead>
            <tr class="bg-bg">
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider w-12">置顶</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">标题</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">分类</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">作者</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">状态</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">发布日期</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-muted uppercase tracking-wider">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="post in filteredPosts" :key="post.id" class="hover:bg-surface-2">
              <td class="px-4 py-4">
                <button
                  type="button"
                  class="p-1.5 rounded-lg transition-colors"
                  :class="post.sticky ? 'text-accent bg-accent/12 hover:bg-accent/12' : 'text-muted hover:text-accent hover:bg-surface-2'"
                  :title="post.sticky ? '取消置顶' : '置顶'"
                  @click="handleToggleSticky(post)"
                >
                  <Pin class="w-4 h-4" />
                </button>
              </td>
              <td class="px-4 py-4">
                <div>
                  <h3 class="font-medium text-fg flex items-center gap-2">
                    <Pin v-if="post.sticky" class="w-4 h-4 text-accent" />
                    {{ post.title }}
                  </h3>
                  <p class="text-sm text-muted mt-1 line-clamp-1">{{ post.excerpt }}</p>
                </div>
              </td>
              <td class="px-4 py-4">
                <span class="px-2 py-1 text-xs font-medium bg-surface-2 text-fg rounded-full">{{ post.category }}</span>
              </td>
              <td class="px-4 py-4 text-sm text-muted">{{ post.author }}</td>
              <td class="px-4 py-4">
                <div class="flex items-center gap-2">
                  <span
                    class="px-2 py-1 text-xs font-medium rounded-full"
                    :class="post.status === 'published'
                      ? 'bg-success/12 text-success'
                      : post.status === 'future'
                        ? 'bg-info/12 text-info'
                        : 'bg-warning/14 text-warning'"
                  >
                    {{ post.status === 'published' ? '已发布' : post.status === 'future' ? '定时发布' : '草稿' }}
                  </span>
                  <span v-if="post.status === 'future' && post.publishDate" class="text-xs text-muted flex items-center gap-1">
                    <Clock class="w-3 h-3" />
                    {{ formatDateTime(post.publishDate, settings?.timezone) }}
                  </span>
                </div>
              </td>
              <td class="px-4 py-4 text-sm text-muted">{{ post.createdAt }}</td>
              <td class="px-4 py-4">
                <div class="flex items-center justify-end gap-2">
                  <button
                    v-if="post.status === 'future'"
                    type="button"
                    class="p-2 text-muted hover:text-danger hover:bg-danger/12 rounded-lg transition-colors"
                    title="取消定时发布"
                    @click="handleCancelScheduled(post)"
                  >
                    <X class="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    class="p-2 text-muted hover:text-accent hover:bg-accent/12 rounded-lg transition-colors"
                    title="预览文章"
                    @click="openPost(post)"
                  >
                    <Eye class="w-4 h-4" />
                  </button>
                  <NuxtLink
                    :to="`/admin/posts/${post.id}/edit`"
                    class="p-2 text-muted hover:text-accent hover:bg-accent/12 rounded-lg transition-colors"
                  >
                    <Edit class="w-4 h-4" />
                  </NuxtLink>
                  <button
                    type="button"
                    class="p-2 text-muted hover:text-danger hover:bg-danger/12 rounded-lg transition-colors"
                    @click="handleDelete(post)"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="filteredPosts.length === 0" class="py-12 text-center">
        <p class="text-muted">没有找到匹配的文章</p>
      </div>
    </div>

    <Modal
      :is-open="isModalOpen"
      :title="modalConfig.title"
      :message="modalConfig.message"
      :type="modalConfig.type"
      :confirm-text="modalConfig.confirmText"
      :cancel-text="modalConfig.cancelText"
      :show-cancel="modalConfig.showCancel"
      :on-confirm="modalConfig.onConfirm"
      @close="closeModal"
    />
    <Toast
      :is-open="isToastOpen"
      :message="toastConfig.message"
      :type="toastConfig.type"
      :duration="toastConfig.duration"
      @close="closeToast"
    />
  </div>
</template>
