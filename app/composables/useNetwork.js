/**
 * 全局网络状态：把浏览器的 online/offline 事件收敛成一处状态。
 */
export function useNetwork() {
  const isOnline = useState('network-online', () => true);

  onMounted(() => {
    isOnline.value = navigator.onLine;
    const on = () => {
      isOnline.value = true;
    };
    const off = () => {
      isOnline.value = false;
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    onBeforeUnmount(() => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    });
  });

  return { isOnline };
}
