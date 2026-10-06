<script setup>
/**
 * 后台顶栏。
 *
 * 相比旧 React 版的三处修正保持不变：亮暗从 useTheme 取、当前用户从
 * useAuth 取（不再读无人写入的 localStorage currentUser 键）、退出走
 * useAuth().logout（清 token 并同步状态）。
 */
import {
  Search, Bell, User, Sun, Moon, LogOut, Check, Trash2,
  Info, AlertCircle, CheckCircle, MessageSquare, FileText, Plus,
} from 'lucide-vue-next';
import { notificationsAPI } from '~/services/api';
import { useNotifications } from '~/composables/useNotifications';
import { useAuth } from '~/composables/useAuth';
import { useTheme } from '~/composables/useTheme';
import { formatDate } from '~/lib/format';
import { ADMIN_PATHS } from '~/routes/paths';

const router = useRouter();

const searchQuery = ref('');
const showNotifications = ref(false);
const logoutConfirm = ref(false);
const creatingDemo = ref(false);
const notificationRef = ref(null);

const { isDark, toggleTheme } = useTheme();
const { user: currentUser, logout } = useAuth();

const {
  notifications,
  unreadCount,
  loading,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  fetchNotifications,
} = useNotifications();

// 点击面板外部关闭
function handleClickOutside(event) {
  if (notificationRef.value && !notificationRef.value.contains(event.target)) {
    showNotifications.value = false;
  }
}

onMounted(() => document.addEventListener('mousedown', handleClickOutside));
onBeforeUnmount(() => document.removeEventListener('mousedown', handleClickOutside));

const handleSearch = () => {
  const keyword = searchQuery.value.trim();
  if (!keyword) return;
  // 带上关键词，搜索框不是只跳列表页 —— 输入的内容要进文章列表的过滤
  router.push(`${ADMIN_PATHS.posts}?q=${encodeURIComponent(keyword)}`);
};

const toggleNotifications = () => {
  showNotifications.value = !showNotifications.value;
  if (showNotifications.value) fetchNotifications();
};

const confirmLogout = async () => {
  logoutConfirm.value = false;
  logout();
  router.push('/login');
};

const createDemoNotifications = async () => {
  creatingDemo.value = true;
  try {
    await notificationsAPI.createDemo();
    fetchNotifications();
  } catch (error) {
    console.error('创建示例通知失败:', error);
  } finally {
    creatingDemo.value = false;
  }
};

const NOTIFICATION_ICONS = {
  success: { icon: CheckCircle, class: 'text-success' },
  error: { icon: AlertCircle, class: 'text-danger' },
  comment: { icon: MessageSquare, class: 'text-info' },
  post: { icon: FileText, class: 'text-accent' },
  info: { icon: Info, class: 'text-muted' },
};

const handleNotificationClick = (notification) => {
  if (!notification.isRead) markAsRead(notification.id);
  if (notification.link) {
    router.push(notification.link);
    showNotifications.value = false;
  }
};

const roleLabel = computed(
  () => ({ administrator: '管理员', editor: '编辑', author: '作者' })[currentUser.value?.role] || '未登录'
);
</script>

