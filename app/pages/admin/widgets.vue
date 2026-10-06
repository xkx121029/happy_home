<script setup>
/**
 * 小工具管理。
 *
 * 顺手修掉旧版的一个异步 bug：添加小工具时 create 的 Promise 没等返回
 * 就被塞进了 state（拿到的是 Promise 对象），随后配置弹窗读写它的字段
 * 全是 undefined。现在 await 之后再打开配置弹窗。
 */
import { Layout, Trash2, GripVertical, X, Settings, Eye, EyeOff, FileText, Folder, Tag, Search, MessageSquare, Globe, ArrowUp, ArrowDown } from 'lucide-vue-next';
import { useAdminData } from '~/composables/useAdminData';

definePageMeta({ layout: 'admin' });

const widgetTypes = [
  { type: 'recent_posts', name: '最新文章', icon: FileText, description: '显示最新发布的文章列表' },
  { type: 'categories', name: '分类目录', icon: Folder, description: '显示文章分类列表' },
  { type: 'tags', name: '标签云', icon: Tag, description: '显示文章标签云' },
  { type: 'search', name: '搜索', icon: Search, description: '显示搜索框' },
  { type: 'recent_comments', name: '最新评论', icon: MessageSquare, description: '显示最新评论' },
  { type: 'meta', name: '网站信息', icon: Globe, description: '显示网站信息和登录链接' },
];

const { widgets, widgetsCrud, ensureLoaded } = useAdminData();

const selectedWidget = ref(null);
const showConfigModal = ref(false);
const configValues = ref({});
const draggedWidget = ref(null);

onMounted(() => ensureLoaded());

const sidebarWidgets = computed(() =>
  widgets.value.filter((w) => w.location === 'sidebar').sort((a, b) => a.order - b.order)
);
const footerWidgets = computed(() =>
  widgets.value.filter((w) => w.location === 'footer').sort((a, b) => a.order - b.order)
);

const getWidgetInfo = (type) => widgetTypes.find((w) => w.type === type);

const handleAddWidget = async (type, location) => {
  const widgetInfo = getWidgetInfo(type);
  try {
    const created = await widgetsCrud.create({
      name: widgetInfo.name,
      type,
      location,
      enabled: true,
      config: {},
    });
    selectedWidget.value = created;
    configValues.value = {};
    showConfigModal.value = true;
  } catch (err) {
    window.alert(err.message || '添加小工具失败');
  }
};

const handleDeleteWidget = (id) => {
  if (window.confirm('确定要删除这个小工具吗？')) {
    widgetsCrud.delete(id);
    if (selectedWidget.value?.id === id) selectedWidget.value = null;
  }
};

const handleToggleEnabled = (id) => {
  const widget = widgets.value.find((w) => w.id === id);
  if (widget) widgetsCrud.update(id, { enabled: !widget.enabled });
};

const handleEditWidget = (widget) => {
  selectedWidget.value = widget;
  configValues.value = widget.config || {};
  showConfigModal.value = true;
};

const handleSaveConfig = () => {
  if (selectedWidget.value) {
    widgetsCrud.update(selectedWidget.value.id, { config: configValues.value });
    showConfigModal.value = false;
    selectedWidget.value = null;
  }
};

const handleDragStart = (e, widget) => {
  draggedWidget.value = widget;
  e.dataTransfer.effectAllowed = 'move';
};

const handleDragOver = (e) => {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
};

const handleDrop = (e, targetWidget, location) => {
  e.preventDefault();
  if (!draggedWidget.value || draggedWidget.value.id === targetWidget.id) return;
  if (draggedWidget.value.location !== location) return;

  const locationWidgets = widgets.value.filter((w) => w.location === location).sort((a, b) => a.order - b.order);
  const draggedIndex = locationWidgets.findIndex((w) => w.id === draggedWidget.value.id);
  const targetIndex = locationWidgets.findIndex((w) => w.id === targetWidget.id);

  locationWidgets.splice(draggedIndex, 1);
  locationWidgets.splice(targetIndex, 0, draggedWidget.value);

  widgetsCrud.reorder(locationWidgets.map((w) => w.id));
  draggedWidget.value = null;
};

const handleMoveWidget = (widgetId, direction, location) => {
  const locationWidgets = widgets.value.filter((w) => w.location === location).sort((a, b) => a.order - b.order);
  const index = locationWidgets.findIndex((w) => w.id === widgetId);
  if (direction === 'up' && index > 0) {
    [locationWidgets[index - 1], locationWidgets[index]] = [locationWidgets[index], locationWidgets[index - 1]];
  } else if (direction === 'down' && index < locationWidgets.length - 1) {
    [locationWidgets[index], locationWidgets[index + 1]] = [locationWidgets[index + 1], locationWidgets[index]];
  } else {
    return;
  }
  widgetsCrud.reorder(locationWidgets.map((w) => w.id));
};

const widgetIcon = (widget) => getWidgetInfo(widget.type)?.icon || Layout;
</script>

