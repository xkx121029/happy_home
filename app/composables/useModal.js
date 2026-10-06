/**
 * 应用内弹窗与轻提示的每页状态（与旧 hooks/useModal.js 同构）。
 *
 * 视觉与动效统一由 components/Modal.vue / components/Toast.vue 承担。
 * confirm()/alert() 返回 Promise，页面可以 await 之后再继续。
 */
const DEFAULT_CONFIG = {
  title: '',
  message: '',
  type: 'info',
  confirmText: '确定',
  cancelText: '取消',
  onConfirm: null,
  showCancel: true,
};

export function useModal() {
  const isOpen = ref(false);
  const modalConfig = ref({ ...DEFAULT_CONFIG });

  function openModal(config) {
    modalConfig.value = { ...modalConfig.value, ...config };
    isOpen.value = true;
  }

  function closeModal() {
    isOpen.value = false;
    setTimeout(() => {
      modalConfig.value = { ...DEFAULT_CONFIG };
    }, 300);
  }

  function confirm(config) {
    return new Promise((resolve) => {
      openModal({
        ...config,
        type: 'confirm',
        onConfirm: () => resolve(true),
      });
    });
  }

  function alert(message, type = 'info', title) {
    return new Promise((resolve) => {
      openModal({
        title,
        message,
        type,
        showCancel: false,
        onConfirm: () => resolve(),
      });
    });
  }

  return { isOpen, modalConfig, openModal, closeModal, confirm, alert };
}

export function useToast() {
  const isOpen = ref(false);
  const toastConfig = ref({ message: '', type: 'success', duration: 3000 });

  function showToast(message, type = 'success', duration = 3000) {
    toastConfig.value = { message, type, duration };
    isOpen.value = true;
  }

  function closeToast() {
    isOpen.value = false;
  }

  return { isOpen, toastConfig, showToast, closeToast };
}
