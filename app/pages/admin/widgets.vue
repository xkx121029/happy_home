<script setup>
import { Layout, Trash2, GripVertical, Settings, Eye, EyeOff, FileText, Folder, Tag, Search, MessageSquare, Globe, ArrowUp, ArrowDown, Plus } from 'lucide-vue-next';
import { useStructureStore } from '~/stores/structure';
import { useModal, useToast } from '~/composables/useModal';
import Button from '~/components/ui/Button.vue';
import Dialog from '~/components/ui/Dialog.vue';
import Input from '~/components/ui/Input.vue';
import Select from '~/components/ui/Select.vue';

definePageMeta({ layout: 'admin' });

const widgetTypes = [
  { type: 'recent_posts', name: '最新文章', icon: FileText, description: '展示最近发布的文章链接与日期', countLabel: '文章篇数', defaultCount: 5 },
  { type: 'categories', name: '分类目录', icon: Folder, description: '展示文章分类与文章数量', countLabel: '分类数量', defaultCount: 10 },
  { type: 'tags', name: '标签云', icon: Tag, description: '以标签云形式展示热门标签', countLabel: '标签数量', defaultCount: 20 },
  { type: 'search', name: '搜索框', icon: Search, description: '提供快捷的文章关键词搜索入口' },
  { type: 'recent_comments', name: '最新评论', icon: MessageSquare, description: '展示已审核通过的访客评论', countLabel: '评论条数', defaultCount: 5 },
  { type: 'meta', name: '网站信息', icon: Globe, description: '展示站点导航、订阅与登录链接' },
];

const structureStore = useStructureStore();
const { confirm } = useModal();
const { showToast } = useToast();

const configOpen = ref(false);
const editingId = ref(null);
const widgetName = ref('');
const configValues = ref({});
const savingConfig = ref(false);
const draggedId = ref(null);
const busyIds = ref(new Set());

onMounted(() => structureStore.ensureWidgets());

// 后端字段为 order_num -> api 层规整为 orderNum（旧页读 w.order 导致排序恒为 0）
const orderOf = (widget) => widget.orderNum ?? widget.order ?? 0;
const sortLocation = (location) =>
  (structureStore.widgets || []).filter((w) => w.location === location).slice().sort((a, b) => orderOf(a) - orderOf(b));

const sidebarWidgets = computed(() => sortLocation('sidebar'));
const footerWidgets = computed(() => sortLocation('footer'));

const getWidgetInfo = (type) => widgetTypes.find((w) => w.type === type) || widgetTypes[0];
const editingTypeInfo = computed(() => getWidgetInfo(editingWidgetType.value));
const editingWidgetType = computed(() => structureStore.widgets.find((w) => w.id === editingId.value)?.type || 'recent_posts');

function openConfig(widget) {
  editingId.value = widget.id;
  widgetName.value = widget.name || '';
  configValues.value = { ...(widget.config || {}) };
  configOpen.value = true;
}

async function handleAddWidget(type, location) {
  const info = getWidgetInfo(type);
  busyIds.value = new Set([...busyIds.value, `${type}-${location}`]);
  try {
    const defaultConfig = info.defaultCount ? { count: info.defaultCount } : {};
    const created = await structureStore.createWidget({
      name: info.name,
      type,
      location,
      enabled: true,
      config: defaultConfig,
    });
    if (created) openConfig(created);
    showToast(`已添加「${info.name}」到${location === 'sidebar' ? '侧边栏' : '页脚'}`, 'success');
  } catch (err) {
    showToast(err.message || '添加小工具失败', 'error');
  } finally {
    busyIds.value = new Set([...busyIds.value].filter((id) => id !== `${type}-${location}`));
  }
}

async function handleSaveConfig() {
  if (!editingId.value) return;
  savingConfig.value = true;
  try {
    // 旧版只提交 config，导致小工具名称编辑被静默丢弃
    await structureStore.updateWidget(editingId.value, {
      name: widgetName.value.trim() || getWidgetInfo(editingWidgetType.value).name,
      config: configValues.value,
    });
    configOpen.value = false;
    editingId.value = null;
    showToast('小工具配置已保存', 'success');
  } catch (err) {
    showToast(err.message || '保存配置失败', 'error');
  } finally {
    savingConfig.value = false;
  }
}

