<script setup>
import {
  FileText, Search, Menu, X, ExternalLink, FolderOpen, Tag,
  Link as LinkIcon, Sun, Moon, LayoutDashboard, LogIn, House,
} from 'lucide-vue-next';
import { useMenus } from '~/composables/useMenus';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useAuth } from '~/composables/useAuth';
import { useTheme } from '~/composables/useTheme';
import AppLink from '~/components/AppLink.vue';
import { sanitizeNavigationUrl } from '~/lib/navigation';

const route = useRoute();
const { headerMenu } = useMenus();
const { settings } = useSiteSettings();
const { isAuthenticated } = useAuth();
const { isDark, toggleTheme } = useTheme();

const mobileMenuOpen = ref(false);
const menuButtonRef = ref(null);
const mobilePanelRef = ref(null);

const siteName = computed(() => settings.value?.siteName || 'HappyHome');

// enabled 缺省视为启用（数据库早期菜单项可能没有显式写 enabled 字段）
const enabledItems = computed(() => {
  const menu = headerMenu.value;
  if (!Array.isArray(menu?.items)) return [];
  return menu.items
    .filter((item) => item.enabled !== false)
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
});

const navItems = [
  { id: 'default-home', path: '/', label: '首页', icon: House },
  { id: 'default-posts', path: '/posts', label: '文章', icon: FileText },
];

const typeIcon = { custom: LinkIcon, post: FileText, page: FileText, category: FolderOpen, tag: Tag };

function isCurrent(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('/')) return false;
  if (url === '/') return route.path === '/';
  const base = url.split('?')[0];
  return route.path === base || (base !== '/' && route.path.startsWith(`${base}/`));
}

function closeMobile(returnFocus = false) {
  mobileMenuOpen.value = false;
  if (returnFocus) nextTick(() => menuButtonRef.value?.focus());
}

function handleKeydown(event) {
  if (event.key === 'Escape' && mobileMenuOpen.value) closeMobile(true);
  // 按 / 快速搜索：输入态不抢占，避免影响评论、搜索框等正常输入
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
  const el = event.target;
  const tag = el?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;
  event.preventDefault();
  if (route.path === '/posts') {
    document.getElementById('posts-search-input')?.focus();
  } else {
    navigateTo({ path: '/posts', query: { focus: 'search' } });
  }
}

function handleResize() {
  if (window.innerWidth >= 768 && mobileMenuOpen.value) closeMobile(false);
}

watch(() => route.fullPath, () => closeMobile(false));

onMounted(() => {
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('resize', handleResize, { passive: true });
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('resize', handleResize);
});
</script>

