<script setup>
/**
 * 修订历史。快照由后端在保存文章时写（正文真的变了才记），
 * 这一页是只读的，只有回滚与删除两个写操作。
 *
 * 并排对比的左右两列由同一个 diff 数组驱动：遍历一次，每个条目产出
 * 左右两个格子，same/del 填左、same/add 填右 —— 两列天然逐行对齐。
 */
import { History, RotateCcw, Trash2, GitCompare, Search, FileText, Loader2 } from 'lucide-vue-next';
import { useAdminData } from '~/composables/useAdminData';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useModal, useToast } from '~/composables/useModal';
import Modal from '~/components/Modal.vue';
import Toast from '~/components/Toast.vue';
import StatusBadge from '~/components/ui/StatusBadge.vue';
import { revisionsAPI } from '~/services/api';
import { formatDateTime } from '~/lib/format';
import { htmlToLines } from '~/lib/sanitize';
import { diffLines, summarizeDiff } from '~/lib/diff';

definePageMeta({ layout: 'admin' });

const STATUS_LABELS = {
  published: { text: '已发布', tone: 'success' },
  draft: { text: '草稿', tone: 'neutral' },
  future: { text: '定时', tone: 'info' },
  pending: { text: '待审核', tone: 'warning' },
  private: { text: '私密', tone: 'warning' },
};

const { posts, ensureLoaded } = useAdminData();
const { settings } = useSiteSettings();
const timeZone = computed(() => settings.value?.timezone);
const { confirm, isOpen: isModalOpen, modalConfig, closeModal } = useModal();
const { showToast, isOpen: isToastOpen, toastConfig, closeToast } = useToast();

const selectedPostId = ref(null);
const searchQuery = ref('');
const revisions = ref([]);
const isLoadingList = ref(false);
const compare = ref(null);
const isLoadingCompare = ref(false);

onMounted(() => ensureLoaded());

const selectedPost = computed(() => posts.value.find((post) => post.id === selectedPostId.value) || null);

const filteredPosts = computed(() =>
  (posts.value || []).filter((post) =>
    post?.title?.toLowerCase().includes(searchQuery.value.trim().toLowerCase())
  )
);

const loadRevisions = async (postId) => {
  isLoadingList.value = true;
  try {
    const response = await revisionsAPI.listForPost(postId);
    revisions.value = response.data || [];
  } catch (error) {
    revisions.value = [];
    showToast(error.message || '加载修订记录失败', 'error');
  } finally {
    isLoadingList.value = false;
  }
};

watch(selectedPostId, (value) => {
  if (value) loadRevisions(value);
  else revisions.value = [];
});

// 详情端点会一并带上当前版本，所以对比视图只发这一次请求
const handleOpenCompare = async (revision) => {
  isLoadingCompare.value = true;
  try {
    const response = await revisionsAPI.getById(revision.id);
    compare.value = { revision: response.data, current: response.current };
  } catch (error) {
    showToast(error.message || '加载版本详情失败', 'error');
  } finally {
    isLoadingCompare.value = false;
  }
};

const handleRestore = async (revision) => {
  const okToRestore = await confirm({
    title: '恢复到此版本',
    message: `将把「${selectedPost.value?.title || '该文章'}」的标题与正文回滚到 ${formatDateTime(
      revision.createdAt,
      timeZone.value
    )} 的版本。当前内容会先自动留一份快照，可以再回滚回来。`,
    confirmText: '恢复',
  });
  if (!okToRestore) return;

  try {
    await revisionsAPI.restore(revision.id);
    compare.value = null;
    // 回滚本身也会留一份快照，所以要重新拉列表
    await loadRevisions(revision.postId);
    showToast('已恢复到该版本', 'success');
  } catch (error) {
    showToast(error.message || '恢复失败', 'error');
  }
};

const handleDelete = async (revision) => {
  const okToDelete = await confirm({
    title: '删除修订',
    message: '删除后这一份快照就无法再恢复，确定继续吗？',
    confirmText: '删除',
    type: 'error',
  });
  if (!okToDelete) return;

  try {
    await revisionsAPI.delete(revision.id);
    if (compare.value?.revision?.id === revision.id) compare.value = null;
    revisions.value = revisions.value.filter((item) => item.id !== revision.id);
    showToast('修订记录已删除', 'success');
  } catch (error) {
    showToast(error.message || '删除失败', 'error');
  }
};

