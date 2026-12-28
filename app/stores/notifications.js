import { ref, computed } from 'vue';
import { defineStore } from 'pinia';
import { notificationsAPI } from '~/services/api';
import { registerSessionReset } from './utils/sessionRegistry';

const POLL_INTERVAL = 45_000;

export const useNotificationsStore = defineStore('notifications', () => {
  const notifications = ref([]);
  const unreadCount = ref(0);
  const listLoading = ref(false);
  const countLoading = ref(false);
  const error = ref(null);
  const listLoaded = ref(false);

  const loading = computed(() => listLoading.value);

  let listInFlight = null;
  let timer = null;
  let subscribers = 0;
  let lastCountFetchAt = 0;

  async function fetchNotifications({ force = false } = {}) {
    if (listInFlight) return listInFlight;
    if (listLoaded.value && !force) return notifications.value;

    listLoading.value = true;
    error.value = null;
    const promise = (async () => {
      try {
        const response = await notificationsAPI.getAll();
        if (response?.success !== false) {
          notifications.value = response?.notifications || response?.data || [];
          if (typeof response?.unreadCount === 'number') unreadCount.value = response.unreadCount;
          listLoaded.value = true;
        }
        return notifications.value;
      } catch (err) {
        error.value = err;
        return notifications.value;
      } finally {
        listLoading.value = false;
        listInFlight = null;
      }
    })();

    listInFlight = promise;
    return promise;
  }

  async function fetchUnreadCount() {
    if (countLoading.value) return;
    countLoading.value = true;
    try {
      const response = await notificationsAPI.getCount();
      if (response?.success !== false) {
        unreadCount.value = Number(response?.count) || 0;
        lastCountFetchAt = Date.now();
      }
    } catch {
      // 角标轮询失败保持上次数值，不弹错误打扰当前工作
    } finally {
      countLoading.value = false;
    }
  }

  async function markAsRead(id) {
    const target = notifications.value.find((item) => item.id === id);
    if (!target || target.isRead) return;
    notifications.value = notifications.value.map((item) => (item.id === id ? { ...item, isRead: true } : item));
    unreadCount.value = Math.max(0, unreadCount.value - 1);
    try {
      await notificationsAPI.markAsRead(id);
    } catch (err) {
      notifications.value = notifications.value.map((item) => (item.id === id ? target : item));
      unreadCount.value += 1;
      throw err;
    }
  }

  async function markAllAsRead() {
    const snapshot = notifications.value;
    const prevCount = unreadCount.value;
    notifications.value = notifications.value.map((item) => ({ ...item, isRead: true }));
    unreadCount.value = 0;
    try {
      await notificationsAPI.markAllAsRead();
    } catch (err) {
      notifications.value = snapshot;
      unreadCount.value = prevCount;
      throw err;
    }
  }

  async function deleteNotification(id) {
    const snapshot = notifications.value;
    const target = notifications.value.find((item) => item.id === id);
    notifications.value = notifications.value.filter((item) => item.id !== id);
    if (target && !target.isRead) unreadCount.value = Math.max(0, unreadCount.value - 1);
    try {
      await notificationsAPI.delete(id);
    } catch (err) {
      notifications.value = snapshot;
      if (target && !target.isRead) unreadCount.value += 1;
      throw err;
    }
  }

  async function clearAll() {
    await notificationsAPI.clearAll();
    notifications.value = [];
    unreadCount.value = 0;
  }

  function handleVisibility() {
    if (document.hidden || !subscribers) return;
    fetchUnreadCount();
    if (listLoaded.value) fetchNotifications({ force: true });
  }

  function startPolling() {
    if (import.meta.server) return;
    subscribers += 1;
    if (subscribers > 1) return;
    if (Date.now() - lastCountFetchAt > 20_000) fetchUnreadCount();
    timer = setInterval(() => {
      if (!document.hidden) fetchUnreadCount();
    }, POLL_INTERVAL);
    document.addEventListener('visibilitychange', handleVisibility);
  }

  function stopPolling() {
    if (subscribers > 0) subscribers -= 1;
    if (subscribers > 0) return;
    if (timer) clearInterval(timer);
    timer = null;
    if (import.meta.client) document.removeEventListener('visibilitychange', handleVisibility);
  }

  function reset() {
    subscribers = 0;
    if (timer) clearInterval(timer);
    timer = null;
    if (import.meta.client) document.removeEventListener('visibilitychange', handleVisibility);
    notifications.value = [];
    unreadCount.value = 0;
    listLoaded.value = false;
    listLoading.value = false;
    listInFlight = null;
    error.value = null;
  }

  registerSessionReset(reset);

  return {
    notifications,
    unreadCount,
    loading,
    listLoading,
    error,
    listLoaded,
    fetchNotifications,
    fetchUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
    startPolling,
    stopPolling,
    reset,
  };
});