<template>
  <header class="hh-no-print sticky top-0 z-40 border-b border-line/75 bg-bg/85 backdrop-blur-xl">
    <div class="container-public">
      <div class="flex h-[4.25rem] items-center justify-between gap-4">
        <NuxtLink to="/" class="group flex min-w-0 items-center gap-3 rounded-lg py-1 pr-2">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg shadow-xs transition-transform duration-200 ease-entry group-hover:-rotate-3">
            <House class="h-5 w-5" stroke-width="2.2" aria-hidden="true" />
          </span>
          <span class="truncate text-[17px] font-semibold tracking-tight text-fg">{{ siteName }}</span>
        </NuxtLink>

        <nav aria-label="主导航" class="hidden items-center gap-1 md:flex">
          <template v-if="enabledItems.length">
            <AppLink
              v-for="item in enabledItems"
              :key="item.id"
              :to="sanitizeNavigationUrl(item.url)"
              :target="item.target"
              :aria-current="isCurrent(item.url) ? 'page' : undefined"
              class="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150"
              :class="isCurrent(item.url) ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-surface-2/80 hover:text-fg'"
            >
              <span>{{ item.title }}</span>
              <ExternalLink v-if="item.target === '_blank'" class="h-3 w-3 opacity-70" aria-hidden="true" />
            </AppLink>
          </template>
          <template v-else>
            <NuxtLink
              v-for="item in navItems"
              :key="item.id"
              :to="item.path"
              :aria-current="isCurrent(item.path) ? 'page' : undefined"
              class="rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-150"
              :class="isCurrent(item.path) ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-surface-2/80 hover:text-fg'"
            >
              {{ item.label }}
            </NuxtLink>
          </template>
        </nav>

        <div class="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <NuxtLink
            :to="{ path: '/posts', query: { focus: 'search' } }"
            class="grid h-10 w-10 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            aria-label="搜索文章"
            title="搜索文章（/）"
          >
            <Search class="h-5 w-5 text-muted" aria-hidden="true" />
          </NuxtLink>
          <button
            type="button"
            class="grid h-10 w-10 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            :aria-label="isDark ? '切换到亮色模式' : '切换到暗色模式'"
            :title="isDark ? '切换到亮色模式' : '切换到暗色模式'"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" class="h-5 w-5" />
            <Moon v-else class="h-5 w-5" />
          </button>

          <NuxtLink
            v-if="isAuthenticated"
            to="/admin"
            class="ml-1 hidden h-9 items-center gap-2 rounded-lg bg-accent px-3.5 text-sm font-medium text-accent-fg shadow-xs transition-colors hover:bg-accent-700 sm:inline-flex"
          >
            <LayoutDashboard class="h-4 w-4" aria-hidden="true" />
            <span>控制台</span>
          </NuxtLink>
          <NuxtLink
            v-else
            to="/login"
            class="ml-1 hidden h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-2 sm:inline-flex"
          >
            <LogIn class="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <span>登录</span>
          </NuxtLink>

          <button
            ref="menuButtonRef"
            type="button"
            class="ml-0.5 grid h-10 w-10 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg md:hidden"
            aria-controls="public-mobile-nav"
            :aria-expanded="mobileMenuOpen"
            :aria-label="mobileMenuOpen ? '关闭导航菜单' : '打开导航菜单'"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <X v-if="mobileMenuOpen" class="h-5 w-5" />
            <Menu v-else class="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>

    <Transition name="overlay-fade">
      <div v-if="mobileMenuOpen" id="public-mobile-nav" ref="mobilePanelRef" class="border-t border-line bg-surface shadow-lg md:hidden">
        <nav aria-label="移动端导航" class="container-public space-y-1 py-4">
          <template v-if="enabledItems.length">
            <AppLink
              v-for="item in enabledItems"
              :key="item.id"
              :to="sanitizeNavigationUrl(item.url)"
              :target="item.target"
              class="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium"
              :class="isCurrent(item.url) ? 'bg-accent/10 text-accent' : 'text-fg hover:bg-surface-2'"
            >
              <span class="flex items-center gap-3">
                <component :is="typeIcon[item.type] || LinkIcon" class="h-4 w-4 text-muted" aria-hidden="true" />
                {{ item.title }}
              </span>
              <ExternalLink v-if="item.target === '_blank'" class="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            </AppLink>
          </template>
          <template v-else>
            <NuxtLink
              v-for="item in navItems"
              :key="item.id"
              :to="item.path"
              class="flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium"
              :class="isCurrent(item.path) ? 'bg-accent/10 text-accent' : 'text-fg hover:bg-surface-2'"
            >
              <component :is="item.icon" class="h-4 w-4 text-muted" aria-hidden="true" />
              {{ item.label }}
            </NuxtLink>
          </template>

          <div class="mt-3 border-t border-line pt-3 sm:hidden">
            <NuxtLink
              :to="isAuthenticated ? '/admin' : '/login'"
              class="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg"
            >
              <LayoutDashboard v-if="isAuthenticated" class="h-4 w-4" />
              <LogIn v-else class="h-4 w-4" />
              {{ isAuthenticated ? '进入控制台' : '登录 / 注册' }}
            </NuxtLink>
          </div>
        </nav>
      </div>
    </Transition>
  </header>
</template>
