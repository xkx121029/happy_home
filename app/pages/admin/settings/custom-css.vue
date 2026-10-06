<script setup>
/**
 * 自定义样式（CSS / JS / Head 代码 / 页脚代码）。
 *
 * 唯一真源是数据库里的 settings —— 旧版曾读写 localStorage，与设置页写的
 * 数据库两套互不通气，改哪边都只生效一半。
 * CSS 保存前做大括号/括号配平校验 —— 旧版完全不校验，写坏一个括号
 * 前台整段样式静默失效。
 */
import {
  Code, Terminal, Settings as SettingsIcon, PanelBottom, Eye, EyeOff,
  RotateCcw, Save, FileText, AlertCircle,
} from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import { useToast } from '~/composables/useModal';
import { useSiteSettings } from '~/composables/useSiteSettings';

definePageMeta({ layout: 'admin' });

const cssSnippets = [
  { label: '自定义字体大小', code: `/* 自定义字体大小 */\nbody { font-size: 16px; }` },
  { label: '自定义链接颜色', code: `/* 自定义链接颜色 */\na { color: #3b82f6; }` },
  { label: '自定义标题样式', code: `/* 自定义标题样式 */\nh1, h2, h3 { letter-spacing: 0.02em; }` },
  { label: '自定义代码块', code: `/* 自定义代码块样式 */\npre { background: #f6f6f6; }` },
  { label: '自定义卡片样式', code: `/* 自定义卡片样式 */\n.card { box-shadow: 0 1px 3px rgba(0,0,0,.1); }` },
  { label: '自定义按钮样式', code: `/* 自定义按钮样式 */\nbutton { cursor: pointer; }` },
  { label: '图片圆角阴影', code: `/* 图片圆角阴影 */\nimg { border-radius: 8px; }` },
  { label: '滚动条样式', code: `/* 自定义滚动条样式 */\n::-webkit-scrollbar { width: 8px; }` },
];

const jsSnippets = [
  {
    label: '页面加载动画',
    code: `// 页面加载动画\ndocument.addEventListener('DOMContentLoaded', function() {\n  document.body.style.opacity = '0';\n  document.body.style.transition = 'opacity 0.5s';\n  setTimeout(() => {\n    document.body.style.opacity = '1';\n  }, 100);\n});`,
  },
  {
    label: '返回顶部按钮',
    code: `// 返回顶部按钮\nwindow.onscroll = function() {\n  if (document.body.scrollTop > 300 || document.documentElement.scrollTop > 300) {\n    document.getElementById('backToTop').style.display = 'block';\n  } else {\n    document.getElementById('backToTop').style.display = 'none';\n  }\n};`,
  },
  {
    label: '控制台日志',
    code: `// 自定义控制台样式\nconsole.log('%c HappyHome ', 'background: #3b82f6; color: white; font-size: 20px; padding: 10px; border-radius: 5px;');`,
  },
];

const { showToast } = useToast();
const { settings, updateSettings } = useSiteSettings();

const activeTab = ref('css');
const customCSS = ref('');
const customJS = ref('');
const customHead = ref('');
const customFooter = ref('');
const saving = ref(false);
const hasChanges = ref(false);
const saved = ref(false);
const showPreview = ref(false);
const cssError = ref('');
const confirmModal = ref({ isOpen: false, title: '', message: '', onConfirm: null });

// 设置异步到达后同步一次；编辑期间不互相覆盖
const seeded = ref(false);
watch(
  () => [settings.value?.customCSS, settings.value?.customJS, settings.value?.headCode, settings.value?.footerCode],
  () => {
    if (seeded.value) return;
    customCSS.value = settings.value?.customCSS || '';
    customJS.value = settings.value?.customJS || '';
    customHead.value = settings.value?.headCode || '';
    customFooter.value = settings.value?.footerCode || '';
    seeded.value = true;
  },
  { immediate: true }
);

const validateCSS = (css) => {
  if (!css.trim()) {
    cssError.value = '';
    return true;
  }
  const openBraces = (css.match(/{/g) || []).length;
  const closeBraces = (css.match(/}/g) || []).length;
  if (openBraces !== closeBraces) {
    cssError.value = 'CSS 语法错误：大括号不匹配';
    return false;
  }
  const openParens = (css.match(/\(/g) || []).length;
  const closeParens = (css.match(/\)/g) || []).length;
  if (openParens !== closeParens) {
    cssError.value = 'CSS 语法错误：括号不匹配';
    return false;
  }
  cssError.value = '';
  return true;
};

