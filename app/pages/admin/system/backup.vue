<script setup>
/**
 * 数据备份与导出。备份列表来自后端目录扫描；导出走客户端生成
 * （数据已在本地，无需往返后端）；导入后端没有端点，如实提示。
 */
import {
  Download, Upload, Trash2, RotateCcw, Clock, FileJson, FileText, Archive,
  AlertTriangle, FolderOpen,
} from 'lucide-vue-next';
import { useAdminData } from '~/composables/useAdminData';
import { useToast } from '~/composables/useModal';
import { backupsAPI } from '~/services/api';
import { getAuthToken } from '~/lib/http';

definePageMeta({ layout: 'admin' });

const { backups, loadBackups, posts, pages, comments, ensureLoaded, loadAllData } = useAdminData();
const { showToast } = useToast();

const activeTab = ref('backups');
const selectedBackups = ref([]);
const showRestoreConfirm = ref(null);
const showDeleteConfirm = ref(null);
const showBulkDeleteConfirm = ref(false);

onMounted(async () => {
  ensureLoaded();
  loadBackups().catch(() => {
    // 未登录或无权限时静默失败，页面会显示空列表
  });
});

const formatSize = (bytes) => {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const formatDate = (dateString) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString || '';
  return date.toLocaleString('zh-CN');
};

