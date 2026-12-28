<script setup>
import {
  Plus, Menu as MenuIcon, Trash2, Eye, EyeOff, Edit, GripVertical,
  ArrowUp, ArrowDown, Link as LinkIcon, FileText, FolderOpen, Tag, ExternalLink,
} from 'lucide-vue-next';
import { useStructureStore } from '~/stores/structure';
import { useTaxonomyStore } from '~/stores/taxonomy';
import { useModal, useToast } from '~/composables/useModal';
import { postsAPI, pagesAPI } from '~/services/api';
import { normalizeMenuItems, buildMenuItemFromSelection, sanitizeNavigationUrl } from '~/lib/navigation';
import Button from '~/components/ui/Button.vue';
import Dialog from '~/components/ui/Dialog.vue';
import Input from '~/components/ui/Input.vue';
import Select from '~/components/ui/Select.vue';

definePageMeta({ layout: 'admin' });

const structureStore = useStructureStore();
const taxonomyStore = useTaxonomyStore();
const { confirm } = useModal();
const { showToast } = useToast();

const selectedMenuId = ref(null);
const menus = computed(() => structureStore.menus);
const selectedMenu = computed(() => menus.value.find((menu) => menu.id === selectedMenuId.value) || null);

watch(
  menus,
  (list) => {
    if (!list.length) { selectedMenuId.value = null; return; }
    if (!list.some((menu) => menu.id === selectedMenuId.value)) selectedMenuId.value = list[0].id;
  },
  { immediate: true }
);

onMounted(() => structureStore.ensureMenus());

const sortedItems = computed(() => normalizeMenuItems(selectedMenu.value?.items));

// 串行写入队列：连续点击上移/下移时，后一个任务读取最新菜单项再计算，避免乱序覆盖
let writeChain = Promise.resolve();
const pendingWrites = ref(0);

function enqueueMutation(task) {
  pendingWrites.value += 1;
  const result = writeChain.then(async () => {
    try {
      await task();
      return true;
    } catch (err) {
      showToast(err.message || '保存菜单失败', 'error');
      return false;
    }
  });
  writeChain = result.then(() => {});
  return result.finally(() => { pendingWrites.value -= 1; });
}

async function updateMenuField(field, value) {
  if (!selectedMenuId.value) return;
  await enqueueMutation(() => structureStore.updateMenu(selectedMenuId.value, { [field]: value }));
  if (field === 'title') showToast('菜单名称已保存', 'success');
}

// ---------- 新建 / 删除菜单 ----------
const showCreateMenu = ref(false);
const newMenuForm = ref({ title: '', location: 'header' });
const creatingMenu = ref(false);

async function handleCreateMenu() {
  if (!newMenuForm.value.title.trim()) { showToast('请填写菜单名称', 'warning'); return; }
  creatingMenu.value = true;
  try {
    const created = await structureStore.createMenu({
      title: newMenuForm.value.title.trim(),
      location: newMenuForm.value.location,
      items: [],
    });
    if (created?.id) selectedMenuId.value = created.id;
    showCreateMenu.value = false;
    newMenuForm.value = { title: '', location: 'header' };
    showToast('菜单已创建', 'success');
  } catch (err) {
    showToast(err.message || '创建菜单失败', 'error');
  } finally {
    creatingMenu.value = false;
  }
}

async function handleDeleteMenu(menuId) {
  const menu = menus.value.find((item) => item.id === menuId);
  if (!(await confirm({ title: '删除菜单', message: `确定删除「${menu?.title || ''}」吗？菜单位置下的所有菜单项都会移除。`, type: 'error', confirmText: '删除' }))) return;
  try {
    await structureStore.deleteMenu(menuId);
    showToast('菜单已删除', 'success');
  } catch (err) {
    showToast(err.message || '删除菜单失败', 'error');
  }
}

// ---------- 菜单项添加 / 编辑 / 排序 ----------
const LINK_TYPES = [
  { type: 'custom', icon: LinkIcon, label: '自定义' },
  { type: 'post', icon: FileText, label: '文章' },
  { type: 'page', icon: FolderOpen, label: '页面' },
  { type: 'category', icon: FolderOpen, label: '分类' },
  { type: 'tag', icon: Tag, label: '标签' },
];

const itemDialogOpen = ref(false);
const editingItemId = ref(null);
const savingItemForm = ref(false);
const itemForm = ref({ type: 'custom', title: '', url: '', target: '_self', selectedId: '' });
const draggedItemId = ref(null);

