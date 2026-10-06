import { STORAGE_KEYS, readRaw, writeRaw } from '~/lib/storage';

/**
 * 亮暗模式。
 *
 * 主题写在 <html data-theme>，首屏由 nuxt.config 里的内联脚本先行设置
 * （避免白闪），这里只负责切换与持久化。
 *
 * 全局只注册一次系统偏好监听（模块级标记），多个组件调用 useTheme
 * 不会叠加 listener。SSR 期间一律 light —— 服务端不知道访客偏好，
 * 真实值由内联脚本在首帧前写好。
 */
const theme = useState('theme', () => 'light');

if (import.meta.client && !window.__hhThemeBootstrapped) {
  window.__hhThemeBootstrapped = true;

  // 内联脚本已经设好 data-theme，直接沿用
  theme.value = document.documentElement.getAttribute('data-theme') || 'light';

  // 用户没手动选过时跟随系统变化
  if (!readRaw(STORAGE_KEYS.theme, null)) {
    window
      .matchMedia('(prefers-color-scheme: dark)')
      .addEventListener('change', (event) => {
        theme.value = event.matches ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', theme.value);
      });
  }
}

function apply(next) {
  theme.value = next;
  if (import.meta.client) {
    document.documentElement.setAttribute('data-theme', next);
  }
}

export function useTheme() {
  const isDark = computed(() => theme.value === 'dark');

  function toggleTheme() {
    apply(theme.value === 'dark' ? 'light' : 'dark');
    if (import.meta.client) writeRaw(STORAGE_KEYS.theme, theme.value);
  }

  function setTheme(value) {
    apply(value);
    if (import.meta.client) writeRaw(STORAGE_KEYS.theme, value);
  }

  return { theme, isDark, setTheme, toggleTheme };
}
