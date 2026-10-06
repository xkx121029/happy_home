<script setup>
/**
 * 页面管理列表。
 */
import { Plus, Search, Edit, Trash2, Eye, FileText } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import Toast from '~/components/Toast.vue';
import { useModal, useToast } from '~/composables/useModal';
import { useAdminData } from '~/composables/useAdminData';

definePageMeta({ layout: 'admin' });

const { confirm, isOpen: isModalOpen, modalConfig, closeModal } = useModal();
const { showToast, isOpen: isToastOpen, toastConfig, closeToast } = useToast();
const { pages, pagesCrud, ensureLoaded } = useAdminData();

const searchQuery = ref('');

onMounted(() => ensureLoaded());

const filteredPages = computed(() =>
  pages.value.filter(
    (page) =>
      (page.title || '').toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      (page.slug || '').toLowerCase().includes(searchQuery.value.toLowerCase())
  )
);

const handleDelete = async (page) => {
  const confirmed = await confirm({ title: '确认删除', message: `确定要删除《${page.title}》吗？` });
  if (!confirmed) return;
  try {
    await pagesCrud.delete(page.id);
    showToast('页面已删除', 'success');
  } catch (err) {
    showToast(err.message || '删除失败', 'error');
  }
};

const handlePreviewPage = (page) => {
  if (page.status === 'published') {
    window.open(`/page/${page.slug}`, '_blank');
  } else {
    window.alert('该页面尚未发布，无法预览。请先发布页面。');
  }
};
</script>

<template>
  <div class="p-6">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-bold text-fg">页面管理</h1>
        <p class="text-muted mt-1">管理您网站的所有页面</p>
      </div>
      <NuxtLink
        to="/admin/pages/new"
        class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
      >
        <Plus class="w-4 h-4" />
        新建页面
      </NuxtLink>
    </div>

    <div class="bg-surface rounded-xl shadow-sm border border-line">
      <div class="p-4 border-b border-line">
        <div class="relative max-w-md">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="搜索页面..."
            class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4">
        <div
          v-for="page in filteredPages"
          :key="page.id"
          class="border border-line rounded-xl p-4 hover:border-accent/40 hover:shadow-sm transition-all bg-surface"
        >
          <div class="flex items-start justify-between mb-3">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 bg-surface-2 rounded-lg flex items-center justify-center">
                <FileText class="w-5 h-5 text-muted" />
              </div>
              <div>
                <h3 class="font-medium text-fg">{{ page.title }}</h3>
                <p class="text-sm text-muted">/{{ page.slug }}</p>
              </div>
            </div>
            <span
              class="px-2 py-1 text-xs font-medium rounded-full"
              :class="page.status === 'published' ? 'bg-success/12 text-success' : 'bg-warning/14 text-warning'"
            >
              {{ page.status === 'published' ? '已发布' : '草稿' }}
            </span>
          </div>

          <p class="text-sm text-muted line-clamp-2 mb-4">
            {{ page.content ? page.content.replace(/<[^>]*>/g, '').slice(0, 100) : '' }}...
          </p>

          <div class="flex items-center justify-between pt-3 border-t border-line">
            <span class="text-xs text-muted">{{ page.updatedAt }}</span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="p-2 text-muted hover:text-accent hover:bg-accent/12 rounded-lg transition-colors"
                :title="page.status === 'published' ? '预览页面' : '页面未发布，无法预览'"
                @click="handlePreviewPage(page)"
              >
                <Eye class="w-4 h-4" />
              </button>
              <NuxtLink
                :to="`/admin/pages/${page.id}/edit`"
                class="p-2 text-muted hover:text-accent hover:bg-accent/12 rounded-lg transition-colors"
              >
                <Edit class="w-4 h-4" />
              </NuxtLink>
              <button
                type="button"
                class="p-2 text-muted hover:text-danger hover:bg-danger/12 rounded-lg transition-colors"
                @click="handleDelete(page)"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="filteredPages.length === 0" class="py-12 text-center">
        <p class="text-muted">没有找到匹配的页面</p>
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
