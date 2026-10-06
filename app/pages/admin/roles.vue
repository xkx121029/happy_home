<script setup>
/**
 * 角色管理。
 *
 * 注意：自定义角色只存在本地 state，刷新即失 —— 与旧版一致。
 * 真正的权限模型（scope 目录）以后端 permissions.js 为准，
 * 这里的编辑只是给「前端入口展示」用，不影响任何 API 的授权判断。
 */
import { Plus, Edit, Trash2, Shield, Users, Check, X, ChevronRight } from 'lucide-vue-next';
import { roles as defaultRoles, getGroupedPermissions, getRolePermissionList } from '~/utils/permissions';

definePageMeta({ layout: 'admin' });

const roles = ref([...defaultRoles]);
const selectedRole = ref(null);
const isCreating = ref(false);
const isEditing = ref(false);
const newRole = ref({ name: '', description: '' });
const editingPermissions = ref([]);
const showDeleteConfirm = ref(null);

const groupedPermissions = getGroupedPermissions();

const handleCreateRole = () => {
  if (!newRole.value.name.trim()) return;

  const roleId = newRole.value.name.toLowerCase().replace(/\s+/g, '_');
  const customRole = {
    id: roleId,
    name: newRole.value.name,
    description: newRole.value.description || '',
    isSystem: false,
    permissions: [],
  };

  roles.value = [...roles.value, customRole];
  newRole.value = { name: '', description: '' };
  isCreating.value = false;
  selectedRole.value = customRole;
};

const handleDeleteRole = (roleId) => {
  roles.value = roles.value.filter((r) => r.id !== roleId);
  selectedRole.value = null;
  showDeleteConfirm.value = null;
};

const handleSelectRole = (role) => {
  selectedRole.value = role;
  isEditing.value = false;
  editingPermissions.value = [];
};

const handleEditPermissions = () => {
  if (!selectedRole.value) return;
  editingPermissions.value = getRolePermissionList(selectedRole.value.id);
  isEditing.value = true;
};

const handleTogglePermission = (permKey) => {
  if (editingPermissions.value.includes(permKey)) {
    editingPermissions.value = editingPermissions.value.filter((p) => p !== permKey);
  } else {
    editingPermissions.value = [...editingPermissions.value, permKey];
  }
};

const handleSelectAllInGroup = (resource) => {
  const group = groupedPermissions[resource];
  if (!group) return;

  const allKeys = group.actions.map((a) => a.key);
  const allSelected = allKeys.every((k) => editingPermissions.value.includes(k));

  if (allSelected) {
    editingPermissions.value = editingPermissions.value.filter((k) => !allKeys.includes(k));
  } else {
    const withoutGroup = editingPermissions.value.filter((k) => !allKeys.includes(k));
    editingPermissions.value = [...withoutGroup, ...allKeys];
  }
};

const handleSavePermissions = () => {
  if (!selectedRole.value) return;

  roles.value = roles.value.map((r) =>
    r.id === selectedRole.value.id ? { ...r, permissions: editingPermissions.value } : r
  );
  selectedRole.value = { ...selectedRole.value, permissions: editingPermissions.value };
  isEditing.value = false;
};

const getRolePermissions = (roleId) => {
  const customRole = roles.value.find((r) => r.id === roleId);
  if (customRole && customRole.permissions && customRole.permissions.length > 0) {
    return customRole.permissions;
  }
  return getRolePermissionList(roleId);
};
</script>

