<script setup>
/**
 * 社交分享设置。统一进 settings.socialShare，前台文章页与悬浮分享条
 * 都从它渲染 —— 旧版写 localStorage、平台全部写死在 JSX 里，调什么都不生效。
 */
import { Share2, ExternalLink, MousePointer, Eye, Globe, Link2, Check, Save, RotateCcw } from 'lucide-vue-next';
import { useSiteSettings } from '~/composables/useSiteSettings';

definePageMeta({ layout: 'admin' });

const DEFAULT_SOCIAL_SHARE = {
  enabled: true,
  platforms: ['wechat', 'weibo', 'qq', 'qzone', 'facebook', 'twitter', 'linkedin'],
  position: 'bottom',
  style: 'circle',
  size: 'medium',
  showLabel: false,
  customTitle: '分享这篇文章',
  customMessage: '',
};

const platformOptions = [
  { id: 'wechat', name: '微信', icon: Share2, color: '#07c160' },
  { id: 'weibo', name: '微博', icon: Share2, color: '#e6162d' },
  { id: 'qq', name: 'QQ', icon: Share2, color: '#1296db' },
  { id: 'qzone', name: 'QQ空间', icon: Share2, color: '#ffc107' },
  { id: 'facebook', name: 'Facebook', icon: ExternalLink, color: '#1877f2' },
  { id: 'twitter', name: 'Twitter', icon: ExternalLink, color: '#1da1f2' },
  { id: 'linkedin', name: 'LinkedIn', icon: ExternalLink, color: '#0a66c2' },
];

const positionOptions = [
  { value: 'top', label: '文章顶部', icon: MousePointer },
  { value: 'bottom', label: '文章底部', icon: Eye },
];

const styleOptions = [
  { value: 'circle', label: '圆形' },
  { value: 'square', label: '方形' },
];

const sizeOptions = [
  { value: 'small', label: '小' },
  { value: 'medium', label: '中' },
  { value: 'large', label: '大' },
];

const { settings: siteSettings, updateSettings } = useSiteSettings();
const { showToast } = useToast();
const { confirm } = useModal();

const settings = ref({ ...DEFAULT_SOCIAL_SHARE });
const saving = ref(false);
const hasChanges = ref(false);
const saved = ref(false);

watch(
  () => siteSettings.value?.socialShare,
  (value) => {
    if (value) settings.value = { ...DEFAULT_SOCIAL_SHARE, ...value };
  },
  { immediate: true }
);

const handleToggle = (key) => {
  settings.value[key] = !settings.value[key];
  hasChanges.value = true;
};

const handleTogglePlatform = (platformId) => {
  const platforms = settings.value.platforms.includes(platformId)
    ? settings.value.platforms.filter((p) => p !== platformId)
    : [...settings.value.platforms, platformId];
  settings.value = { ...settings.value, platforms };
  hasChanges.value = true;
};

const handleSelectChange = (key, value) => {
  settings.value[key] = value;
  hasChanges.value = true;
};

const handleSave = async () => {
  saving.value = true;
  try {
    await updateSettings({ socialShare: settings.value });
    hasChanges.value = false;
    saved.value = true;
    setTimeout(() => {
      saved.value = false;
    }, 2000);
    showToast('社交分享设置已保存', 'success');
  } catch (err) {
    showToast(err.message || '保存分享设置失败', 'error');
  } finally {
    saving.value = false;
  }
};

const handleReset = async () => {
  if (!(await confirm({ title: '重置社交分享', message: '确定将分享设置恢复为默认值并立即保存吗？' }))) return;
  settings.value = { ...DEFAULT_SOCIAL_SHARE };
  try {
    await updateSettings({ socialShare: { ...DEFAULT_SOCIAL_SHARE } });
    hasChanges.value = false;
    showToast('已恢复默认分享设置', 'success');
  } catch (err) {
    showToast(err.message || '重置分享设置失败', 'error');
  }
};

const previewTitle = '示例文章标题';
const previewExcerpt = '这是文章的摘要内容';

const sizeClass = (size) => (size === 'small' ? 'w-8 h-8' : size === 'large' ? 'w-12 h-12' : 'w-10 h-10');
const iconClass = (size) => (size === 'small' ? 'w-4 h-4' : size === 'large' ? 'w-6 h-6' : 'w-5 h-5');
</script>

