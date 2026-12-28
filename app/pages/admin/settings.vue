<script setup>
/**
 * 设置中心。字段清单与保存白名单的唯一真源在 config/settings.js ——
 * 白名单由表单定义派生，两边不可能漂移（漂移过的后果：postUrlType
 * 有表单没白名单，保存时被静默丢弃）。
 *
 * 「重置」只写回字段定义里的默认值 —— 旧版曾用 localStorage.clear()，
 * 会把登录令牌与主题选择一起抹掉，点一下「重置」就被登出。
 *
 * 日志标签页读通知数据（系统日志即通知），字段名用规整后的
 * isRead / createdAt —— 旧版读 is_read / created_at，永远是 undefined。
 */
import {
  RotateCcw, Save, TestTube, RefreshCw, Send, Check, Download, Upload,
  AlertTriangle, Trash2, Search, Server, Clock, X,
} from 'lucide-vue-next';
import { useModal, useToast } from '~/composables/useModal';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useNotifications } from '~/composables/useNotifications';
import { smtpAPI } from '~/services/api';
import { resetSessionCaches } from '~/stores/utils/sessionRegistry';
import { SETTINGS_TABS, CUSTOM_TABS, SETTINGS_DEFAULTS, filterSettings } from '~/config/settings';

definePageMeta({ layout: 'admin' });

const { settings, updateSettings } = useSiteSettings();
const { notifications, fetchNotifications, deleteNotification } = useNotifications();

const tabs = [...SETTINGS_TABS, ...CUSTOM_TABS];
const findTab = (id) => tabs.find((tab) => tab.id === id);

const formData = ref({});
const hasChanges = ref(false);
const activeTab = ref('general');
const isTestingSmtp = ref(false);
const smtpTestResult = ref(null);
const logSearch = ref('');
const logFilter = ref('all');

// 设置加载完成后填充表单（只同步一次，编辑期间不互相覆盖）
const seeded = ref(false);
watch(
  settings,
  (value) => {
    if (!seeded.value && value && Object.keys(value).length > 0) {
      formData.value = { ...value };
      seeded.value = true;
    }
  },
  { immediate: true }
);

watch(activeTab, (tab) => {
  if (tab === 'logs') fetchNotifications({ force: true });
});
onMounted(() => {
  if (activeTab.value === 'logs') fetchNotifications({ force: true });
});

const handleChange = (key, value) => {
  formData.value[key] = value;
  hasChanges.value = true;
};

const handleSave = async () => {
  try {
    await updateSettings(filterSettings(formData.value));
    hasChanges.value = false;
    showToast('设置已保存！', 'success');
  } catch (error) {
    console.error('保存设置失败:', error);
    showToast(error.message || '保存设置时发生错误', 'error');
  }
};

const handleReset = async () => {
  const confirmed = await confirm({
    title: '重置设置',
    message: '确定要把所有设置恢复为默认值吗？',
  });
  if (!confirmed) return;

  try {
    await updateSettings({ ...SETTINGS_DEFAULTS });
    formData.value = { ...SETTINGS_DEFAULTS };
    hasChanges.value = false;
    showToast('设置已恢复默认值', 'success');
  } catch (error) {
    showToast(error.message || '重置失败', 'error');
  }
};

const handleTestSmtp = async () => {
  isTestingSmtp.value = true;
  smtpTestResult.value = null;
  try {
    const testConfig = {
      host: formData.value.smtpHost,
      port: formData.value.smtpPort,
      user: formData.value.smtpUser,
      pass: formData.value.smtpPass,
      secure: formData.value.smtpSecure,
    };
    smtpTestResult.value = await smtpAPI.test(false, testConfig);
  } catch (error) {
    smtpTestResult.value = { success: false, message: error.message };
  } finally {
    isTestingSmtp.value = false;
  }
};

