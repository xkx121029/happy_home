<script setup>
/**
 * 文章编辑器（新建 / 编辑）。快照由后端在 PUT 里写（只在正文真的变了时记），
 * 前端不做任何事；回滚打真实端点，后端先留档再覆盖。
 */
import { ArrowLeft, Save, Eye, Calendar, Tag, Clock, History, RotateCcw, X } from 'lucide-vue-next';
import RichTextEditor from '~/components/RichTextEditor.vue';
import ContentPreview from '~/components/ContentPreview.vue';
import Modal from '~/components/Modal.vue';
import Toast from '~/components/Toast.vue';
import PluginSlot from '~/components/PluginSlot.vue';
import { SLOTS } from '~/plugin-system/slots';
import { useModal, useToast } from '~/composables/useModal';
import { useAdminData } from '~/composables/useAdminData';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useSanitize } from '~/composables/useSanitize';
import { toDateTimeInputValue, formatDateTime } from '~/lib/format';
import { revisionsAPI } from '~/services/api';

const route = useRoute();
const router = useRouter();

const { confirm, alert, isOpen: isModalOpen, modalConfig, closeModal } = useModal();
const { showToast, isOpen: isToastOpen, toastConfig, closeToast } = useToast();
const { settings } = useSiteSettings();
const timeZone = computed(() => settings.value?.timezone);
const { posts, categories, postsCrud, ensureLoaded } = useAdminData();
const { html: sanitizeHtml } = useSanitize();

const id = computed(() => (route.params.id ? String(route.params.id) : null));

const title = ref('');
const content = ref('');
const excerpt = ref('');
const category = ref('');
const tags = ref([]);
const newTag = ref('');
const showPreview = ref(false);
const isPublished = ref(false);
const postId = ref(null);
const isSticky = ref(false);
const publishType = ref('now');
const publishDate = ref('');
const showRevisions = ref(false);
const selectedRevision = ref(null);
const revisions = ref([]);

onMounted(() => ensureLoaded());

// 本地列表里有这篇文章就填表（posts 加载完成后 watch 会重试）
watch(
  [id, posts, categories, timeZone],
  () => {
    if (!id.value) return;
    const fetchedPost = posts.value.find((p) => p.id === id.value);
    if (!fetchedPost) return;

    postId.value = fetchedPost.id;
    title.value = fetchedPost.title || '';
    content.value = fetchedPost.content || '';
    excerpt.value = fetchedPost.excerpt || '';
    category.value = fetchedPost.category || categories.value[0] || '';
    tags.value = fetchedPost.tags || [];
    isPublished.value = fetchedPost.status === 'published';
    isSticky.value = fetchedPost.sticky || false;
    if (fetchedPost.status === 'future') {
      publishType.value = 'scheduled';
      // 库里存的是 UTC，输入框要的是站点时区的墙上时间
      publishDate.value = toDateTimeInputValue(fetchedPost.publishDate, timeZone.value);
    }
  },
  { immediate: true }
);

const handleAddTag = (e) => {
  if (e.key === 'Enter' && newTag.value.trim()) {
    e.preventDefault();
    if (!tags.value.includes(newTag.value.trim())) {
      tags.value = [...tags.value, newTag.value.trim()];
    }
    newTag.value = '';
  }
};

const handleRemoveTag = (tagToRemove) => {
  tags.value = tags.value.filter((tag) => tag !== tagToRemove);
};

const handleSave = async (data) => {
  try {
    if (data.id) {
      await postsCrud.update(data.id, data);
    } else {
      await postsCrud.create(data);
    }
    showToast('文章已保存', 'success');
    router.push('/admin/posts');
  } catch (err) {
    showToast(err.message || '保存失败', 'error');
  }
};

const handleSaveDraft = async () => {
  const postData = {
    title: title.value || '无标题',
    content: content.value,
    excerpt: excerpt.value || content.value.replace(/<[^>]*>/g, '').slice(0, 100) + '...',
    status: 'draft',
    publishDate: null,
    category: category.value,
    tags: tags.value,
    sticky: isSticky.value,
    author: 'admin',
  };
  await handleSave({ ...postData, id: postId.value });
};

const handlePublish = async () => {
  if (!title.value.trim()) {
    await alert('请输入文章标题', 'warning');
    return;
  }
  if (!content.value.trim()) {
    await alert('请输入文章内容', 'warning');
    return;
  }
  if (publishType.value === 'scheduled' && !publishDate.value) {
    await alert('请选择定时发布时间', 'warning');
    return;
  }

  const postData = {
    title: title.value,
    content: content.value,
    excerpt: excerpt.value || content.value.replace(/<[^>]*>/g, '').slice(0, 100) + '...',
    status: publishType.value === 'scheduled' ? 'future' : 'published',
    publishDate: publishType.value === 'scheduled' ? publishDate.value : null,
    category: category.value,
    tags: tags.value,
    sticky: isSticky.value,
    author: 'admin',
  };

  await handleSave({ ...postData, id: postId.value });
};

