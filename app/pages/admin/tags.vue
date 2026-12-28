<script setup>
import { storeToRefs } from 'pinia';
import { useTaxonomyStore } from '~/stores/taxonomy';
const taxonomyStore = useTaxonomyStore();
const { tags } = storeToRefs(taxonomyStore);
const tagsCrud = taxonomyStore.tagsCrud;
const ensureLoaded = (options = {}) => Promise.all([taxonomyStore.ensureTags(options)]);
/**
 * 标签管理：列表 / 标签云两种视图 + 新建编辑弹窗。
 */
import { Plus, Search, Edit, Trash2, Tag, Layers, Grid, X } from 'lucide-vue-next';
import { useModal, useToast } from '~/composables/useModal';
definePageMeta({ layout: 'admin' });

const { confirm } = useModal();
const { showToast } = useToast();


const searchQuery = ref('');
const showModal = ref(false);
const editingTag = ref(null);
const viewMode = ref('list');
const formData = ref({ name: '', slug: '' });
const savingForm = ref(false);

onMounted(() => ensureLoaded());

const filteredTags = computed(() =>
  tags.value.filter((tag) =>
    (tag.name || '').toLowerCase().includes(searchQuery.value.toLowerCase()) ||
    (tag.slug || '').toLowerCase().includes(searchQuery.value.toLowerCase())
  )
);

const getTagCloudStyle = (count) => {
  const maxCount = Math.max(...tags.value.map((t) => t.count), 1);
  const minSize = 12;
  const maxSize = 32;
  const scale = count / maxCount;
  return { fontSize: `${minSize + (maxSize - minSize) * scale}px` };
};

const handleOpenModal = (tag = null) => {
  if (tag) {
    editingTag.value = tag;
    formData.value = { name: tag.name, slug: tag.slug };
  } else {
    editingTag.value = null;
    formData.value = { name: '', slug: '' };
  }
  showModal.value = true;
};

const handleCloseModal = () => {
  showModal.value = false;
  editingTag.value = null;
  formData.value = { name: '', slug: '' };
};

const handleInputChange = (e) => {
  const { name, value } = e.target;
  formData.value[name] = value;
  if (name === 'name' && !editingTag.value) {
    formData.value.slug = value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '-').replace(/-+/g, '-');
  }
};

const handleSave = async (data) => {
  try {
    if (data.id) {
      await tagsCrud.update(data.id, data);
      showToast('标签更新成功', 'success');
    } else {
      await tagsCrud.create(data);
      showToast('标签创建成功', 'success');
    }
  } catch (err) {
    showToast(err.message || '保存标签失败', 'error');
    return false;
  }
  return true;
};

const handleSubmit = async () => {
  if (!formData.value.name.trim()) {
    showToast('请输入标签名称', 'warning');
    return;
  }
  if (!formData.value.slug.trim()) {
    showToast('请输入标签slug', 'warning');
    return;
  }
  const existingSlug = tags.value.find((t) => t.slug === formData.value.slug && t.id !== editingTag.value?.id);
  if (existingSlug) {
    showToast('该slug已存在，请使用不同的slug', 'warning');
    return;
  }

  savingForm.value = true;
  const ok = await handleSave(editingTag.value ? { ...editingTag.value, ...formData.value } : formData.value);
  savingForm.value = false;
  if (ok) handleCloseModal();
};

const handleDelete = async (tag) => {
  const confirmed = await confirm({
    title: '确认删除',
    message: `确定要删除标签"${tag.name}"吗？`,
  });
  if (confirmed) {
    try {
      await tagsCrud.delete(tag.id);
      showToast('标签删除成功', 'success');
    } catch (err) {
      showToast(err.message || '删除失败', 'error');
    }
  }
};
</script>

