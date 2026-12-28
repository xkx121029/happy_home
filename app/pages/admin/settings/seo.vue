<script setup>
/**
 * SEO 设置。五个标签页：基本 / 社交 / 站长验证 / 高级 / 预览。
 * GTM / Hotjar / Matomo 统一收在这页 —— 真正被注入前台的统计脚本
 * 都以 settings.seo 为唯一入口。
 */
import {
  Search, Globe, Share2, Shield, Settings as SettingsIcon, Eye, Save, RotateCcw,
  Check, AlertCircle, Smartphone, Monitor, FileText,
} from 'lucide-vue-next';
import { useSiteSettings } from '~/composables/useSiteSettings';

definePageMeta({ layout: 'admin' });

const DEFAULT_SEO = {
  siteTitle: '',
  siteDescription: '',
  siteKeywords: '',
  ogImage: '',
  googleAnalytics: '',
  googleTagManager: '',
  hotjar: '',
  matomo: '',
  bingVerification: '',
  baiduVerification: '',
  robots: 'index, follow',
  canonical: true,
  noIndex: false,
};

const { settings, updateSettings } = useSiteSettings();
const { showToast } = useToast();
const { confirm } = useModal();
const saving = ref(false);

const activeTab = ref('basic');
const seo = ref({ ...DEFAULT_SEO });
const hasChanges = ref(false);
const saved = ref(false);

watch(
  () => settings.value?.seo,
  (value) => {
    if (value) seo.value = { ...value };
  },
  { immediate: true }
);

const handleChange = (key, value) => {
  seo.value = { ...seo.value, [key]: value };
  hasChanges.value = true;
  saved.value = false;
};

const handleSave = async () => {
  saving.value = true;
  try {
    await updateSettings({ seo: seo.value });
    hasChanges.value = false;
    saved.value = true;
    showToast('SEO 设置已保存并生效', 'success');
    setTimeout(() => { saved.value = false; }, 2000);
  } catch (err) {
    showToast(err.message || '保存 SEO 设置失败', 'error');
  } finally {
    saving.value = false;
  }
};

const handleReset = async () => {
  if (await confirm({ title: '重置 SEO 表单', message: '将表单恢复为默认 SEO 参数（保存后才写入数据库），确定继续吗？' })) {
    seo.value = { ...DEFAULT_SEO };
    hasChanges.value = true;
    showToast('已恢复默认表单，请点击保存生效', 'info');
  }
};

const tabs = [
  { id: 'basic', label: '基本SEO', icon: Search, description: '网站标题、描述和关键字' },
  { id: 'social', label: '社交分享', icon: Share2, description: 'Open Graph 和 Twitter Cards' },
  { id: 'verification', label: '站长验证', icon: Shield, description: 'Google、Bing、百度验证' },
  { id: 'advanced', label: '高级设置', icon: SettingsIcon, description: 'robots.txt、canonical 等' },
  { id: 'preview', label: '预览', icon: Eye, description: 'Google搜索结果预览' },
];

const inputClass =
  'w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg font-mono text-sm';
const plainInputClass =
  'w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg';

const previewTitle = computed(() => seo.value.siteTitle || settings.value?.siteName || '网站标题');
const previewDescription = computed(
  () => seo.value.siteDescription || settings.value?.siteDescription || '网站描述将在此处显示...'
);
const previewUrl = computed(() => settings.value?.siteUrl || 'https://example.com');

const checks = computed(() => [
  { label: '网站标题', warning: !seo.value.siteTitle, suggestion: '建议设置网站标题' },
  {
    label: '网站描述',
    warning: (seo.value.siteDescription || '').length < 50 || (seo.value.siteDescription || '').length > 160,
    suggestion: '描述长度建议在50-160字符之间',
  },
  { label: '关键字', warning: !seo.value.siteKeywords, suggestion: '建议填写关键字' },
  { label: 'OG图片', warning: !seo.value.ogImage, suggestion: '建议设置Open Graph图片以优化社交分享' },
]);
</script>

