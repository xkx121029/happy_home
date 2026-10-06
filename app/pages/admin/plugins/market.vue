<script setup>
/**
 * 插件市场。
 *
 * 目录有两个来源，界面上必须区分清楚：
 *   内置目录   随程序发布，可以安装。安装即启用。
 *   远端市场源 只提供版本信息与额外条目展示，那些条目标为不可安装 ——
 *              本程序不下载也不执行任何外部代码。
 */
import { Check, ExternalLink, Puzzle, Search, Store } from 'lucide-vue-next';
import { pluginsAPI } from '~/services/api';
import { usePlugins } from '~/composables/usePlugins';
import { useResource } from '~/composables/useResource';
import { useModal, useToast } from '~/composables/useModal';
import Modal from '~/components/Modal.vue';
import Toast from '~/components/Toast.vue';
import PageHeader from '~/components/ui/PageHeader.vue';
import Card from '~/components/ui/Card.vue';
import Button from '~/components/ui/Button.vue';
import Input from '~/components/ui/Input.vue';
import StatusBadge from '~/components/ui/StatusBadge.vue';
import LoadingState from '~/components/LoadingState.vue';
import ErrorState from '~/components/ErrorState.vue';
import EmptyState from '~/components/EmptyState.vue';
import { pluginIcon } from '~/plugin-system/icons';
import { ADMIN_PATHS } from '~/routes/paths';

definePageMeta({ layout: 'admin' });

const SURFACE_LABELS = { public: '前台', admin: '后台' };

const SOURCE_STATUS_TEXT = {
  'not-configured': '未配置远端市场源，当前只显示随程序发布的内置插件。',
  ok: '远端市场源已连接。',
  failed: '远端市场源不可用，仅显示内置插件。',
};

const { refresh: refreshInstalled } = usePlugins();
const { isOpen: isModalOpen, modalConfig, closeModal, confirm } = useModal();
const { isOpen: isToastOpen, toastConfig, showToast, closeToast } = useToast();

const { data, isLoading, error, refetch } = useResource(() => pluginsAPI.getMarket(), {
  initialData: { categories: [], plugins: [], source: {} },
  select: (res) => res?.data || { categories: [], plugins: [], source: {} },
});

const query = ref('');
const category = ref('all');
const installingId = ref(null);

const categories = computed(() => data.value.categories || []);
const plugins = computed(() => data.value.plugins || []);
const source = computed(() => data.value.source || {});

const categoryLabels = computed(() => {
  const map = new Map();
  for (const group of categories.value) map.set(group.id, group.label);
  return map;
});

const visible = computed(() => {
  const keyword = query.value.trim().toLowerCase();
  const order = new Map(categories.value.map((group, index) => [group.id, index]));

  return plugins.value
    .filter((plugin) => (category.value === 'all' ? true : plugin.category === category.value))
    .filter((plugin) => {
      if (!keyword) return true;
      return [plugin.name, plugin.description, plugin.author, ...(plugin.tags || [])]
        .filter(Boolean)
        .some((text) => String(text).toLowerCase().includes(keyword));
    })
    .sort(
      (a, b) =>
        Number(Boolean(b.recommended)) - Number(Boolean(a.recommended)) ||
        (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99) ||
        String(a.name).localeCompare(String(b.name), 'zh-CN')
    );
});

const handleInstall = async (plugin) => {
  const accepted = await confirm({
    title: `安装「${plugin.name}」`,
    message: `${plugin.description} 安装后立即启用，它贡献的界面与行为马上生效；随时可以在「插件」页停用或卸载。`,
    type: 'confirm',
    confirmText: '安装',
  });
  if (!accepted) return;

  installingId.value = plugin.id;
  try {
    await pluginsAPI.install(plugin.id);
    await refetch();
    // 已启用集合变了，前台插槽与插件页都要跟着更新
    await refreshInstalled();
    showToast(`「${plugin.name}」已安装并启用`, 'success');
  } catch (err) {
    showToast(err.message || '安装失败', 'error');
  } finally {
    installingId.value = null;
  }
};
</script>

