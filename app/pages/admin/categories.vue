<script setup>
/**
 * 分类管理：树形表格 + 新建/编辑弹窗。
 */
import { Plus, Search, Edit, Trash2, FolderOpen, ChevronRight, X } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import { useToast } from '~/composables/useModal';
import { useAdminData } from '~/composables/useAdminData';

definePageMeta({ layout: 'admin' });

const { showToast } = useToast();
const { categories, categoriesCrud, ensureLoaded } = useAdminData();

const searchQuery = ref('');
const showModal = ref(false);
const editingCategory = ref(null);
const confirmModal = ref({ isOpen: false, title: '', message: '', onConfirm: null });
const formData = ref({ name: '', slug: '', description: '', parent: null });

onMounted(() => ensureLoaded());

const filteredCategories = computed(() =>
  categories.value.filter((cat) =>
    (cat.name || '').toLowerCase().includes(searchQuery.value.toLowerCase()) ||
    (cat.slug || '').toLowerCase().includes(searchQuery.value.toLowerCase()) ||
    (cat.description && cat.description.toLowerCase().includes(searchQuery.value.toLowerCase()))
  )
);

const getParentName = (parentId) => {
  const parent = categories.value.find((cat) => cat.id === parentId);
  return parent ? parent.name : '-';
};

const handleOpenModal = (category = null) => {
  if (category) {
    editingCategory.value = category;
    formData.value = {
      name: category.name,
      slug: category.slug,
      description: category.description || '',
      parent: category.parent,
    };
  } else {
    editingCategory.value = null;
    formData.value = { name: '', slug: '', description: '', parent: null };
  }
  showModal.value = true;
};

const handleCloseModal = () => {
  showModal.value = false;
  editingCategory.value = null;
  formData.value = { name: '', slug: '', description: '', parent: null };
};

const handleInputChange = (e) => {
  const { name, value } = e.target;
  formData.value[name] = value;
  // 自动生成 slug
  if (name === 'name' && !editingCategory.value) {
    formData.value.slug = value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '-').replace(/-+/g, '-');
  }
};

const handleSave = async (data) => {
  try {
    if (data.id) {
      await categoriesCrud.update(data.id, data);
      showToast('分类更新成功', 'success');
    } else {
      await categoriesCrud.create(data);
      showToast('分类创建成功', 'success');
    }
  } catch (err) {
    showToast(err.message || '保存分类失败', 'error');
  }
};

const handleSubmit = () => {
  if (!formData.value.name.trim()) {
    showToast('请输入分类名称', 'warning');
    return;
  }
  if (!formData.value.slug.trim()) {
    showToast('请输入分类slug', 'warning');
    return;
  }
  const existingSlug = categories.value.find(
    (cat) => cat.slug === formData.value.slug && cat.id !== editingCategory.value?.id
  );
  if (existingSlug) {
    showToast('该slug已存在，请使用不同的slug', 'warning');
    return;
  }

  if (editingCategory.value) {
    handleSave({ ...editingCategory.value, ...formData.value });
  } else {
    handleSave(formData.value);
  }
  handleCloseModal();
};

const handleDelete = (category) => {
  if (category.count > 0) {
    showToast(`该分类下有 ${category.count} 篇文章，无法删除`, 'warning');
    return;
  }
  const children = categories.value.filter((cat) => cat.parent === category.id);
  if (children.length > 0) {
    showToast('该分类下有子分类，请先删除子分类', 'warning');
    return;
  }
  confirmModal.value = {
    isOpen: true,
    title: '确认删除',
    message: `确定要删除分类"${category.name}"吗？`,
    onConfirm: async () => {
      try {
        await categoriesCrud.delete(category.id);
        showToast('分类删除成功', 'success');
      } catch (err) {
        showToast(err.message || '删除分类失败', 'error');
      }
    },
  };
};

// 树形展平：按层级展开成带 level 的行序列
const treeRows = computed(() => {
  const rows = [];
  const walk = (parentId, level) => {
    const items = filteredCategories.value.filter(
      (cat) => (cat.parent ?? null) === (parentId ?? null)
    );
    for (const category of items) {
      rows.push({ category, level });
      walk(category.id, level + 1);
    }
  };
  walk(null, 0);
  return rows;
});
</script>

