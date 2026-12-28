<script setup>
import {
  Download, Upload, Trash2, RotateCcw, Clock, FileJson, FileText, Archive,
  AlertTriangle, FolderOpen,
} from 'lucide-vue-next';
import { useBackupsStore } from '~/stores/backups';
import { resetSessionCaches } from '~/stores/utils/sessionRegistry';
import { useToast } from '~/composables/useModal';
import { backupsAPI, postsAPI, pagesAPI, commentsAPI } from '~/services/api';
import { getAuthToken } from '~/lib/http';
import { formatBytes } from '~/lib/format';

definePageMeta({ layout: 'admin' });

const backupsStore = useBackupsStore();
const { showToast } = useToast();
const backups = computed(() => backupsStore.backups);

const activeTab = ref('backups');
const selectedBackups = ref([]);
const { confirm } = useModal();
const exportingType = ref('');
const markdownLoading = ref(false);

// Markdown 导出列表只需要标题/日期：lite=1 不拉正文；点击导出时再单篇取正文
const posts = shallowRef([]);

onMounted(() => {
  backupsStore.loadBackups().catch(() => showToast('备份列表加载失败', 'error'));
});

watch(activeTab, async (tab) => {
  if (tab !== 'export' || posts.value.length || markdownLoading.value) return;
  markdownLoading.value = true;
  try {
    const res = await postsAPI.getPage({ page: 1, perPage: 100, lite: 1 });
    posts.value = res?.data || [];
  } catch {
    showToast('文章标题列表加载失败', 'error');
  } finally {
    markdownLoading.value = false;
  }
}, { immediate: true });

const formatSize = (bytes) => formatBytes(bytes, { decimals: 2 });
const formatDate = (value) => formatDateTimeLocal(value);
function formatDateTimeLocal(value) {
  if (!value) return '';
  const text = String(value).replace(' ', 'T');
  const date = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text) && !text.endsWith('Z') ? `${text}Z` : text);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN');
}

