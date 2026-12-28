import { ref, toValue, onMounted, onBeforeUnmount } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useUiStore } from '~/stores/ui';

/** 编辑器未保存更改保护：SPA 路由离开走全局确认框，刷新/关闭标签页走原生提示。 */
export function useUnsavedChanges(isDirty) {
  const ui = useUiStore();
  const bypass = ref(false);

  onBeforeRouteLeave(async () => {
    if (bypass.value || !toValue(isDirty)) return true;
    return ui.confirm({
      title: '放弃未保存的更改？',
      message: '当前页面有尚未保存的内容，离开后将丢失这些修改。',
      confirmText: '放弃更改',
      cancelText: '继续编辑',
      type: 'warning',
    });
  });

  const handleBeforeUnload = (event) => {
    if (bypass.value || !toValue(isDirty)) return;
    event.preventDefault();
    event.returnValue = '';
  };

  onMounted(() => window.addEventListener('beforeunload', handleBeforeUnload));
  onBeforeUnmount(() => window.removeEventListener('beforeunload', handleBeforeUnload));

  return {
    allowLeave: () => { bypass.value = true; },
  };
}