<template>
  <header class="bg-surface border-b border-line sticky top-0 z-50">
    <div class="flex items-center justify-between h-16 px-6">
      <div class="flex items-center gap-8">
        <NuxtLink :to="ADMIN_PATHS.root" class="flex items-center gap-2">
          <span class="w-8 h-8 rounded-lg bg-accent text-accent-fg grid place-items-center font-semibold text-sm">
            H
          </span>
          <span class="text-lg font-semibold text-fg">HappyHome</span>
        </NuxtLink>

        <form class="hidden md:flex items-center" @submit.prevent="handleSearch">
          <div class="relative">
            <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="搜索文章、页面..."
              class="w-64 pl-10 pr-4 py-2 bg-surface-2 border border-line rounded-lg text-sm text-fg placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </form>
      </div>

      <div class="flex items-center gap-1">
        <button
          type="button"
          class="p-2 text-muted hover:text-fg hover:bg-surface-2 rounded-lg transition-colors duration-100 active:scale-[0.97]"
          :title="isDark ? '切换到亮色模式' : '切换到暗色模式'"
          @click="toggleTheme"
        >
          <Sun v-if="isDark" class="w-5 h-5" />
          <Moon v-else class="w-5 h-5" />
        </button>

        <div ref="notificationRef" class="relative">
          <button
            type="button"
            class="relative p-2 text-muted hover:text-fg hover:bg-surface-2 rounded-lg transition-colors duration-100 active:scale-[0.97]"
            title="通知"
            @click="toggleNotifications"
          >
            <Bell class="w-5 h-5" />
            <span
              v-if="unreadCount > 0"
              class="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 bg-danger text-danger-fg text-[11px] font-semibold rounded-full grid place-items-center"
            >
              {{ unreadCount > 99 ? '99+' : unreadCount }}
            </span>
          </button>

          <div v-if="showNotifications" class="absolute right-0 top-12 w-80 bg-surface rounded-xl shadow-lg border border-line overflow-hidden z-50">
            <div class="flex items-center justify-between p-4 border-b border-line">
              <h3 class="font-semibold text-fg">通知</h3>
              <button
                v-if="unreadCount > 0"
                type="button"
                class="text-xs text-accent hover:opacity-80 flex items-center gap-1"
                @click="markAllAsRead"
              >
                <Check class="w-3 h-3" />
                全部已读
              </button>
            </div>

            <div class="max-h-96 overflow-y-auto scrollbar-thin">
              <div v-if="loading" class="p-8 text-center text-sm text-muted">加载中...</div>

              <div v-else-if="notifications.length === 0" class="p-8 text-center">
                <p class="text-sm text-muted mb-4">暂无通知</p>
                <button
                  type="button"
                  class="px-4 py-2 bg-accent text-accent-fg rounded-lg text-sm font-medium disabled:opacity-50 inline-flex items-center gap-2 active:scale-[0.97]"
                  :disabled="creatingDemo"
                  @click="createDemoNotifications"
                >
                  <Plus class="w-4 h-4" />
                  {{ creatingDemo ? '生成中...' : '生成示例通知' }}
                </button>
              </div>

              <template v-else>
                <div
                  v-for="notification in notifications"
                  :key="notification.id"
                  class="p-4 border-b border-line last:border-0 hover:bg-surface-2 cursor-pointer transition-colors duration-100"
                  :class="!notification.isRead ? 'bg-accent-50/60' : ''"
                  @click="handleNotificationClick(notification)"
                >
                  <div class="flex items-start gap-3">
                    <div class="shrink-0 mt-0.5">
                      <component
                        :is="NOTIFICATION_ICONS[notification.type]?.icon || NOTIFICATION_ICONS.info.icon"
                        class="w-5 h-5"
                        :class="NOTIFICATION_ICONS[notification.type]?.class || NOTIFICATION_ICONS.info.class"
                      />
                    </div>
                    <div class="flex-1 min-w-0">
                      <p class="text-sm" :class="!notification.isRead ? 'font-semibold text-fg' : 'text-fg/80'">
                        {{ notification.title }}
                      </p>
                      <p v-if="notification.message" class="text-xs text-muted mt-1 truncate">
                        {{ notification.message }}
                      </p>
                      <!-- 字段名是 createdAt（后端 created_at 已由 api 层规整），
                           原来读的 created_at 取不到值，时间永远显示 Invalid Date -->
                      <p class="text-xs text-muted mt-1">
                        {{ formatDate(notification.createdAt, { style: 'datetime' }) }}
                      </p>
                    </div>
                    <button
                      type="button"
                      class="p-1 text-muted hover:text-danger rounded transition-colors duration-100"
                      title="删除通知"
                      @click.stop="deleteNotification(notification.id)"
                    >
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-3 pl-4 ml-2 border-l border-line">
          <div class="w-8 h-8 bg-accent-100 rounded-full grid place-items-center">
            <User class="w-4 h-4 text-accent" />
          </div>
          <div class="hidden sm:block">
            <p class="text-sm font-medium text-fg leading-tight">{{ currentUser?.username || '—' }}</p>
            <p class="text-xs text-muted leading-tight">{{ roleLabel }}</p>
          </div>
          <button
            type="button"
            class="ml-1 p-2 text-muted hover:text-danger hover:bg-danger/10 rounded-lg transition-colors duration-100 active:scale-[0.97]"
            title="退出登录"
            @click="logoutConfirm = true"
          >
            <LogOut class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    <Modal
      :is-open="logoutConfirm"
      title="确认退出"
      message="确定要退出登录吗？"
      type="confirm"
      :on-confirm="confirmLogout"
      @close="logoutConfirm = false"
    />
  </header>
</template>
