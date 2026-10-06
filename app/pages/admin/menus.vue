<script setup>
/**
 * 菜单管理。菜单本身可以创建 / 重命名 / 删除 / 改位置；
 * 菜单项级别的写接口后端还没有，相关按钮点下去提示「暂未实现」——
 * 与旧版行为一致（README 的「尚未实现」小节有记录）。
 */
import {
  Plus, Menu as MenuIcon, Trash2, Eye, EyeOff, Edit, X, GripVertical,
  ArrowUp, ArrowDown, Link as LinkIcon, FileText, FolderOpen, Tag,
} from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import Toast from '~/components/Toast.vue';
import { useModal, useToast } from '~/composables/useModal';
import { useAdminData } from '~/composables/useAdminData';

definePageMeta({ layout: 'admin' });

const { confirm, isOpen: isModalOpen, modalConfig, closeModal } = useModal();
const { showToast, isOpen: isToastOpen, toastConfig, closeToast } = useToast();
const { menus, posts, pages, categories, tags, menusCrud, ensureLoaded } = useAdminData();

const selectedMenu = ref(null);
const showAddModal = ref(false);
const addItemType = ref('custom');
const editingItem = ref(null);
const draggedItem = ref(null);
const customTitle = ref('');
const customUrl = ref('');
const selectedId = ref('');

onMounted(() => ensureLoaded());

watch(
  menus,
  (menusArray) => {
    if ((menusArray || []).length > 0 && !selectedMenu.value) {
      selectedMenu.value = menusArray[0];
    }
  },
  { immediate: true }
);

const handleSelectMenu = (menu) => {
  selectedMenu.value = menu;
  editingItem.value = null;
};

const handleAddMenu = async () => {
  try {
    const newMenu = await menusCrud.create({ title: '新菜单', location: 'header', items: [] });
    selectedMenu.value = newMenu;
  } catch {
    showToast('创建菜单失败', 'warning');
  }
};

const handleDeleteMenu = async (menuId) => {
  const confirmed = await confirm({ title: '确认删除', message: '确定要删除这个菜单吗？' });
  if (confirmed) {
    try {
      await menusCrud.delete(menuId);
      showToast('菜单删除成功', 'success');
      if (selectedMenu.value?.id === menuId) {
        selectedMenu.value = menus.value.find((m) => m.id !== menuId) || null;
      }
    } catch {
      showToast('删除菜单失败', 'warning');
    }
  }
};

const handleUpdateMenu = async (field, value) => {
  if (!selectedMenu.value) return;
  try {
    await menusCrud.update(selectedMenu.value.id, { [field]: value });
    selectedMenu.value = { ...selectedMenu.value, [field]: value };
  } catch {
    showToast('更新菜单失败', 'warning');
  }
};

// 菜单项增删改拖拽是占位：后端还没有菜单项级别的写接口
const handleAddItem = () => {
  if (!selectedMenu.value) return;
  showToast('添加菜单项功能暂未实现', 'warning');
  showAddModal.value = false;
};

const handleEditItem = (item) => {
  editingItem.value = { ...item };
};

const handleSaveItem = () => {
  if (!selectedMenu.value || !editingItem.value) return;
  showToast('编辑菜单项功能暂未实现', 'warning');
  editingItem.value = null;
};

const handleDeleteItem = async () => {
  if (!selectedMenu.value) return;
  const confirmed = await confirm({ title: '确认删除', message: '确定要删除这个菜单项吗？' });
  if (confirmed) showToast('删除菜单项功能暂未实现', 'warning');
};

const handleToggleItem = () => showToast('切换菜单项功能暂未实现', 'warning');

const handleDragStart = (e, item) => {
  draggedItem.value = item;
  e.dataTransfer.effectAllowed = 'move';
};

const handleDragOver = (e) => {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
};

const handleDrop = (e) => {
  e.preventDefault();
  showToast('拖拽排序功能暂未实现', 'warning');
  draggedItem.value = null;
};

const handleMoveItem = () => showToast('移动菜单项功能暂未实现', 'warning');

const closeAddModal = () => {
  showAddModal.value = false;
  addItemType.value = 'custom';
};

const LINK_TYPES = [
  { type: 'custom', icon: LinkIcon, label: '自定义' },
  { type: 'post', icon: FileText, label: '文章' },
  { type: 'page', icon: FolderOpen, label: '页面' },
  { type: 'category', icon: FolderOpen, label: '分类' },
  { type: 'tag', icon: Tag, label: '标签' },
];
</script>