const candidatePosts = ref([]);
const candidatePages = ref([]);
let candidatesLoaded = false;
const candidatesLoading = ref(false);

async function ensureCandidates() {
  if (candidatesLoaded || candidatesLoading.value) return;
  candidatesLoading.value = true;
  try {
    const [postRes, pageRes] = await Promise.all([
      postsAPI.getPage({ page: 1, perPage: 100, lite: 1 }),
      pagesAPI.getAll(),
      taxonomyStore.ensureCategories(),
      taxonomyStore.ensureTags(),
    ]);
    candidatePosts.value = (postRes?.data || []).filter((p) => p.status === 'published');
    candidatePages.value = (pageRes?.data || []).filter((p) => p.status === 'published');
    candidatesLoaded = true;
  } catch (err) {
    showToast(err.message || '加载可选内容失败', 'error');
  } finally {
    candidatesLoading.value = false;
  }
}

async function openAddItem() {
  editingItemId.value = null;
  itemForm.value = { type: 'custom', title: '', url: '', target: '_self', selectedId: '' };
  itemDialogOpen.value = true;
  await ensureCandidates();
}

function openEditItem(item) {
  editingItemId.value = item.id;
  itemForm.value = { type: 'custom', title: item.title, url: item.url, target: item.target || '_self', selectedId: '' };
  itemDialogOpen.value = true;
}

function selectItemType(type) {
  itemForm.value = { ...itemForm.value, type, selectedId: '' };
}

const itemFormError = ref('');
watch(itemDialogOpen, (open) => { if (!open) itemFormError.value = ''; });

