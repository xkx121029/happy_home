<script setup>
/**
 * 页面编辑器（新建 / 编辑）。
 */
import { ArrowLeft, Save, Eye } from 'lucide-vue-next';
import RichTextEditor from '~/components/RichTextEditor.vue';
import ContentPreview from '~/components/ContentPreview.vue';
import { useAdminData } from '~/composables/useAdminData';

const route = useRoute();
const router = useRouter();
const { pages, pagesCrud, ensureLoaded } = useAdminData();

const title = ref('');
const content = ref('');
const slug = ref('');
const status = ref('draft');
const showPreview = ref(false);
const pageId = ref(null);

onMounted(() => ensureLoaded());

watch(
  [() => route.params.id, pages],
  (id) => {
    if (!id) {
      pageId.value = null;
      title.value = '';
      content.value = '';
      slug.value = '';
      status.value = 'draft';
      return;
    }
    if (pageId.value) return; // 已加载过就不再覆盖正在编辑的表单
    const fetchedPage = pages.value.find((p) => p.id === id);
    if (fetchedPage) {
      pageId.value = fetchedPage.id;
      title.value = fetchedPage.title || '';
      content.value = fetchedPage.content || '';
      slug.value = fetchedPage.slug || '';
      status.value = fetchedPage.status || 'draft';
    }
  },
  { immediate: true }
);

const generateSlug = (titleStr) =>
  titleStr
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');

const handleTitleChange = (e) => {
  title.value = e.target.value;
  if (!pageId.value) slug.value = generateSlug(title.value);
};

const handleSave = async () => {
  if (!title.value.trim()) {
    window.alert('请输入页面标题');
    return;
  }
  if (!content.value.trim()) {
    window.alert('请输入页面内容');
    return;
  }

  const pageData = {
    title: title.value,
    content: content.value,
    slug: slug.value || generateSlug(title.value),
    status: status.value,
  };

  try {
    if (pageId.value) {
      await pagesCrud.update(pageId.value, pageData);
    } else {
      await pagesCrud.create(pageData);
    }
    router.push('/admin/pages');
  } catch (error) {
    console.error('保存页面失败:', error);
    window.alert('保存页面失败，请重试');
  }
};
</script>

<template>
  <div class="p-6">
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-4">
        <button
          type="button"
          class="p-2 text-muted hover:text-fg hover:bg-surface-2 rounded-lg transition-colors"
          @click="router.push('/admin/pages')"
        >
          <ArrowLeft class="w-5 h-5" />
        </button>
        <div>
          <h1 class="text-2xl font-bold text-fg">{{ pageId ? '编辑页面' : '新建页面' }}</h1>
          <p class="text-muted mt-1">创建和管理网站页面</p>
        </div>
      </div>
      <div class="flex items-center gap-3">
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
          class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
          @click="handleSave"
        >
          <Save class="w-4 h-4" />
          {{ status === 'published' ? '更新发布' : '保存草稿' }}
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2">
        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <input
            :value="title"
            type="text"
            placeholder="输入页面标题..."
            class="w-full text-2xl font-bold text-fg border-none focus:outline-none focus:ring-0 mb-6 bg-transparent"
            @input="handleTitleChange"
          />

          <RichTextEditor v-model:value="content" />
        </div>
      </div>

      <div class="space-y-6">
        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h3 class="font-semibold text-fg mb-4">页面设置</h3>

          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-fg mb-2">发布状态</label>
              <div class="flex gap-2">
                <button
                  type="button"
                  class="flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
                  :class="status === 'draft' ? 'bg-warning text-warning-fg' : 'bg-surface-2 text-fg hover:bg-line'"
                  @click="status = 'draft'"
                >
                  草稿
                </button>
                <button
                  type="button"
                  class="flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
                  :class="status === 'published' ? 'bg-success text-success-fg' : 'bg-surface-2 text-fg hover:bg-line'"
                  @click="status = 'published'"
                >
                  发布
                </button>
              </div>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">URL Slug</label>
              <div class="flex items-center gap-2">
                <span class="text-muted text-sm">/</span>
                <input
                  v-model="slug"
                  type="text"
                  placeholder="page-url"
                  class="flex-1 px-3 py-2 border border-line rounded-lg bg-surface text-fg text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
              <p class="text-xs text-muted mt-2">页面访问地址: /{{ slug || 'page-url' }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <ContentPreview v-if="showPreview" :content="content" :title="title" type="page" @close="showPreview = false" />
  </div>
</template>