const loadRevisions = async (targetPostId) => {
  try {
    const response = await revisionsAPI.listForPost(targetPostId);
    revisions.value = response.data || [];
  } catch (err) {
    revisions.value = [];
    showToast(err.message || '加载修订记录失败', 'error');
  }
};

// 后端会先把当前版本留档再覆盖，所以「点错了」也能再滚回来
const handleRestoreRevision = async (revision) => {
  const confirmed = await confirm({
    title: '确认恢复',
    message: `将把标题与正文回滚到 ${formatDateTime(revision.createdAt, timeZone.value)} 的版本。当前内容会先自动留一份快照，可以再回滚回来。`,
    confirmText: '恢复',
  });
  if (!confirmed) return;

  try {
    const response = await revisionsAPI.restore(revision.id);
    const restored = response.data;
    if (restored) {
      title.value = restored.title || '';
      content.value = restored.content || '';
      excerpt.value = restored.excerpt || '';
    }
    selectedRevision.value = null;
    showRevisions.value = false;
    if (postId.value) await loadRevisions(postId.value);
    showToast('已恢复到该版本', 'success');
  } catch (err) {
    showToast(err.message || '恢复失败', 'error');
  }
};

const openRevisions = () => {
  showRevisions.value = true;
  if (postId.value) loadRevisions(postId.value);
};

const sanitizedRevisionContent = computed(() => sanitizeHtml(selectedRevision.value?.content));
</script>