const downloadFile = (filename, content, mime = 'application/json') => {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

const EXPORT_SOURCES = computed(() => ({
  posts: { label: '文章', get: () => posts.value },
  pages: { label: '页面', get: () => pages.value },
  comments: { label: '评论', get: () => comments.value },
}));

const handleExport = (type) => {
  try {
    if (type === 'full') {
      const payload = {
        exportedAt: new Date().toISOString(),
        posts: posts.value,
        pages: pages.value,
        comments: comments.value,
      };
      downloadFile(`happyhome-全部数据-${stamp()}.json`, JSON.stringify(payload, null, 2));
      showToast('已导出全部数据', 'success');
      return;
    }
    const source = EXPORT_SOURCES.value[type];
    if (!source) return;
    downloadFile(`happyhome-${source.label}-${stamp()}.json`, JSON.stringify(source.get() || [], null, 2));
    showToast(`已导出${source.label}`, 'success');
  } catch (err) {
    showToast('导出失败：' + (err.message || '未知错误'), 'error');
  }
};

// 简易 HTML → Markdown。只覆盖编辑器实际会产出的标签。
const htmlToMarkdown = (html) => {
  if (!html) return '';
  let md = String(html);
  md = md.replace(/<\s*br\s*\/?>/gi, '\n');
  md = md.replace(/<\s*h([1-6])[^>]*>([\s\S]*?)<\s*\/h\1>/gi, (_, level, text) => `\n${'#'.repeat(Number(level))} ${text.trim()}\n`);
  md = md.replace(/<\s*blockquote[^>]*>([\s\S]*?)<\s*\/blockquote>/gi, (_, text) => `\n> ${text.trim().replace(/\n/g, '\n> ')}\n`);
  md = md.replace(/<\s*pre[^>]*>\s*<\s*code[^>]*>([\s\S]*?)<\s*\/code>\s*<\s*\/pre>/gi, (_, code) => `\n\`\`\`\n${code.trim()}\n\`\`\`\n`);
  md = md.replace(/<\s*code[^>]*>([\s\S]*?)<\s*\/code>/gi, (_, code) => `\`${code}\``);
  md = md.replace(/<\s*strong[^>]*>([\s\S]*?)<\s*\/strong>/gi, '**$1**');
  md = md.replace(/<\s*b[^>]*>([\s\S]*?)<\s*\/b>/gi, '**$1**');
  md = md.replace(/<\s*em[^>]*>([\s\S]*?)<\s*\/em>/gi, '*$1*');
  md = md.replace(/<\s*i[^>]*>([\s\S]*?)<\s*\/i>/gi, '*$1*');
  md = md.replace(/<\s*a[^>]*href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\s*\/a>/gi, '[$2]($1)');
  md = md.replace(/<\s*img[^>]*src\s*=\s*["']([^"']*)["'][^>]*alt\s*=\s*["']([^"']*)["'][^>]*\/?>/gi, '![$2]($1)');
  md = md.replace(/<\s*img[^>]*src\s*=\s*["']([^"']*)["'][^>]*\/?>/gi, '![]($1)');
  md = md.replace(/<\s*li[^>]*>([\s\S]*?)<\s*\/li>/gi, (_, text) => `- ${text.trim()}\n`);
  md = md.replace(/<\s*(ul|ol)[^>]*>/gi, '\n');
  md = md.replace(/<\s*\/\s*(ul|ol)\s*>/gi, '\n');
  md = md.replace(/<\s*p[^>]*>([\s\S]*?)<\s*\/p>/gi, (_, text) => `\n${text.trim()}\n`);
  md = md.replace(/<\s*\/?\s*(div|span|section|article)[^>]*>/gi, '');
  md = md.replace(/<[^>]+>/g, '');
  return md.replace(/\n{3,}/g, '\n\n').trim();
};

const handleExportMarkdown = (postId) => {
  const post = (posts.value || []).find((p) => p.id === postId);
  if (!post) {
    showToast('文章不存在', 'error');
    return;
  }
  const frontMatter = [
    '---',
    `title: ${post.title}`,
    `date: ${post.createdAt || ''}`,
    `category: ${post.category || ''}`,
    `status: ${post.status || ''}`,
    '---',
    '',
  ].join('\n');
  const body = `${frontMatter}# ${post.title}\n\n${htmlToMarkdown(post.content)}\n`;
  downloadFile(`${post.slug || post.id}.md`, body, 'text/markdown');
  showToast('已导出 Markdown', 'success');
};

const handleCreateFullBackup = async () => {
  try {
    await backupsAPI.create({});
    await loadBackups();
    showToast('完整备份创建成功', 'success');
  } catch (err) {
    showToast('备份失败：' + (err.message || '未知错误'), 'error');
  }
};

// 后端只做整库文件级备份；按内容类型拆分的备份在文件层面没有意义，
// 因此改为导出对应内容的 JSON —— 与按钮文案承诺的一致。
const handleCreateCustomBackup = (type) => handleExport(type);

const handleRestore = async (id) => {
  showRestoreConfirm.value = null;
  try {
    const res = await backupsAPI.restore(id);
    await Promise.all([loadAllData(), loadBackups()]);
    showToast(res.message || '已恢复', 'success');
  } catch (err) {
    showToast('恢复失败：' + (err.message || '未知错误'), 'error');
  }
};

const handleDelete = async (id) => {
  showDeleteConfirm.value = null;
  try {
    await backupsAPI.delete(id);
    selectedBackups.value = selectedBackups.value.filter((x) => x !== id);
    await loadBackups();
    showToast('备份已删除', 'success');
  } catch (err) {
    showToast('删除失败：' + (err.message || '未知错误'), 'error');
  }
};

const handleDownload = (id) => {
  // 走后端下载端点（需要带 token），用 fetch 取 blob 再另存
  fetch(backupsAPI.getDownloadUrl(id), {
    headers: { Authorization: `Bearer ${getAuthToken() || ''}` },
  })
    .then((res) => {
      if (!res.ok) throw new Error('下载失败');
      return res.blob();
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = id;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    })
    .catch((err) => showToast(err.message || '下载失败', 'error'));
};

const handleImport = () => {
  // 导入需要完整的校验与合并策略，后端没有对应端点，如实告知而不是伪造成功
  showToast('导入功能尚未实现，可先用导出功能备份现有数据', 'info');
};

const toggleSelectBackup = (id) => {
  selectedBackups.value = selectedBackups.value.includes(id)
    ? selectedBackups.value.filter((i) => i !== id)
    : [...selectedBackups.value, id];
};

const handleBulkDelete = async () => {
  if (selectedBackups.value.length === 0) return;
  const ids = [...selectedBackups.value];
  showBulkDeleteConfirm.value = false;
  try {
    await Promise.all(ids.map((id) => backupsAPI.delete(id)));
    selectedBackups.value = [];
    await loadBackups();
    showToast(`已删除 ${ids.length} 个备份`, 'success');
  } catch (err) {
    showToast('部分备份删除失败：' + (err.message || '未知错误'), 'error');
    await loadBackups();
  }
};

const getBackupTypeLabel = (type) => ({ manual: '手动备份', auto: '自动备份' })[type] || type;

const getBackupTypeClass = (type) => {
  const classes = {
    manual: 'bg-accent/12 text-accent',
    auto: 'bg-surface-2 text-muted',
  };
  return classes[type] || 'bg-surface-2 text-muted';
};
</script>

<template>
  <div class="p-6">
    <div class="mb-6 flex items-center justify-between flex-wrap gap-4">
      <div>
        <h1 class="text-2xl font-bold text-fg">数据备份与导出</h1>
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
            @click="showBulkDeleteConfirm = true"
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
              class="w-4 h-4 rounded border-line"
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
              <button type="button" class="p-2 text-accent hover:bg-accent/12 rounded-lg transition-colors" title="下载" @click="handleDownload(backup.id)">
                <Download class="w-4 h-4" />
              </button>
              <button type="button" class="p-2 text-success hover:bg-success/12 rounded-lg transition-colors" title="恢复" @click="showRestoreConfirm = backup.id">
                <RotateCcw class="w-4 h-4" />
              </button>
              <button type="button" class="p-2 text-danger hover:bg-danger/12 rounded-lg transition-colors" title="删除" @click="showDeleteConfirm = backup.id">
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

    <!-- 数据导入 -->
    <div v-else-if="activeTab === 'import'" class="space-y-6">
      <div class="bg-surface rounded-xl shadow-sm border border-line p-6">
        <h2 class="text-lg font-semibold text-fg mb-4">导入数据</h2>
        <p class="text-muted mb-6">从 JSON 备份文件导入网站数据。</p>
        <p class="text-muted mb-4">导入功能当前尚未实现。</p>
        <label class="inline-flex items-center gap-2 px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700 cursor-pointer transition-colors" @click.prevent="handleImport">
          <Upload class="w-4 h-4" />
          选择文件
          <input type="file" accept=".json" class="hidden" />
        </label>
        <div class="mt-6 p-4 bg-warning/14 rounded-xl">
          <div class="flex items-start gap-3">
            <AlertTriangle class="w-5 h-5 text-warning mt-0.5" />
            <div>
              <h3 class="font-medium text-warning">当前可用的替代方案</h3>
              <ul class="mt-2 text-sm text-warning space-y-1">
                <li>• 使用「数据导出」定期导出 JSON 备份</li>
                <li>• 使用「备份管理」的完整备份功能备份数据库文件</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 恢复确认 -->
    <div v-if="showRestoreConfirm" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-xl p-6 max-w-md w-full mx-4 text-center">
        <div class="w-10 h-10 bg-warning/14 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertTriangle class="w-5 h-5 text-warning" />
        </div>
        <h3 class="text-lg font-semibold text-fg">确认恢复备份</h3>
        <p class="text-muted mb-6">恢复操作会用备份覆盖当前数据，且不可撤销。</p>
        <div class="flex gap-3">
          <button type="button" class="flex-1 px-4 py-2 border border-line text-fg rounded-lg hover:bg-surface-2" @click="showRestoreConfirm = null">取消</button>
          <button type="button" class="flex-1 px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700" @click="handleRestore(showRestoreConfirm)">确认恢复</button>
        </div>
      </div>
    </div>

    <!-- 删除确认 -->
    <div v-if="showDeleteConfirm" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-xl p-6 max-w-md w-full mx-4 text-center">
        <div class="w-10 h-10 bg-danger/12 rounded-full flex items-center justify-center mx-auto mb-4">
          <Trash2 class="w-5 h-5 text-danger" />
        </div>
        <h3 class="text-lg font-semibold text-fg">确认删除备份</h3>
        <p class="text-muted mb-6">删除后这份备份将无法找回。</p>
        <div class="flex gap-3">
          <button type="button" class="flex-1 px-4 py-2 border border-line text-fg rounded-lg hover:bg-surface-2" @click="showDeleteConfirm = null">取消</button>
          <button type="button" class="flex-1 px-4 py-2 bg-danger text-danger-fg rounded-lg hover:opacity-90" @click="handleDelete(showDeleteConfirm)">确认删除</button>
        </div>
      </div>
    </div>

    <!-- 批量删除确认 -->
    <div v-if="showBulkDeleteConfirm" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-xl p-6 max-w-md w-full mx-4 text-center">
        <div class="w-10 h-10 bg-danger/12 rounded-full flex items-center justify-center mx-auto mb-4">
          <Trash2 class="w-5 h-5 text-danger" />
        </div>
        <h3 class="text-lg font-semibold text-fg">确认批量删除</h3>
        <p class="text-muted mb-6">将删除选中的 {{ selectedBackups.length }} 个备份，且无法找回。</p>
        <div class="flex gap-3">
          <button type="button" class="flex-1 px-4 py-2 border border-line text-fg rounded-lg hover:bg-surface-2" @click="showBulkDeleteConfirm = false">取消</button>
          <button type="button" class="flex-1 px-4 py-2 bg-danger text-danger-fg rounded-lg hover:opacity-90" @click="handleBulkDelete">确认删除</button>
        </div>
      </div>
    </div>
  </div>
</template>