<template>
  <div class="p-6">
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-fg">小工具管理</h1>
      <p class="text-muted mt-1">管理网站侧边栏和页脚的小工具</p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-4 gap-6">
      <div class="bg-surface rounded-xl shadow-sm border border-line p-4">
        <h2 class="font-semibold text-fg mb-4">可用小工具</h2>
        <div class="space-y-3">
          <div
            v-for="widgetType in widgetTypes"
            :key="widgetType.type"
            class="p-3 rounded-lg border border-line hover:border-accent transition-colors"
          >
            <div class="flex items-center gap-3 mb-2">
              <div class="w-8 h-8 bg-accent/12 rounded-lg flex items-center justify-center">
                <component :is="widgetType.icon" class="w-4 h-4 text-accent" />
              </div>
              <span class="font-medium text-fg">{{ widgetType.name }}</span>
            </div>
            <p class="text-xs text-muted mb-3">{{ widgetType.description }}</p>
            <div class="flex gap-2">
              <button
                type="button"
                class="flex-1 px-2 py-1 text-xs bg-surface-2 text-fg rounded hover:bg-line"
                @click="handleAddWidget(widgetType.type, 'sidebar')"
              >
                添加到侧边栏
              </button>
              <button
                type="button"
                class="flex-1 px-2 py-1 text-xs bg-surface-2 text-fg rounded hover:bg-line"
                @click="handleAddWidget(widgetType.type, 'footer')"
              >
                添加到页脚
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="lg:col-span-3 space-y-6">
        <div class="bg-surface rounded-xl shadow-sm border border-line">
          <div class="p-4 border-b border-line">
            <div class="flex items-center justify-between">
              <h2 class="font-semibold text-fg flex items-center gap-2">
                <Layout class="w-5 h-5" />
                侧边栏小工具
              </h2>
              <span class="text-sm text-muted">{{ sidebarWidgets.length }} 个小工具</span>
            </div>
          </div>
          <div class="p-4">
            <div v-if="sidebarWidgets.length === 0" class="text-center py-8">
              <Layout class="w-12 h-12 text-line mx-auto mb-3" />
              <p class="text-muted">暂无侧边栏小工具</p>
              <p class="text-sm text-muted mt-1">从左侧选择小工具类型添加</p>
            </div>
            <div v-else class="space-y-2">
              <div
                v-for="widget in sidebarWidgets"
                :key="widget.id"
                draggable
                class="flex items-center gap-3 p-4 bg-bg rounded-lg border border-line"
                :class="[draggedWidget?.id === widget.id ? 'opacity-50' : '', !widget.enabled ? 'opacity-50' : '']"
                @dragstart="handleDragStart($event, widget)"
                @dragover="handleDragOver"
                @drop="handleDrop($event, widget, widget.location)"
              >
                <div class="cursor-move text-muted hover:text-fg">
                  <GripVertical class="w-5 h-5" />
                </div>
                <button type="button" class="p-1 hover:bg-surface-2 rounded" @click="handleMoveWidget(widget.id, 'up', widget.location)">
                  <ArrowUp class="w-4 h-4 text-muted" />
                </button>
                <button type="button" class="p-1 hover:bg-surface-2 rounded" @click="handleMoveWidget(widget.id, 'down', widget.location)">
                  <ArrowDown class="w-4 h-4 text-muted" />
                </button>
                <div class="w-8 h-8 bg-accent/12 rounded-lg flex items-center justify-center">
                  <component :is="widgetIcon(widget)" class="w-4 h-4 text-accent" />
                </div>
                <div class="flex-1">
                  <div class="font-medium text-fg">{{ widget.name }}</div>
                  <div class="text-xs text-muted">{{ getWidgetInfo(widget.type)?.description }}</div>
                </div>
                <button
                  type="button"
                  class="p-1.5 rounded-lg"
                  :class="widget.enabled ? 'bg-success/12 text-success hover:bg-success/12' : 'bg-surface-2 text-muted hover:bg-line'"
                  @click="handleToggleEnabled(widget.id)"
                >
                  <Eye v-if="widget.enabled" class="w-4 h-4" />
                  <EyeOff v-else class="w-4 h-4" />
                </button>
                <button type="button" class="p-1.5 hover:bg-surface-2 rounded-lg" @click="handleEditWidget(widget)">
                  <Settings class="w-4 h-4 text-muted" />
                </button>
                <button type="button" class="p-1.5 hover:bg-danger/12 text-danger rounded-lg" @click="handleDeleteWidget(widget.id)">
                  <Trash2 class="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="bg-surface rounded-xl shadow-sm border border-line">
          <div class="p-4 border-b border-line">
            <div class="flex items-center justify-between">
              <h2 class="font-semibold text-fg flex items-center gap-2">
                <Layout class="w-5 h-5" />
                页脚小工具
              </h2>
              <span class="text-sm text-muted">{{ footerWidgets.length }} 个小工具</span>
            </div>
          </div>
          <div class="p-4">
            <div v-if="footerWidgets.length === 0" class="text-center py-8">
              <Layout class="w-12 h-12 text-line mx-auto mb-3" />
              <p class="text-muted">暂无页脚小工具</p>
              <p class="text-sm text-muted mt-1">从左侧选择小工具类型添加</p>
            </div>
            <div v-else class="space-y-2">
              <div
                v-for="widget in footerWidgets"
                :key="widget.id"
                draggable
                class="flex items-center gap-3 p-4 bg-bg rounded-lg border border-line"
                :class="[draggedWidget?.id === widget.id ? 'opacity-50' : '', !widget.enabled ? 'opacity-50' : '']"
                @dragstart="handleDragStart($event, widget)"
                @dragover="handleDragOver"
                @drop="handleDrop($event, widget, widget.location)"
              >
                <div class="cursor-move text-muted hover:text-fg">
                  <GripVertical class="w-5 h-5" />
                </div>
                <button type="button" class="p-1 hover:bg-surface-2 rounded" @click="handleMoveWidget(widget.id, 'up', widget.location)">
                  <ArrowUp class="w-4 h-4 text-muted" />
                </button>
                <button type="button" class="p-1 hover:bg-surface-2 rounded" @click="handleMoveWidget(widget.id, 'down', widget.location)">
                  <ArrowDown class="w-4 h-4 text-muted" />
                </button>
                <div class="w-8 h-8 bg-accent/12 rounded-lg flex items-center justify-center">
                  <component :is="widgetIcon(widget)" class="w-4 h-4 text-accent" />
                </div>
                <div class="flex-1">
                  <div class="font-medium text-fg">{{ widget.name }}</div>
                  <div class="text-xs text-muted">{{ getWidgetInfo(widget.type)?.description }}</div>
                </div>
                <button
                  type="button"
                  class="p-1.5 rounded-lg"
                  :class="widget.enabled ? 'bg-success/12 text-success hover:bg-success/12' : 'bg-surface-2 text-muted hover:bg-line'"
                  @click="handleToggleEnabled(widget.id)"
                >
                  <Eye v-if="widget.enabled" class="w-4 h-4" />
                  <EyeOff v-else class="w-4 h-4" />
                </button>
                <button type="button" class="p-1.5 hover:bg-surface-2 rounded-lg" @click="handleEditWidget(widget)">
                  <Settings class="w-4 h-4 text-muted" />
                </button>
                <button type="button" class="p-1.5 hover:bg-danger/12 text-danger rounded-lg" @click="handleDeleteWidget(widget.id)">
                  <Trash2 class="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 配置弹窗 -->
    <div v-if="showConfigModal && selectedWidget" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-xl w-full max-w-md p-6">
        <div class="flex items-center justify-between mb-6">
          <h3 class="text-lg font-semibold text-fg">配置小工具</h3>
          <button type="button" class="p-1 hover:bg-surface-2 rounded" @click="showConfigModal = false">
            <X class="w-5 h-5" />
          </button>
        </div>

        <div class="space-y-4 mb-6">
          <div>
            <label class="block text-sm font-medium text-fg mb-1">名称</label>
            <input
              type="text"
              :value="selectedWidget.name"
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg"
              @input="selectedWidget = { ...selectedWidget, name: $event.target.value }"
            />
          </div>

          <div v-if="selectedWidget.type === 'recent_posts'">
            <label class="block text-sm font-medium text-fg mb-1">显示数量</label>
            <select
              :value="configValues.count || 5"
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg"
              @change="configValues = { ...configValues, count: Number($event.target.value) || 5 }"
            >
              <option :value="3">3 篇</option>
              <option :value="5">5 篇</option>
              <option :value="10">10 篇</option>
            </select>
          </div>

          <div v-if="selectedWidget.type === 'categories'">
            <label class="block text-sm font-medium text-fg mb-1">显示数量</label>
            <select
              :value="configValues.count || 10"
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg"
              @change="configValues = { ...configValues, count: Number($event.target.value) || 10 }"
            >
              <option :value="5">5 个</option>
              <option :value="10">10 个</option>
              <option :value="20">20 个</option>
            </select>
          </div>

          <div v-if="selectedWidget.type === 'tags'">
            <label class="block text-sm font-medium text-fg mb-1">显示数量</label>
            <select
              :value="configValues.count || 20"
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg"
              @change="configValues = { ...configValues, count: Number($event.target.value) || 20 }"
            >
              <option :value="10">10 个</option>
              <option :value="20">20 个</option>
              <option :value="30">30 个</option>
            </select>
          </div>

          <div v-if="selectedWidget.type === 'recent_comments'">
            <label class="block text-sm font-medium text-fg mb-1">显示数量</label>
            <select
              :value="configValues.count || 5"
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg"
              @change="configValues = { ...configValues, count: Number($event.target.value) }"
            >
              <option :value="3">3 条</option>
              <option :value="5">5 条</option>
              <option :value="10">10 条</option>
            </select>
          </div>
        </div>

        <div class="flex justify-end gap-3">
          <button type="button" class="px-4 py-2 text-muted hover:bg-surface-2 rounded-lg" @click="showConfigModal = false">取消</button>
          <button type="button" class="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700" @click="handleSaveConfig">保存配置</button>
        </div>
      </div>
    </div>
  </div>
</template>