const handleSave = async () => {
  if (!validateCSS(customCSS.value)) {
    showToast('自定义 CSS 有大括号或括号不匹配，请先修正', 'error');
    return;
  }

  saving.value = true;
  try {
    await updateSettings({
      customCSS: customCSS.value,
      customJS: customJS.value,
      headCode: customHead.value,
      footerCode: customFooter.value,
    });
    hasChanges.value = false;
    saved.value = true;
    showToast('自定义代码已保存，前台立即生效', 'success');
    setTimeout(() => {
      saved.value = false;
    }, 2000);
  } catch (err) {
    showToast(err.message || '保存失败', 'error');
  } finally {
    saving.value = false;
  }
};

const handleReset = () => {
  confirmModal.value = {
    isOpen: true,
    title: '确认清空',
    message: '确定要清空所有自定义代码吗？',
    onConfirm: async () => {
      try {
        await updateSettings({ customCSS: '', customJS: '', headCode: '', footerCode: '' });
        customCSS.value = '';
        customJS.value = '';
        customHead.value = '';
        customFooter.value = '';
        hasChanges.value = false;
        showToast('已清空所有自定义代码', 'success');
      } catch (err) {
        showToast(err.message || '清空失败', 'error');
      }
    },
  };
};

const tabs = [
  { id: 'css', label: '自定义 CSS', icon: Code },
  { id: 'js', label: '自定义 JS', icon: Terminal },
  { id: 'head', label: 'Head 代码', icon: SettingsIcon },
  { id: 'footer', label: '页脚代码', icon: PanelBottom },
];

const currentSnippets = computed(() =>
  activeTab.value === 'css' ? cssSnippets : activeTab.value === 'js' ? jsSnippets : []
);

const editorValue = computed(
  () =>
    ({
      css: customCSS.value,
      js: customJS.value,
      head: customHead.value,
      footer: customFooter.value,
    })[activeTab.value] ?? ''
);

const editorPlaceholder = computed(
  () =>
    ({
      css: '/* 在这里输入自定义 CSS 代码 */\n\n例如：\nbody {\n  font-family: "Microsoft YaHei", sans-serif;\n}',
      js: '// 在这里输入自定义 JavaScript 代码\n\n例如：\ndocument.addEventListener("DOMContentLoaded", function() {\n  console.log("页面加载完成");\n});',
      head: '<!-- 在这里输入要添加到 <head> 的代码 -->\n\n例如：\n<link rel="stylesheet" href="external.css">',
      // 字符串里不能直接写闭合的 script 标签：SFC 解析器会把它当成脚本块结束
      footer: '<!-- 在这里输入要添加到 </body> 之前的代码 -->\n\n例如：\n<script src="statistics.js"></' + 'script>',
    })[activeTab.value] || ''
);

const handleEditorChange = (value) => {
  hasChanges.value = true;
  if (activeTab.value === 'css') {
    customCSS.value = value;
    validateCSS(value);
  } else if (activeTab.value === 'js') customJS.value = value;
  else if (activeTab.value === 'head') customHead.value = value;
  else customFooter.value = value;
};

const handleInsertSnippet = (snippet) => {
  if (activeTab.value === 'css') customCSS.value += `\n\n${snippet.code}`;
  else if (activeTab.value === 'js') customJS.value += `\n\n${snippet.code}`;
  hasChanges.value = true;
};

const charCount = computed(() =>
  (activeTab.value === 'css'
    ? customCSS.value
    : activeTab.value === 'js'
      ? customJS.value
      : activeTab.value === 'head'
        ? customHead.value
        : customFooter.value
  ).length
);
</script>

