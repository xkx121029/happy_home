import { storeToRefs } from 'pinia';
import { useUiStore } from '~/stores/ui';

/**
 * 全局确认弹窗与轻提示。
 *
 * 与旧版差异：状态不再按组件各建一份，而是统一进入 Pinia ui store，
 * 由 app.vue 中的 AppFeedback 单实例渲染。confirm 在取消 / Esc / 遮罩关闭时
 * 也会正常 resolve(false)，不再永久挂起。
 */
export function useModal() {
  const store = useUiStore();
  const { isModalOpen, modalConfig } = storeToRefs(store);

  return {
    isOpen: isModalOpen,
    modalConfig,
    openModal: (config) => store.openModal(config),
    closeModal: () => store.closeModal(),
    confirm: (config) => store.confirm(config),
    alert: (message, type, title) => store.alert(message, type, title),
  };
}

export function useToast() {
  const store = useUiStore();
  const { isToastOpen, toastConfig } = storeToRefs(store);

  return {
    isOpen: isToastOpen,
    toastConfig,
    showToast: (message, type = 'success', duration = 3500) => store.toast(message, type, duration),
    closeToast: (id) => store.closeToast(id),
  };
}
