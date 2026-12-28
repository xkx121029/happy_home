<script setup>
import { storeToRefs } from 'pinia';
import { useMediaStore } from '~/stores/media';
const mediaStore = useMediaStore();
const { mediaItems } = storeToRefs(mediaStore);
const mediaCrud = mediaStore.mediaCrud;
const ensureLoaded = (options = {}) => Promise.all([mediaStore.ensureLoaded(options)]);
/**
 * 媒体库。上传真正写库（旧版 props.onUpload 是个空回调，文件从来没存进去过）。
 */
import { Plus, Search, Trash2, Upload, X, Download, Image as ImageIcon, FileIcon } from 'lucide-vue-next';
import { useModal, useToast } from '~/composables/useModal';
definePageMeta({ layout: 'admin' });

const { confirm, alert } = useModal();
const { showToast } = useToast();


const searchQuery = ref('');
const showUpload = ref(false);
const dragOver = ref(false);
const uploadProgress = ref(0);
const isUploading = ref(false);
const fileInputRef = ref(null);
let progressInterval = null;

onMounted(() => ensureLoaded());
onBeforeUnmount(() => {
  if (progressInterval) clearInterval(progressInterval);
});

const filteredMedia = computed(() =>
  mediaItems.value.filter((item) => (item.name || '').toLowerCase().includes(searchQuery.value.toLowerCase()))
);

const handleFileSelect = (e) => {
  const files = e.target.files;
  if (files && files.length > 0) handleUpload(files[0]);
};

const handleUpload = async (file) => {
  if (!file) return;

  const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    await alert('请上传 JPG、PNG、GIF 或 WebP 格式的图片', 'warning');
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    await alert('图片大小不能超过 2MB', 'warning');
    return;
  }

  isUploading.value = true;
  uploadProgress.value = 0;

  if (progressInterval) clearInterval(progressInterval);
  // 模拟上传进度（真实写库发生在 reader.onload 里）
  progressInterval = setInterval(() => {
    if (uploadProgress.value >= 90) {
      clearInterval(progressInterval);
      progressInterval = null;
      uploadProgress.value = 90;
      return;
    }
    uploadProgress.value += 10;
  }, 100);

  try {
    const reader = new FileReader();
    reader.onload = async (e) => {
      if (progressInterval) clearInterval(progressInterval);
      progressInterval = null;
      uploadProgress.value = 100;

      try {
        await mediaCrud.create({
          name: file.name,
          url: e.target.result,
          size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
          type: file.type,
        });
      } catch (err) {
        await alert(err.message || '上传失败，请重试', 'error');
      }

      setTimeout(() => {
        isUploading.value = false;
        uploadProgress.value = 0;
        showUpload.value = false;
        if (fileInputRef.value) fileInputRef.value.value = '';
      }, 500);
    };
    reader.readAsDataURL(file);
  } catch {
    if (progressInterval) clearInterval(progressInterval);
    progressInterval = null;
    await alert('上传失败，请重试', 'error');
    isUploading.value = false;
    uploadProgress.value = 0;
  }
};

const handleDragOver = (e) => {
  e.preventDefault();
  dragOver.value = true;
};

const handleDragLeave = (e) => {
  e.preventDefault();
  dragOver.value = false;
};

const handleDrop = (e) => {
  e.preventDefault();
  dragOver.value = false;
  const files = e.dataTransfer.files;
  if (files && files.length > 0) handleUpload(files[0]);
};

const openInNewTab = (url) => window.open(url, '_blank');

const handleDelete = async (id, name) => {
  const confirmed = await confirm({
    title: '确认删除',
    message: `确定要删除 "${name}" 吗？此操作不可撤销。`,
  });
  if (confirmed) {
    try {
      await mediaCrud.delete(id);
      showToast('文件删除成功', 'success');
    } catch (err) {
      showToast(err.message || '删除失败', 'error');
    }
  }
};

const downloadFile = (item) => {
  const link = document.createElement('a');
  link.href = item.url;
  link.download = item.name;
  link.click();
};
</script>

