/**
 * 富文本 DOM 副作用插件的公共宿主。
 *
 * 一半以上的内置插件是「无界面」的：挂在页面上只是为了让副作用有宿主
 * （querySelector('.rich-text')、直接改 style、插旁栏元素）。React 版用
 * useEffect + 依赖数组表达「正文变了就重跑、卸载时还原」；Vue 版这里统一为
 *   挂载后跑一次 + 数据源变化时（DOM 更新后）重跑 + 卸载时清理。
 *
 * run(root) 返回清理函数（或什么都不返回）；root 不存在时静默跳过 ——
 * 公开页之外（登录页等）没有正文。
 */
export function useRichTextEffect(run, sources) {
  let cleanup = null;

  const apply = () => {
    if (import.meta.server) return;
    if (cleanup) {
      cleanup();
      cleanup = null;
    }
    const root = document.querySelector('.rich-text');
    if (!root) return;
    cleanup = run(root) || null;
  };

  onMounted(apply);
  watch(sources, apply, { flush: 'post' });
  onBeforeUnmount(() => {
    if (cleanup) {
      cleanup();
      cleanup = null;
    }
  });
}
