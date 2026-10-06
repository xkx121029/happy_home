<script setup>
/**
 * 前台页头。
 *
 * 菜单数据从 menus API 取（匿名可读）。旧版读的是 localStorage['happyhome_menus']，
 * 而全仓库没有任何一处写这个键 —— 菜单永远是空的。这是迁移方案里记录的
 * 既有 bug，本组件是它的修复点；修复同时让导航链接进入 SSR 首屏 HTML。
 */
import { Home, FileText, User, Search, Menu, X, LogIn, ChevronDown, ExternalLink, FolderOpen, Tag, Link as LinkIcon } from 'lucide-vue-next';
import { useMenus } from '~/composables/useMenus';

const route = useRoute();
const { headerMenu } = useMenus();

const mobileMenuOpen = ref(false);

// 路由变化时收起移动端菜单，否则跳转后菜单还挂着
watch(() => route.path, () => {
  mobileMenuOpen.value = false;
});

// 从菜单项过滤启用的项目
const enabledItems = computed(() => {
  const menu = headerMenu.value;
  if (!menu || !menu.items) return [];
  return menu.items.filter((item) => item.enabled).sort((a, b) => a.order - b.order);
});

const navItems = [
  { path: '/', label: '首页', icon: Home },
  { path: '/posts', label: '文章', icon: FileText },
];

const typeIcon = { custom: LinkIcon, post: FileText, page: FileText, category: FolderOpen, tag: Tag };
</script>

<template>
  <header class="bg-surface shadow-sm sticky top-0 z-50">
    <div class="max-w-6xl mx-auto px-6">
      <div class="flex items-center justify-between h-16">
        <NuxtLink to="/" class="flex items-center gap-2">
          <div class="w-8 h-8 bg-accent rounded-lg flex items-center justify-center">
            <span class="text-accent-fg font-bold text-sm">H</span>
          </div>
          <span class="text-xl font-bold text-fg">HappyHome</span>
        </NuxtLink>

        <nav class="hidden md:flex items-center gap-6">
          <template v-if="enabledItems.length > 0">
            <NuxtLink
              v-for="item in enabledItems"
              :key="item.id"
              :to="item.url"
              :target="item.target"
              class="flex items-center gap-2 font-medium transition-colors"
              :class="route.path === item.url ? 'text-accent' : 'text-muted hover:text-fg'"
            >
              <component :is="typeIcon[item.type]" class="w-4 h-4" />
              <span>{{ item.title }}</span>
              <ExternalLink v-if="item.target === '_blank'" class="w-3 h-3" />
            </NuxtLink>
          </template>
          <template v-else>
            <NuxtLink
              v-for="item in navItems"
              :key="item.path"
              :to="item.path"
              class="flex items-center gap-2 font-medium transition-colors"
              :class="route.path === item.path ? 'text-accent' : 'text-muted hover:text-fg'"
            >
              <component :is="item.icon" class="w-4 h-4" />
              <span>{{ item.label }}</span>
            </NuxtLink>
          </template>
        </nav>

        <div class="flex items-center gap-4">
          <NuxtLink
            to="/login"
            class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
          >
            <LogIn class="w-4 h-4" />
            <span class="hidden sm:inline">登录/注册</span>
          </NuxtLink>

          <button class="md:hidden p-2 text-muted hover:text-fg" @click="mobileMenuOpen = !mobileMenuOpen">
            <X v-if="mobileMenuOpen" class="w-6 h-6" />
            <Menu v-else class="w-6 h-6" />
          </button>
        </div>
      </div>

      <div v-if="mobileMenuOpen" class="md:hidden bg-surface border-t border-line py-4">
        <nav class="flex flex-col gap-2 px-4">
          <template v-if="enabledItems.length > 0">
            <NuxtLink
              v-for="item in enabledItems"
              :key="item.id"
              :to="item.url"
              :target="item.target"
              class="flex items-center gap-3 px-3 py-2 rounded-lg font-medium transition-colors"
              :class="route.path === item.url ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-surface-2'"
            >
              <component :is="typeIcon[item.type]" class="w-5 h-5" />
              <span>{{ item.title }}</span>
              <ExternalLink v-if="item.target === '_blank'" class="w-4 h-4" />
            </NuxtLink>
          </template>
          <template v-else>
            <NuxtLink
              v-for="item in navItems"
              :key="item.path"
              :to="item.path"
              class="flex items-center gap-3 px-3 py-2 rounded-lg font-medium transition-colors"
              :class="route.path === item.path ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-surface-2'"
            >
              <component :is="item.icon" class="w-5 h-5" />
              <span>{{ item.label }}</span>
            </NuxtLink>
          </template>

          <hr class="my-2 border-line" />
          <NuxtLink
            to="/login"
            class="flex items-center justify-center gap-2 px-3 py-3 bg-accent text-accent-fg rounded-lg font-medium"
          >
            <LogIn class="w-5 h-5" />
            <span>登录/注册</span>
          </NuxtLink>
        </nav>
      </div>
    </div>
  </header>
</template>