const downloadFile = (filename, content, mime = 'application/json') => {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

async function fetchExportResources(type) {
  if (type !== 'full') {
    if (type === 'posts') return (await postsAPI.getAll())?.data || [];
    if (type === 'pages') return (await pagesAPI.getAll())?.data || [];
    if (type === 'comments') return (await commentsAPI.getAll())?.data || [];
  }
  const [postsRes, pagesRes, commentsRes] = await Promise.all([
    postsAPI.getAll(), pagesAPI.getAll(), commentsAPI.getAll(),
  ]);
  return { posts: postsRes?.data || [], pages: pagesRes?.data || [], comments: commentsRes?.data || [] };
}

const handleExport = async (type) => {
  if (exportingType.value) return;
  exportingType.value = type;
  try {
    if (type === 'full') {
      const data = await fetchExportResources('full');
      downloadFile(`happyhome-全部数据-${stamp()}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), ...data }, null, 2));
      showToast('已导出全部文章、页面与评论 JSON', 'success');
      return;
    }
    const labels = { posts: '文章', pages: '页面', comments: '评论' };
    const rows = await fetchExportResources(type);
    downloadFile(`happyhome-${labels[type] || type}-${stamp()}.json`, JSON.stringify(rows, null, 2));
    showToast(`已导出${labels[type] || type} JSON`, 'success');
  } catch (err) {
    showToast('导出失败：' + (err.message || '未知错误'), 'error');
  } finally {
    exportingType.value = '';
  }
};

const htmlToMarkdown = (html) => {
  if (!html) return '';
  return String(html)
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*h([1-6])[^>]*>([\s\S]*?)<\s*\/h\1>/gi, (_, level, text) => `\n${'#'.repeat(Number(level))} ${text.trim()}\n`)
    .replace(/<\s*blockquote[^>]*>([\s\S]*?)<\s*\/blockquote>/gi, (_, text) => `\n> ${text.trim().replace(/\n/g, '\n> ')}\n`)
    .replace(/<\s*pre[^>]*>\s*<\s*code[^>]*>([\s\S]*?)<\s*\/code>\s*<\s*\/pre>/gi, (_, code) => `\n\`\`\`\n${code.trim()}\n\`\`\`\n`)
    .replace(/<\s*code[^>]*>([\s\S]*?)<\s*\/code>/gi, (_, code) => `\`${code}\``)
    .replace(/<\s*(strong|b)[^>]*>([\s\S]*?)<\s*\/\1>/gi, '**$2**')
    .replace(/<\s*(em|i)[^>]*>([\s\S]*?)<\s*\/\1>/gi, '*$2*')
    .replace(/<\s*a[^>]*href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\s*\/a>/gi, '[$2]($1)')
    .replace(/<\s*img[^>]*src\s*=\s*["']([^"']*)["'][^>]*alt\s*=\s*["']([^"']*)["'][^>]*\/?>/gi, '![$2]($1)')
    .replace(/<\s*img[^>]*src\s*=\s*["']([^"']*)["'][^>]*\/?>/gi, '![]($1)')
    .replace(/<\s*li[^>]*>([\s\S]*?)<\s*\/li>/gi, (_, text) => `- ${text.trim()}\n`)
    .replace(/<\s*\/?\s*(ul|ol)[^>]*>/gi, '\n')
    .replace(/<\s*p[^>]*>([\s\S]*?)<\s*\/p>/gi, (_, text) => `\n${text.trim()}\n`)
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const handleExportMarkdown = async (postId) => {
  try {
    const res = await postsAPI.getById(postId);
    const post = res?.data;
    if (!post) throw new Error('文章不存在');
    const frontMatter = ['---', `title: "${String(post.title).replace(/"/g, '\\"')}"`, `date: ${post.createdAt || ''}`, `category: ${post.category || ''}`, `status: ${post.status || ''}`, '---', ''].join('\n');
    downloadFile(`${post.id}.md`, `${frontMatter}\n# ${post.title}\n\n${htmlToMarkdown(post.content)}\n`, 'text/markdown');
    showToast(`已导出《${post.title}》Markdown`, 'success');
  } catch (err) {
    showToast('导出失败：' + (err.message || '未知错误'), 'error');
  }
};

const handleCreateFullBackup = async () => {
  try {
    await backupsStore.createBackup({});
    await backupsStore.loadBackups();
    showToast('完整数据库备份已创建', 'success');
  } catch (err) {
    showToast('备份失败：' + (err.message || '未知错误'), 'error');
  }
};

const handleCreateCustomBackup = (type) => handleExport(type);

const handleRestore = async (id) => {
  const ok = await confirm({
    title: '恢复数据库备份',
    message: '恢复会用备份文件覆盖当前数据库内容，请确认已了解此风险。建议恢复前先创建一次当前备份。',
    type: 'warning',
    confirmText: '确认恢复',
  });
  if (!ok) return;
  try {
    const res = await backupsStore.restoreBackup(id);
    resetSessionCaches();
    await backupsStore.loadBackups();
    showToast(res.message || '数据库已恢复，本地缓存已同步刷新', 'success');
  } catch (err) {
    showToast('恢复失败：' + (err.message || '未知错误'), 'error');
  }
};

const handleDelete = async (id) => {
  const ok = await confirm({ title: '删除备份文件', message: '确定删除这个备份文件吗？删除后无法找回。', type: 'error', confirmText: '删除' });
  if (!ok) return;
  try {
    await backupsStore.deleteBackup(id);
    selectedBackups.value = selectedBackups.value.filter((x) => x !== id);
    await backupsStore.loadBackups();
    showToast('备份文件已删除', 'success');
  } catch (err) {
    showToast('删除失败：' + (err.message || '未知错误'), 'error');
  }
};

const handleDownload = (id) => {
  fetch(backupsAPI.getDownloadUrl(id), { headers: { Authorization: `Bearer ${getAuthToken() || ''}` } })
    .then((res) => { if (!res.ok) throw new Error('下载失败'); return res.blob(); })
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = id;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    })
    .catch((err) => showToast(err.message || '下载失败', 'error'));
};

const toggleSelectBackup = (id) => {
  selectedBackups.value = selectedBackups.value.includes(id)
    ? selectedBackups.value.filter((i) => i !== id)
    : [...selectedBackups.value, id];
};

const handleBulkDelete = async () => {
  if (!selectedBackups.value.length) return;
  const ok = await confirm({ title: '批量删除备份', message: `确定删除选中的 ${selectedBackups.value.length} 个备份文件吗？`, type: 'error', confirmText: '删除所选' });
  if (!ok) return;
  const ids = [...selectedBackups.value];
  const results = await Promise.allSettled(ids.map((id) => backupsStore.deleteBackup(id)));
  selectedBackups.value = [];
  await backupsStore.loadBackups();
  const okCount = results.filter((r) => r.status === 'fulfilled').length;
  if (okCount === ids.length) showToast(`已删除 ${okCount} 个备份`, 'success');
  else showToast(`已删除 ${okCount} 个，失败 ${ids.length - okCount} 个`, 'warning');
};

const getBackupTypeLabel = (type) => ({ manual: '手动备份', auto: '自动备份' })[type] || type;
const getBackupTypeClass = (type) => (type === 'manual' ? 'bg-accent/12 text-accent' : 'bg-surface-2 text-muted');
</script>

<template>
  <div class="admin-container">
    <div class="mb-6 flex items-center justify-between flex-wrap gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-fg">数据备份与导出</h1>
        <p class="text-muted mt-1">管理网站数据备份、导出和导入</p>
      </div>
    </div>

    <div class="mb-6 border-b border-line">
      <nav class="flex gap-6">
        <button
          v-for="tab in [
            { id: 'backups', label: '备份管理', icon: Archive },
            { id: 'export', label: '数据导出', icon: Download },
            { id: 'import', label: '数据导入', icon: Upload },
          ]"
          :key="tab.id"
          type="button"
          class="flex items-center gap-2 pb-3 px-1 border-b-2 font-medium transition-colors"
          :class="activeTab === tab.id ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-fg hover:border-line'"
          @click="activeTab = tab.id"
        >
          <component :is="tab.icon" class="w-4 h-4" />
          {{ tab.label }}
        </button>
      </nav>
    </div>

    <!-- 备份管理 -->
    <div v-if="activeTab === 'backups'" class="space-y-6">
      <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
        <h2 class="text-lg font-semibold text-fg mb-4">快速备份</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <button type="button" class="flex items-center gap-3 p-4 bg-accent text-accent-fg rounded-xl hover:opacity-90 transition-opacity" @click="handleCreateFullBackup">
            <Archive class="w-6 h-6" />
            <div class="text-left">
              <div class="font-medium">完整备份</div>
              <div class="text-xs opacity-80">备份整个数据库文件</div>
            </div>
          </button>
          <button type="button" class="flex items-center gap-3 p-4 bg-accent/12 text-accent rounded-xl transition-colors" @click="handleCreateCustomBackup('posts')">
            <FileText class="w-6 h-6" />
            <div class="text-left">
              <div class="font-medium">导出文章</div>
              <div class="text-xs opacity-80">JSON 格式</div>
            </div>
          </button>
          <button type="button" class="flex items-center gap-3 p-4 bg-success/12 text-success rounded-xl transition-colors" @click="handleCreateCustomBackup('pages')">
            <FolderOpen class="w-6 h-6" />
            <div class="text-left">
              <div class="font-medium">导出页面</div>
              <div class="text-xs opacity-80">JSON 格式</div>
            </div>
          </button>
          <button type="button" class="flex items-center gap-3 p-4 bg-info/12 text-info rounded-xl transition-colors" @click="handleCreateCustomBackup('comments')">
            <FileJson class="w-6 h-6" />
            <div class="text-left">
              <div class="font-medium">导出评论</div>
              <div class="text-xs opacity-80">JSON 格式</div>
            </div>
          </button>
        </div>
      </div>

      <div class="bg-surface rounded-xl shadow-sm border border-line">
        <div class="p-4 border-b border-line flex items-center justify-between">
          <h2 class="text-lg font-semibold text-fg">备份列表 ({{ (backups || []).length }})</h2>
          <button
            v-if="selectedBackups.length > 0"
            type="button"
            class="px-3 py-1.5 text-danger hover:bg-danger/12 rounded-lg flex items-center gap-2"
            @click="handleBulkDelete"
          >
            <Trash2 class="w-4 h-4" />
            删除选中 ({{ selectedBackups.length }})
          </button>
        </div>

        <div v-if="(backups || []).length === 0" class="p-12 text-center">
          <Archive class="w-12 h-12 text-line mx-auto mb-4" />
          <p class="text-muted">暂无备份记录</p>
          <p class="text-sm text-muted mt-1">点击上方按钮创建第一个备份</p>
        </div>
        <div v-else class="divide-y divide-line">
          <div
            v-for="backup in backups"
            :key="backup.id"
            class="p-4 flex items-center gap-4 hover:bg-surface-2 transition-colors"
            :class="selectedBackups.includes(backup.id) && 'bg-accent/12'"
          >
            <input
              type="checkbox"
              :checked="selectedBackups.includes(backup.id)"
              :aria-label="`选择备份 ${backup.name}`"
              class="h-4 w-4 rounded border-line accent-accent"
              @change="toggleSelectBackup(backup.id)"
            />

            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-3 mb-1">
                <span class="font-medium text-fg truncate">{{ backup.name }}</span>
                <span class="px-2 py-0.5 text-xs rounded-full" :class="getBackupTypeClass(backup.type)">
                  {{ getBackupTypeLabel(backup.type) }}
                </span>
              </div>
              <div class="flex items-center gap-4 text-sm text-muted">
                <span class="flex items-center gap-1">
                  <Clock class="w-3 h-3" />
                  {{ formatDate(backup.createdAt) }}
                </span>
                <span>{{ formatSize(backup.size) }}</span>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <button type="button" class="p-2 text-accent hover:bg-accent/12 rounded-lg transition-colors" title="下载" aria-label="下载备份" @click="handleDownload(backup.id)">
                <Download class="w-4 h-4" />
              </button>
              <button type="button" class="p-2 text-success hover:bg-success/12 rounded-lg transition-colors" title="恢复" aria-label="恢复备份" @click="handleRestore(backup.id)">
                <RotateCcw class="w-4 h-4" />
              </button>
              <button type="button" class="p-2 text-danger hover:bg-danger/12 rounded-lg transition-colors" title="删除" aria-label="删除备份" @click="handleDelete(backup.id)">
                <Trash2 class="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 数据导出 -->
    <div v-else-if="activeTab === 'export'" class="space-y-6">
      <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
        <h2 class="text-lg font-semibold text-fg mb-4">导出数据</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <button type="button" class="flex items-center gap-3 p-4 border border-line rounded-xl hover:bg-surface-2 transition-colors" @click="handleExport('full')">
            <Archive class="w-6 h-6 text-info" />
            <div class="text-left">
              <div class="font-medium text-fg">导出所有数据</div>
              <div class="text-xs text-muted">JSON 格式</div>
            </div>
          </button>
          <button type="button" class="flex items-center gap-3 p-4 border border-line rounded-xl hover:bg-surface-2 transition-colors" @click="handleExport('posts')">
            <FileText class="w-6 h-6 text-accent" />
            <div class="text-left">
              <div class="font-medium text-fg">导出文章</div>
              <div class="text-xs text-muted">JSON 格式</div>
            </div>
          </button>
          <button type="button" class="flex items-center gap-3 p-4 border border-line rounded-xl hover:bg-surface-2 transition-colors" @click="handleExport('pages')">
            <FolderOpen class="w-6 h-6 text-success" />
            <div class="text-left">
              <div class="font-medium text-fg">导出页面</div>
              <div class="text-xs text-muted">JSON 格式</div>
            </div>
          </button>
          <button type="button" class="flex items-center gap-3 p-4 border border-line rounded-xl hover:bg-surface-2 transition-colors" @click="handleExport('comments')">
            <FileJson class="w-6 h-6 text-info" />
            <div class="text-left">
              <div class="font-medium text-fg">导出评论</div>
              <div class="text-xs text-muted">JSON 格式</div>
            </div>
          </button>
        </div>
      </div>

      <div class="bg-surface rounded-xl shadow-sm border border-line">
        <div class="p-4 border-b border-line">
          <h2 class="text-lg font-semibold text-fg">导出文章为 Markdown</h2>
          <p class="text-sm text-muted mt-1">将文章内容导出为 Markdown 格式，方便在其他平台使用</p>
        </div>
        <div class="divide-y divide-line max-h-96 overflow-y-auto">
          <div v-for="post in posts" :key="post.id" class="p-4 flex items-center justify-between gap-4 hover:bg-surface-2 transition-colors">
            <div class="min-w-0">
              <div class="font-medium text-fg truncate">{{ post.title }}</div>
              <div class="text-sm text-muted mt-0.5">{{ formatDate(post.createdAt) }}</div>
            </div>
            <button type="button" class="p-2 text-accent hover:bg-accent/12 rounded-lg transition-colors shrink-0" title="导出 Markdown" @click="handleExportMarkdown(post.id)">
              <Download class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 数据导入说明 -->
    <div v-else-if="activeTab === 'import'" class="surface-card p-6 sm:p-8">
      <h2 class="text-lg font-semibold text-fg">关于数据导入</h2>
      <p class="mt-2 max-w-2xl text-sm leading-relaxed text-muted">当前后端不提供「JSON 全量合并导入」端点，为避免伪造成功或覆盖冲突，这里不提供假装可用的文件上传框。</p>
      <ul class="mt-4 list-disc space-y-2 pl-5 text-sm text-muted">
        <li>数据库灾难恢复：在「备份管理」中创建整库快照并使用「恢复」。</li>
        <li>导出单篇内容：在「数据导出」标签页将文章导出为 Markdown。</li>
        <li>迁移站点参数：前往「设置 → 备份恢复」导入设置 JSON。</li>
      </ul>
      <div class="mt-6 flex flex-wrap gap-3">
        <button type="button" class="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-fg" @click="activeTab = 'backups'">返回备份管理</button>
        <NuxtLink to="/admin/settings" class="rounded-lg border border-line px-4 py-2 text-sm font-medium text-fg hover:bg-surface-2">前往设置备份</NuxtLink>
      </div>
    </div>
  </div>
</template>