// ------------------------------------------------------------ 对比弹窗
const leftLines = computed(() => htmlToLines(compare.value?.revision?.content));
const rightLines = computed(() => htmlToLines(compare.value?.current?.content));
const parts = computed(() => diffLines(leftLines.value.join('\n'), rightLines.value.join('\n')));
const summary = computed(() => summarizeDiff(parts.value));
const titleChanged = computed(() => compare.value?.revision?.title !== compare.value?.current?.title);
</script>

<template>
  <div class="p-6">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-bold text-fg">修订历史</h1>
        <p class="text-muted mt-1">保存文章时若正文有变化，后端会自动留一份快照，可以在这里对比与回滚</p>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-1">
        <div class="bg-surface rounded-xl shadow-sm border border-line">
          <div class="p-4 border-b border-line">
            <div class="relative">
              <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                v-model="searchQuery"
                type="text"
                placeholder="搜索文章..."
                class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>
          <div class="max-h-[60vh] overflow-y-auto">
            <div v-if="filteredPosts.length > 0" class="divide-y divide-line">
              <button
                v-for="post in filteredPosts"
                :key="post.id"
                type="button"
                class="w-full p-4 text-left hover:bg-surface-2 transition-colors"
                :class="selectedPostId === post.id && 'bg-accent/12'"
                @click="selectedPostId = post.id"
              >
                <div class="flex items-start gap-3">
                  <FileText class="w-5 h-5 text-muted mt-0.5 shrink-0" />
                  <div class="flex-1 min-w-0">
                    <div class="font-medium text-fg truncate">{{ post.title }}</div>
                    <div class="flex items-center gap-2 mt-1.5">
                      <StatusBadge v-if="STATUS_LABELS[post.status]" :tone="STATUS_LABELS[post.status].tone">
                        {{ STATUS_LABELS[post.status].text }}
                      </StatusBadge>
                      <span class="text-xs text-muted">{{ formatDateTime(post.updatedAt, timeZone) }}</span>
                    </div>
                  </div>
                </div>
              </button>
            </div>
            <div v-else class="p-6 text-center text-muted">没有找到文章</div>
          </div>
        </div>
      </div>

      <div class="lg:col-span-2">
        <div class="bg-surface rounded-xl shadow-sm border border-line">
          <template v-if="selectedPost">
            <div class="p-4 border-b border-line flex items-center justify-between">
              <div class="flex items-center gap-3">
                <History class="w-5 h-5 text-muted" />
                <div>
                  <h2 class="font-semibold text-fg">{{ selectedPost.title }}</h2>
                  <p class="text-sm text-muted">
                    {{ isLoadingList ? '加载中…' : `共 ${revisions.length} 条修订记录` }}
                  </p>
                </div>
              </div>
            </div>

            <div v-if="isLoadingList" class="p-12 text-center text-muted">
              <Loader2 class="w-6 h-6 animate-spin mx-auto mb-3" />
              正在加载修订记录
            </div>

            <div v-else-if="revisions.length > 0" class="divide-y divide-line">
              <div
                v-for="revision in revisions"
                :key="revision.id"
                class="p-4 hover:bg-surface-2 transition-colors flex items-start justify-between gap-4"
              >
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2 text-sm text-muted">
                    <History class="w-4 h-4" />
                    <span>{{ formatDateTime(revision.createdAt, timeZone) }}</span>
                    <span class="text-line">|</span>
                    <span>作者：{{ revision.author || '未知' }}</span>
                  </div>
                  <div class="mt-2 font-medium text-fg truncate">{{ revision.title }}</div>
                  <div class="text-sm text-muted mt-1 line-clamp-2">{{ revision.excerpt || '无摘要' }}</div>
                  <div class="text-xs text-muted mt-1">
                    正文 {{ revision.contentLength ?? 0 }} 字符
                    {{ revision.title !== selectedPost.title && '· 标题与当前版本不同' }}
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    class="p-2 text-muted hover:text-accent hover:bg-accent/12 rounded-lg transition-colors"
                    title="与当前版本对比"
                    @click="handleOpenCompare(revision)"
                  >
                    <GitCompare class="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    class="p-2 text-muted hover:text-success hover:bg-success/12 rounded-lg transition-colors"
                    title="恢复到该版本"
                    @click="handleRestore(revision)"
                  >
                    <RotateCcw class="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    class="p-2 text-muted hover:text-danger hover:bg-danger/12 rounded-lg transition-colors"
                    title="删除"
                    @click="handleDelete(revision)"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div v-else class="p-12 text-center">
              <History class="w-12 h-12 text-line mx-auto mb-4" />
              <p class="text-muted">该文章暂无修订记录</p>
              <p class="text-sm text-muted mt-2">
                只有正文真正变化时才会留快照，仅改错别字之外的保存不会产生记录
              </p>
            </div>
          </template>

          <div v-else class="p-12 text-center">
            <History class="w-12 h-12 text-line mx-auto mb-4" />
            <p class="text-muted">请选择一篇文章查看修订历史</p>
          </div>
        </div>
      </div>
    </div>

    <div v-if="isLoadingCompare" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-xl px-6 py-5 flex items-center gap-3">
        <Loader2 class="w-5 h-5 animate-spin text-accent" />
        <span class="text-fg">正在读取版本内容</span>
      </div>
    </div>

    <div v-if="compare" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div class="bg-surface rounded-xl shadow-xl w-full max-w-6xl max-h-[88vh] flex flex-col overflow-hidden">
        <div class="flex items-start justify-between p-6 border-b border-line">
          <div>
            <h3 class="text-lg font-bold text-fg flex items-center gap-2">
              <GitCompare class="w-5 h-5 text-muted" />
              版本对比
            </h3>
            <p class="text-sm text-muted mt-1">
              {{ formatDateTime(compare.revision?.createdAt, timeZone) }} 的版本 → 当前版本
            </p>
            <div class="flex items-center gap-3 mt-2 text-sm">
              <span class="text-success">新增 {{ summary.added }} 行</span>
              <span class="text-danger">删除 {{ summary.removed }} 行</span>
              <span v-if="summary.changed === 0" class="text-muted">正文没有差异</span>
            </div>
          </div>
          <button
            type="button"
            class="p-2 text-muted hover:text-fg hover:bg-surface-2 rounded-lg transition-colors"
            aria-label="关闭"
            @click="compare = null"
          >
            ×
          </button>
        </div>

        <div class="grid grid-cols-2 gap-px bg-line border-b border-line text-sm">
          <div class="bg-surface-2 px-4 py-2">
            <div class="text-xs text-muted mb-1">该版本</div>
            <div class="font-medium truncate" :class="titleChanged ? 'text-danger' : 'text-fg'">
              {{ compare.revision?.title }}
            </div>
          </div>
          <div class="bg-surface-2 px-4 py-2">
            <div class="text-xs text-muted mb-1">当前版本</div>
            <div class="font-medium truncate" :class="titleChanged ? 'text-success' : 'text-fg'">
              {{ compare.current?.title }}
            </div>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto">
          <div v-if="parts.length === 0" class="p-12 text-center text-muted">两个版本都没有正文内容</div>
          <div v-else class="grid grid-cols-2 gap-px bg-line">
            <template v-for="(part, index) in parts" :key="index">
              <div
                class="px-4 py-0.5 min-h-[1.5rem] whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-fg"
                :class="part.type === 'del' && 'bg-danger/12'"
              >
                {{ part.type === 'add' ? '' : part.text }}
              </div>
              <div
                class="px-4 py-0.5 min-h-[1.5rem] whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-fg"
                :class="part.type === 'add' && 'bg-success/12'"
              >
                {{ part.type === 'del' ? '' : part.text }}
              </div>
            </template>
          </div>
        </div>

        <div class="p-6 border-t border-line flex justify-end gap-3">
          <button
            type="button"
            class="px-4 py-2 border border-line text-fg rounded-lg font-medium hover:bg-surface-2 transition-colors"
            @click="compare = null"
          >
            关闭
          </button>
          <button
            type="button"
            class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
            @click="handleRestore(compare.revision)"
          >
            <RotateCcw class="w-4 h-4" />
            恢复到该版本
          </button>
        </div>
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
