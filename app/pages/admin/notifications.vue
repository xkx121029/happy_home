<script setup>
/**
 * 通知中心。
 *
 * 顺手修掉旧版两个字段名错误：通知列表经 api 层规整后是 isRead / createdAt
 * （camelCase），旧页面读的是 is_read / created_at —— 永远 undefined，
 * 于是所有通知都显示成「未读」、时间列显示 Invalid Date。
 */
import {
  Bell, BellOff, CheckCircle, AlertCircle, Info, Trash2, Clock, Filter, Search,
  RefreshCw, Mail, UserPlus, FileText, Settings, Server, AlertTriangle, MessageSquare,
} from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import Toast from '~/components/Toast.vue';
import { useModal, useToast } from '~/composables/useModal';
import { useNotifications } from '~/composables/useNotifications';
import { notificationsAPI } from '~/services/api';
import { toneChip } from '~/lib/tones';

definePageMeta({ layout: 'admin' });

const notificationTypeConfig = {
  register_request: { icon: UserPlus, tone: 'accent', label: '注册请求' },
  post_created: { icon: FileText, tone: 'success', label: '新文章' },
  comment: { icon: MessageSquare, tone: 'info', label: '新评论' },
  system: { icon: Server, tone: 'neutral', label: '系统日志' },
  error: { icon: AlertTriangle, tone: 'danger', label: '错误' },
  warning: { icon: AlertCircle, tone: 'warning', label: '警告' },
  info: { icon: Info, tone: 'info', label: '信息' },
  mail: { icon: Mail, tone: 'info', label: '邮件' },
  settings: { icon: Settings, tone: 'neutral', label: '设置' },
};

const { confirm, isOpen: isModalOpen, modalConfig, closeModal } = useModal();
const { showToast, isOpen: isToastOpen, toastConfig, closeToast } = useToast();
const {
  notifications,
  loading,
  fetchNotifications,
  markAsRead,
  deleteNotification,
} = useNotifications();

const searchQuery = ref('');
const filterType = ref('all');

const filteredNotifications = computed(() =>
  notifications.value.filter((notif) => {
    const matchesSearch =
      (notif.title || '').toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      (notif.message || '').toLowerCase().includes(searchQuery.value.toLowerCase());
    const matchesType = filterType.value === 'all' || notif.type === filterType.value;
    return matchesSearch && matchesType;
  })
);

const types = computed(() => ['all', ...new Set(notifications.value.map((n) => n.type))]);

const handleMarkAsRead = async (id) => {
  try {
    await markAsRead(id);
    showToast('已标记为已读', 'success');
  } catch {
    showToast('操作失败', 'error');
  }
};

const handleDelete = async (id) => {
  const confirmed = await confirm({ title: '确认删除', message: '确定要删除这条通知吗？' });
  if (confirmed) {
    try {
      await deleteNotification(id);
      showToast('删除成功', 'success');
    } catch {
      showToast('删除失败', 'error');
    }
  }
};

const handleMarkAllAsRead = async () => {
  try {
    await notificationsAPI.markAllAsRead();
    await fetchNotifications();
    showToast('已全部标记为已读', 'success');
  } catch {
    showToast('操作失败', 'error');
  }
};

const handleClearAll = async () => {
  const confirmed = await confirm({
    title: '确认清空',
    message: '确定要清空所有通知吗？此操作不可撤销。',
  });
  if (confirmed) {
    try {
      await notificationsAPI.clearAll();
      await fetchNotifications();
      showToast('已清空所有通知', 'success');
    } catch {
      showToast('操作失败', 'error');
    }
  }
};

const formatRelative = (dateString) => {
  const date = new Date(dateString);
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 7) return `${days}天前`;
  return date.toLocaleString('zh-CN');
};
</script>