<template>
  <div class="p-6">
    <div class="mb-6 flex items-center justify-between flex-wrap gap-4">
      <div>
        <h1 class="text-2xl font-bold text-fg">自定义样式</h1>
        <p class="text-muted mt-1">添加自定义 CSS、JavaScript 和 Head 代码</p>
      </div>
      <div class="flex gap-3">
        <button
          type="button"
          class="px-4 py-2 text-muted hover:bg-surface-2 rounded-lg font-medium transition-colors flex items-center gap-2"
          @click="showPreview = !showPreview"
        >
          <EyeOff v-if="showPreview" class="w-4 h-4" />
          <Eye v-else class="w-4 h-4" />
          {{ showPreview ? '隐藏预览' : '显示预览' }}
        </button>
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

    <div class="mb-6 border-b border-line">
      <nav class="flex gap-4">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          class="flex items-center gap-2 pb-3 px-1 border-b-2 font-medium transition-colors"
          :class="activeTab === tab.id
            ? 'border-accent text-accent'
            : 'border-transparent text-muted hover:text-fg hover:border-line'"
          @click="activeTab = tab.id"
        >
          <component :is="tab.icon" class="w-4 h-4" />
          {{ tab.label }}
        </button>
      </nav>
    </div>

    <div class="grid gap-6" :class="showPreview ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'">
      <div class="bg-surface rounded-xl shadow-sm border border-line overflow-hidden">
        <div v-if="currentSnippets.length > 0" class="p-4 border-b border-line">
          <div class="flex items-center gap-2 mb-3">
            <FileText class="w-4 h-4 text-muted" />
            <span class="text-sm font-medium text-fg">常用代码片段</span>
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="snippet in currentSnippets"
              :key="snippet.label"
              type="button"
              class="px-3 py-1.5 text-xs bg-surface-2 text-muted rounded-lg hover:bg-line transition-colors flex items-center gap-1"
              @click="handleInsertSnippet(snippet)"
            >
              <Code class="w-3 h-3" />
              {{ snippet.label }}
            </button>
          </div>
        </div>

        <div class="relative">
          <textarea
            :value="editorValue"
            :placeholder="editorPlaceholder"
            class="w-full h-96 p-4 font-mono text-sm bg-surface-2 text-fg border border-line rounded-lg resize-none focus:outline-none"
            spellcheck="false"
            @input="handleEditorChange($event.target.value)"
          />

          <div v-if="activeTab === 'css' && cssError" class="absolute bottom-4 left-4 right-4 p-3 bg-danger/90 text-danger-fg rounded-lg flex items-center gap-2">
            <AlertCircle class="w-4 h-4" />
            {{ cssError }}
          </div>
        </div>

        <div class="px-4 py-2 bg-bg border-t border-line flex items-center justify-between">
          <div class="flex items-center gap-4 text-xs text-muted">
            <span>编码: UTF-8</span>
            <span v-if="activeTab === 'css'" :class="cssError ? 'text-danger' : 'text-success'">
              {{ cssError || '语法正确' }}
            </span>
          </div>
          <div class="text-xs text-muted">{{ charCount }} 字符</div>
        </div>
      </div>

      <div v-if="showPreview" class="bg-surface rounded-xl shadow-sm border border-line overflow-hidden">
        <div class="p-4 border-b border-line flex items-center gap-2">
          <Eye class="w-4 h-4 text-muted" />
          <span class="text-sm font-medium text-fg">预览</span>
        </div>
        <div class="p-4 bg-bg">
          <div class="bg-surface p-6 rounded-xl">
            <h3 class="text-lg font-semibold text-fg mb-2">样式预览</h3>
            <p class="text-muted mb-4">这里的文本将应用您的自定义 CSS 样式。</p>
            <div class="flex gap-3 flex-wrap">
              <button type="button" class="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700">按钮</button>
              <a href="#" class="px-4 py-2 text-accent hover:text-accent">链接</a>
            </div>
            <pre class="mt-4 p-3 bg-surface-2 border border-line text-fg rounded-lg text-sm overflow-x-auto"><code>code { color: #333; }</code></pre>
          </div>
        </div>
      </div>
    </div>

    <div class="mt-6 bg-warning/14 border border-warning/40 rounded-xl p-4">
      <div class="flex items-start gap-3">
        <AlertCircle class="w-5 h-5 text-warning mt-0.5" />
        <div>
          <h3 class="font-medium text-warning mb-1">使用提示</h3>
          <ul class="text-sm text-warning space-y-1">
            <li>• 自定义 CSS 会应用于前台页面的所有页面</li>
            <li>• 自定义 JS 会添加到页面底部</li>
            <li>• Head 代码会添加到 &lt;head&gt; 标签内，可用于引入外部样式或脚本</li>
            <li>• 请谨慎使用，确保代码语法正确</li>
          </ul>
        </div>
      </div>
    </div>

    <Modal
      :is-open="confirmModal.isOpen"
      :title="confirmModal.title"
      :message="confirmModal.message"
      type="confirm"
      :on-confirm="confirmModal.onConfirm"
      @close="confirmModal.isOpen = false"
    />
  </div>
</template>