<template>
  <div class="p-6">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-bold text-fg">角色管理</h1>
        <p class="text-muted mt-1">管理用户角色和权限</p>
      </div>
      <button
        type="button"
        class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
        @click="isCreating = true"
      >
        <Plus class="w-4 h-4" />
        新建角色
      </button>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="bg-surface rounded-xl shadow-sm border border-line">
        <div class="p-4 border-b border-line">
          <h2 class="font-semibold text-fg flex items-center gap-2">
            <Shield class="w-4 h-4" />
            角色列表
          </h2>
        </div>
        <div class="p-2">
          <button
            v-for="role in roles"
            :key="role.id"
            type="button"
            class="w-full p-3 rounded-lg text-left flex items-center justify-between hover:bg-surface-2 transition-colors"
            :class="selectedRole?.id === role.id && 'bg-accent/12'"
            @click="handleSelectRole(role)"
          >
            <div>
              <div class="font-medium text-fg flex items-center gap-2">
                {{ role.name }}
                <span v-if="role.isSystem" class="text-xs bg-surface-2 px-2 py-0.5 rounded text-muted">系统</span>
              </div>
              <div class="text-sm text-muted">{{ role.description }}</div>
            </div>
            <ChevronRight class="w-4 h-4 text-muted" />
          </button>
        </div>
      </div>

      <div class="lg:col-span-2">
        <div v-if="isCreating" class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h2 class="text-lg font-semibold text-fg mb-4">新建角色</h2>
          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-fg mb-2">角色名称</label>
              <input
                v-model="newRole.name"
                type="text"
                placeholder="输入角色名称"
                class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-fg mb-2">描述</label>
              <input
                v-model="newRole.description"
                type="text"
                placeholder="输入角色描述"
                class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
            <div class="flex gap-2">
              <button
                type="button"
                class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors"
                @click="handleCreateRole"
              >
                创建
              </button>
              <button
                type="button"
                class="px-4 py-2 bg-surface-2 text-fg rounded-lg font-medium hover:bg-line transition-colors"
                @click="isCreating = false"
              >
                取消
              </button>
            </div>
          </div>
        </div>

        <div v-else-if="selectedRole" class="bg-surface rounded-xl shadow-sm border border-line">
          <div class="p-4 border-b border-line flex items-center justify-between">
            <div>
              <h2 class="text-lg font-semibold text-fg flex items-center gap-2">
                {{ selectedRole.name }}
                <span v-if="selectedRole.isSystem" class="text-xs bg-surface-2 px-2 py-0.5 rounded text-muted">系统角色</span>
              </h2>
              <p class="text-sm text-muted">{{ selectedRole.description }}</p>
            </div>
            <div class="flex gap-2">
              <button
                v-if="!selectedRole.isSystem"
                type="button"
                class="p-2 text-danger hover:bg-danger/12 rounded-lg transition-colors"
                @click="showDeleteConfirm = selectedRole.id"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>
          </div>

          <div class="p-4">
            <div class="flex items-center justify-between mb-4">
              <h3 class="font-medium text-fg">权限</h3>
              <button
                v-if="!selectedRole.isSystem && !isEditing"
                type="button"
                class="text-sm text-accent hover:text-accent"
                @click="handleEditPermissions"
              >
                编辑权限
              </button>
            </div>

            <div v-if="isEditing" class="space-y-4">
              <div v-for="(group, resource) in groupedPermissions" :key="resource" class="border border-line rounded-lg p-4">
                <div class="flex items-center justify-between mb-3">
                  <h4 class="font-medium text-fg">{{ group.label }}</h4>
                  <button type="button" class="text-xs text-accent hover:text-accent" @click="handleSelectAllInGroup(resource)">
                    全选/取消
                  </button>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <label v-for="action in group.actions" :key="action.key" class="flex items-center gap-2 text-sm text-muted cursor-pointer">
                    <input
                      type="checkbox"
                      :checked="editingPermissions.includes(action.key)"
                      class="rounded border-line text-accent focus:ring-accent"
                      @change="handleTogglePermission(action.key)"
                    />
                    {{ action.label }}
                  </label>
                </div>
              </div>
              <div class="flex gap-2 pt-4">
                <button
                  type="button"
                  class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors"
                  @click="handleSavePermissions"
                >
                  保存
                </button>
                <button
                  type="button"
                  class="px-4 py-2 bg-surface-2 text-fg rounded-lg font-medium hover:bg-line transition-colors"
                  @click="isEditing = false; editingPermissions = []"
                >
                  取消
                </button>
              </div>
            </div>

            <div v-else class="space-y-4">
              <template v-for="(group, resource) in groupedPermissions" :key="resource">
                <div
                  v-if="group.actions.some((a) => getRolePermissions(selectedRole.id).includes(a.key))"
                  class="border border-line rounded-lg p-4"
                >
                  <h4 class="font-medium text-fg mb-2">{{ group.label }}</h4>
                  <div class="flex flex-wrap gap-2">
                    <template v-for="action in group.actions" :key="action.key">
                      <span
                        v-if="getRolePermissions(selectedRole.id).includes(action.key)"
                        class="px-2 py-1 bg-success/12 text-success text-sm rounded"
                      >
                        {{ action.label }}
                      </span>
                    </template>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>

        <div v-else class="bg-surface rounded-xl shadow-sm border border-line p-8 text-center">
          <Users class="w-12 h-12 text-muted mx-auto mb-4" />
          <p class="text-muted">选择一个角色查看详情</p>
        </div>
      </div>
    </div>

    <div v-if="showDeleteConfirm" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-xl p-6 max-w-md w-full mx-4">
        <h3 class="text-lg font-semibold text-fg mb-2">确认删除</h3>
        <p class="text-muted mb-4">
          确定要删除角色"{{ roles.find((r) => r.id === showDeleteConfirm)?.name }}"吗？此操作无法撤销。
        </p>
        <div class="flex gap-2">
          <button
            type="button"
            class="flex-1 px-4 py-2 bg-danger text-danger-fg rounded-lg font-medium hover:bg-danger transition-colors"
            @click="handleDeleteRole(showDeleteConfirm)"
          >
            删除
          </button>
          <button
            type="button"
            class="flex-1 px-4 py-2 bg-surface-2 text-fg rounded-lg font-medium hover:bg-line transition-colors"
            @click="showDeleteConfirm = null"
          >
            取消
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