<template>
  <div class="p-6">
    <PageHeader
      title="插件市场"
      description="插件代码随程序发布，这里管的是安装与启用。远端市场源只提供版本信息与条目展示，不会把外部代码拉进来执行。"
    >
      <template #actions>
        <NuxtLink :to="ADMIN_PATHS.plugins">
          <Button variant="outline">已安装的插件</Button>
        </NuxtLink>
      </template>
    </PageHeader>

    <!-- 市场源状态：远端不可用时必须说清楚，否则用户会以为目录就这么少 -->
    <Card padding="sm" class="mb-4">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <Store class="w-4 h-4 shrink-0 text-muted" />
        <span :class="source.status === 'failed' ? 'text-warning' : 'text-muted'">
          {{ SOURCE_STATUS_TEXT[source.status] || SOURCE_STATUS_TEXT['not-configured'] }}
        </span>
        <code v-if="source.url" class="truncate font-mono text-muted">{{ source.url }}</code>
        <span v-if="source.message" class="text-warning">{{ source.message }}</span>
        <NuxtLink :to="ADMIN_PATHS.settings" class="ml-auto shrink-0 text-accent hover:opacity-80 transition-opacity duration-100">
          配置市场源
        </NuxtLink>
      </div>
    </Card>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <div class="relative min-w-[220px] flex-1">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input v-model="query" placeholder="搜索插件名、简介或标签" class="pl-9" aria-label="搜索插件" />
      </div>

      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="group in [{ id: 'all', label: '全部' }, ...categories]"
          :key="group.id"
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm transition-colors duration-100"
          :class="category === group.id ? 'bg-accent-50 text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg'"
          @click="category = group.id"
        >
          {{ group.label }}
        </button>
      </div>
    </div>

    <LoadingState v-if="isLoading" message="正在加载插件市场…" />
    <ErrorState v-else-if="error" :message="error.message || '插件市场加载失败'" @retry="refetch" />
    <Card v-else-if="visible.length === 0" padding="none">
      <EmptyState
        :icon="Puzzle"
        title="没有匹配的插件"
        :message="query ? `没有找到与「${query}」相关的插件，换个关键词试试。` : '这个分类下暂时没有插件。'"
        :action-label="query ? '清除搜索' : ''"
        @action="query = ''"
      />
    </Card>
    <div v-else class="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card v-for="plugin in visible" :key="plugin.id" padding="md" class="flex flex-col">
        <div class="flex items-start gap-3">
          <component :is="pluginIcon(plugin.icon)" class="mt-0.5 h-5 w-5 shrink-0 text-muted" />

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="font-medium text-fg">{{ plugin.name }}</h2>
              <StatusBadge tone="neutral">v{{ plugin.version }}</StatusBadge>
              <StatusBadge v-if="plugin.recommended" tone="accent">推荐</StatusBadge>
              <StatusBadge v-if="plugin.installed" tone="success">
                <Check class="mr-1 h-3 w-3" />
                已安装
              </StatusBadge>
            </div>

            <p class="mt-1.5 text-sm text-muted">{{ plugin.description }}</p>

            <p v-if="plugin.detail" class="mt-2 text-xs leading-relaxed text-muted">{{ plugin.detail }}</p>

            <div class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <span>{{ categoryLabels.get(plugin.category) || plugin.category }}</span>
              <span v-if="plugin.author">{{ plugin.author }}</span>
              <span v-for="surface in plugin.surfaces || []" :key="surface">{{ SURFACE_LABELS[surface] || surface }}</span>
              <span v-if="plugin.server">含后端实现</span>
            </div>

            <div v-if="(plugin.tags || []).length > 0" class="mt-2 flex flex-wrap gap-1.5">
              <span v-for="tag in plugin.tags" :key="tag" class="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-muted">
                {{ tag }}
              </span>
            </div>

            <p v-if="plugin.updateAvailable" class="mt-2 text-xs text-warning">
              市场源报告有更新版本 v{{ plugin.latestVersion }}，当前程序内置的是 v{{ plugin.version }}。
              插件代码随程序发布，升级程序本体后才会生效。
            </p>

            <p v-if="plugin.installable === false" class="mt-2 text-xs text-muted">
              这条来自远端市场源，本程序里没有对应的插件代码，因此不能安装。
              它出现在这里只是让你知道外面有这个东西。
            </p>
          </div>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <NuxtLink v-if="plugin.installed" :to="ADMIN_PATHS.plugins">
            <Button variant="outline" size="sm">前往管理</Button>
          </NuxtLink>
          <Button v-else-if="plugin.installable !== false" size="sm" :loading="installingId === plugin.id" @click="handleInstall(plugin)">
            安装
          </Button>
          <Button v-else size="sm" variant="outline" disabled>不支持安装</Button>

          <a
            v-if="plugin.homepage"
            :href="plugin.homepage"
            target="_blank"
            rel="noreferrer noopener"
            class="flex items-center gap-1 text-xs text-muted hover:text-accent transition-colors duration-100"
          >
            <ExternalLink class="w-3.5 h-3.5" />
            主页
          </a>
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
