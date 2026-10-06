<script setup>
/**
 * 用户编辑器（新建 / 编辑）。管理员与开放注册改密码都会过
 * user.beforeSave 钩子（密码强度要求插件在此拦截弱密码）。
 */
import { ArrowLeft, Save, User, Mail, Shield } from 'lucide-vue-next';
import { usersAPI } from '~/services/api';
import { toneChip } from '~/lib/tones';
import { useAdminData } from '~/composables/useAdminData';

const route = useRoute();
const router = useRouter();
const { users, loadAllData, ensureLoaded } = useAdminData();

const roleOptions = [
  { id: 'administrator', label: '管理员', tone: 'danger' },
  { id: 'editor', label: '编辑', tone: 'accent' },
  { id: 'author', label: '作者', tone: 'success' },
  { id: 'contributor', label: '贡献者', tone: 'warning' },
  { id: 'subscriber', label: '订阅者', tone: 'info' },
];

const statusOptions = [
  { id: 'active', label: '活跃', tone: 'success' },
  { id: 'pending', label: '待审核', tone: 'warning' },
  { id: 'inactive', label: '已禁用', tone: 'neutral' },
];

const id = computed(() => (route.params.id ? String(route.params.id) : null));
const user = computed(() => (id.value ? users.value.find((u) => u.id === id.value) : null));

const username = ref('');
const email = ref('');
const password = ref('');
const role = ref('author');
const status = ref('active');

onMounted(() => ensureLoaded());

watch(
  [user, users],
  () => {
    if (user.value) {
      username.value = user.value.username || '';
      email.value = user.value.email || '';
      role.value = user.value.role || 'author';
      status.value = user.value.status || 'active';
    }
  },
  { immediate: true }
);

const handleSave = async () => {
  const userData = {
    username: username.value,
    email: email.value,
    role: role.value,
    status: status.value,
  };
  // 只有输入了新密码时才添加密码字段
  if (password.value) userData.password = password.value;

  try {
    if (user.value) {
      await usersAPI.update(user.value.id, userData);
    } else {
      await usersAPI.create(userData);
    }
    await loadAllData();
    router.push('/admin/users');
  } catch (err) {
    console.error('保存用户失败:', err);
    window.alert(err.message || '保存用户失败');
  }
};
</script>

<template>
  <div class="p-6">
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-4">
        <button
          type="button"
          class="p-2 text-muted hover:text-fg hover:bg-surface-2 rounded-lg transition-colors"
          @click="router.push('/admin/users')"
        >
          <ArrowLeft class="w-5 h-5" />
        </button>
        <div>
          <h1 class="text-2xl font-bold text-fg">{{ user ? '编辑用户' : '新建用户' }}</h1>
          <p class="text-muted mt-1">管理网站用户账户</p>
        </div>
      </div>
      <button
        type="button"
        class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
        @click="handleSave"
      >
        <Save class="w-4 h-4" />
        保存
      </button>
    </div>

    <div class="max-w-3xl mx-auto">
      <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div class="md:col-span-2">
            <div class="flex items-center gap-6 mb-6">
              <div class="w-24 h-24 bg-accent rounded-full flex items-center justify-center">
                <User class="w-12 h-12 text-accent-fg" />
              </div>
              <div>
                <h3 class="text-xl font-semibold text-fg">{{ username || '新用户' }}</h3>
                <p class="text-muted">{{ email || '请输入邮箱' }}</p>
              </div>
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-fg mb-2">用户名</label>
            <div class="relative">
              <User class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                v-model="username"
                type="text"
                placeholder="输入用户名"
                class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-fg mb-2">邮箱</label>
            <div class="relative">
              <Mail class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                v-model="email"
                type="email"
                placeholder="输入邮箱"
                class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-fg mb-2">密码</label>
            <input
              v-model="password"
              type="password"
              placeholder="留空则不修改密码"
              class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-fg mb-2">角色</label>
            <div class="relative">
              <Shield class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <select
                v-model="role"
                class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option v-for="option in roleOptions" :key="option.id" :value="option.id">{{ option.label }}</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-fg mb-2">状态</label>
            <span
              v-for="option in statusOptions"
              :key="option.id"
              class="cursor-pointer mr-2"
              @click="status = option.id"
            >
              <span
                class="inline-block px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
                :class="status === option.id ? toneChip(option.tone) : 'bg-surface-2 text-muted'"
              >
                {{ option.label }}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