<template>
  <div class="p-6">
    <div class="mb-6 flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-fg">菜单管理</h1>
        <p class="text-muted mt-1">管理网站导航菜单</p>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-4 gap-6">
      <div class="bg-surface rounded-xl shadow-sm border border-line p-4">
        <div class="flex items-center justify-between mb-4">
          <h2 class="font-semibold text-fg">菜单</h2>
          <button type="button" class="p-1.5 bg-accent text-accent-fg rounded-lg hover:bg-accent-700" @click="handleAddMenu">
            <Plus class="w-4 h-4" />
          </button>
        </div>

        <div class="space-y-2">
          <div
            v-for="menu in menus || []"
            :key="menu.id"
            class="flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors"
            :class="selectedMenu?.id === menu.id ? 'bg-accent/12 text-accent' : 'hover:bg-surface-2 text-muted'"
            @click="handleSelectMenu(menu)"
          >
            <div class="flex items-center gap-3">
              <MenuIcon class="w-5 h-5" />
              <div>
                <div class="font-medium">{{ menu.title }}</div>
                <div class="text-xs text-muted">
                  {{ menu.location === 'header' ? '头部导航' : '页脚导航' }} · {{ (menu.items || []).length }} 项
                </div>
              </div>
            </div>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="p-1 hover:bg-danger/12 text-danger rounded"
                @click.stop="handleDeleteMenu(menu.id)"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="lg:col-span-3 bg-surface rounded-xl shadow-sm border border-line">
        <template v-if="selectedMenu">
          <div class="p-6 border-b border-line">
            <div class="flex items-center justify-between mb-4">
              <h2 class="text-lg font-semibold text-fg">{{ selectedMenu.title }}</h2>
              <div class="flex items-center gap-2">
                <span class="text-sm text-muted">菜单位置</span>
                <select
                  :value="selectedMenu.location"
                  class="px-3 py-1.5 border border-line rounded-lg bg-surface text-fg text-sm"
                  @change="handleUpdateMenu('location', $event.target.value)"
                >
                  <option value="header">头部导航</option>
                  <option value="footer">页脚导航</option>
                </select>
              </div>
            </div>

            <div class="flex items-center gap-4">
              <input
                type="text"
                :value="selectedMenu.title"
                class="flex-1 px-3 py-2 border border-line rounded-lg bg-surface text-fg"
                placeholder="菜单名称"
                @change="handleUpdateMenu('title', $event.target.value)"
              />
              <button
                type="button"
                class="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700 flex items-center gap-2"
                @click="showAddModal = true"
              >
                <Plus class="w-4 h-4" />
                添加项目
              </button>
            </div>
          </div>

          <div class="px-6 py-3 bg-bg border-b border-line">
            <div class="flex items-center gap-2 text-sm text-muted">
              <Eye class="w-4 h-4" />
              <span>预览位置：</span>
              <span class="px-2 py-0.5 bg-surface rounded border border-line">
                {{ selectedMenu.location === 'header' ? '头部导航' : '页脚导航' }}
              </span>
            </div>
          </div>

          <div class="p-6">
            <div v-if="(selectedMenu?.items || []).length === 0" class="text-center py-12">
              <MenuIcon class="w-12 h-12 text-line mx-auto mb-4" />
              <p class="text-muted">暂无菜单项</p>
              <button type="button" class="mt-4 px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700" @click="showAddModal = true">
                添加第一个菜单项
              </button>
            </div>
            <div v-else class="space-y-2">
              <div
                v-for="(item, index) in [...(selectedMenu?.items || [])].sort((a, b) => (a.order || 0) - (b.order || 0))"
                :key="item.id"
                draggable
                class="flex items-center gap-3 p-4 bg-bg rounded-lg border border-line"
                :class="[draggedItem?.id === item.id ? 'opacity-50' : '', !item.enabled ? 'opacity-50' : '']"
                @dragstart="handleDragStart($event, item)"
                @dragover="handleDragOver"
                @drop="handleDrop($event, item)"
              >
                <div class="cursor-move text-muted hover:text-fg">
                  <GripVertical class="w-5 h-5" />
                </div>

                <button
                  type="button"
                  :disabled="index === 0"
                  class="p-1 hover:bg-surface-2 rounded disabled:opacity-30"
                  @click="handleMoveItem(item.id, 'up')"
                >
                  <ArrowUp class="w-4 h-4 text-muted" />
                </button>
                <button
                  type="button"
                  :disabled="index === (selectedMenu?.items || []).length - 1"
                  class="p-1 hover:bg-surface-2 rounded disabled:opacity-30"
                  @click="handleMoveItem(item.id, 'down')"
                >
                  <ArrowDown class="w-4 h-4 text-muted" />
                </button>

                <div class="flex-1">
                  <div class="font-medium text-fg">{{ item.title }}</div>
                  <div class="text-xs text-muted flex items-center gap-2">
                    <span>{{ item.url }}</span>
                    <span v-if="item.target === '_blank'" class="px-1 py-0.5 bg-surface-2 rounded text-xs">新窗口</span>
                  </div>
                </div>

                <button
                  type="button"
                  class="p-1.5 rounded-lg"
                  :class="item.enabled ? 'bg-success/12 text-success hover:bg-success/12' : 'bg-surface-2 text-muted hover:bg-line'"
                  @click="handleToggleItem(item.id)"
                >
                  <Eye v-if="item.enabled" class="w-4 h-4" />
                  <EyeOff v-else class="w-4 h-4" />
                </button>
                <button type="button" class="p-1.5 hover:bg-surface-2 rounded-lg" @click="handleEditItem(item)">
                  <Edit class="w-4 h-4 text-muted" />
                </button>
                <button type="button" class="p-1.5 hover:bg-danger/12 text-danger rounded-lg" @click="handleDeleteItem(item.id)">
                  <Trash2 class="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </template>

        <div v-else class="text-center py-20">
          <MenuIcon class="w-16 h-16 text-line mx-auto mb-4" />
          <p class="text-muted">选择一个菜单进行编辑</p>
          <button type="button" class="mt-4 px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700" @click="handleAddMenu">
            创建新菜单
          </button>
        </div>
      </div>
    </div>

    <!-- 添加菜单项弹窗 -->
    <div v-if="showAddModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-xl w-full max-w-lg p-6">
        <div class="flex items-center justify-between mb-6">
          <h3 class="text-lg font-semibold text-fg">添加菜单项</h3>
          <button type="button" class="p-1 hover:bg-surface-2 rounded" @click="closeAddModal">
            <X class="w-5 h-5 text-muted" />
          </button>
        </div>

        <div class="mb-4">
          <label class="block text-sm font-medium text-fg mb-2">链接类型</label>
          <div class="grid grid-cols-5 gap-2">
            <button
              v-for="item in LINK_TYPES"
              :key="item.type"
              type="button"
              class="flex flex-col items-center gap-1 p-3 rounded-lg border-2 transition-colors"
              :class="addItemType === item.type ? 'border-accent bg-accent/12' : 'border-line hover:border-line'"
              @click="addItemType = item.type"
            >
              <component :is="item.icon" class="w-5 h-5 text-muted" />
              <span class="text-xs text-muted">{{ item.label }}</span>
            </button>
          </div>
        </div>

        <div class="mb-6">
          <template v-if="addItemType === 'custom'">
            <div class="mb-4">
              <label class="block text-sm font-medium text-fg mb-1">标题</label>
              <input v-model="customTitle" type="text" placeholder="菜单项标题" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg" />
            </div>
            <div class="mb-4">
              <label class="block text-sm font-medium text-fg mb-1">URL</label>
              <input v-model="customUrl" type="text" placeholder="/about 或 https://example.com" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg" />
            </div>
          </template>

          <div v-if="addItemType === 'post'">
            <label class="block text-sm font-medium text-fg mb-1">选择文章</label>
            <select v-model="selectedId" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg">
              <option value="">请选择文章</option>
              <option v-for="post in posts.filter((p) => p.status === 'published')" :key="post.id" :value="post.id">
                {{ post.title }}
              </option>
            </select>
          </div>

          <div v-if="addItemType === 'page'">
            <label class="block text-sm font-medium text-fg mb-1">选择页面</label>
            <select v-model="selectedId" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg">
              <option value="">请选择页面</option>
              <option v-for="page in pages.filter((p) => p.status === 'published')" :key="page.id" :value="page.id">
                {{ page.title }}
              </option>
            </select>
          </div>

          <div v-if="addItemType === 'category'">
            <label class="block text-sm font-medium text-fg mb-1">选择分类</label>
            <select v-model="selectedId" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg">
              <option value="">请选择分类</option>
              <option v-for="category in categories" :key="category.id" :value="category.id">{{ category.name }}</option>
            </select>
          </div>

          <div v-if="addItemType === 'tag'">
            <label class="block text-sm font-medium text-fg mb-1">选择标签</label>
            <select v-model="selectedId" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg">
              <option value="">请选择标签</option>
              <option v-for="tag in tags" :key="tag.id" :value="tag.id">{{ tag.name }}</option>
            </select>
          </div>
        </div>

        <div class="flex justify-end gap-3">
          <button type="button" class="px-4 py-2 text-muted hover:bg-surface-2 rounded-lg" @click="closeAddModal">取消</button>
          <button
            type="button"
            class="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700"
            @click="handleAddItem"
          >
            添加
          </button>
        </div>
      </div>
    </div>

    <!-- 编辑菜单项弹窗 -->
    <div v-if="editingItem" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-xl w-full max-w-lg p-6">
        <div class="flex items-center justify-between mb-6">
          <h3 class="text-lg font-semibold text-fg">编辑菜单项</h3>
          <button type="button" class="p-1 hover:bg-surface-2 rounded" @click="editingItem = null">
            <X class="w-5 h-5 text-muted" />
          </button>
        </div>

        <div class="space-y-4 mb-6">
          <div>
            <label class="block text-sm font-medium text-fg mb-1">标题</label>
            <input v-model="editingItem.title" type="text" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg" />
          </div>
          <div>
            <label class="block text-sm font-medium text-fg mb-1">URL</label>
            <input v-model="editingItem.url" type="text" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg" />
          </div>
          <div>
            <label class="block text-sm font-medium text-fg mb-1">打开方式</label>
            <select v-model="editingItem.target" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg">
              <option value="_self">当前窗口</option>
              <option value="_blank">新窗口</option>
            </select>
          </div>
        </div>

        <div class="flex justify-end gap-3">
          <button type="button" class="px-4 py-2 text-muted hover:bg-surface-2 rounded-lg" @click="editingItem = null">取消</button>
          <button type="button" class="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700" @click="handleSaveItem">保存</button>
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