<template>
  <div class="p-6">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-bold text-fg">分类管理</h1>
        <p class="text-muted mt-1">管理您网站的文章分类</p>
      </div>
      <button
        type="button"
        class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
        @click="handleOpenModal()"
      >
        <Plus class="w-4 h-4" />
        新建分类
      </button>
    </div>

    <div class="bg-surface rounded-xl shadow-sm border border-line">
      <div class="p-4 border-b border-line">
        <div class="relative max-w-md">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="搜索分类..."
            class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full">
          <thead>
            <tr class="bg-bg">
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">名称</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">Slug</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">描述</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">父分类</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">文章数</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-muted uppercase tracking-wider">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="{ category, level } in treeRows" :key="category.id" class="hover:bg-surface-2">
              <td class="px-4 py-4">
                <div class="flex items-center gap-2" :style="{ paddingLeft: `${level * 24}px` }">
                  <ChevronRight v-if="level > 0" class="w-4 h-4 text-muted shrink-0" />
                  <FolderOpen class="w-5 h-5 text-accent shrink-0" />
                  <div>
                    <span class="font-medium text-fg">{{ category.name }}</span>
                    <span v-if="level > 0" class="ml-2 text-xs text-muted">(子分类)</span>
                  </div>
                </div>
              </td>
              <td class="px-4 py-4 text-sm text-muted font-mono">{{ category.slug }}</td>
              <td class="px-4 py-4 text-sm text-muted max-w-xs truncate">{{ category.description || '-' }}</td>
              <td class="px-4 py-4 text-sm text-muted">{{ category.parent ? getParentName(category.parent) : '-' }}</td>
              <td class="px-4 py-4">
                <span class="px-2 py-1 text-xs font-medium bg-accent/12 text-accent rounded-full">{{ category.count }} 篇</span>
              </td>
              <td class="px-4 py-4">
                <div class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    class="p-2 text-muted hover:text-accent hover:bg-accent/12 rounded-lg transition-colors"
                    @click="handleOpenModal(category)"
                  >
                    <Edit class="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    class="p-2 text-muted hover:text-danger hover:bg-danger/12 rounded-lg transition-colors"
                    @click="handleDelete(category)"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="filteredCategories.length === 0" class="py-12 text-center">
        <FolderOpen class="w-12 h-12 text-line mx-auto mb-4" />
        <p class="text-muted">没有找到匹配的分类</p>
      </div>
    </div>

    <!-- Modal -->
    <div v-if="showModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-xl shadow-xl w-full max-w-md mx-4">
        <div class="flex items-center justify-between p-4 border-b border-line">
          <h2 class="text-lg font-semibold text-fg">{{ editingCategory ? '编辑分类' : '新建分类' }}</h2>
          <button type="button" class="p-2 text-muted hover:text-fg rounded-lg hover:bg-surface-2" @click="handleCloseModal">
            <X class="w-5 h-5" />
          </button>
        </div>

        <form class="p-4 space-y-4" @submit.prevent="handleSubmit">
          <div>
            <label class="block text-sm font-medium text-fg mb-1">名称 *</label>
            <input
              type="text"
              name="name"
              :value="formData.name"
              placeholder="输入分类名称"
              class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              @input="handleInputChange"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-fg mb-1">Slug *</label>
            <input
              type="text"
              name="slug"
              :value="formData.slug"
              placeholder="category-slug"
              class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent font-mono text-sm"
              @input="handleInputChange"
            />
            <p class="mt-1 text-xs text-muted">URL友好的标识符</p>
          </div>

          <div>
            <label class="block text-sm font-medium text-fg mb-1">描述</label>
            <textarea
              name="description"
              :value="formData.description"
              placeholder="输入分类描述（可选）"
              rows="3"
              class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent resize-none"
              @input="handleInputChange"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-fg mb-1">父分类</label>
            <select
              name="parent"
              :value="formData.parent || ''"
              class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              @input="handleInputChange"
              @change="handleInputChange"
            >
              <option value="">无（作为一级分类）</option>
              <option v-for="cat in categories.filter((c) => !editingCategory || c.id !== editingCategory.id)" :key="cat.id" :value="cat.id">
                {{ cat.name }}
              </option>
            </select>
            <p class="mt-1 text-xs text-muted">选择上级分类创建子分类</p>
          </div>

          <div class="flex justify-end gap-3 pt-4">
            <button type="button" class="px-4 py-2 text-muted hover:bg-surface-2 rounded-lg font-medium transition-colors" @click="handleCloseModal">
              取消
            </button>
            <button type="submit" class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors">
              {{ editingCategory ? '保存修改' : '创建分类' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <Modal
      :is-open="confirmModal.isOpen"
      :title="confirmModal.title"
      :message="confirmModal.message"
      type="confirm"
      :on-confirm="confirmModal.onConfirm"
      @close="confirmModal.isOpen = false"
    />
  </div>
</template>