<template>
  <div class="p-6">
    <div class="mb-6 flex items-center justify-between flex-wrap gap-4">
      <div>
        <h1 class="text-2xl font-bold text-fg">通知中心</h1>
        <p class="text-muted mt-1">查看系统通知、用户活动和日志信息</p>
      </div>
      <div class="flex items-center gap-3">
        <button
          type="button"
          :disabled="loading"
          class="px-4 py-2 bg-surface-2 text-fg rounded-lg font-medium hover:bg-line transition-colors flex items-center gap-2 disabled:opacity-50"
          @click="fetchNotifications"
        >
          <RefreshCw class="w-4 h-4" :class="loading && 'animate-spin'" />
          刷新
        </button>
        <button
          type="button"
          class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
          @click="handleMarkAllAsRead"
        >
          <CheckCircle class="w-4 h-4" />
          全部已读
        </button>
        <button
          type="button"
          class="px-4 py-2 bg-danger text-danger-fg rounded-lg font-medium hover:bg-danger transition-colors flex items-center gap-2"
          @click="handleClearAll"
        >
          <Trash2 class="w-4 h-4" />
          清空
        </button>
      </div>
    </div>

    <div class="bg-surface rounded-xl shadow-sm border border-line">
      <div class="p-4 border-b border-line">
        <div class="flex flex-col md:flex-row md:items-center gap-4">
          <div class="relative flex-1 max-w-md">
            <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="搜索通知..."
              class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div class="flex items-center gap-2">
            <Filter class="w-4 h-4 text-muted" />
            <select
              v-model="filterType"
              class="px-3 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="all">全部类型</option>
              <option v-for="type in types.filter((t) => t !== 'all')" :key="type" :value="type">
                {{ notificationTypeConfig[type]?.label || type }}
              </option>
            </select>
          </div>
        </div>
      </div>

      <div class="p-4">
        <div v-if="loading" class="py-12 text-center">
          <RefreshCw class="w-8 h-8 text-accent animate-spin mx-auto mb-4" />
          <p class="text-muted">加载中...</p>
        </div>

        <div v-else-if="filteredNotifications.length === 0" class="py-12 text-center">
          <template v-if="notifications.length === 0">
            <BellOff class="w-12 h-12 text-line mx-auto mb-4" />
            <p class="text-muted">暂无通知</p>
            <p class="text-sm text-muted mt-1">系统活动将在这里显示</p>
          </template>
          <template v-else>
            <Search class="w-12 h-12 text-line mx-auto mb-4" />
            <p class="text-muted">没有找到匹配的通知</p>
            <p class="text-sm text-muted mt-1">尝试使用不同的关键词搜索</p>
          </template>
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="notification in filteredNotifications"
            :key="notification.id"
            class="p-4 rounded-xl border transition-all hover:shadow-sm"
            :class="notification.isRead ? 'bg-bg border-line' : 'bg-surface border-accent/40'"
          >
            <div class="flex items-start gap-4">
              <div
                class="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                :class="toneChip((notificationTypeConfig[notification.type] || notificationTypeConfig.info).tone)"
              >
                <component
                  :is="(notificationTypeConfig[notification.type] || notificationTypeConfig.info).icon"
                  class="w-5 h-5"
                />
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 mb-1">
                  <h3 class="font-medium text-fg">{{ notification.title }}</h3>
                  <span v-if="!notification.isRead" class="w-2 h-2 bg-accent rounded-full" />
                </div>
                <p class="text-sm text-muted mb-2">{{ notification.message }}</p>
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-4 text-xs text-muted">
                    <span class="flex items-center gap-1">
                      <Clock class="w-3 h-3" />
                      {{ formatRelative(notification.createdAt) }}
                    </span>
                    <span
                      class="px-2 py-0.5 rounded-full text-xs"
                      :class="toneChip((notificationTypeConfig[notification.type] || notificationTypeConfig.info).tone)"
                    >
                      {{ (notificationTypeConfig[notification.type] || notificationTypeConfig.info).label }}
                    </span>
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      v-if="!notification.isRead"
                      type="button"
                      class="px-3 py-1 text-sm text-accent hover:bg-accent/12 rounded-lg transition-colors"
                      @click="handleMarkAsRead(notification.id)"
                    >
                      标记已读
                    </button>
                    <button
                      type="button"
                      class="px-3 py-1 text-sm text-danger hover:bg-danger/12 rounded-lg transition-colors"
                      @click="handleDelete(notification.id)"
                    >
                      删除
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="mt-6 bg-surface rounded-xl shadow-sm border border-line">
      <div class="p-4 border-b border-line">
        <h2 class="text-lg font-semibold text-fg flex items-center gap-2">
          <Server class="w-5 h-5 text-muted" />
          系统日志摘要
        </h2>
      </div>
      <div class="p-4">
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div class="p-4 bg-accent/12 rounded-xl">
            <div class="text-2xl font-bold text-accent">{{ notifications.length }}</div>
            <div class="text-sm text-muted mt-1">总通知数</div>
          </div>
          <div class="p-4 bg-success/12 rounded-xl">
            <div class="text-2xl font-bold text-success">{{ notifications.filter((n) => n.isRead).length }}</div>
            <div class="text-sm text-muted mt-1">已读</div>
          </div>
          <div class="p-4 bg-warning/14 rounded-xl">
            <div class="text-2xl font-bold text-warning">{{ notifications.filter((n) => !n.isRead).length }}</div>
            <div class="text-sm text-muted mt-1">未读</div>
          </div>
          <div class="p-4 bg-danger/12 rounded-xl">
            <div class="text-2xl font-bold text-danger">{{ notifications.filter((n) => n.type === 'error').length }}</div>
            <div class="text-sm text-muted mt-1">错误日志</div>
          </div>
        </div>
      </div>
    </div>

    <div class="mt-6 bg-surface rounded-xl shadow-sm border border-line">
      <div class="p-4 border-b border-line">
        <h2 class="text-lg font-semibold text-fg flex items-center gap-2">
          <Bell class="w-5 h-5 text-muted" />
          通知类型统计
        </h2>
      </div>
      <div class="p-4">
        <div class="flex flex-wrap gap-3">
          <template v-for="type in types.filter((t) => t !== 'all')" :key="type">
            <div
              v-if="notifications.filter((n) => n.type === type).length > 0"
              class="px-4 py-2 rounded-lg flex items-center gap-2"
              :class="toneChip((notificationTypeConfig[type] || notificationTypeConfig.info).tone)"
            >
              {{ (notificationTypeConfig[type] || notificationTypeConfig.info).label }}:
              {{ notifications.filter((n) => n.type === type).length }}
            </div>
          </template>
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
