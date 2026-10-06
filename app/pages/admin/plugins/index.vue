<script setup>
/**
 * 插件管理（已安装）。浏览与安装在市场页。
 * 安装即启用 —— 这里的主开关就是「生效/不生效」；卸载连配置一起删；
 * 动作执行结果就地保留（压缩数据库的「回收了 3.2 MB」需要能一直看得见）。
 */
import { Puzzle, Store, Trash2 } from 'lucide-vue-next';
import { pluginsAPI } from '~/services/api';
import { usePlugins } from '~/composables/usePlugins';
import { useModal, useToast } from '~/composables/useModal';
import Modal from '~/components/Modal.vue';
import Toast from '~/components/Toast.vue';
import PageHeader from '~/components/ui/PageHeader.vue';
import Card from '~/components/ui/Card.vue';
import Button from '~/components/ui/Button.vue';
import Switch from '~/components/ui/Switch.vue';
import StatusBadge from '~/components/ui/StatusBadge.vue';
import LoadingState from '~/components/LoadingState.vue';
import ErrorState from '~/components/ErrorState.vue';
import EmptyState from '~/components/EmptyState.vue';
import { pluginIcon } from '~/plugin-system/icons';
import { ADMIN_PATHS } from '~/routes/paths';
import { formatBytes, formatDate } from '~/lib/format';

definePageMeta({ layout: 'admin' });

const SURFACE_LABELS = { public: '前台', admin: '后台' };

/** 触发浏览器下载。导出的是 JSON 文本，不经过后端文件接口。 */
function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const router = useRouter();
const { plugins, categories, isLoading, error, refresh } = usePlugins();
const { isOpen: isModalOpen, modalConfig, closeModal, confirm } = useModal();
const { isOpen: isToastOpen, toastConfig, showToast, closeToast } = useToast();

const busyId = ref(null);
const openSettingsId = ref(null);
const draft = ref({});
const saving = ref(false);
// 动作执行结果就地保留
const actionResults = ref({});

const categoryLabel = (id) => categories.value.find((group) => group.id === id)?.label || id;

const handleToggle = async (plugin, next) => {
  busyId.value = plugin.id;
  try {
    await pluginsAPI.update(plugin.id, { enabled: next });
    await refresh();
    showToast(next ? `「${plugin.name}」已启用` : `「${plugin.name}」已停用`, 'success');
  } catch (err) {
    showToast(err.message || '操作失败', 'error');
  } finally {
    busyId.value = null;
  }
};

const openSettings = (plugin) => {
  if (openSettingsId.value === plugin.id) {
    openSettingsId.value = null;
    return;
  }
  openSettingsId.value = plugin.id;
  draft.value = { ...plugin.config };
};

const handleSaveSettings = async (plugin) => {
  saving.value = true;
  try {
    await pluginsAPI.update(plugin.id, { config: draft.value });
    await refresh();
    openSettingsId.value = null;
    showToast('插件配置已保存', 'success');
  } catch (err) {
    showToast(err.message || '保存失败', 'error');
  } finally {
    saving.value = false;
  }
};

const handleUninstall = async (plugin) => {
  const accepted = await confirm({
    title: `卸载「${plugin.name}」`,
    message: '卸载后该插件贡献的界面与行为立即消失，它的配置也会一并删除。之后可以在插件市场重新安装，但配置需要重新设置。',
    type: 'error',
    confirmText: '卸载',
  });
  if (!accepted) return;

  busyId.value = plugin.id;
  try {
    await pluginsAPI.uninstall(plugin.id);
    await refresh();
    showToast(`「${plugin.name}」已卸载`, 'success');
  } catch (err) {
    showToast(err.message || '卸载失败', 'error');
  } finally {
    busyId.value = null;
  }
};

const handleAction = async (plugin, action) => {
  const accepted = await confirm({
    title: action.label,
    message: action.description,
    type: 'confirm',
    confirmText: action.confirmText || '执行',
  });
  if (!accepted) return;

  busyId.value = plugin.id;
  try {
    const response = await pluginsAPI.runAction(plugin.id, action.id);
    const result = response.data || {};

    let summary = result.message || '执行完成';
    if (result.content && result.filename) {
      downloadTextFile(result.filename, result.content);
      summary = `已导出 ${result.count} 条内容`;
    } else if (result.freedBytes !== undefined) {
      // 体积按人类可读的单位显示：后端回字节数，1293847 这种数字看不出大小
      summary = `回收 ${formatBytes(result.freedBytes)}（${formatBytes(result.beforeBytes)} → ${formatBytes(result.afterBytes)}）`;
    }

    // 报告型动作（内容体检）把结果整段带回来，就地展示
    actionResults.value = {
      ...actionResults.value,
      [plugin.id]: { summary, report: result.report || null },
    };
    showToast('执行完成', 'success');
  } catch (err) {
    showToast(err.message || '执行失败', 'error');
  } finally {
    busyId.value = null;
  }
};
</script>