<template>
  <div class="admin-container">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">标签管理</h1>
        <p class="text-muted mt-1">管理您网站的文章标签</p>
      </div>
      <div class="flex items-center gap-3">
        <div class="flex bg-surface-2 rounded-lg p-1">
          <button
            type="button"
            class="p-2 rounded-md transition-colors"
            :class="viewMode === 'list' ? 'bg-surface text-accent' : 'text-muted hover:text-fg'"
            aria-label="列表视图"
            title="列表视图"
            @click="viewMode = 'list'"
          >
            <Grid class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="p-2 rounded-md transition-colors"
            :class="viewMode === 'cloud' ? 'bg-surface text-accent' : 'text-muted hover:text-fg'"
            aria-label="标签云视图"
            title="标签云视图"
            @click="viewMode = 'cloud'"
          >
            <Layers class="w-4 h-4" />
          </button>
        </div>
        <button
          type="button"
          class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
          @click="handleOpenModal()"
        >
          <Plus class="w-4 h-4" />
          新建标签
        </button>
      </div>
    </div>

    <div class="bg-surface rounded-xl shadow-sm border border-line">
      <div class="p-4 border-b border-line">
        <div class="relative max-w-md">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="搜索标签..."
            class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
      </div>

      <div v-if="viewMode === 'list'" class="overflow-x-auto">
        <table class="w-full admin-table">
          <thead>
            <tr class="bg-bg">
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">名称</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">Slug</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">文章数</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">创建时间</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-muted uppercase tracking-wider">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="tag in filteredTags" :key="tag.id" class="hover:bg-surface-2">
              <td class="px-4 py-4">
                <div class="flex items-center gap-2">
                  <Tag class="w-5 h-5 text-info" />
                  <span class="font-medium text-fg">{{ tag.name }}</span>
                </div>
              </td>
              <td class="px-4 py-4 text-sm text-muted font-mono">{{ tag.slug }}</td>
              <td class="px-4 py-4">
                <span class="px-2 py-1 text-xs font-medium bg-info/12 text-info rounded-full">{{ tag.count }} 篇</span>
              </td>
              <td class="px-4 py-4 text-sm text-muted">{{ tag.createdAt }}</td>
              <td class="px-4 py-4">
                <div class="flex items-center justify-end gap-2">
                  <button type="button" class="p-2 text-muted hover:text-accent hover:bg-accent/12 rounded-lg transition-colors" :aria-label="`编辑标签 ${tag.name}`" :title="`编辑标签 ${tag.name}`" @click="handleOpenModal(tag)">
                    <Edit class="w-4 h-4" />
                  </button>
                  <button type="button" class="p-2 text-muted hover:text-danger hover:bg-danger/12 rounded-lg transition-colors" :aria-label="`删除标签 ${tag.name}`" :title="`删除标签 ${tag.name}`" @click="handleDelete(tag)">
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        <div v-if="filteredTags.length === 0" class="py-12 text-center">
          <Tag class="w-12 h-12 text-line mx-auto mb-4" />
          <p class="text-muted">没有找到匹配的标签</p>
        </div>
      </div>

      <div v-else class="p-6">
        <div class="flex flex-wrap gap-3 justify-center">
          <div v-for="tag in filteredTags" :key="tag.id" class="group relative">
            <span
              :style="getTagCloudStyle(tag.count)"
              class="inline-block px-4 py-2 bg-surface-2 text-fg rounded-full cursor-pointer hover:bg-accent/12 hover:text-accent transition-colors"
              @click="handleOpenModal(tag)"
            >
              {{ tag.name }}
              <span class="ml-1 text-xs opacity-60">({{ tag.count }})</span>
            </span>
            <div class="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-fg text-bg text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
              {{ tag.slug }}
            </div>
          </div>
        </div>

        <div v-if="filteredTags.length === 0" class="py-12 text-center">
          <Layers class="w-12 h-12 text-line mx-auto mb-4" />
          <p class="text-muted">没有找到匹配的标签</p>
        </div>
      </div>
    </div>

    <!-- Modal -->
    <Dialog :open="showModal" :title="editingTag ? '编辑标签' : '新建标签'" size="sm" :persistent="savingForm" @close="handleCloseModal">
      <form id="tag-edit-form" class="space-y-4" @submit.prevent="handleSubmit">
        <div>
          <label for="tag-name-input" class="mb-1.5 block text-xs font-medium text-fg">名称 <span class="text-danger">*</span></label>
          <input id="tag-name-input" type="text" name="name" :value="formData.name" required placeholder="输入标签名称" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15" @input="handleInputChange" />
        </div>
        <div>
          <label for="tag-slug-input" class="mb-1.5 block text-xs font-medium text-fg">Slug <span class="text-danger">*</span></label>
          <input id="tag-slug-input" type="text" name="slug" :value="formData.slug" required placeholder="tag-slug" class="h-10 w-full rounded-lg border border-line bg-surface px-3 font-mono text-sm text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15" @input="handleInputChange" />
        </div>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <Button variant="outline" :disabled="savingForm" @click="handleCloseModal">取消</Button>
          <Button type="submit" form="tag-edit-form" :loading="savingForm">{{ editingTag ? '保存修改' : '创建标签' }}</Button>
        </div>
      </template>
    </Dialog>
  </div>
</template>
