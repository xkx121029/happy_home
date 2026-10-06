import { notificationsAPI } from '~/services/api';

/**
 * 通知中心状态：列表、未读数、已读 / 删除，30 秒轮询未读数。
 * 与旧 React 版 hooks/useNotifications.js 行为一致；后台 ssr:false，
 * 轮询只在客户端挂载后启动。
 */
export function useNotifications() {
  const notifications = ref([]);
  const unreadCount = ref(0);
  const loading = ref(false);

  async function fetchNotifications() {
    loading.value = true;
    try {
      const response = await notificationsAPI.getAll();
      if (response.success) {
        notifications.value = response.notifications || [];
        unreadCount.value = response.unreadCount || 0;
      }
    } catch (err) {
      console.error('获取通知失败:', err);
    } finally {
      loading.value = false;
    }
  }

  async function fetchUnreadCount() {
    try {
      const response = await notificationsAPI.getCount();
      if (response.success) unreadCount.value = response.count || 0;
    } catch (err) {
      console.error('获取未读数量失败:', err);
    }
  }

  async function markAsRead(id) {
    try {
      await notificationsAPI.markAsRead(id);
      notifications.value = notifications.value.map((n) => (n.id === id ? { ...n, isRead: true } : n));
      unreadCount.value = Math.max(0, unreadCount.value - 1);
    } catch (err) {
      console.error('标记已读失败:', err);
    }
  }

  async function markAllAsRead() {
    try {
      await notificationsAPI.markAllAsRead();
      notifications.value = notifications.value.map((n) => ({ ...n, isRead: true }));
      unreadCount.value = 0;
    } catch (err) {
      console.error('标记全部已读失败:', err);
    }
  }

  async function deleteNotification(id) {
    try {
      await notificationsAPI.delete(id);
      const target = notifications.value.find((n) => n.id === id);
      notifications.value = notifications.value.filter((n) => n.id !== id);
      if (target && !target.isRead) unreadCount.value = Math.max(0, unreadCount.value - 1);
    } catch (err) {
      console.error('删除通知失败:', err);
    }
  }

  // 每 30 秒刷新一次未读数
  let interval = null;
  onMounted(() => {
    fetchNotifications();
    interval = setInterval(fetchUnreadCount, 30000);
  });
  onBeforeUnmount(() => {
    if (interval) clearInterval(interval);
  });

  return {
    notifications,
    unreadCount,
    loading,
    fetchNotifications,
    fetchUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  };
}