const handleExportData = () => {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: filterSettings(formData.value),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `happyhome-settings-${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('站点设置已导出为 JSON', 'success');
};

const handleImportData = (event) => {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(String(e.target.result));
      const candidate = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : parsed;
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) throw new Error('invalid');
      const allowed = filterSettings(candidate);
      if (!Object.keys(allowed).length) throw new Error('no settings');
      formData.value = { ...formData.value, ...allowed };
      hasChanges.value = true;
      showToast('设置已载入表单，请确认后点击「保存设置」生效', 'success');
    } catch {
      showToast('导入失败：不是有效的设置备份文件', 'error');
    }
  };
  reader.readAsText(file);
};

const handleClearLocalCache = async () => {
  const confirmed = await confirm({
    title: '清理本地内容缓存',
    message: '只清理浏览器内存中的列表缓存，不会删除数据库中的文章、用户或设置，也不会退出当前账号。',
    confirmText: '清理缓存',
  });
  if (confirmed) {
    resetSessionCaches();
    showToast('本地内容缓存已清理，数据库内容未受影响', 'success');
  }
};

const settingValue = (setting) =>
  formData.value[setting.key] !== undefined ? formData.value[setting.key] : setting.defaultValue;

const inputClass =
  'w-full max-w-md px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent';

const filteredLogs = computed(() =>
  notifications.value.filter((log) => {
    const matchesFilter = logFilter.value === 'all' || log.type === logFilter.value;
    const matchesSearch =
      !logSearch.value ||
      log.title?.toLowerCase().includes(logSearch.value.toLowerCase()) ||
      log.message?.toLowerCase().includes(logSearch.value.toLowerCase());
    return matchesFilter && matchesSearch;
  })
);

const formatDateTime = (dateString) => new Date(dateString).toLocaleString('zh-CN');

const getLogTypeColor = (type) => {
  const tones = { error: 'danger', warning: 'warning', info: 'info', register_request: 'accent', comment: 'info' };
  const chip = { danger: 'bg-danger/12 text-danger', warning: 'bg-warning/14 text-warning', info: 'bg-info/12 text-info', accent: 'bg-accent/12 text-accent' };
  return chip[tones[type]] || 'bg-surface-2 text-muted';
};

const { confirm } = useModal();
const { showToast } = useToast();
</script>

<template>
  <div class="admin-container">
    <div class="mb-6 flex items-center justify-between flex-wrap gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">设置中心</h1>
        <p class="text-muted mt-1">管理您网站的所有设置选项</p>
      </div>
      <div class="flex gap-3">
        <button
          type="button"
          class="px-4 py-2 text-muted hover:bg-surface-2 rounded-lg font-medium transition-colors flex items-center gap-2"
          @click="handleReset"
        >
          <RotateCcw class="w-4 h-4" />
          重置
        </button>
        <button
          type="button"
          :disabled="!hasChanges"
          class="px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2"
          :class="hasChanges
            ? 'bg-accent text-accent-fg hover:bg-accent-700'
            : 'bg-surface-2 text-muted cursor-not-allowed'"
          @click="handleSave"
        >
          <Save class="w-4 h-4" />
          保存设置
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div class="lg:col-span-1">
        <nav class="bg-surface rounded-xl shadow-sm border border-line p-2">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-left transition-colors mb-1 last:mb-0"
            :class="activeTab === tab.id ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-surface-2'"
            @click="activeTab = tab.id"
          >
            <component :is="tab.icon" class="w-5 h-5" />
            <span class="text-sm font-medium">{{ tab.label }}</span>
          </button>
        </nav>
      </div>

      <div class="lg:col-span-4">
        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <div v-if="activeTab !== 'backup' && activeTab !== 'logs'" class="space-y-6">
            <div
              v-for="setting in findTab(activeTab)?.fields"
              :key="setting.key"
              class="flex items-start justify-between gap-6 py-2 border-b border-line last:border-0"
            >
              <div class="flex-1 min-w-0">
                <label class="text-sm font-medium text-fg">{{ setting.label }}</label>
                <p v-if="setting.hint" class="text-xs text-muted mt-0.5">{{ setting.hint }}</p>
              </div>
              <div class="shrink-0">
                <!-- 字段控件按类型渲染 -->
                <input
                  v-if="setting.type === 'text' || setting.type === 'url' || setting.type === 'email'"
                  :type="setting.type"
                  :value="settingValue(setting) || ''"
                  :placeholder="setting.placeholder"
                  :class="inputClass"
                  @input="handleChange(setting.key, $event.target.value)"
                />
                <textarea
                  v-else-if="setting.type === 'textarea'"
                  :value="settingValue(setting) || ''"
                  :placeholder="setting.placeholder"
                  rows="3"
                  class="w-full max-w-md px-4 py-2 border border-line rounded-lg bg-surface text-fg resize-none focus:outline-none focus:ring-2 focus:ring-accent"
                  @input="handleChange(setting.key, $event.target.value)"
                />
                <input
                  v-else-if="setting.type === 'number'"
                  type="number"
                  :value="settingValue(setting) ?? setting.defaultValue ?? ''"
                  :min="setting.min"
                  :max="setting.max"
                  :class="inputClass"
                  @input="handleChange(setting.key, parseInt($event.target.value, 10))"
                />
                <input
                  v-else-if="setting.type === 'password'"
                  type="password"
                  :value="settingValue(setting) || ''"
                  :placeholder="setting.placeholder"
                  :class="inputClass"
                  @input="handleChange(setting.key, $event.target.value)"
                />
                <select
                  v-else-if="setting.type === 'select'"
                  :value="settingValue(setting) || setting.defaultValue || ''"
                  :class="inputClass"
                  @change="handleChange(setting.key, $event.target.value)"
                >
                  <option v-for="option in setting.options" :key="option.value" :value="option.value">
                    {{ option.label }}
                  </option>
                </select>
                <button
                  v-else-if="setting.type === 'toggle'"
                  type="button"
                  class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                  :class="(settingValue(setting) ?? setting.defaultValue ?? false) ? 'bg-accent' : 'bg-line'"
                  @click="handleChange(setting.key, !(settingValue(setting) ?? setting.defaultValue ?? false))"
                >
                  <span
                    class="inline-block h-4 w-4 transform rounded-full bg-surface transition-transform"
                    :class="(settingValue(setting) ?? setting.defaultValue ?? false) ? 'translate-x-6' : 'translate-x-1'"
                  />
                </button>
              </div>
            </div>
          </div>

          <div v-if="activeTab === 'email'" class="mt-6 pt-6 border-t border-line">
            <div class="p-4 bg-accent/12 border border-accent/40 rounded-lg">
              <h3 class="font-medium text-accent mb-3 flex items-center gap-2">
                <TestTube class="w-5 h-5" />
                测试SMTP配置
              </h3>
              <p class="text-sm text-accent mb-4">点击下方按钮测试当前表单中的SMTP配置（无需先保存）。</p>
              <div class="flex items-center gap-3">
                <button
                  type="button"
                  :disabled="isTestingSmtp"
                  class="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2 disabled:opacity-50"
                  @click="handleTestSmtp"
                >
                  <template v-if="isTestingSmtp">
                    <RefreshCw class="w-4 h-4 animate-spin" />
                    测试中...
                  </template>
                  <template v-else>
                    <Send class="w-4 h-4" />
                    测试连接
                  </template>
                </button>
                <div
                  v-if="smtpTestResult"
                  class="px-3 py-2 rounded-lg text-sm"
                  :class="smtpTestResult.success ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'"
                >
                  <span v-if="smtpTestResult.success" class="flex items-center gap-1">
                    <Check class="w-4 h-4" />
                    {{ smtpTestResult.message }}
                  </span>
                  <span v-else>{{ smtpTestResult.message }}</span>
                </div>
              </div>
            </div>
          </div>

          <div v-if="activeTab === 'backup'" class="space-y-6">
            <div class="flex flex-col justify-between gap-4 rounded-xl border border-info/20 bg-info/10 p-5 sm:flex-row sm:items-center">
              <div>
                <h3 class="text-sm font-semibold text-fg">站点设置备份与整库备份</h3>
                <p class="mt-1 text-xs leading-relaxed text-muted">此处仅导出与导入站点设置参数。需要备份完整数据库文件，请前往「数据备份」页创建整库快照。</p>
              </div>
              <NuxtLink to="/admin/system/backup" class="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-surface px-3.5 py-2 text-xs font-medium text-accent shadow-xs hover:bg-surface-2">
                <Database class="h-3.5 w-3.5" />前往整库备份
              </NuxtLink>
            </div>

            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div class="rounded-xl border border-line p-5 sm:p-6">
                <div class="mb-3 flex items-center gap-3"><Download class="h-5 w-5 text-accent" /><h3 class="text-base font-semibold text-fg">导出站点设置</h3></div>
                <p class="mb-4 text-xs leading-relaxed text-muted">将常规、内容、用户、评论与邮件等表单配置导出为 JSON 文件，便于存档。</p>
                <button type="button" class="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:bg-accent-700" @click="handleExportData">
                  <Download class="h-4 w-4" />导出设置 JSON
                </button>
              </div>

              <div class="rounded-xl border border-line p-5 sm:p-6">
                <div class="mb-3 flex items-center gap-3"><Upload class="h-5 w-5 text-accent" /><h3 class="text-base font-semibold text-fg">导入站点设置</h3></div>
                <p class="mb-4 text-xs leading-relaxed text-muted">从 JSON 文件读取设置到当前表单，核对无误后点击页面「保存设置」才会写入数据库。</p>
                <label class="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-fg hover:bg-surface-2">
                  <Upload class="h-4 w-4" />选择 JSON 文件
                  <input type="file" accept=".json,application/json" class="hidden" @change="handleImportData" />
                </label>
              </div>
            </div>

            <div class="rounded-xl border border-line bg-surface-2/40 p-5 sm:p-6">
              <h3 class="text-sm font-semibold text-fg">本地缓存维护</h3>
              <p class="mb-4 mt-1 text-xs leading-relaxed text-muted">清理当前浏览器内存中的后台列表缓存（不会删除任何数据库数据，也不会清除登录令牌或主题偏好）。</p>
              <button type="button" class="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-fg hover:bg-surface-2" @click="handleClearLocalCache">清理本地内容缓存</button>
            </div>
          </div>

          <div v-if="activeTab === 'logs'" class="space-y-4">
            <div class="flex items-center gap-4">
              <div class="relative flex-1">
                <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                <input
                  v-model="logSearch"
                  type="text"
                  placeholder="搜索日志..."
                  class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
              <select
                v-model="logFilter"
                class="px-3 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option value="all">全部类型</option>
                <option value="error">错误</option>
                <option value="warning">警告</option>
                <option value="info">信息</option>
                <option value="register_request">注册请求</option>
                <option value="comment">评论</option>
              </select>
              <button
                type="button"
                class="px-4 py-2 bg-surface-2 text-fg rounded-lg hover:bg-line transition-colors flex items-center gap-2"
                @click="fetchNotifications"
              >
                <RefreshCw class="w-4 h-4" />
                刷新
              </button>
            </div>

            <div class="space-y-2 max-h-96 overflow-y-auto">
              <div v-if="filteredLogs.length === 0" class="py-12 text-center">
                <Server class="w-12 h-12 text-line mx-auto mb-4" />
                <p class="text-muted">暂无日志记录</p>
              </div>
              <div
                v-for="log in filteredLogs"
                :key="log.id"
                class="p-4 rounded-lg border"
                :class="log.isRead ? 'bg-bg border-line' : 'bg-surface border-accent/40'"
              >
                <div class="flex items-start justify-between">
                  <div class="flex-1">
                    <div class="flex items-center gap-2 mb-1">
                      <span class="font-medium text-fg">{{ log.title }}</span>
                      <span class="px-2 py-0.5 rounded-full text-xs" :class="getLogTypeColor(log.type)">{{ log.type }}</span>
                      <span v-if="!log.isRead" class="w-2 h-2 bg-accent rounded-full" />
                    </div>
                    <p class="text-sm text-muted mb-2">{{ log.message }}</p>
                    <div class="flex items-center gap-4 text-xs text-muted">
                      <span class="flex items-center gap-1">
                        <Clock class="w-3 h-3" />
                        {{ formatDateTime(log.createdAt) }}
                      </span>
                    </div>
                  </div>
                  <button type="button" class="p-1 text-muted hover:text-danger transition-colors" aria-label="删除这条日志记录" title="删除记录" @click="deleteNotification(log.id)">
                    <X class="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    
    
  </div>
</template>
