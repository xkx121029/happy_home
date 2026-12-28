import { ref, computed } from 'vue';
import { defineStore } from 'pinia';
import { STORAGE_KEYS, readRaw, writeRaw } from '~/lib/storage';

const DEFAULT_MODAL = {
  title: '',
  message: '',
  type: 'info',
  confirmText: '确定',
  cancelText: '取消',
  showCancel: true,
  onConfirm: null,
};

/**
 * 全局界面状态：移动导航抽屉、桌面侧栏折叠、命令面板、单例确认弹窗与 Toast 栈。
 */
export const useUiStore = defineStore('ui', () => {
  const mobileNavOpen = ref(false);
  const sidebarCollapsed = ref(false);
  const commandPaletteOpen = ref(false);
  const modal = ref(null);
  const toasts = ref([]);

  // Promise resolver 放非响应式闭包，避免进入 Vue 深响应代理
  let modalResolver = null;
  let toastSeq = 0;

  function openMobileNav() { mobileNavOpen.value = true; }
  function closeMobileNav() { mobileNavOpen.value = false; }
  function toggleMobileNav() { mobileNavOpen.value = !mobileNavOpen.value; }

  function initSidebarPreference() {
    sidebarCollapsed.value = readRaw(STORAGE_KEYS.sidebarCollapsed, '0') === '1';
  }

  function setSidebarCollapsed(value) {
    sidebarCollapsed.value = Boolean(value);
    writeRaw(STORAGE_KEYS.sidebarCollapsed, sidebarCollapsed.value ? '1' : '0');
  }

  function toggleSidebarCollapsed() {
    setSidebarCollapsed(!sidebarCollapsed.value);
  }

  function openCommandPalette() {
    commandPaletteOpen.value = true;
    closeMobileNav();
  }
  function closeCommandPalette() { commandPaletteOpen.value = false; }
  function toggleCommandPalette() {
    commandPaletteOpen.value ? closeCommandPalette() : openCommandPalette();
  }

  function openModal(config = {}) {
    if (modal.value && modalResolver) {
      modalResolver(false);
      modalResolver = null;
    }
    modal.value = { ...DEFAULT_MODAL, ...config };
  }

  function closeModal() {
    const resolve = modalResolver;
    modalResolver = null;
    modal.value = null;
    resolve?.(false);
  }

  async function submitModal() {
    const current = modal.value;
    if (!current) return;
    const resolve = modalResolver;
    try {
      if (typeof current.onConfirm === 'function') {
        const result = await current.onConfirm();
        if (result === false) return;
      }
      modal.value = null;
      modalResolver = null;
      resolve?.(true);
    } catch (error) {
      toast(error?.message || '操作失败，请重试', 'error');
    }
  }

  function confirm(config = {}) {
    return new Promise((resolve) => {
      openModal({ type: 'confirm', ...config });
      modalResolver = resolve;
    });
  }

  function alert(message, type = 'info', title = '') {
    return new Promise((resolve) => {
      openModal({
        title: title || (type === 'error' ? '操作失败' : type === 'warning' ? '请注意' : '提示'),
        message,
        type,
        showCancel: false,
      });
      modalResolver = resolve;
    });
  }

  function toast(message, type = 'success', duration = 3500) {
    if (!message) return null;
    const id = ++toastSeq;
    const item = { id, message: String(message), type, duration };
    // 相同文案连续触发时合并并刷新，避免错误堆叠一屏
    const duplicate = toasts.value.find((entry) => entry.message === item.message && entry.type === item.type);
    if (duplicate) {
      toasts.value = [...toasts.value.filter((entry) => entry.id !== duplicate.id), { ...item, id: duplicate.id }];
    } else {
      toasts.value = [...toasts.value.slice(-3), item];
    }
    return id;
  }

  function dismissToast(id) {
    toasts.value = toasts.value.filter((entry) => entry.id !== id);
  }

  function clearFeedback() {
    closeModal();
    toasts.value = [];
    closeCommandPalette();
    closeMobileNav();
  }

  const isModalOpen = computed(() => Boolean(modal.value));
  const modalConfig = computed(() => modal.value || DEFAULT_MODAL);
  const lastToast = computed(() => toasts.value[toasts.value.length - 1] || null);
  const isToastOpen = computed(() => Boolean(lastToast.value));
  const toastConfig = computed(() => lastToast.value || { message: '', type: 'success', duration: 3500 });

  return {
    mobileNavOpen,
    sidebarCollapsed,
    commandPaletteOpen,
    modal,
    toasts,
    isModalOpen,
    modalConfig,
    lastToast,
    isToastOpen,
    toastConfig,
    openMobileNav,
    closeMobileNav,
    toggleMobileNav,
    initSidebarPreference,
    setSidebarCollapsed,
    toggleSidebarCollapsed,
    openCommandPalette,
    closeCommandPalette,
    toggleCommandPalette,
    openModal,
    closeModal,
    submitModal,
    confirm,
    alert,
    toast,
    showToast: toast,
    dismissToast,
    closeToast: (id) => {
      if (id) dismissToast(id);
      else if (lastToast.value) dismissToast(lastToast.value.id);
    },
    clearFeedback,
  };
});
