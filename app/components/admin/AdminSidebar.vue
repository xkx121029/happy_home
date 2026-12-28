<script setup>
import {
  PanelLeftClose, PanelLeftOpen, X, House, Bell,
} from 'lucide-vue-next';
import { ADMIN_FOOTER_ITEMS, ADMIN_NAV_GROUPS, isNavItemActive } from '~/routes/paths';
import { ADMIN_ICONS } from '~/lib/adminIcons';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useUiStore } from '~/stores/ui';
import { useNotificationsStore } from '~/stores/notifications';

const props = defineProps({
  mobile: { type: Boolean, default: false },
  collapsed: { type: Boolean, default: false },
});

const emit = defineEmits(['navigate', 'close']);
const route = useRoute();
const ui = useUiStore();
const { settings } = useSiteSettings();
const notificationsStore = useNotificationsStore();

const siteName = computed(() => settings.value?.siteName || 'HappyHome');
const isCompact = computed(() => !props.mobile && props.collapsed);
const isActive = (item) => isNavItemActive(item, route.path);
</script>

<template>
  <aside
    aria-label="后台侧边栏"
    class="flex shrink-0 flex-col border-r border-line bg-surface"
    :class="[
      mobile ? 'h-full w-full' : 'sticky top-0 h-screen',
      !mobile && isCompact ? 'w-[4.75rem]' : !mobile ? 'w-64' : '',
    ]"
  >
    <div class="flex h-16 shrink-0 items-center justify-between border-b border-line px-4" :class="isCompact && 'justify-center px-2'">
      <NuxtLink
        to="/admin"
        class="flex min-w-0 items-center gap-2.5 rounded-lg py-1"
        :title="isCompact ? siteName : undefined"
        @click="emit('navigate')"
      >
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg shadow-xs">
          <House class="h-4 w-4" aria-hidden="true" />
        </span>
        <div v-if="!isCompact" class="min-w-0">
          <p class="truncate text-[15px] font-semibold tracking-tight text-fg">{{ siteName }}</p>
          <p class="text-[11px] text-muted">管理工作台</p>
        </div>
      </NuxtLink>

      <button
        v-if="mobile"
        type="button"
        class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
        aria-label="关闭导航抽屉"
        @click="emit('close')"
      >
        <X class="h-5 w-5" />
      </button>
    </div>

    <nav aria-label="后台主导航" class="scrollbar-thin flex-1 overflow-y-auto px-3 py-4">
      <div v-for="(group, groupIndex) in ADMIN_NAV_GROUPS" :key="group.id" :class="groupIndex > 0 && 'mt-5'">
        <p v-if="!isCompact" class="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-muted/85">{{ group.label }}</p>
        <div v-else-if="groupIndex > 0" class="mx-2 mb-2 border-t border-line/80" aria-hidden="true" />

        <ul class="space-y-0.5">
          <li v-for="item in group.items" :key="item.id">
            <NuxtLink
              :to="item.path"
              :aria-current="isActive(item) ? 'page' : undefined"
              :aria-label="isCompact ? item.label : undefined"
              :title="isCompact ? item.label : undefined"
              class="group relative flex items-center rounded-xl text-sm font-medium transition-colors duration-150"
              :class="[
                isCompact ? 'h-11 justify-center px-0' : 'h-10 gap-2.5 px-3',
                isActive(item)
                  ? 'bg-accent/10 text-accent font-semibold'
                  : 'text-muted hover:bg-surface-2 hover:text-fg',
              ]"
              @click="emit('navigate')"
            >
              <component :is="ADMIN_ICONS[item.icon]" v-if="ADMIN_ICONS[item.icon]" class="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span v-if="!isCompact" class="min-w-0 flex-1 truncate">{{ item.label }}</span>

              <template v-if="item.id === 'notifications' && notificationsStore.unreadCount > 0">
                <span
                  v-if="isCompact"
                  class="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-danger ring-2 ring-surface"
                  :aria-label="`${notificationsStore.unreadCount} 条未读通知`"
                />
                <span
                  v-else
                  class="shrink-0 rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-semibold leading-none text-danger-fg tabular-nums"
                  :aria-label="`${notificationsStore.unreadCount} 条未读通知`"
                >
                  {{ notificationsStore.unreadCount > 99 ? '99+' : notificationsStore.unreadCount }}
                </span>
              </template>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </nav>

    <div class="border-t border-line p-3">
      <ul class="space-y-0.5">
        <li v-for="item in ADMIN_FOOTER_ITEMS" :key="item.id">
          <NuxtLink
            :to="item.path"
            :target="item.external ? '_blank' : undefined"
            :rel="item.external ? 'noopener noreferrer' : undefined"
            :title="isCompact ? item.label : undefined"
            class="flex items-center rounded-xl text-sm font-medium transition-colors duration-150"
            :class="[
              isCompact ? 'h-10 justify-center px-0' : 'h-10 gap-2.5 px-3',
              isActive(item) ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg',
            ]"
            @click="emit('navigate')"
          >
            <component :is="ADMIN_ICONS[item.icon]" v-if="ADMIN_ICONS[item.icon]" class="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span v-if="!isCompact" class="truncate">{{ item.label }}</span>
          </NuxtLink>
        </li>
      </ul>

      <button
        v-if="!mobile"
        type="button"
        class="mt-2 hidden h-9 w-full items-center justify-center gap-2 rounded-lg text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg lg:flex"
        :title="isCompact ? '展开侧边栏' : '收起侧边栏'"
        :aria-label="isCompact ? '展开侧边栏' : '收起侧边栏'"
        :aria-expanded="!isCompact"
        @click="ui.toggleSidebarCollapsed()"
      >
        <PanelLeftClose v-if="!isCompact" class="h-4 w-4" />
        <PanelLeftOpen v-else class="h-4 w-4" />
        <span v-if="!isCompact">收起导航</span>
      </button>
    </div>
  </aside>
</template>