<template>
  <div class="p-6">
    <PageHeader
      title="插件"
      description="插件代码随程序发布，安装只是登记并启用。停用后它贡献的界面与行为立即从前台和后台消失，数据不会被删除。"
    >
      <template #actions>
        <NuxtLink :to="ADMIN_PATHS.pluginMarket">
          <Button :icon-left="Store" variant="outline">浏览插件市场</Button>
        </NuxtLink>
      </template>
    </PageHeader>

    <LoadingState v-if="isLoading" message="正在加载插件…" />
    <ErrorState v-else-if="error" :message="error.message || '插件列表加载失败'" @retry="refresh" />
    <Card v-else-if="plugins.length === 0" padding="none">
      <EmptyState
        :icon="Puzzle"
        title="还没有安装任何插件"
        message="到插件市场挑几个装上。安装即启用，觉得不合适随时可以停用或卸载。"
        action-label="去插件市场"
        @action="router.push(ADMIN_PATHS.pluginMarket)"
      />
    </Card>
    <div v-else class="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card v-for="plugin in plugins" :key="plugin.id" padding="md" class="flex flex-col">
        <div class="flex items-start gap-3">
          <component :is="pluginIcon(plugin.icon)" class="mt-0.5 h-5 w-5 shrink-0 text-muted" />

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="font-medium text-fg">{{ plugin.name }}</h2>
              <StatusBadge tone="neutral">v{{ plugin.version }}</StatusBadge>
              <StatusBadge v-for="surface in plugin.surfaces || []" :key="surface" tone="accent">
                {{ SURFACE_LABELS[surface] || surface }}
              </StatusBadge>
              <StatusBadge v-if="!plugin.enabled" tone="warning">已停用</StatusBadge>
            </div>

            <p class="mt-1.5 text-sm text-muted">{{ plugin.description }}</p>

            <p class="mt-2 text-xs text-muted">
              {{ categoryLabel(plugin.category) }} · {{ plugin.author }} ·
              安装于 {{ formatDate(plugin.installedAt, { style: 'date' }) }}
            </p>
          </div>

          <Switch
            :model-value="Boolean(plugin.enabled)"
            :disabled="busyId === plugin.id"
            @update:model-value="(next) => handleToggle(plugin, next)"
          />
        </div>

        <p v-if="plugin.detail" class="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-muted">
          {{ plugin.detail }}
        </p>

        <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button v-if="(plugin.settings || []).length > 0" variant="outline" size="sm" @click="openSettings(plugin)">
            {{ openSettingsId === plugin.id ? '收起设置' : '设置' }}
          </Button>

          <Button
            v-for="action in plugin.actions || []"
            :key="action.id"
            variant="outline"
            size="sm"
            :disabled="busyId === plugin.id || !plugin.enabled"
            @click="handleAction(plugin, action)"
          >
            {{ action.label }}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            :icon-left="Trash2"
            class="ml-auto"
            :disabled="busyId === plugin.id"
            @click="handleUninstall(plugin)"
          >
            卸载
          </Button>
        </div>

        <div v-if="actionResults[plugin.id]" class="mt-3 rounded-lg border border-line bg-surface-2 p-3">
          <p class="text-xs text-fg">{{ actionResults[plugin.id].summary }}</p>
          <pre
            v-if="actionResults[plugin.id].report"
            class="scrollbar-thin mt-2 max-h-72 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted"
          >{{ actionResults[plugin.id].report }}</pre>
        </div>

        <div v-if="openSettingsId === plugin.id" class="mt-3 space-y-3 rounded-lg border border-line bg-surface-2 p-4">
          <template v-for="field in plugin.settings || []" :key="field.key">
            <!-- toggle 单独排版，其余走 Field 容器 -->
            <div v-if="field.type === 'toggle'" class="flex items-start justify-between gap-4 py-1">
              <div class="min-w-0">
                <p class="text-sm text-fg">{{ field.label }}</p>
                <p v-if="field.hint" class="mt-0.5 text-xs text-muted">{{ field.hint }}</p>
              </div>
              <Switch
                :model-value="Boolean(draft[field.key])"
                @update:model-value="(next) => (draft = { ...draft, [field.key]: next })"
              />
            </div>
            <label v-else class="block space-y-1.5">
              <span class="block text-sm font-medium text-fg">{{ field.label }}</span>
              <textarea
                v-if="field.type === 'textarea'"
                :value="draft[field.key] ?? ''"
                :placeholder="field.placeholder"
                rows="3"
                class="w-full px-3 py-2 text-sm resize-y leading-relaxed bg-surface text-fg border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
                @input="draft = { ...draft, [field.key]: $event.target.value }"
              />
              <select
                v-else-if="field.type === 'select'"
                :value="String(draft[field.key] ?? '')"
                class="w-full h-9 pl-3 pr-8 text-sm appearance-none bg-surface text-fg border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
                @change="draft = { ...draft, [field.key]: $event.target.value }"
              >
                <option v-for="option in field.options || []" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
              <input
                v-else-if="field.type === 'number'"
                type="number"
                :min="field.min"
                :max="field.max"
                :value="draft[field.key] ?? ''"
                class="w-full h-9 px-3 text-sm bg-surface text-fg border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
                @input="draft = { ...draft, [field.key]: $event.target.value === '' ? '' : Number($event.target.value) }"
              />
              <input
                v-else
                type="text"
                :value="draft[field.key] ?? ''"
                :placeholder="field.placeholder"
                class="w-full h-9 px-3 text-sm bg-surface text-fg border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-accent"
                @input="draft = { ...draft, [field.key]: $event.target.value }"
              />
              <span v-if="field.hint" class="block text-xs text-muted">{{ field.hint }}</span>
            </label>
          </template>
          <div class="flex justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" @click="openSettingsId = null">取消</Button>
            <Button size="sm" :loading="saving" @click="handleSaveSettings(plugin)">保存设置</Button>
          </div>
        </div>
      </Card>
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
