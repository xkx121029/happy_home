<script setup>
/**
 * 后台侧边栏。
 *
 * 导航结构是纯数据（routes/paths.js 的 ADMIN_NAV_GROUPS），图标按名字查表；
 * 激活态从 location.pathname 派生 —— 旧版曾靠一个只在点击时更新的
 * activeMenu state 镜像路由，直接输 URL / 前进后退都会让高亮错位。
 */
import {
  LayoutDashboard, FileText, FolderOpen, Image, Palette, Users, BarChart3,
  Settings, HelpCircle, Globe, Tag, FolderTree, Menu as MenuIcon, Search,
  MessageSquare, Layout, Database, Share2, Code, History, Shield, Bell, KeyRound,
  Puzzle, Store,
} from 'lucide-vue-next';
import { ADMIN_FOOTER_ITEMS, ADMIN_NAV_GROUPS, isNavItemActive } from '~/routes/paths';

// 图标按名字查表，让路由配置保持纯数据、不引入组件
const ICONS = {
  LayoutDashboard, FileText, FolderOpen, Image, Palette, Users, BarChart3,
  Settings, HelpCircle, Globe, Tag, FolderTree, Menu: MenuIcon, Search,
  MessageSquare, Layout, Database, Share2, Code, History, Shield, Bell, KeyRound,
  Puzzle, Store,
};

const route = useRoute();

const isActive = (item) => isNavItemActive(item, route.path);
</script>

<template>
  <aside class="w-60 shrink-0 border-r border-line bg-surface flex flex-col h-[calc(100vh-4rem)] sticky top-16">
    <nav class="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-5">
      <div v-for="group in ADMIN_NAV_GROUPS" :key="group.id">
        <p class="px-3 mb-1.5 text-xs font-medium text-muted tracking-wide">{{ group.label }}</p>
        <ul class="space-y-0.5">
          <li v-for="item in group.items" :key="item.id">
            <NuxtLink
              :to="item.path"
              :aria-current="isActive(item) ? 'page' : undefined"
              class="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-100"
              :class="isActive(item) ? 'bg-accent-50 text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg'"
            >
              <component :is="ICONS[item.icon]" v-if="ICONS[item.icon]" class="w-[18px] h-[18px] shrink-0" />
              <span class="truncate">{{ item.label }}</span>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </nav>

    <div class="p-3 border-t border-line space-y-0.5">
      <ul class="space-y-0.5">
        <li v-for="item in ADMIN_FOOTER_ITEMS" :key="item.id">
          <NuxtLink
            :to="item.path"
            :target="item.external ? '_blank' : undefined"
            class="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-100"
            :class="isActive(item) ? 'bg-accent-50 text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg'"
          >
            <component :is="ICONS[item.icon]" v-if="ICONS[item.icon]" class="w-[18px] h-[18px] shrink-0" />
            <span class="truncate">{{ item.label }}</span>
          </NuxtLink>
        </li>
      </ul>
    </div>
  </aside>
</template>