async function handleDeleteWidget(widget) {
  if (!(await confirm({ title: '删除小工具', message: `确定移除「${widget.name}」吗？`, type: 'error', confirmText: '移除' }))) return;
  try {
    await structureStore.deleteWidget(widget.id);
    showToast('小工具已移除', 'success');
  } catch (err) {
    showToast(err.message || '移除失败', 'error');
  }
}

async function handleToggleEnabled(widget) {
  try {
    await structureStore.updateWidget(widget.id, { enabled: !widget.enabled });
  } catch (err) {
    showToast(err.message || '状态更新失败', 'error');
  }
}

async function reorderLocation(ids) {
  try {
    await structureStore.reorderWidgets(ids);
  } catch (err) {
    showToast(err.message || '排序保存失败', 'error');
    await structureStore.refreshWidgets();
  }
}

async function handleMoveWidget(widget, direction, list) {
  const ids = list.map((item) => item.id);
  const index = ids.indexOf(widget.id);
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= ids.length) return;
  [ids[index], ids[target]] = [ids[target], ids[index]];
  await reorderLocation(ids);
}

async function handleDrop(event, targetWidget, list) {
  event.preventDefault();
  const sourceId = draggedId.value || event.dataTransfer?.getData('text/plain');
  draggedId.value = null;
  if (!sourceId || sourceId === targetWidget.id) return;
  const ids = list.map((item) => item.id);
  const from = ids.indexOf(sourceId);
  const to = ids.indexOf(targetWidget.id);
  if (from < 0 || to < 0) return;
  const [moved] = ids.splice(from, 1);
  ids.splice(to, 0, moved);
  await reorderLocation(ids);
}
</script>

