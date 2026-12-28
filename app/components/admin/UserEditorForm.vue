<script setup>
import { ArrowLeft, Save, Eye, EyeOff } from 'lucide-vue-next';
import Button from '~/components/ui/Button.vue';
import Input from '~/components/ui/Input.vue';
import Select from '~/components/ui/Select.vue';
import PasswordStrength from '~/components/PasswordStrength.vue';
import { useUsersStore } from '~/stores/users';
import { useToast } from '~/composables/useModal';
const route = useRoute();
const router = useRouter();
const usersStore = useUsersStore();
const { showToast } = useToast();

const roleOptions = [
  { id: 'administrator', label: '管理员', desc: '拥有全部站点与系统权限' },
  { id: 'editor', label: '编辑', desc: '管理全部文章、页面、分类与评论' },
  { id: 'author', label: '作者', desc: '创建并管理自己的文章与媒体' },
  { id: 'contributor', label: '贡献者', desc: '可投稿但不能直接发布' },
  { id: 'subscriber', label: '订阅者', desc: '阅读内容与发表评论' },
];

const statusOptions = [
  { id: 'active', label: '正常' },
  { id: 'pending', label: '待审核' },
  { id: 'inactive', label: '已禁用' },
];

const id = computed(() => (route.params.id ? String(route.params.id) : null));
const userId = ref(null);
const username = ref('');
const email = ref('');
const password = ref('');
const showPassword = ref(false);
const role = ref('author');
const status = ref('active');
const loading = ref(Boolean(id.value));
const saving = ref(false);

async function loadUser(targetId) {
  userId.value = null;
  username.value = '';
  email.value = '';
  password.value = '';
  role.value = 'author';
  status.value = 'active';
  if (!targetId) { loading.value = false; return; }
  loading.value = true;
  try {
    const found = await usersStore.fetchEntity(String(targetId), { force: true });
    if (found) {
      userId.value = found.id;
      username.value = found.username || '';
      email.value = found.email || '';
      role.value = found.role || 'author';
      status.value = found.status || 'active';
    } else {
      showToast('用户不存在', 'error');
      router.replace('/admin/users');
    }
  } catch (error) {
    showToast(error.message || '用户加载失败', 'error');
  } finally {
    loading.value = false;
  }
}

watch(id, (next, prev) => { if (next !== prev) loadUser(next); }, { immediate: true });

const handleSave = async () => {
  if (!username.value.trim() || !email.value.trim()) {
    showToast('请填写用户名和邮箱', 'warning');
    return;
  }
  if (!userId.value && password.value.length < 6) {
    showToast('新用户密码至少为 6 位', 'warning');
    return;
  }
  saving.value = true;
  const userData = {
    username: username.value.trim(),
    email: email.value.trim(),
    role: role.value,
    status: status.value,
  };
  if (password.value) userData.password = password.value;

  try {
    if (userId.value) await usersStore.updateUser(userId.value, userData);
    else await usersStore.createUser(userData);
    showToast(userId.value ? '用户信息已更新' : '新用户已创建', 'success');
    router.push('/admin/users');
  } catch (err) {
    showToast(err.message || '保存用户失败', 'error');
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <div class="admin-container">
    <div class="mb-6 flex items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="返回用户列表" :icon-left="ArrowLeft" @click="router.push('/admin/users')" />
        <div>
          <h1 class="text-xl font-semibold tracking-tight text-fg sm:text-2xl">{{ userId ? '编辑用户' : '新建用户' }}</h1>
          <p class="mt-1 text-xs text-muted">配置账户资料、角色权限与启用状态</p>
        </div>
      </div>
      <Button :icon-left="Save" :loading="saving" :disabled="loading" @click="handleSave">保存</Button>
    </div>

    <LoadingState v-if="loading" type="skeleton" :skeleton-rows="3" />

    <div v-else class="mx-auto grid max-w-4xl items-start gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
      <aside class="surface-card p-5 text-center">
        <span class="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-accent-100 text-xl font-semibold text-accent">
          {{ (username || '新').slice(0, 1).toUpperCase() }}
        </span>
        <h2 class="mt-4 text-base font-semibold text-fg">{{ username || '新用户' }}</h2>
        <p class="mt-1 break-all text-xs text-muted">{{ email || '尚未填写邮箱' }}</p>
        <p class="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">{{ roleOptions.find((item) => item.id === role)?.desc }}</p>
      </aside>

      <section class="surface-card p-5 sm:p-6" aria-label="用户表单">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label for="user-username" class="mb-1.5 block text-xs font-medium text-fg">用户名 <span class="text-danger">*</span></label>
            <Input id="user-username" v-model="username" required autocomplete="off" placeholder="登录用户名" />
          </div>
          <div>
            <label for="user-email" class="mb-1.5 block text-xs font-medium text-fg">邮箱 <span class="text-danger">*</span></label>
            <Input id="user-email" v-model="email" type="email" required autocomplete="off" placeholder="name@example.com" />
          </div>
          <div class="sm:col-span-2">
            <label for="user-password" class="mb-1.5 block text-xs font-medium text-fg">密码</label>
            <div class="relative">
              <Input id="user-password" v-model="password" :type="showPassword ? 'text' : 'password'" :required="!userId" :minlength="password ? 6 : undefined" autocomplete="new-password" :placeholder="userId ? '留空则不修改当前密码' : '设置登录密码（至少 6 位）'" class="pr-12" />
              <button type="button" class="absolute right-1.5 top-1/2 grid h-8 w-9 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg" :aria-label="showPassword ? '隐藏密码' : '显示密码'" @click="showPassword = !showPassword">
                <EyeOff v-if="showPassword" class="h-4 w-4" /><Eye v-else class="h-4 w-4" />
              </button>
            </div>
            <PasswordStrength :password="password" />
          </div>
          <div>
            <label for="user-role" class="mb-1.5 block text-xs font-medium text-fg">用户角色</label>
            <Select id="user-role" v-model="role">
              <option v-for="option in roleOptions" :key="option.id" :value="option.id">{{ option.label }}</option>
            </Select>
          </div>
          <fieldset>
            <legend class="mb-2 text-xs font-medium text-fg">账户状态</legend>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="option in statusOptions"
                :key="option.id"
                type="button"
                :aria-pressed="status === option.id"
                class="rounded-lg px-3 py-2 text-xs font-medium transition-colors"
                :class="status === option.id ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-muted hover:text-fg'"
                @click="status = option.id"
              >
                {{ option.label }}
              </button>
            </div>
          </fieldset>
        </div>
      </section>
    </div>
  </div>
</template>