<template>
  <div class="admin-container">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">媒体库</h1>
        <p class="text-muted mt-1">管理您网站的所有媒体文件 · 共 {{ mediaItems.length }} 个文件</p>
      </div>
      <button
        type="button"
        class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
        @click="showUpload = true"
      >
        <Plus class="w-4 h-4" />
        上传媒体
      </button>
    </div>

    <div class="bg-surface rounded-xl shadow-sm border border-line">
      <div class="p-4 border-b border-line">
        <div class="relative max-w-md">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="搜索媒体文件..."
            class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
      </div>

      <div class="p-4">
        <div v-if="filteredMedia.length > 0" class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          <div v-for="item in filteredMedia" :key="item.id" class="relative group">
            <div class="aspect-video rounded-lg overflow-hidden bg-surface-2">
              <img
                v-if="item.type && item.type.startsWith('image/')"
                :src="item.url"
                :alt="item.name"
                class="w-full h-full object-cover cursor-pointer"
                @click="openInNewTab(item.url)"
              />
              <div v-else class="w-full h-full flex items-center justify-center">
                <FileIcon class="w-12 h-12 text-muted" />
              </div>
            </div>

            <div class="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-2">
              <button
                type="button"
                class="p-2 bg-surface rounded-lg text-fg hover:bg-surface-2 transition-colors"
                title="查看大图"
                @click="openInNewTab(item.url)"
              >
                <ImageIcon class="w-4 h-4" />
              </button>
              <button
                type="button"
                class="p-2 bg-surface rounded-lg text-fg hover:bg-surface-2 transition-colors"
                title="下载"
                @click="downloadFile(item)"
              >
                <Download class="w-4 h-4" />
              </button>
              <button
                type="button"
                class="p-2 bg-surface rounded-lg text-danger hover:bg-danger/12 transition-colors"
                title="删除"
                @click="handleDelete(item.id, item.name)"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>

            <div class="mt-2">
              <p class="text-sm text-fg truncate" :title="item.name">{{ item.name }}</p>
              <p class="text-xs text-muted">{{ item.size }}</p>
            </div>
          </div>
        </div>

        <div v-else class="py-20 text-center">
          <ImageIcon class="w-16 h-16 text-line mx-auto mb-4" />
          <h3 class="text-lg font-semibold text-fg mb-2">
            {{ searchQuery ? '没有找到匹配的文件' : '还没有上传任何文件' }}
          </h3>
          <p class="text-muted mb-4">
            {{ searchQuery ? '尝试使用不同的关键词搜索' : '点击上方按钮开始上传' }}
          </p>
          <button
            v-if="!searchQuery"
            type="button"
            class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors"
            @click="showUpload = true"
          >
            上传第一个文件
          </button>
        </div>
      </div>
    </div>

    <Dialog :open="showUpload" title="上传媒体" size="sm" :persistent="isUploading" @close="!isUploading && (showUpload = false)">
      <div
        class="rounded-xl border-2 border-dashed p-8 text-center transition-colors"
        :class="dragOver ? 'border-accent bg-accent/10' : 'border-line'"
        @dragover="handleDragOver"
        @dragleave="handleDragLeave"
        @drop="handleDrop"
      >
        <Upload class="mx-auto mb-3 h-8 w-8 text-muted" />
        <p class="text-sm text-muted">拖拽图片到此处，或点击下方按钮选择</p>
        <label class="mt-4 inline-flex cursor-pointer items-center rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-700">
          选择图片
          <input ref="fileInputRef" type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="sr-only" :disabled="isUploading" @change="handleFileSelect" />
        </label>
        <p class="mt-3 text-xs text-muted">支持 JPG、PNG、GIF、WebP，单张不超过 2MB</p>
      </div>

      <div v-if="isUploading" class="mt-5" role="status">
        <div class="mb-1.5 flex justify-between text-xs text-muted"><span>正在写入媒体库…</span><span class="tabular-nums">{{ uploadProgress }}%</span></div>
        <div class="h-2 overflow-hidden rounded-full bg-surface-2"><div class="h-full bg-accent transition-all duration-200" :style="{ width: `${uploadProgress}%` }" /></div>
      </div>
    </Dialog>
  </div>
</template>