async function submitItemDialog() {
  itemFormError.value = '';
  let built;
  try {
    if (editingItemId.value) {
      if (!itemForm.value.title.trim() || !itemForm.value.url.trim()) throw new Error('请填写标题和链接地址');
      const safeUrl = sanitizeNavigationUrl(itemForm.value.url);
      if (safeUrl === '#' && itemForm.value.url.trim() !== '#') throw new Error('链接格式不安全，请输入站内路径或 http(s) 地址');
      built = {
        title: itemForm.value.title.trim(),
        url: safeUrl,
        type: itemForm.value.url.includes('?tag=') ? 'tag' : itemForm.value.url.includes('?category=') ? 'category' : editingItemType.value || 'custom',
        target: itemForm.value.target,
        enabled: true,
      };
    } else {
      built = buildMenuItemFromSelection(itemForm.value, {
        posts: candidatePosts.value,
        pages: candidatePages.value,
        categories: taxonomyStore.categories,
        tags: taxonomyStore.tags,
      });
      built.id = globalThis.crypto?.randomUUID?.() || `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    }
  } catch (err) {
    itemFormError.value = err.message || '菜单项格式不正确';
    return;
  }

  savingItemForm.value = true;
  const ok = await enqueueMutation(async () => {
    const menu = selectedMenu.value;
    if (!menu) throw new Error('未选择菜单');
    const current = normalizeMenuItems(menu.items);
    const next = editingItemId.value
      ? current.map((item) => (item.id === editingItemId.value ? { ...item, ...built, enabled: item.enabled !== false } : item))
      : [...current, { ...built, enabled: true, order: current.length + 1 }];
    await structureStore.saveMenuItems(menu.id, normalizeMenuItems(next));
  });
  savingItemForm.value = false;
  if (ok) {
    itemDialogOpen.value = false;
    showToast(editingItemId.value ? '菜单项已更新' : '菜单项已添加', 'success');
  }
}

const editingItemType = computed(() => sortedItems.value.find((item) => item.id === editingItemId.value)?.type || 'custom');

async function handleToggleItem(itemId) {
  await enqueueMutation(async () => {
    const menu = selectedMenu.value;
    if (!menu) return;
    const next = normalizeMenuItems(menu.items).map((item) =>
      item.id === itemId ? { ...item, enabled: item.enabled === false } : item
    );
    await structureStore.saveMenuItems(menu.id, next);
  });
}

async function handleDeleteItem(itemId) {
  const target = sortedItems.value.find((item) => item.id === itemId);
  if (!(await confirm({ title: '移除菜单项', message: `确定从菜单中移除「${target?.title || ''}」吗？` }))) return;
  const ok = await enqueueMutation(async () => {
    const menu = selectedMenu.value;
    if (!menu) return;
    await structureStore.saveMenuItems(menu.id, normalizeMenuItems(menu.items).filter((item) => item.id !== itemId));
  });
  if (ok) showToast('菜单项已移除', 'success');
}

function moveItems(current, fromIndex, toIndex) {
  if (fromIndex < 0 || toIndex < 0 || fromIndex >= current.length || toIndex >= current.length || fromIndex === toIndex) return current;
  const next = [...current];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return normalizeMenuItems(next);
}

async function handleMoveItem(itemId, direction) {
  await enqueueMutation(async () => {
    const menu = selectedMenu.value;
    if (!menu) return;
    const current = normalizeMenuItems(menu.items);
    const index = current.findIndex((item) => item.id === itemId);
    const target = direction === 'up' ? index - 1 : index + 1;
    await structureStore.saveMenuItems(menu.id, moveItems(current, index, target));
  });
}

function handleDragStart(event, item) {
  draggedItemId.value = item.id;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', item.id);
}

function handleDragOver(event) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
}

async function handleDrop(event, targetId) {
  event.preventDefault();
  const sourceId = draggedItemId.value || event.dataTransfer.getData('text/plain');
  draggedItemId.value = null;
  if (!sourceId || sourceId === targetId) return;
  await enqueueMutation(async () => {
    const menu = selectedMenu.value;
    if (!menu) return;
    const current = normalizeMenuItems(menu.items);
    const from = current.findIndex((item) => item.id === sourceId);
    const to = current.findIndex((item) => item.id === targetId);
    await structureStore.saveMenuItems(menu.id, moveItems(current, from, to));
  });
}
</script>

<template>
  <div class="admin-container">
    <PageHeader title="菜单管理" description="管理前台头部与页脚导航链接，支持排序、显隐与分类标签链接">
      <template #actions>
        <Button variant="outline" size="sm" :icon-left="ExternalLink" to="/" target="_blank">查看前台效果</Button>
        <Button size="sm" :icon-left="Plus" @click="showCreateMenu = true">新建菜单</Button>
      </template>
    </PageHeader>

    <LoadingState v-if="structureStore.menusLoading && !menus.length" type="skeleton" :skeleton-rows="3" />

    <div v-else class="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <!-- 菜单列表 -->
      <aside class="surface-card p-3 lg:sticky lg:top-20" aria-label="菜单列表">
        <div class="flex items-center justify-between px-2 py-1.5">
          <h2 class="text-xs font-semibold text-muted">全部菜单</h2>
          <button type="button" class="grid h-7 w-7 place-items-center rounded-lg text-accent hover:bg-accent/10" aria-label="新建菜单" @click="showCreateMenu = true"><Plus class="h-4 w-4" /></button>
        </div>
        <p v-if="!menus.length" class="px-2 py-6 text-center text-xs text-muted">还没有菜单</p>
        <ul v-else class="mt-1 space-y-1">
          <li v-for="menu in menus" :key="menu.id" class="group relative">
            <button
              type="button"
              class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors"
              :class="selectedMenuId === menu.id ? 'bg-accent/10 text-accent' : 'text-fg hover:bg-surface-2'"
              :aria-pressed="selectedMenuId === menu.id"
              @click="selectedMenuId = menu.id"
            >
              <MenuIcon class="h-4 w-4 shrink-0" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{{ menu.title }}</span>
                <span class="block text-[11px] text-muted">{{ menu.location === 'header' ? '头部导航' : menu.location === 'footer' ? '页脚导航' : menu.location }} · {{ (menu.items || []).length }} 项</span>
              </span>
            </button>
            <button
              type="button"
              class="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
              :class="selectedMenuId === menu.id ? 'opacity-100' : 'sm:opacity-0 sm:group-hover:opacity-100'"
              :aria-label="`删除菜单 ${menu.title}`"
              @click="handleDeleteMenu(menu.id)"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </li>
        </ul>
      </aside>

      <!-- 当前菜单详情 -->
      <section v-if="selectedMenu" class="surface-card min-w-0 overflow-hidden" aria-label="菜单详情">
        <div class="border-b border-line p-4 sm:p-6">
          <div class="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
            <div class="grid flex-1 gap-4 sm:grid-cols-2">
              <div>
                <label for="menu-title-field" class="mb-1.5 block text-xs font-medium text-muted">菜单名称</label>
                <Input id="menu-title-field" :model-value="selectedMenu.title" @change="updateMenuField('title', $event.target.value)" />
              </div>
              <div>
                <label for="menu-location-field" class="mb-1.5 block text-xs font-medium text-muted">展示位置</label>
                <Select id="menu-location-field" :model-value="selectedMenu.location" @update:model-value="updateMenuField('location', $event)">
                  <option value="header">头部导航</option>
                  <option value="footer">页脚导航</option>
                </Select>
              </div>
            </div>
            <Button :icon-left="Plus" :loading="savingItemForm" @click="openAddItem">添加菜单项</Button>
          </div>

          <div class="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>保存后立即应用到前台对应位置</span>
            <span v-if="pendingWrites" class="text-accent" role="status">正在保存排序…</span>
          </div>
        </div>

        <div class="p-4 sm:p-6">
          <EmptyState
            v-if="!sortedItems.length"
            :icon="MenuIcon"
            title="这个菜单还是空的"
            message="添加文章、页面、分类或自定义链接，拖拽即可调整顺序。"
            action-label="添加第一个菜单项"
            @action="openAddItem"
          />

          <ul v-else class="space-y-2.5">
            <li
              v-for="(item, index) in sortedItems"
              :key="item.id"
              draggable="true"
              class="flex flex-wrap items-center gap-3 rounded-xl border bg-bg/35 p-3 transition-colors sm:p-3.5"
              :class="[draggedItemId === item.id ? 'border-accent opacity-50' : 'border-line hover:border-line-strong', item.enabled === false && 'opacity-60']"
              @dragstart="handleDragStart($event, item)"
              @dragover="handleDragOver"
              @drop="handleDrop($event, item.id)"
              @dragend="draggedItemId = null"
            >
              <span class="cursor-grab text-muted/60 hover:text-muted" aria-hidden="true" title="拖拽排序"><GripVertical class="h-4 w-4" /></span>

              <div class="flex items-center gap-0.5">
                <button type="button" :disabled="index === 0" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30" :aria-label="`上移 ${item.title}`" @click="handleMoveItem(item.id, 'up')"><ArrowUp class="h-3.5 w-3.5" /></button>
                <button type="button" :disabled="index === sortedItems.length - 1" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30" :aria-label="`下移 ${item.title}`" @click="handleMoveItem(item.id, 'down')"><ArrowDown class="h-3.5 w-3.5" /></button>
              </div>

              <div class="min-w-[10rem] flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-medium text-fg">{{ item.title }}</span>
                  <span class="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">{{ LINK_TYPES.find((t) => t.type === item.type)?.label || '链接' }}</span>
                  <span v-if="item.target === '_blank'" class="text-[10px] text-muted">新窗口</span>
                </div>
                <p class="mt-0.5 truncate font-mono text-[11px] text-muted">{{ item.url }}</p>
              </div>

              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors"
                  :class="item.enabled !== false ? 'bg-success/10 text-success' : 'bg-surface-2 text-muted'"
                  :aria-pressed="item.enabled !== false"
                  :aria-label="`${item.enabled !== false ? '隐藏' : '显示'}菜单项 ${item.title}`"
                  @click="handleToggleItem(item.id)"
                >
                  <Eye v-if="item.enabled !== false" class="h-3.5 w-3.5" /><EyeOff v-else class="h-3.5 w-3.5" />
                  <span class="hidden sm:inline">{{ item.enabled !== false ? '显示' : '隐藏' }}</span>
                </button>
                <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg" :aria-label="`编辑 ${item.title}`" @click="openEditItem(item)"><Edit class="h-3.5 w-3.5" /></button>
                <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger" :aria-label="`移除 ${item.title}`" @click="handleDeleteItem(item.id)"><Trash2 class="h-3.5 w-3.5" /></button>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section v-else class="surface-card"><EmptyState title="请选择或创建一个菜单" message="点击左侧「新建菜单」创建第一组导航。" action-label="新建菜单" @action="showCreateMenu = true" /></section>
    </div>

    <!-- 新建菜单弹窗 -->
    <Dialog :open="showCreateMenu" title="新建菜单" size="sm" @close="showCreateMenu = false">
      <form id="create-menu-form" class="space-y-4" @submit.prevent="handleCreateMenu">
        <div>
          <label for="new-menu-title" class="mb-1.5 block text-xs font-medium text-fg">菜单名称</label>
          <Input id="new-menu-title" v-model="newMenuForm.title" required placeholder="例如：顶部导航" data-autofocus />
        </div>
        <div>
          <label for="new-menu-location" class="mb-1.5 block text-xs font-medium text-fg">展示位置</label>
          <Select id="new-menu-location" v-model="newMenuForm.location">
            <option value="header">头部导航</option>
            <option value="footer">页脚导航</option>
          </Select>
        </div>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2"><Button variant="outline" @click="showCreateMenu = false">取消</Button><Button type="submit" form="create-menu-form" :loading="creatingMenu">创建</Button></div>
      </template>
    </Dialog>

    <!-- 添加 / 编辑菜单项弹窗 -->
    <Dialog :open="itemDialogOpen" :title="editingItemId ? '编辑菜单项' : '添加菜单项'" size="md" @close="itemDialogOpen = false">
      <form id="menu-item-form" class="space-y-4" @submit.prevent="submitItemDialog">
        <div v-if="!editingItemId">
          <p class="mb-2 text-xs font-medium text-fg">链接类型</p>
          <div class="grid grid-cols-5 gap-2">
            <button
              v-for="type in LINK_TYPES"
              :key="type.type"
              type="button"
              class="flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-xs transition-colors"
              :class="itemForm.type === type.type ? 'border-accent/50 bg-accent/10 text-accent' : 'border-line text-muted hover:bg-surface-2'"
              :aria-pressed="itemForm.type === type.type"
              @click="selectItemType(type.type)"
            >
              <component :is="type.icon" class="h-4 w-4" /><span>{{ type.label }}</span>
            </button>
          </div>
        </div>

        <template v-if="editingItemId || itemForm.type === 'custom'">
          <div>
            <label for="menu-item-title" class="mb-1.5 block text-xs font-medium text-fg">菜单文字 <span class="text-danger">*</span></label>
            <Input id="menu-item-title" v-model="itemForm.title" required placeholder="导航上显示的标题" data-autofocus />
          </div>
          <div>
            <label for="menu-item-url" class="mb-1.5 block text-xs font-medium text-fg">链接地址 <span class="text-danger">*</span></label>
            <Input id="menu-item-url" v-model="itemForm.url" required placeholder="/posts 或 https://example.com" />
          </div>
        </template>

        <div v-if="!editingItemId && itemForm.type !== 'custom'">
          <label for="menu-item-select" class="mb-1.5 block text-xs font-medium text-fg">
            选择{{ LINK_TYPES.find((t) => t.type === itemForm.type)?.label }}
          </label>
          <Select id="menu-item-select" v-model="itemForm.selectedId" required>
            <option value="" disabled>请选择…</option>
            <template v-if="itemForm.type === 'post'">
              <option v-for="p in candidatePosts" :key="p.id" :value="String(p.id)">{{ p.title }}</option>
            </template>
            <template v-else-if="itemForm.type === 'page'">
              <option v-for="p in candidatePages" :key="p.id" :value="String(p.id)">{{ p.title }}</option>
            </template>
            <template v-else-if="itemForm.type === 'category'">
              <option v-for="c in taxonomyStore.categories" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
            </template>
            <template v-else-if="itemForm.type === 'tag'">
              <option v-for="t in taxonomyStore.tags" :key="t.id" :value="String(t.id)">{{ t.name }}</option>
            </template>
          </Select>
          <p v-if="candidatesLoading" class="mt-2 text-xs text-accent">正在加载可选内容…</p>
        </div>

        <div>
          <label for="menu-item-target" class="mb-1.5 block text-xs font-medium text-fg">打开方式</label>
          <Select id="menu-item-target" v-model="itemForm.target">
            <option value="_self">当前窗口打开</option>
            <option value="_blank">新窗口打开（自动附加 noopener）</option>
          </Select>
        </div>

        <p v-if="itemFormError" class="rounded-lg bg-danger/10 px-3 py-2.5 text-xs text-danger" role="alert">{{ itemFormError }}</p>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <Button variant="outline" @click="itemDialogOpen = false">取消</Button>
          <Button type="submit" form="menu-item-form" :loading="savingItemForm">{{ editingItemId ? '保存修改' : '添加到菜单' }}</Button>
        </div>
      </template>
    </Dialog>
  </div>
</template>
