<script setup>
import {
  Search, Bell, Sun, Moon, LogOut, Check, Trash2, Menu,
  Info, AlertCircle, CheckCircle, MessageSquare, FileText, Plus,
  ChevronDown, ChevronRight, Settings, Globe, Command,
} from 'lucide-vue-next';
import { notificationsAPI } from '~/services/api';
import { useNotifications } from '~/composables/useNotifications';
import { useAuth } from '~/composables/useAuth';
import { useTheme } from '~/composables/useTheme';
import { useUiStore } from '~/stores/ui';
import { formatRelativeTime } from '~/lib/format';
import { ADMIN_PATHS, ADMIN_NAV_GROUPS, isNavItemActive } from '~/routes/paths';
import { isSafeInternalPath } from '~/lib/navigation';

const route = useRoute();
const router = useRouter();
const ui = useUiStore();
const isDev = import.meta.dev;

const openMenu = ref(null); // 'notifications' | 'user' | null
const creatingDemo = ref(false);
const popoversRef = ref(null);
const bellButtonRef = ref(null);
const userButtonRef = ref(null);

const { isDark, toggleTheme } = useTheme();
const { user: currentUser, roleLabel, logout } = useAuth();

const {
  notifications, unreadCount, loading,
  markAsRead, markAllAsRead, deleteNotification, fetchNotifications,
} = useNotifications();

const breadcrumb = computed(() => {
  for (const group of ADMIN_NAV_GROUPS) {
    const item = group.items.find((entry) => isNavItemActive(entry, route.path));
    if (item) return { group: group.label, current: item.label };
  }
  return { group: '管理', current: '概览' };
});

function toggleMenu(menu) {
  openMenu.value = openMenu.value === menu ? null : menu;
  if (openMenu.value === 'notifications') fetchNotifications({ force: true });
}

function closeMenus(restoreFocus = false) {
  const previous = openMenu.value;
  openMenu.value = null;
  if (restoreFocus && previous) {
    nextTick(() => (previous === 'notifications' ? bellButtonRef.value : userButtonRef.value)?.focus());
  }
}

function handleClickOutside(event) {
  if (openMenu.value && popoversRef.value && !popoversRef.value.contains(event.target)) closeMenus(false);
}

function handleKeydown(event) {
  if (event.key === 'Escape' && openMenu.value) closeMenus(true);
}

watch(() => route.fullPath, () => closeMenus(false));
onMounted(() => {
  document.addEventListener('pointerdown', handleClickOutside);
  document.addEventListener('keydown', handleKeydown);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleClickOutside);
  document.removeEventListener('keydown', handleKeydown);
});

const requestLogout = async () => {
  closeMenus(false);
  const confirmed = await ui.confirm({
    title: '退出登录',
    message: '确定要退出当前账号吗？未保存的本地草稿更改可能会丢失。',
    confirmText: '退出登录',
  });
  if (!confirmed) return;
  logout();
  router.push('/login');
};

const createDemoNotifications = async () => {
  creatingDemo.value = true;
  try {
    await notificationsAPI.createDemo();
    await fetchNotifications({ force: true });
  } catch {
    ui.toast('生成示例通知失败', 'error');
  } finally {
    creatingDemo.value = false;
  }
};

const NOTIFICATION_ICONS = {
  success: { icon: CheckCircle, class: 'text-success' },
  error: { icon: AlertCircle, class: 'text-danger' },
  comment: { icon: MessageSquare, class: 'text-info' },
  post: { icon: FileText, class: 'text-accent' },
  post_created: { icon: FileText, class: 'text-accent' },
  info: { icon: Info, class: 'text-muted' },
};

const handleNotificationClick = async (notification) => {
  if (!notification.isRead) {
    try { await markAsRead(notification.id); } catch { /* 网络异常不阻塞跳转 */ }
  }
  if (notification.link && isSafeInternalPath(notification.link)) {
    closeMenus(false);
    router.push(notification.link);
  }
};

const markAllRead = async () => {
  try {
    await markAllAsRead();
    ui.toast('全部通知已标记为已读', 'success');
  } catch (error) {
    ui.toast(error.message || '操作失败', 'error');
  }
};

