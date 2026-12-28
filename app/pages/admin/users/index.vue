<script setup>
import { storeToRefs } from 'pinia';
import { useUsersStore } from '~/stores/users';
const usersStore = useUsersStore();
const { users } = storeToRefs(usersStore);
const ensureLoaded = (options = {}) => Promise.all([usersStore.ensureLoaded(options)]);
const loadAllData = () => Promise.all([usersStore.ensureLoaded({ force: true })]);
/**
 * 用户管理列表。
 */
import { Plus, Search, Edit, Trash2, User, Mail, Shield, Calendar } from 'lucide-vue-next';
import { useModal } from '~/composables/useModal';
import { usersAPI } from '~/services/api';
import { toneChip } from '~/lib/tones';

definePageMeta({ layout: 'admin' });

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

const { confirm } = useModal();


const searchQuery = ref('');
const filterRole = ref('');

onMounted(() => ensureLoaded());

const filteredUsers = computed(() =>
  users.value.filter((user) => {
    const matchesSearch =
      (user.username || '').toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      (user.email || '').toLowerCase().includes(searchQuery.value.toLowerCase());
    const matchesRole = !filterRole.value || user.role === filterRole.value;
    return matchesSearch && matchesRole;
  })
);

const getRoleBadge = (role) => {
  const option = roleOptions.find((r) => r.id === role);
  return option ? { label: option.label, class: toneChip(option.tone) } : null;
};

const getStatusBadge = (status) => {
  const option = statusOptions.find((s) => s.id === status);
  return option ? { label: option.label, class: toneChip(option.tone) } : null;
};

const handleDelete = async (user) => {
  const confirmed = await confirm({
    title: '确认删除',
    message: `确定要删除用户「${user.username}」吗？`,
  });
  if (!confirmed) return;
  try {
    await usersAPI.delete(user.id);
    await loadAllData();
  } catch (err) {
    console.error('删除用户失败:', err);
  }
};
</script>

<template>
  <div class="admin-container">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">用户管理</h1>
        <p class="text-muted mt-1">管理您网站的所有用户</p>
      </div>
      <NuxtLink
        to="/admin/users/new"
        class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
      >
        <Plus class="w-4 h-4" />
        新建用户
      </NuxtLink>
    </div>

    <div class="bg-surface rounded-xl shadow-sm border border-line">
      <div class="p-4 border-b border-line">
        <div class="flex flex-col sm:flex-row gap-4">
          <div class="relative flex-1">
            <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="搜索用户..."
              class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div class="relative">
            <Shield class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <select
              v-model="filterRole"
              class="pl-10 pr-8 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent appearance-none cursor-pointer"
            >
              <option value="">所有角色</option>
              <option v-for="role in roleOptions" :key="role.id" :value="role.id">{{ role.label }}</option>
            </select>
          </div>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full admin-table">
          <thead>
            <tr class="bg-bg">
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">用户</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">邮箱</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">角色</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">状态</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">注册日期</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-muted uppercase tracking-wider">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="user in filteredUsers" :key="user.id" class="hover:bg-surface-2">
              <td class="px-4 py-4">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 bg-accent/12 rounded-full flex items-center justify-center">
                    <User class="w-5 h-5 text-accent" />
                  </div>
                  <div>
                    <h3 class="font-medium text-fg">{{ user.username }}</h3>
                    <p class="text-sm text-muted">{{ user.id }}</p>
                  </div>
                </div>
              </td>
              <td class="px-4 py-4">
                <div class="flex items-center gap-2 text-sm text-muted">
                  <Mail class="w-4 h-4 text-muted" />
                  {{ user.email }}
                </div>
              </td>
              <td class="px-4 py-4">
                <div class="flex items-center gap-2">
                  <Shield class="w-4 h-4 text-muted" />
                  <span v-if="getRoleBadge(user.role)" class="px-2 py-1 text-xs font-medium rounded-full" :class="getRoleBadge(user.role).class">
                    {{ getRoleBadge(user.role).label }}
                  </span>
                </div>
              </td>
              <td class="px-4 py-4">
                <span v-if="getStatusBadge(user.status)" class="px-2 py-1 text-xs font-medium rounded-full" :class="getStatusBadge(user.status).class">
                  {{ getStatusBadge(user.status).label }}
                </span>
              </td>
              <td class="px-4 py-4">
                <div class="flex items-center gap-2 text-sm text-muted">
                  <Calendar class="w-4 h-4 text-muted" />
                  {{ user.createdAt }}
                </div>
              </td>
              <td class="px-4 py-4">
                <div class="flex items-center justify-end gap-2">
                  <NuxtLink
                    :to="`/admin/users/${user.id}/edit`"
                    class="p-2 text-muted hover:text-accent hover:bg-accent/12 rounded-lg transition-colors"
                    :aria-label="`编辑用户 ${user.username}`"
                    :title="`编辑用户 ${user.username}`"
                  >
                    <Edit class="w-4 h-4" />
                  </NuxtLink>
                  <button
                    type="button"
                    class="p-2 text-muted hover:text-danger hover:bg-danger/12 rounded-lg transition-colors"
                    :aria-label="`删除用户 ${user.username}`"
                    :title="`删除用户 ${user.username}`"
                    @click="handleDelete(user)"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="filteredUsers.length === 0" class="py-12 text-center">
        <User class="w-16 h-16 text-line mx-auto" />
        <p class="text-muted mt-4">没有找到匹配的用户</p>
      </div>
    </div>

    
  </div>
</template>
