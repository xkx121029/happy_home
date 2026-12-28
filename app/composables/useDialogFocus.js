import { watch, onBeforeUnmount, nextTick } from 'vue';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const activeStack = [];
let scrollLocks = 0;
let savedOverflow = '';

function lockBodyScroll() {
  if (typeof document === 'undefined') return;
  if (scrollLocks === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLocks += 1;
}

function unlockBodyScroll() {
  if (typeof document === 'undefined' || scrollLocks === 0) return;
  scrollLocks -= 1;
  if (scrollLocks === 0) document.body.style.overflow = savedOverflow;
}

function visibleFocusable(panel) {
  if (!panel) return [];
  return [...panel.querySelectorAll(FOCUSABLE)].filter(
    (el) => el.getClientRects().length > 0 && el.getAttribute('aria-hidden') !== 'true'
  );
}

/**
 * 弹窗 / 抽屉可访问性行为封装：
 * - 打开时聚焦第一个可交互控件或面板本身；
 * - Tab / Shift+Tab 焦点闭环；
 * - Esc 只关闭最上层弹层；
 * - 引用计数式背景滚动锁定；
 * - 关闭后将焦点归还给触发元素。
 */
export function useDialogFocus(isOpen, panelRef, onClose) {
  let triggerElement = null;
  let listening = false;
  let entry = null;

  function handleKeydown(event) {
    if (!entry || activeStack[activeStack.length - 1] !== entry) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose?.();
      return;
    }
    if (event.key !== 'Tab') return;

    const focusables = visibleFocusable(panelRef.value);
    if (!focusables.length) {
      event.preventDefault();
      panelRef.value?.focus?.();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const current = document.activeElement;
    if (event.shiftKey && (current === first || !panelRef.value?.contains(current))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (current === last || !panelRef.value?.contains(current))) {
      event.preventDefault();
      first.focus();
    }
  }

  function cleanup() {
    if (!entry) return;
    const index = activeStack.indexOf(entry);
    if (index >= 0) activeStack.splice(index, 1);
    entry = null;
    if (listening) {
      document.removeEventListener('keydown', handleKeydown, true);
      listening = false;
    }
    unlockBodyScroll();
    const target = triggerElement;
    triggerElement = null;
    if (target && target.isConnected) {
      requestAnimationFrame(() => {
        if (activeStack.length === 0 && target.isConnected) target.focus({ preventScroll: true });
      });
    }
  }

  watch(
    () => Boolean(isOpen?.value ?? isOpen),
    async (open) => {
      if (open) {
        if (entry) return;
        triggerElement = document.activeElement;
        entry = { panelRef };
        activeStack.push(entry);
        lockBodyScroll();
        document.addEventListener('keydown', handleKeydown, true);
        listening = true;
        await nextTick();
        requestAnimationFrame(() => {
          if (!entry) return;
          const panel = panelRef.value;
          const preferred = panel?.querySelector('[data-autofocus], [autofocus]');
          const target = preferred || visibleFocusable(panel)[0] || panel;
          if (target && !panel?.contains(document.activeElement)) target.focus({ preventScroll: true });
          else if (target && document.activeElement === document.body) target.focus({ preventScroll: true });
        });
      } else {
        cleanup();
      }
    },
    { immediate: true }
  );

  onBeforeUnmount(cleanup);
}