<template>
  <div class="admin-container">
    <div class="mb-6 flex items-center justify-between flex-wrap gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">SEO 设置</h1>
        <p class="text-muted mt-1">优化网站在搜索引擎中的表现</p>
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
          <template v-if="saved">
            <Check class="w-4 h-4" />
            已保存
          </template>
          <template v-else>
            <Save class="w-4 h-4" />
            保存设置
          </template>
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-4 gap-6">
      <div class="bg-surface rounded-xl shadow-sm border border-line p-4">
        <nav class="space-y-1">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-lg transition-colors"
            :class="activeTab === tab.id ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-surface-2'"
            @click="activeTab = tab.id"
          >
            <component :is="tab.icon" class="w-5 h-5" />
            <div class="text-left flex-1">
              <div>{{ tab.label }}</div>
              <div class="text-xs text-muted font-normal">{{ tab.description }}</div>
            </div>
          </button>
        </nav>
      </div>

      <div class="lg:col-span-3">
        <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
          <!-- 基本SEO -->
          <div v-if="activeTab === 'basic'" class="space-y-6">
            <div>
              <label class="block text-sm font-medium text-fg mb-2">网站标题</label>
              <input
                type="text"
                :value="seo.siteTitle"
                :placeholder="settings?.siteName || '我的网站'"
                :class="plainInputClass"
                @input="handleChange('siteTitle', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">将显示在搜索结果中的标题，建议50-60个字符</p>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">网站描述</label>
              <textarea
                :value="seo.siteDescription"
                :placeholder="settings?.siteDescription || '描述您的网站'"
                rows="4"
                class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg resize-none"
                @input="handleChange('siteDescription', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">将显示在搜索结果中的描述，建议150-160个字符</p>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">关键字</label>
              <textarea
                :value="seo.siteKeywords"
                placeholder="关键字1, 关键字2, 关键字3"
                rows="3"
                class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg resize-none"
                @input="handleChange('siteKeywords', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">用逗号分隔关键字，虽然现代搜索引擎不太重视但仍建议填写</p>
            </div>
          </div>

          <!-- 社交分享 -->
          <div v-else-if="activeTab === 'social'" class="space-y-6">
            <div class="bg-accent/12 border border-accent/40 rounded-lg p-4 mb-6">
              <h3 class="font-medium text-accent mb-2">Open Graph 标签</h3>
              <p class="text-sm text-accent">
                Open Graph 标签用于控制在社交媒体（如 Facebook、微信）分享时显示的内容。
              </p>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">Open Graph 图片</label>
              <input
                type="text"
                :value="seo.ogImage"
                placeholder="https://example.com/og-image.jpg"
                :class="plainInputClass"
                @input="handleChange('ogImage', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">建议尺寸：1200x630 像素</p>
            </div>

            <div class="bg-bg rounded-lg p-4 border border-line">
              <h4 class="font-medium text-fg mb-3">社交分享预览</h4>
              <div class="bg-surface rounded-lg border border-line overflow-hidden">
                <div v-if="seo.ogImage" class="aspect-video bg-surface-2">
                  <img
                    :src="seo.ogImage"
                    alt="OG Preview"
                    class="w-full h-full object-cover"
                    @error="$event.target.style.display = 'none'"
                  />
                </div>
                <div v-else class="aspect-video bg-surface-2 flex items-center justify-center">
                  <FileText class="w-12 h-12 text-line" />
                </div>
                <div class="p-3">
                  <div class="text-sm text-muted uppercase tracking-wide">{{ settings?.siteUrl || 'example.com' }}</div>
                  <div class="font-medium text-fg">{{ seo.siteTitle || settings?.siteName || '网站标题' }}</div>
                  <div class="text-sm text-muted line-clamp-2">{{ seo.siteDescription || settings?.siteDescription || '网站描述' }}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 站长验证 -->
          <div v-else-if="activeTab === 'verification'" class="space-y-6">
            <div class="bg-success/12 border border-success/40 rounded-lg p-4 mb-6">
              <h3 class="font-medium text-success mb-2">站长验证</h3>
              <p class="text-sm text-success">添加搜索引擎站长工具的验证代码，以确认你对网站的所有权。</p>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">Google Analytics 追踪码</label>
              <input
                type="text"
                :value="seo.googleAnalytics"
                placeholder="G-XXXXXXXXXX 或 UA-XXXXXXXX-X"
                :class="inputClass"
                @input="handleChange('googleAnalytics', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">在 Google Analytics 中获取您的追踪码</p>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">Google Tag Manager ID</label>
              <input
                type="text"
                :value="seo.googleTagManager || ''"
                placeholder="GTM-XXXXXXX"
                :class="inputClass"
                @input="handleChange('googleTagManager', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">留空则不注入。与 Google Analytics 同时填写会重复统计，建议只用一个</p>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">Hotjar Site ID</label>
              <input
                type="text"
                :value="seo.hotjar || ''"
                placeholder="1234567"
                :class="inputClass"
                @input="handleChange('hotjar', $event.target.value)"
              />
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">Matomo 地址</label>
              <input
                type="text"
                :value="seo.matomo || ''"
                placeholder="https://analytics.example.com/"
                :class="inputClass"
                @input="handleChange('matomo', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">自建 Matomo 的根地址，需以 / 结尾</p>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">Bing 验证</label>
              <input
                type="text"
                :value="seo.bingVerification"
                placeholder="MSXXXXXXX"
                :class="inputClass"
                @input="handleChange('bingVerification', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">在 Bing Webmaster Tools 中获取验证代码</p>
            </div>

            <div>
              <label class="block text-sm font-medium text-fg mb-2">百度验证</label>
              <input
                type="text"
                :value="seo.baiduVerification"
                placeholder="xxxxxxxxxxxxxxx"
                :class="inputClass"
                @input="handleChange('baiduVerification', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">在百度搜索资源平台中获取验证代码</p>
            </div>
          </div>

          <!-- 高级设置 -->
          <div v-else-if="activeTab === 'advanced'" class="space-y-6">
            <div>
              <label class="block text-sm font-medium text-fg mb-2">Robots.txt 内容</label>
              <textarea
                :value="seo.robots"
                placeholder="index, follow"
                rows="4"
                class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg font-mono text-sm resize-none"
                @input="handleChange('robots', $event.target.value)"
              />
              <p class="mt-1 text-xs text-muted">控制搜索引擎爬虫的访问行为，如：index, follow / noindex, nofollow</p>
            </div>

            <div class="flex items-center justify-between py-4 border-t border-line">
              <div>
                <div class="font-medium text-fg">启用规范链接</div>
                <p class="text-sm text-muted">规范链接可防止重复内容问题</p>
              </div>
              <button
                type="button"
                class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                :class="seo.canonical ? 'bg-accent' : 'bg-line'"
                @click="handleChange('canonical', !seo.canonical)"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-surface transition-transform"
                  :class="seo.canonical ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>

            <div class="flex items-center justify-between py-4 border-t border-line">
              <div>
                <div class="font-medium text-fg">noindex</div>
                <p class="text-sm text-muted">启用后将阻止搜索引擎索引您的网站</p>
              </div>
              <button
                type="button"
                class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
                :class="seo.noIndex ? 'bg-danger' : 'bg-line'"
                @click="handleChange('noIndex', !seo.noIndex)"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-surface transition-transform"
                  :class="seo.noIndex ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>

            <div v-if="seo.noIndex" class="bg-danger/12 border border-danger/40 rounded-lg p-4">
              <div class="flex items-center gap-2 text-danger">
                <AlertCircle class="w-5 h-5" />
                <span class="font-medium">警告：您的网站将被禁止索引</span>
              </div>
              <p class="text-sm text-danger mt-1">
                启用 noindex 将导致您的网站不会出现在搜索引擎结果中，除非您确实需要，否则不建议启用。
              </p>
            </div>
          </div>

          <!-- 预览 -->
          <div v-else-if="activeTab === 'preview'" class="space-y-6">
            <div class="bg-surface rounded-xl border border-line p-6">
              <h3 class="text-lg font-semibold text-fg mb-4 flex items-center gap-2">
                <Eye class="w-5 h-5" />
                Google 搜索结果预览
              </h3>

              <div class="border border-line rounded-lg p-4 bg-surface">
                <div class="text-lg text-accent hover:underline cursor-pointer truncate">{{ previewTitle }}</div>
                <div class="text-success text-sm truncate">{{ previewUrl }}</div>
                <div class="text-muted text-sm mt-1">{{ previewDescription }}</div>
              </div>

              <div class="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="p-4 bg-bg rounded-lg">
                  <h4 class="font-medium text-fg mb-2 flex items-center gap-2">
                    <Monitor class="w-4 h-4" />
                    桌面端预览
                  </h4>
                  <div class="text-sm text-muted space-y-1">
                    <p>标题字符建议：50-60字符</p>
                    <p>当前：{{ previewTitle.length }} 字符</p>
                    <p v-if="previewTitle.length > 60" class="text-danger flex items-center gap-1">
                      <AlertCircle class="w-3 h-3" />
                      标题过长，可能被截断
                    </p>
                  </div>
                </div>

                <div class="p-4 bg-bg rounded-lg">
                  <h4 class="font-medium text-fg mb-2 flex items-center gap-2">
                    <Smartphone class="w-4 h-4" />
                    移动端预览
                  </h4>
                  <div class="text-sm text-muted space-y-1">
                    <p>描述字符建议：150-160字符</p>
                    <p>当前：{{ previewDescription.length }} 字符</p>
                    <p v-if="previewDescription.length > 160" class="text-danger flex items-center gap-1">
                      <AlertCircle class="w-3 h-3" />
                      描述过长，可能被截断
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div class="bg-surface rounded-xl border border-line p-6">
              <h3 class="text-lg font-semibold text-fg mb-4">SEO 状态检查</h3>

              <div class="space-y-3">
                <div
                  v-for="item in checks"
                  :key="item.label"
                  class="flex items-center gap-3 p-3 rounded-lg"
                  :class="item.warning ? 'bg-warning/14' : 'bg-success/12'"
                >
                  <AlertCircle v-if="item.warning" class="w-5 h-5 text-warning" />
                  <Check v-else class="w-5 h-5 text-success" />
                  <div class="flex-1">
                    <div class="font-medium text-fg">{{ item.label }}</div>
                    <div class="text-sm text-muted">{{ item.suggestion }}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