const removeNotification = async (id) => {
  try { await deleteNotification(id); } catch (error) { ui.toast(error.message || '删除失败', 'error'); }
};

const initials = computed(() => (currentUser.value?.username || 'U').slice(0, 2).toUpperCase());
</script>

<template>
  <header class="sticky top-0 z-30 h-16 border-b border-line/80 bg-bg/85 backdrop-blur-xl">
    <div class="flex h-full items-center justify-between gap-3 px-3 sm:px-5 lg:px-7">
      <div class="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          class="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg lg:hidden"
          aria-label="打开导航菜单"
          @click="ui.openMobileNav()"
        >
          <Menu class="h-5 w-5" />
        </button>

        <nav aria-label="面包屑" class="min-w-0">
          <ol class="flex items-center gap-1.5 text-xs sm:text-sm">
            <li class="hidden text-muted sm:block">{{ breadcrumb.group }}</li>
            <li class="hidden text-muted/60 sm:block" aria-hidden="true">
              <ChevronRight class="h-3.5 w-3.5" />
            </li>
            <li class="truncate font-medium text-fg">{{ breadcrumb.current }}</li>
          </ol>
        </nav>
      </div>

      <div ref="popoversRef" class="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          class="mr-1 hidden h-9 w-48 items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 text-xs text-muted transition-colors hover:border-line-strong hover:text-fg md:flex lg:w-60"
          aria-label="打开全局搜索与命令面板"
          @click="ui.openCommandPalette()"
        >
          <span class="flex min-w-0 items-center gap-2">
            <Search class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">搜索或快速跳转…</span>
          </span>
          <kbd class="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">⌘K</kbd>
        </button>

        <button
          type="button"
          class="grid h-10 w-10 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg md:hidden"
          aria-label="全局搜索"
          @click="ui.openCommandPalette()"
        >
          <Search class="h-5 w-5" />
        </button>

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

        <div class="relative">
          <button
            ref="bellButtonRef"
            type="button"
            class="relative grid h-10 w-10 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            :aria-label="unreadCount > 0 ? `通知，${unreadCount} 条未读` : '通知'"
            aria-haspopup="dialog"
            :aria-expanded="openMenu === 'notifications'"
            @click="toggleMenu('notifications')"
          >
            <Bell class="h-5 w-5" />
            <span
              v-if="unreadCount > 0"
              class="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-danger-fg"
            >
              {{ unreadCount > 99 ? '99' : unreadCount }}
            </span>
          </button>

          <Transition name="dialog-pop">
            <div
              v-if="openMenu === 'notifications'"
              role="dialog"
              aria-label="通知面板"
              class="absolute right-0 top-12 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-line bg-surface shadow-xl"
            >
              <div class="flex items-center justify-between border-b border-line px-4 py-3.5">
                <div class="flex items-center gap-2">
                  <h2 class="text-sm font-semibold text-fg">通知</h2>
                  <span v-if="unreadCount" class="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">{{ unreadCount }} 未读</span>
                </div>
                <button
                  v-if="unreadCount > 0"
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-accent hover:bg-accent/10"
                  @click="markAllRead"
                >
                  <Check class="h-3.5 w-3.5" aria-hidden="true" />全部已读
                </button>
              </div>

              <div class="max-h-[24rem] overflow-y-auto scrollbar-thin">
                <div v-if="loading && !notifications.length" class="space-y-3 p-4" aria-label="加载通知中">
                  <div v-for="i in 3" :key="i" class="skeleton h-14 w-full" />
                </div>

                <div v-else-if="!notifications.length" class="px-4 py-10 text-center">
                  <Bell class="mx-auto mb-2 h-6 w-6 text-muted/50" />
                  <p class="text-sm text-muted">暂无新通知</p>
                  <button
                    v-if="isDev"
                    type="button"
                    class="mt-3 rounded-md border border-dashed border-line px-3 py-1.5 text-xs text-muted hover:border-accent hover:text-accent disabled:opacity-50"
                    :disabled="creatingDemo"
                    @click="createDemoNotifications"
                  >
                    {{ creatingDemo ? '生成中…' : '生成示例通知（开发模式）' }}
                  </button>
                </div>

                <ul v-else class="divide-y divide-line/60">
                  <li
                    v-for="notification in notifications.slice(0, 8)"
                    :key="notification.id"
                    class="group relative px-4 py-3 transition-colors hover:bg-surface-2/60"
                    :class="!notification.isRead && 'bg-accent/[0.045]'"
                  >
                    <div class="flex items-start gap-3">
                      <component
                        :is="NOTIFICATION_ICONS[notification.type]?.icon || NOTIFICATION_ICONS.info.icon"
                        class="mt-0.5 h-4 w-4 shrink-0"
                        :class="NOTIFICATION_ICONS[notification.type]?.class || NOTIFICATION_ICONS.info.class"
                        aria-hidden="true"
                      />
                      <button type="button" class="min-w-0 flex-1 text-left" @click="handleNotificationClick(notification)">
                        <p class="line-clamp-1 text-xs font-medium" :class="!notification.isRead ? 'text-fg' : 'text-fg/85'">
                          {{ notification.title }}
                        </p>
                        <p v-if="notification.message" class="mt-0.5 line-clamp-2 text-xs text-muted">{{ notification.message }}</p>
                        <p class="mt-1 text-[11px] text-muted/85">{{ formatRelativeTime(notification.createdAt) }}</p>
                      </button>
                      <button
                        type="button"
                        class="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted opacity-80 transition-colors hover:bg-danger/10 hover:text-danger sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                        :aria-label="`删除通知：${notification.title}`"
                        @click="removeNotification(notification.id)"
                      >
                        <Trash2 class="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                </ul>
              </div>

              <div class="flex items-center justify-between border-t border-line bg-surface px-4 py-2.5">
                <NuxtLink to="/admin/notifications" class="text-xs font-medium text-accent hover:underline" @click="closeMenus(false)">查看全部通知</NuxtLink>
                <span class="text-[11px] text-muted/75">45 秒自动同步</span>
              </div>
            </div>
          </Transition>
        </div>

        <div class="relative ml-1 border-l border-line pl-2 sm:pl-3">
          <button
            ref="userButtonRef"
            type="button"
            class="flex h-10 items-center gap-2 rounded-xl px-1.5 pr-2 text-left transition-colors hover:bg-surface-2"
            :aria-label="`账户菜单：${currentUser?.username || ''}`"
            aria-haspopup="menu"
            :aria-expanded="openMenu === 'user'"
            @click="toggleMenu('user')"
          >
            <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-100 text-xs font-semibold text-accent">{{ initials }}</span>
            <span class="hidden min-w-0 lg:block">
              <span class="block max-w-24 truncate text-xs font-medium leading-tight text-fg">{{ currentUser?.username || '—' }}</span>
              <span class="block text-[11px] leading-tight text-muted">{{ roleLabel }}</span>
            </span>
            <ChevronDown class="hidden h-3.5 w-3.5 text-muted sm:block" aria-hidden="true" />
          </button>

          <Transition name="dialog-pop">
            <div
              v-if="openMenu === 'user'"
              role="menu"
              aria-label="账户操作"
              class="absolute right-0 top-12 w-52 rounded-xl border border-line bg-surface p-1.5 shadow-xl"
            >
              <div class="border-b border-line px-3 py-2.5 sm:hidden">
                <p class="text-xs font-semibold text-fg">{{ currentUser?.username }}</p>
                <p class="text-[11px] text-muted">{{ roleLabel }}</p>
              </div>
              <NuxtLink :to="ADMIN_PATHS.settings" role="menuitem" class="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium text-fg hover:bg-surface-2" @click="closeMenus(false)">
                <Settings class="h-4 w-4 text-muted" />站点设置
              </NuxtLink>
              <NuxtLink to="/" target="_blank" rel="noopener noreferrer" role="menuitem" class="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium text-fg hover:bg-surface-2" @click="closeMenus(false)">
                <Globe class="h-4 w-4 text-muted" />访问前台
              </NuxtLink>
              <button type="button" role="menuitem" class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium text-danger hover:bg-danger/10" @click="requestLogout">
                <LogOut class="h-4 w-4" />退出登录
              </button>
            </div>
          </Transition>
        </div>
      </div>
    </div>
  </header>
</template>