<template>
  <div class="admin-container">
    <div class="mb-6 flex items-center justify-between flex-wrap gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">社交分享</h1>
        <p class="text-muted mt-1">配置文章分享按钮的平台、样式与文案</p>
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
          :disabled="!hasChanges || saving"
          class="px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2"
          :class="hasChanges && !saving
            ? 'bg-accent text-accent-fg hover:bg-accent-700'
            : 'bg-surface-2 text-muted cursor-not-allowed'"
          @click="handleSave"
        >
          <Save class="w-4 h-4" />
          {{ saving ? '保存中…' : saved ? '已保存' : '保存' }}
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 space-y-6">
        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h2 class="text-lg font-semibold text-fg mb-4 flex items-center gap-2">
            <Globe class="w-5 h-5" />
            常规设置
          </h2>

          <div class="space-y-6">
            <div class="flex items-center justify-between">
              <div>
                <label class="font-medium text-fg">启用分享按钮</label>
                <p class="text-sm text-muted mt-1">在文章底部显示分享按钮</p>
              </div>
              <button
                type="button"
                class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                :class="settings.enabled ? 'bg-accent' : 'bg-line'"
                @click="handleToggle('enabled')"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-surface transition-transform"
                  :class="settings.enabled ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>

            <div class="flex items-center justify-between">
              <div>
                <label class="font-medium text-fg">显示分享文字</label>
                <p class="text-sm text-muted mt-1">在分享按钮旁显示文字</p>
              </div>
              <button
                type="button"
                class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                :class="settings.showLabel ? 'bg-accent' : 'bg-line'"
                @click="handleToggle('showLabel')"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-surface transition-transform"
                  :class="settings.showLabel ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>
          </div>
        </div>

        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h2 class="text-lg font-semibold text-fg mb-4">选择分享平台</h2>

          <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
            <button
              v-for="platform in platformOptions"
              :key="platform.id"
              type="button"
              class="flex items-center gap-3 p-3 rounded-xl border-2 transition-all"
              :class="settings.platforms.includes(platform.id) ? 'border-accent bg-accent/12' : 'border-line hover:border-line'"
              @click="handleTogglePlatform(platform.id)"
            >
              <div class="w-8 h-8 rounded-full flex items-center justify-center" :style="{ backgroundColor: platform.color + '20' }">
                <component :is="platform.icon" class="w-4 h-4" :style="{ color: platform.color }" />
              </div>
              <span class="text-sm font-medium text-fg">{{ platform.name }}</span>
              <Check v-if="settings.platforms.includes(platform.id)" class="w-4 h-4 text-accent ml-auto" />
            </button>
          </div>
        </div>

        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h2 class="text-lg font-semibold text-fg mb-4">样式设置</h2>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label class="block text-sm font-medium text-fg mb-3">按钮样式</label>
              <div class="flex gap-2">
                <button
                  v-for="option in styleOptions"
                  :key="option.value"
                  type="button"
                  class="flex-1 px-3 py-2 rounded-lg border-2 transition-colors"
                  :class="settings.style === option.value ? 'border-accent bg-accent/12 text-accent' : 'border-line text-muted'"
                  @click="handleSelectChange('style', option.value)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-3">按钮大小</label>
              <div class="flex gap-2">
                <button
                  v-for="option in sizeOptions"
                  :key="option.value"
                  type="button"
                  class="flex-1 px-3 py-2 rounded-lg border-2 transition-colors"
                  :class="settings.size === option.value ? 'border-accent bg-accent/12 text-accent' : 'border-line text-muted'"
                  @click="handleSelectChange('size', option.value)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-3">显示位置</label>
              <div class="flex gap-2">
                <button
                  v-for="option in positionOptions"
                  :key="option.value"
                  type="button"
                  class="flex-1 px-3 py-2 rounded-lg border-2 transition-colors flex items-center justify-center gap-2"
                  :class="settings.position === option.value ? 'border-accent bg-accent/12 text-accent' : 'border-line text-muted'"
                  @click="handleSelectChange('position', option.value)"
                >
                  <component :is="option.icon" class="w-4 h-4" />
                  {{ option.label }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <h2 class="text-lg font-semibold text-fg mb-4">自定义文案</h2>

          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-fg mb-2">分享标题</label>
              <input
                type="text"
                :value="settings.customTitle"
                placeholder="分享这篇文章"
                class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
                @input="settings.customTitle = $event.target.value; hasChanges = true"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="lg:col-span-1">
        <div class="bg-surface rounded-xl shadow-sm border border-line p-6 sticky top-6">
          <h2 class="text-lg font-semibold text-fg mb-4 flex items-center gap-2">
            <Eye class="w-5 h-5" />
            预览
          </h2>

          <div class="p-4 bg-bg rounded-xl">
            <div class="text-sm text-muted mb-3">预览效果</div>
            <div class="mb-3">
              <h3 class="font-medium text-fg">{{ previewTitle }}</h3>
              <p class="text-sm text-muted mt-1">{{ previewExcerpt }}</p>
            </div>

            <div class="mt-4" :class="settings.position === 'top' && 'border-t pt-4'">
              <div class="flex items-center gap-3 flex-wrap">
                <span v-if="settings.showLabel" class="text-sm text-muted mr-2">分享到：</span>

                <button
                  v-for="platformId in settings.platforms.slice(0, 4)"
                  :key="platformId"
                  type="button"
                  class="flex items-center justify-center bg-surface-2"
                  :class="[sizeClass(settings.size), settings.style === 'circle' ? 'rounded-full' : 'rounded-lg']"
                >
                  <component
                    :is="platformOptions.find((p) => p.id === platformId)?.icon"
                    v-if="platformOptions.find((p) => p.id === platformId)"
                    class="text-muted"
                    :class="iconClass(settings.size)"
                  />
                </button>

                <button
                  type="button"
                  class="flex items-center justify-center bg-surface-2"
                  :class="[sizeClass(settings.size), settings.style === 'circle' ? 'rounded-full' : 'rounded-lg']"
                >
                  <Link2 class="text-muted" :class="iconClass(settings.size)" />
                </button>
              </div>
            </div>
          </div>

          <div class="mt-4 p-3 bg-accent/12 rounded-lg">
            <p class="text-sm text-accent">提示：预览仅为示意，实际效果可能略有差异</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