<template>
  <div class="p-6">
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-4">
        <button
          type="button"
          class="p-2 text-muted hover:text-fg hover:bg-surface-2 rounded-lg transition-colors"
          @click="router.push('/admin/posts')"
        >
          <ArrowLeft class="w-5 h-5" />
        </button>
        <div>
          <h1 class="text-2xl font-bold text-fg">{{ postId ? '编辑文章' : '新建文章' }}</h1>
          <p class="text-muted mt-1">创建精彩内容，分享您的故事</p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <button
          v-if="postId"
          type="button"
          class="px-4 py-2 border border-line text-fg rounded-lg font-medium hover:bg-surface-2 transition-colors flex items-center gap-2"
          @click="openRevisions"
        >
          <History class="w-4 h-4" />
          修订
        </button>
        <button
          type="button"
          class="px-4 py-2 border border-line text-fg rounded-lg font-medium hover:bg-surface-2 transition-colors flex items-center gap-2"
          @click="showPreview = true"
        >
          <Eye class="w-4 h-4" />
          预览
        </button>
        <button
          type="button"
          class="px-4 py-2 border border-line text-fg rounded-lg font-medium hover:bg-surface-2 transition-colors flex items-center gap-2"
          @click="handleSaveDraft"
        >
          <Save class="w-4 h-4" />
          保存草稿
        </button>
        <button
          type="button"
          class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
          @click="handlePublish"
        >
          <Save class="w-4 h-4" />
          {{ isPublished ? '更新发布' : '发布' }}
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2">
        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <input
            v-model="title"
            type="text"
            placeholder="输入文章标题..."
            class="w-full text-2xl font-bold text-fg border-none focus:outline-none focus:ring-0 mb-6 bg-transparent"
          />

          <RichTextEditor v-model:value="content" />
        </div>
      </div>

      <div class="space-y-6">
        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h3 class="font-semibold text-fg mb-4">文章设置</h3>

          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-fg mb-2">分类</label>
              <select
                v-model="category"
                class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option value="">选择分类</option>
                <option v-for="cat in categories || []" :key="cat.id || cat.name" :value="cat.name || cat">
                  {{ cat.name || cat }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">标签</label>
              <div class="flex gap-2 flex-wrap mb-2">
                <span
                  v-for="tag in tags"
                  :key="tag"
                  class="inline-flex items-center gap-1 px-2 py-1 bg-accent/12 text-accent rounded-full text-sm"
                >
                  {{ tag }}
                  <button type="button" class="hover:text-accent" @click="handleRemoveTag(tag)">x</button>
                </span>
              </div>
              <div class="relative">
                <Tag class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                <input
                  v-model="newTag"
                  type="text"
                  placeholder="输入标签后按回车添加"
                  class="w-full pl-10 pr-4 py-2 border border-line rounded-lg text-sm bg-surface text-fg"
                  @keydown="handleAddTag"
                />
              </div>
            </div>
          </div>
        </div>

        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h3 class="font-semibold text-fg mb-4">摘要</h3>
          <textarea
            v-model="excerpt"
            placeholder="文章摘要，将显示在文章列表中..."
            rows="4"
            class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg resize-none focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        <!-- 插件插槽：编辑器侧栏。内容检查插件在这里实时读标题/正文/摘要/标签。 -->
        <PluginSlot name="postEditorSidebar" :title="title" :content="content" :excerpt="excerpt" :tags="tags" />

        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h3 class="font-semibold text-fg mb-4">发布信息</h3>
          <div class="space-y-3 text-sm text-muted">
            <div class="flex items-center gap-2">
              <Calendar class="w-4 h-4 text-muted" />
              <span>创建日期: {{ new Date().toISOString().split('T')[0] }}</span>
            </div>
            <div class="flex items-center gap-2">
              <Calendar class="w-4 h-4 text-muted" />
              <span>更新日期: {{ new Date().toISOString().split('T')[0] }}</span>
            </div>
            <div><span>作者: admin</span></div>
            <div class="flex items-center justify-between pt-2 border-t border-line">
              <span>置顶文章</span>
              <button
                type="button"
                class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                :class="isSticky ? 'bg-accent' : 'bg-surface-2'"
                @click="isSticky = !isSticky"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-surface transition-transform"
                  :class="isSticky ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>
            <div class="pt-2 border-t border-line">
              <span
                class="inline-block px-2 py-1 rounded-full text-xs font-medium"
                :class="publishType === 'scheduled'
                  ? 'bg-info/12 text-info'
                  : isPublished
                    ? 'bg-success/12 text-success'
                    : 'bg-warning/14 text-warning'"
              >
                {{ publishType === 'scheduled' ? '定时发布' : isPublished ? '已发布' : '草稿' }}
              </span>
            </div>
          </div>
        </div>

        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h3 class="font-semibold text-fg mb-4">发布选项</h3>
          <div class="space-y-4">
            <div class="flex items-center gap-3">
              <input id="publishNow" v-model="publishType" type="radio" value="now" class="w-4 h-4 text-accent" />
              <label for="publishNow" class="text-sm text-fg">立即发布</label>
            </div>
            <div class="flex items-center gap-3">
              <input id="publishScheduled" v-model="publishType" type="radio" value="scheduled" class="w-4 h-4 text-accent" />
              <label for="publishScheduled" class="text-sm text-fg">定时发布</label>
            </div>
            <div v-if="publishType === 'scheduled'" class="pl-7">
              <input
                v-model="publishDate"
                type="datetime-local"
                class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <ContentPreview v-if="showPreview" :content="content" :title="title" type="article" @close="showPreview = false" />

    <div v-if="showRevisions" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div class="bg-surface rounded-xl shadow-xl max-w-4xl w-full max-h-[80vh] overflow-hidden">
        <div class="flex items-center justify-between p-6 border-b border-line">
          <h2 class="text-xl font-bold text-fg">修订历史</h2>
          <button
            type="button"
            class="p-2 text-muted hover:text-fg hover:bg-surface-2 rounded-lg"
            @click="showRevisions = false; selectedRevision = null"
          >
            <X class="w-5 h-5" />
          </button>
        </div>
        <div class="flex h-[calc(80vh-140px)]">
          <div class="w-1/3 border-r border-line overflow-y-auto">
            <div v-if="revisions.length > 0" class="divide-y divide-line">
              <button
                v-for="revision in revisions"
                :key="revision.id"
                type="button"
                class="w-full p-4 text-left hover:bg-surface-2 transition-colors"
                :class="selectedRevision?.id === revision.id && 'bg-accent/12'"
                @click="selectedRevision = revision"
              >
                <div class="text-sm font-medium text-fg truncate">
                  {{ revision.title.substring(0, 30) }}{{ revision.title.length > 30 ? '...' : '' }}
                </div>
                <div class="text-xs text-muted mt-1 flex items-center gap-1">
                  <Clock class="w-3 h-3" />
                  {{ new Date(revision.createdAt).toLocaleString() }}
                </div>
              </button>
            </div>
            <div v-else class="p-6 text-center text-muted">暂无修订记录</div>
          </div>
          <div class="w-2/3 p-6 overflow-y-auto">
            <div v-if="selectedRevision">
              <h3 class="text-lg font-bold text-fg mb-4">{{ selectedRevision.title }}</h3>
              <div class="text-sm text-muted mb-4 flex items-center gap-2">
                <span>修订时间: {{ new Date(selectedRevision.createdAt).toLocaleString() }}</span>
                <span>|</span>
                <span>作者: {{ selectedRevision.author }}</span>
              </div>
              <div class="rich-text max-w-none">
                <!-- eslint-disable-next-line vue/no-v-html —— sanitizedRevisionContent 已过白名单净化 -->
                <div v-html="sanitizedRevisionContent" />
              </div>
              <div class="mt-6 pt-4 border-t border-line">
                <button
                  type="button"
                  class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
                  @click="handleRestoreRevision(selectedRevision)"
                >
                  <RotateCcw class="w-4 h-4" />
                  恢复到该版本
                </button>
              </div>
            </div>
            <div v-else class="h-full flex items-center justify-center text-muted">
              选择一个修订版本查看详情
            </div>
          </div>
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
