import { ref, computed } from 'vue';
import { STORAGE_KEYS, readRaw, writeRaw } from '~/lib/storage';

const theme = ref('light');
let initialized = false;
let transitionTimer = null;

function applyAttribute(next) {
  theme.value = next === 'dark' ? 'dark' : 'light';
  if (!import.meta.client) return;
  const root = document.documentElement;
  root.classList.add('theme-changing');
  root.setAttribute('data-theme', theme.value);
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute('content', theme.value === 'dark' ? '#16130F' : '#FAF7F2');
  clearTimeout(transitionTimer);
  transitionTimer = setTimeout(() => root.classList.remove('theme-changing'), 200);
}

export function initTheme() {
  if (!import.meta.client || initialized) return;
  initialized = true;
  applyAttribute(document.documentElement.getAttribute('data-theme') || 'light');
  // 首次初始化不播放过渡
  document.documentElement.classList.remove('theme-changing');

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', (event) => {
    if (!readRaw(STORAGE_KEYS.theme, null)) {
      applyAttribute(event.matches ? 'dark' : 'light');
      document.documentElement.classList.remove('theme-changing');
    }
  });
}

export function useTheme() {
  const isDark = computed(() => theme.value === 'dark');

  function toggleTheme() {
    const next = theme.value === 'dark' ? 'light' : 'dark';
    applyAttribute(next);
    writeRaw(STORAGE_KEYS.theme, next);
  }

  function setTheme(value) {
    const next = value === 'dark' ? 'dark' : 'light';
    applyAttribute(next);
    writeRaw(STORAGE_KEYS.theme, next);
  }

  return { theme, isDark, setTheme, toggleTheme };
}