<template>
  <div class="admin-container">
    <PageHeader title="小工具管理" description="自定义前台侧边栏与页脚区域的小工具，支持排序、启停与参数配置" />

    <LoadingState v-if="structureStore.widgetsLoading && !structureStore.widgets.length" type="skeleton" :skeleton-rows="3" />

    <div v-else class="grid items-start gap-6 xl:grid-cols-[19rem_minmax(0,1fr)]">
      <aside class="surface-card p-4 xl:sticky xl:top-20" aria-label="可用小工具">
        <h2 class="text-sm font-semibold text-fg">添加小工具</h2>
        <p class="mt-1 text-xs text-muted">选择要放置的区域即可添加</p>
        <div class="mt-4 space-y-2.5">
          <div v-for="item in widgetTypes" :key="item.type" class="rounded-xl border border-line p-3">
            <div class="flex items-start gap-2.5">
              <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent"><component :is="item.icon" class="h-4 w-4" /></span>
              <div class="min-w-0">
                <p class="text-xs font-semibold text-fg">{{ item.name }}</p>
                <p class="mt-0.5 text-[11px] leading-relaxed text-muted">{{ item.description }}</p>
              </div>
            </div>
            <div class="mt-2.5 flex gap-1.5">
              <button
                type="button"
                class="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-surface-2 px-2 py-1.5 text-[11px] font-medium text-fg transition-colors hover:bg-accent/10 hover:text-accent disabled:opacity-50"
                :disabled="busyIds.has(`${item.type}-sidebar`)"
                @click="handleAddWidget(item.type, 'sidebar')"
              >
                <Plus class="h-3 w-3" />侧边栏
              </button>
              <button
                type="button"
                class="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-surface-2 px-2 py-1.5 text-[11px] font-medium text-fg transition-colors hover:bg-accent/10 hover:text-accent disabled:opacity-50"
                :disabled="busyIds.has(`${item.type}-footer`)"
                @click="handleAddWidget(item.type, 'footer')"
              >
                <Plus class="h-3 w-3" />页脚
              </button>
            </div>
          </div>
        </div>
      </aside>

      <div class="min-w-0 space-y-6">
        <section v-for="(group, gIndex) in [{ id: 'sidebar', title: '侧边栏小工具', desc: '显示在文章详情右侧栏', items: sidebarWidgets }, { id: 'footer', title: '页脚小工具', desc: '显示在页脚部件区域（若主题启用）', items: footerWidgets }]" :key="group.id" class="surface-card overflow-hidden" :aria-labelledby="`widget-group-${gIndex}`">
          <div class="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <h2 :id="`widget-group-${gIndex}`" class="text-sm font-semibold text-fg">{{ group.title }}</h2>
              <p class="mt-0.5 text-xs text-muted">{{ group.desc }}</p>
            </div>
            <span class="rounded-full bg-surface-2 px-2.5 py-1 text-xs text-muted tabular-nums">{{ group.items.length }}</span>
          </div>

          <div class="p-4 sm:p-5">
            <p v-if="!group.items.length" class="rounded-xl border border-dashed border-line py-10 text-center text-xs text-muted">暂无小工具，从左侧添加一个开始定制</p>
            <ul v-else class="space-y-2.5">
              <li
                v-for="(widget, index) in group.items"
                :key="widget.id"
                draggable="true"
                class="flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-bg/35 p-3 transition-colors"
                :class="[draggedId === widget.id && 'opacity-50 border-accent', !widget.enabled && 'opacity-65']"
                @dragstart="draggedId = widget.id; $event.dataTransfer.effectAllowed = 'move'; $event.dataTransfer.setData('text/plain', widget.id)"
                @dragover.prevent
                @drop="handleDrop($event, widget, group.items)"
                @dragend="draggedId = null"
              >
                <GripVertical class="hidden h-4 w-4 cursor-grab text-muted/60 sm:block" aria-hidden="true" />
                <div class="flex items-center gap-0.5">
                  <button type="button" :disabled="index === 0" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30" :aria-label="`上移 ${widget.name}`" @click="handleMoveWidget(widget, 'up', group.items)"><ArrowUp class="h-3.5 w-3.5" /></button>
                  <button type="button" :disabled="index === group.items.length - 1" class="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 disabled:opacity-30" :aria-label="`下移 ${widget.name}`" @click="handleMoveWidget(widget, 'down', group.items)"><ArrowDown class="h-3.5 w-3.5" /></button>
                </div>

                <span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent">
                  <component :is="getWidgetInfo(widget.type).icon" class="h-4 w-4" />
                </span>
                <div class="min-w-[9rem] flex-1">
                  <p class="truncate text-sm font-medium text-fg">{{ widget.name }}</p>
                  <p class="truncate text-xs text-muted">{{ getWidgetInfo(widget.type).description }}</p>
                </div>

                <div class="flex items-center gap-1">
                  <button
                    type="button"
                    class="grid h-9 w-9 place-items-center rounded-lg transition-colors"
                    :class="widget.enabled ? 'text-success hover:bg-success/10' : 'text-muted hover:bg-surface-2'"
                    :aria-label="widget.enabled ? `停用 ${widget.name}` : `启用 ${widget.name}`"
                    :title="widget.enabled ? '点击停用' : '点击启用'"
                    @click="handleToggleEnabled(widget)"
                  >
                    <Eye v-if="widget.enabled" class="h-4 w-4" /><EyeOff v-else class="h-4 w-4" />
                  </button>
                  <button type="button" class="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg" :aria-label="`配置 ${widget.name}`" title="配置" @click="openConfig(widget)"><Settings class="h-4 w-4" /></button>
                  <button type="button" class="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger" :aria-label="`删除 ${widget.name}`" title="删除" @click="handleDeleteWidget(widget)"><Trash2 class="h-4 w-4" /></button>
                </div>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>

    <Dialog :open="configOpen" title="配置小工具" size="sm" @close="configOpen = false">
      <form id="widget-config-form" class="space-y-4" @submit.prevent="handleSaveConfig">
        <div>
          <label for="widget-name-input" class="mb-1.5 block text-xs font-medium text-fg">显示标题</label>
          <Input id="widget-name-input" v-model="widgetName" required data-autofocus />
        </div>
        <div v-if="editingTypeInfo.defaultCount">
          <label for="widget-count-input" class="mb-1.5 block text-xs font-medium text-fg">{{ editingTypeInfo.countLabel }}</label>
          <Select id="widget-count-input" v-model="configValues.count">
            <option :value="3">3</option>
            <option :value="5">5</option>
            <option :value="10">10</option>
            <option :value="20">20</option>
          </Select>
          <p class="mt-2 text-xs text-muted">建议保持精简，让小工具在一屏内更易浏览。</p>
        </div>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <Button variant="outline" @click="configOpen = false">取消</Button>
          <Button type="submit" form="widget-config-form" :loading="savingConfig">保存配置</Button>
        </div>
      </template>
    </Dialog>
  </div>
</template>
