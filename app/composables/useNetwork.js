/** 全局网络在线状态（事件监听在 setup 同步作用域注册与销毁）。 */
export function useNetwork() {
  const isOnline = useState('network-online', () => true);
  const on = () => { isOnline.value = true; };
  const off = () => { isOnline.value = false; };

  onMounted(() => {
    isOnline.value = navigator.onLine;
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('online', on);
    window.removeEventListener('offline', off);
  });

  return { isOnline };
}
