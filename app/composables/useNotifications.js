import { storeToRefs } from 'pinia';
import { useNotificationsStore } from '~/stores/notifications';

/** 通知中心兼容适配：所有组件共享同一个 Pinia 实例与同一组轮询定时器。 */
export function useNotifications() {
  const store = useNotificationsStore();
  const { notifications, unreadCount, loading, error } = storeToRefs(store);

  return {
    notifications,
    unreadCount,
    loading,
    error,
    fetchNotifications: (options) => store.fetchNotifications(options),
    fetchUnreadCount: () => store.fetchUnreadCount(),
    markAsRead: (id) => store.markAsRead(id),
    markAllAsRead: () => store.markAllAsRead(),
    deleteNotification: (id) => store.deleteNotification(id),
    clearAll: () => store.clearAll(),
    startPolling: () => store.startPolling(),
    stopPolling: () => store.stopPolling(),
  };
}
