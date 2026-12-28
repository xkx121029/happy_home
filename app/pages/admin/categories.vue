<script setup>
import { storeToRefs } from 'pinia';
import { useTaxonomyStore } from '~/stores/taxonomy';
const taxonomyStore = useTaxonomyStore();
const { categories } = storeToRefs(taxonomyStore);
const categoriesCrud = taxonomyStore.categoriesCrud;
const ensureLoaded = (options = {}) => Promise.all([taxonomyStore.ensureCategories(options)]);
/**
 * 分类管理：树形表格 + 新建/编辑弹窗。
 */
import { Plus, Search, Edit, Trash2, FolderOpen, ChevronRight, X } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import { useToast } from '~/composables/useModal';
definePageMeta({ layout: 'admin' });

const { showToast } = useToast();


const searchQuery = ref('');
const showModal = ref(false);
const editingCategory = ref(null);
const { confirm } = useModal();
const savingForm = ref(false);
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
    return true;
  } catch (err) {
    showToast(err.message || '保存分类失败', 'error');
    return false;
  }
};

const handleSubmit = async () => {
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

  savingForm.value = true;
  const ok = await handleSave(editingCategory.value ? { ...editingCategory.value, ...formData.value } : formData.value);
  savingForm.value = false;
  if (ok) handleCloseModal();
};

const handleDelete = async (category) => {
  if (category.count > 0) {
    showToast(`该分类下有 ${category.count} 篇文章，无法删除`, 'warning');
    return;
  }
  const children = categories.value.filter((cat) => cat.parent === category.id);
  if (children.length > 0) {
    showToast('该分类下有子分类，请先删除子分类', 'warning');
    return;
  }
  if (!(await confirm({ title: '确认删除', message: `确定要删除分类"${category.name}"吗？`, type: 'error', confirmText: '删除' }))) return;
  try {
    await categoriesCrud.delete(category.id);
    showToast('分类删除成功', 'success');
  } catch (err) {
    showToast(err.message || '删除分类失败', 'error');
  }
};

// 树形展平：按层级展开成带 level 的行序列
const descendantIds = (id) => {
  const found = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const cat of categories.value || []) {
      if (cat.parent && found.has(cat.parent) && !found.has(cat.id)) {
        found.add(cat.id);
        changed = true;
      }
    }
  }
  return found;
};

const treeRows = computed(() => {
  const rows = [];
  const visited = new Set();
  const walk = (parentId, level) => {
    const items = filteredCategories.value.filter(
      (cat) => (cat.parent ?? null) === (parentId ?? null)
    );
    for (const category of items) {
      if (visited.has(category.id)) continue;
      visited.add(category.id);
      rows.push({ category, level });
      walk(category.id, level + 1);
    }
  };
  walk(null, 0);
  return rows;
});
</script>

<template>
  <div class="admin-container">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">分类管理</h1>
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
        <table class="w-full admin-table">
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
                    :aria-label="`编辑分类 ${category.name}`"
                    :title="`编辑分类 ${category.name}`"
                    @click="handleOpenModal(category)"
                  >
                    <Edit class="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    class="p-2 text-muted hover:text-danger hover:bg-danger/12 rounded-lg transition-colors"
                    :aria-label="`删除分类 ${category.name}`"
                    :title="`删除分类 ${category.name}`"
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

    <Dialog :open="showModal" :title="editingCategory ? '编辑分类' : '新建分类'" size="sm" :persistent="savingForm" @close="handleCloseModal">
      <form id="category-edit-form" class="space-y-4" @submit.prevent="handleSubmit">
        <div>
          <label for="category-name-input" class="mb-1.5 block text-xs font-medium text-fg">名称 <span class="text-danger">*</span></label>
          <input id="category-name-input" type="text" name="name" :value="formData.name" required placeholder="输入分类名称" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15" @input="handleInputChange" />
        </div>
        <div>
          <label for="category-slug-input" class="mb-1.5 block text-xs font-medium text-fg">Slug <span class="text-danger">*</span></label>
          <input id="category-slug-input" type="text" name="slug" :value="formData.slug" required placeholder="category-slug" class="h-10 w-full rounded-lg border border-line bg-surface px-3 font-mono text-sm text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15" @input="handleInputChange" />
          <p class="mt-1 text-xs text-muted">用于标识的分类别名，不能与其他分类重复</p>
        </div>
        <div>
          <label for="category-desc-input" class="mb-1.5 block text-xs font-medium text-fg">描述</label>
          <textarea id="category-desc-input" name="description" :value="formData.description" placeholder="分类说明（可选）" rows="3" class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15" @input="handleInputChange" />
        </div>
        <div>
          <label for="category-parent-input" class="mb-1.5 block text-xs font-medium text-fg">父分类</label>
          <select id="category-parent-input" name="parent" :value="formData.parent || ''" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15" @change="handleInputChange">
            <option value="">无（作为一级分类）</option>
            <option v-for="cat in categories.filter((c) => !descendantIds(editingCategory?.id || '').has(c.id))" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
          </select>
        </div>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <Button variant="outline" :disabled="savingForm" @click="handleCloseModal">取消</Button>
          <Button type="submit" form="category-edit-form" :loading="savingForm">{{ editingCategory ? '保存修改' : '创建分类' }}</Button>
        </div>
      </template>
    </Dialog>

  </div>
</template>
