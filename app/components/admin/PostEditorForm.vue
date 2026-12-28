<script setup>
import { ArrowLeft, Save, Eye, Clock, History, RotateCcw, X, Plus } from 'lucide-vue-next';
import MarkdownEditor from '~/components/MarkdownEditor.vue';
import ContentPreview from '~/components/ContentPreview.vue';
import Drawer from '~/components/Drawer.vue';
import PluginSlot from '~/components/PluginSlot.vue';
import Button from '~/components/ui/Button.vue';
import Input from '~/components/ui/Input.vue';
import Select from '~/components/ui/Select.vue';
import Textarea from '~/components/ui/Textarea.vue';
import Switch from '~/components/ui/Switch.vue';
import StatusBadge from '~/components/ui/StatusBadge.vue';
import { SLOTS } from '~/plugin-system/slots';
import { usePostsStore } from '~/stores/posts';
import { useTaxonomyStore } from '~/stores/taxonomy';
import { useAuthStore } from '~/stores/auth';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useModal, useToast } from '~/composables/useModal';
import { useUnsavedChanges } from '~/composables/useUnsavedChanges';
import { useSanitize } from '~/composables/useSanitize';
import { toDateTimeInputValue, formatDateTime } from '~/lib/format';
import { normalizeTagNames } from '~/lib/navigation';
import { contentToPlainText, markdownStats } from '~/lib/markdown';
import { revisionsAPI } from '~/services/api';

const route = useRoute();
const router = useRouter();
const postsStore = usePostsStore();
const taxonomyStore = useTaxonomyStore();
const authStore = useAuthStore();
const { settings } = useSiteSettings();
const { confirm, alert } = useModal();
const { showToast } = useToast();
const { html: sanitizeHtml } = useSanitize();

const timeZone = computed(() => settings.value?.timezone);
const id = computed(() => (route.params.id ? String(route.params.id) : null));

const title = ref('');
const content = ref('');
const excerpt = ref('');
const category = ref('');
const tags = ref([]);
const newTag = ref('');
const showPreview = ref(false);
const isPublished = ref(false);
const postId = ref(null);
const isSticky = ref(false);
const publishType = ref('now');
const publishDate = ref('');
const createdAtLabel = ref('');
const updatedAtLabel = ref('');

const showRevisions = ref(false);
const selectedRevision = ref(null);
const revisions = ref([]);
const revisionsLoading = ref(false);
const restoringRevision = ref(false);

const initialLoading = ref(Boolean(id.value));
const savingDraft = ref(false);
const savingPublish = ref(false);
let loadSeq = 0;
const initialSnapshot = ref('');

function snapshot() {
  return JSON.stringify({
    title: title.value, content: content.value, excerpt: excerpt.value,
    category: category.value, tags: tags.value, isSticky: isSticky.value,
    publishType: publishType.value, publishDate: publishDate.value,
  });
}

const isDirty = computed(() => initialSnapshot.value !== snapshot());
const { allowLeave } = useUnsavedChanges(isDirty);

const statusLabel = computed(() =>
  publishType.value === 'scheduled' ? '定时发布' : isPublished.value ? '已发布' : '草稿'
);
const statusTone = computed(() =>
  publishType.value === 'scheduled' ? 'info' : isPublished.value ? 'success' : 'neutral'
);

function fillForm(p) {
  postId.value = p?.id || null;
  title.value = p?.title || '';
  content.value = p?.content || '';
  excerpt.value = p?.excerpt || '';
  category.value = p?.category || '';
  tags.value = Array.isArray(p?.tags) ? [...p.tags] : normalizeTagNames(p?.tags);
  isPublished.value = p?.status === 'published';
  isSticky.value = Boolean(p?.sticky);
  publishType.value = p?.status === 'future' ? 'scheduled' : 'now';
  publishDate.value = p?.publishDate ? toDateTimeInputValue(p.publishDate, timeZone.value) : '';
  createdAtLabel.value = formatDateTime(p?.createdAt, timeZone.value);
  updatedAtLabel.value = formatDateTime(p?.updatedAt, timeZone.value);
  initialSnapshot.value = snapshot();
}

async function loadForRoute(targetId) {
  const seq = ++loadSeq;
  if (!targetId) {
    fillForm(null);
    initialLoading.value = false;
    return;
  }
  initialLoading.value = true;
  try {
    const fetched = await postsStore.fetchEntity(targetId, { force: true });
    if (seq !== loadSeq) return;
    if (!fetched) {
      showToast('文章不存在或已被删除', 'error');
      allowLeave();
      router.replace('/admin/posts');
      return;
    }
    fillForm(fetched);
  } catch (err) {
    if (seq === loadSeq) showToast(err.message || '文章加载失败', 'error');
  } finally {
    if (seq === loadSeq) initialLoading.value = false;
  }
}

watch(id, (next, prev) => { if (next !== prev) loadForRoute(next); });
loadForRoute(id.value);
onMounted(() => {
  taxonomyStore.ensureCategories();
  taxonomyStore.ensureTags();
});

const addTagValue = (raw) => {
  const value = String(raw || '').trim().slice(0, 40);
  if (value && !tags.value.includes(value) && tags.value.length < 30) tags.value = [...tags.value, value];
  newTag.value = '';
};

const handleTagKeydown = (e) => {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    addTagValue(newTag.value);
  } else if (e.key === 'Backspace' && !newTag.value && tags.value.length) {
    tags.value = tags.value.slice(0, -1);
  }
};

const tagSuggestions = computed(() =>
  (taxonomyStore.tags || []).map((tag) => tag.name).filter((name) => name && !tags.value.includes(name)).slice(0, 8)
);

// 正文字数（按中文字符 + 英文单词折算），兼容 Markdown 原文与旧 HTML
const wordCount = computed(() => markdownStats(content.value).words);

function handleEditorKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (!savingDraft.value && !savingPublish.value) persist('draft');
  }
}

onMounted(() => document.addEventListener('keydown', handleEditorKeydown));
onBeforeUnmount(() => document.removeEventListener('keydown', handleEditorKeydown));

async function persist(mode) {
  const plainText = contentToPlainText(content.value);
  if (mode === 'publish') {
    if (!title.value.trim()) { await alert('请输入文章标题', 'warning'); return; }
    if (!plainText) { await alert('请输入文章内容后再发布', 'warning'); return; }
    if (publishType.value === 'scheduled' && !publishDate.value) { await alert('请选择定时发布时间', 'warning'); return; }
  }

  const busyFlag = mode === 'draft' ? savingDraft : savingPublish;
  busyFlag.value = true;
  const status = mode === 'draft'
    ? 'draft'
    : publishType.value === 'scheduled'
      ? 'future'
      : 'published';

  const payload = {
    title: title.value.trim() || '未命名草稿',
    content: content.value || '',
    excerpt: excerpt.value.trim() || (plainText ? `${plainText.slice(0, 100)}${plainText.length > 100 ? '…' : ''}` : ''),
    status,
    publishDate: status === 'future' ? publishDate.value : null,
    category: category.value || '未分类',
    tags: [...tags.value],
    sticky: isSticky.value,
  };

  try {
    const saved = postId.value
      ? await postsStore.updatePost(postId.value, payload)
      : await postsStore.createPost(payload);
    const nextId = saved?.id || postId.value;
    postId.value = nextId;
    isPublished.value = status === 'published';
    fillForm({ ...payload, ...saved, id: nextId, status, publishDate: saved?.publish_date || saved?.publishDate });
    allowLeave();
    showToast(status === 'draft' ? '草稿已保存' : status === 'future' ? '已设置定时发布' : '文章已发布', 'success');
    if (String(route.params.id || '') !== String(nextId)) {
      router.replace(`/admin/posts/${nextId}/edit`);
    } else {
      router.push('/admin/posts');
    }
  } catch (err) {
    showToast(err.message || '保存失败，请稍后重试', 'error');
  } finally {
    busyFlag.value = false;
  }
}

const loadRevisions = async () => {
  if (!postId.value) return;
  revisionsLoading.value = true;
  try {
    const response = await revisionsAPI.listForPost(postId.value);
    revisions.value = response.data || [];
    if (!selectedRevision.value && revisions.value.length) selectedRevision.value = revisions.value[0];
  } catch (err) {
    revisions.value = [];
    showToast(err.message || '加载修订记录失败', 'error');
  } finally {
    revisionsLoading.value = false;
  }
};

const openRevisions = () => {
  selectedRevision.value = null;
  showRevisions.value = true;
  loadRevisions();
};

const handleRestoreRevision = async (revision) => {
  const confirmed = await confirm({
    title: '恢复到此版本',
    message: `将把标题与正文回滚到 ${formatDateTime(revision.createdAt, timeZone.value)} 的版本。当前内容会先自动留档，可再次回滚。`,
    confirmText: '恢复此版本',
  });
  if (!confirmed) return;

  restoringRevision.value = true;
  try {
    const response = await revisionsAPI.restore(revision.id);
    const restored = response.data;
    if (restored) {
      fillForm(restored);
      postsStore.patchLocal(restored.id, restored);
    }
    showRevisions.value = false;
    selectedRevision.value = null;
    showToast('已恢复到所选版本', 'success');
  } catch (err) {
    showToast(err.message || '恢复失败', 'error');
  } finally {
    restoringRevision.value = false;
  }
};

const sanitizedRevisionContent = computed(() => sanitizeHtml(selectedRevision.value?.content));
</script>

<template>
  <div class="admin-container">
    <div class="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
      <div class="flex min-w-0 items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="返回文章列表" :icon-left="ArrowLeft" @click="router.push('/admin/posts')" />
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="text-xl font-semibold tracking-tight text-fg sm:text-2xl">{{ postId ? '编辑文章' : '新建文章' }}</h1>
            <StatusBadge :tone="statusTone" dot>{{ statusLabel }}</StatusBadge>
            <span v-if="isDirty && !initialLoading" class="text-xs text-warning">有未保存更改</span>
          </div>
          <p class="mt-1 text-xs text-muted">
            Markdown 格式 · 保存自动生成修订快照 · 约 {{ wordCount }} 字 · Ctrl/⌘ + S 保存草稿
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button v-if="postId" variant="outline" size="sm" :icon-left="History" @click="openRevisions">修订记录</Button>
        <Button variant="outline" size="sm" :icon-left="Eye" @click="showPreview = true">预览</Button>
        <Button variant="secondary" size="sm" :icon-left="Save" :loading="savingDraft" :disabled="savingPublish" @click="persist('draft')">保存草稿</Button>
        <Button size="sm" :icon-left="Save" :loading="savingPublish" :disabled="savingDraft" @click="persist('publish')">
          {{ publishType === 'scheduled' ? '设定时发布' : isPublished ? '更新发布' : '发布文章' }}
        </Button>
      </div>
    </div>

    <LoadingState v-if="initialLoading" type="skeleton" :skeleton-rows="4" />

    <div v-else class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="min-w-0 space-y-5">
        <div class="surface-card p-4 sm:p-6">
          <label for="post-title-input" class="sr-only">文章标题</label>
          <input
            id="post-title-input"
            v-model="title"
            type="text"
            placeholder="输入文章标题…"
            class="mb-5 w-full rounded-lg border-0 bg-transparent px-0 py-1 text-2xl font-semibold tracking-tight text-fg placeholder:text-muted/45 focus:outline-none focus:ring-0 focus-visible:outline-none sm:text-[32px]"
          />
          <MarkdownEditor v-model:value="content" />
        </div>
      </div>

      <aside class="space-y-5 xl:sticky xl:top-20" aria-label="文章发布设置">
        <section class="surface-card p-5">
          <h2 class="text-sm font-semibold text-fg">发布设置</h2>
          <div class="mt-4 space-y-4">
            <fieldset>
              <legend class="mb-2 text-xs font-medium text-muted">发布方式</legend>
              <div class="grid grid-cols-2 gap-2">
                <label class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors" :class="publishType === 'now' ? 'border-accent/50 bg-accent/8 text-accent' : 'border-line text-fg hover:bg-surface-2'">
                  <input v-model="publishType" type="radio" value="now" class="accent-accent" />立即发布
                </label>
                <label class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors" :class="publishType === 'scheduled' ? 'border-accent/50 bg-accent/8 text-accent' : 'border-line text-fg hover:bg-surface-2'">
                  <input v-model="publishType" type="radio" value="scheduled" class="accent-accent" />定时发布
                </label>
              </div>
            </fieldset>

            <div v-if="publishType === 'scheduled'">
              <label for="publish-date-input" class="mb-1.5 block text-xs font-medium text-fg">发布时间（站点时区）</label>
              <Input id="publish-date-input" v-model="publishDate" type="datetime-local" required />
            </div>

            <Switch v-model="isSticky" label="置顶文章" description="在文章列表与首页优先展示" />

            <dl class="space-y-2 border-t border-line pt-3 text-xs text-muted">
              <div class="flex justify-between gap-3"><dt>作者</dt><dd class="font-medium text-fg">{{ authStore.user?.username || '—' }}</dd></div>
              <div v-if="createdAtLabel" class="flex justify-between gap-3"><dt>创建于</dt><dd class="tabular-nums">{{ createdAtLabel }}</dd></div>
              <div v-if="updatedAtLabel" class="flex justify-between gap-3"><dt>更新于</dt><dd class="tabular-nums">{{ updatedAtLabel }}</dd></div>
            </dl>
          </div>
        </section>

        <section class="surface-card p-5">
          <h2 class="text-sm font-semibold text-fg">分类与标签</h2>
          <div class="mt-4 space-y-4">
            <div>
              <label for="post-category-select" class="mb-1.5 block text-xs font-medium text-muted">分类</label>
              <Select id="post-category-select" v-model="category">
                <option value="">默认（未分类）</option>
                <option v-for="cat in taxonomyStore.categories || []" :key="cat.id || cat.name" :value="cat.name || cat">{{ cat.name || cat }}</option>
              </Select>
            </div>

            <div>
              <label for="tag-input" class="mb-1.5 block text-xs font-medium text-muted">标签（回车添加）</label>
              <div v-if="tags.length" class="mb-2.5 flex flex-wrap gap-1.5">
                <span v-for="tag in tags" :key="tag" class="inline-flex items-center gap-1 rounded-full bg-accent/10 py-0.5 pl-2.5 pr-1 text-xs font-medium text-accent">
                  {{ tag }}
                  <button type="button" class="grid h-5 w-5 place-items-center rounded-full hover:bg-accent/15" :aria-label="`移除标签 ${tag}`" @click="tags = tags.filter((t) => t !== tag)">
                    <X class="h-3 w-3" />
                  </button>
                </span>
              </div>
              <Input id="tag-input" v-model="newTag" placeholder="输入标签名后按回车" @keydown="handleTagKeydown" @blur="newTag.trim() && addTagValue(newTag)" />
              <div v-if="tagSuggestions.length" class="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span class="text-[11px] text-muted">常用：</span>
                <button
                  v-for="name in tagSuggestions"
                  :key="name"
                  type="button"
                  class="inline-flex items-center gap-0.5 rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted hover:bg-accent/10 hover:text-accent"
                  @click="addTagValue(name)"
                >
                  <Plus class="h-2.5 w-2.5" />{{ name }}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section class="surface-card p-5">
          <label for="post-excerpt-input" class="block text-sm font-semibold text-fg">文章摘要</label>
          <p class="mt-1 text-xs text-muted">留空时自动根据正文生成</p>
          <Textarea id="post-excerpt-input" v-model="excerpt" class="mt-3" rows="4" placeholder="用一两句话概括这篇文章…" />
          <p class="mt-1.5 text-right text-[11px] text-muted tabular-nums">{{ excerpt.length }} 字</p>
        </section>

        <PluginSlot name="postEditorSidebar" :title="title" :content="content" :excerpt="excerpt" :tags="tags" />
      </aside>
    </div>

    <ContentPreview v-if="showPreview" :content="content" :title="title" type="article" @close="showPreview = false" />

    <Drawer :open="showRevisions" title="修订历史" size="lg" @close="showRevisions = false; selectedRevision = null">
      <div v-if="revisionsLoading" class="py-12 text-center text-sm text-muted">正在加载修订…</div>
      <div v-else-if="!revisions.length" class="py-12 text-center text-sm text-muted">暂无修订记录。修改正文并保存后会自动生成快照。</div>
      <div v-else class="grid gap-5 sm:grid-cols-[15rem_minmax(0,1fr)]">
        <div class="space-y-1.5 sm:border-r sm:border-line sm:pr-4">
          <button
            v-for="revision in revisions"
            :key="revision.id"
            type="button"
            class="w-full rounded-xl px-3 py-2.5 text-left transition-colors"
            :class="selectedRevision?.id === revision.id ? 'bg-accent/10 text-accent' : 'text-fg hover:bg-surface-2'"
            @click="selectedRevision = revision"
          >
            <span class="block truncate text-xs font-medium">{{ revision.title || '无标题' }}</span>
            <span class="mt-1 flex items-center gap-1 text-[11px] text-muted">
              <Clock class="h-3 w-3" />{{ formatDateTime(revision.createdAt, timeZone) }}
            </span>
          </button>
        </div>

        <div v-if="selectedRevision" class="min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div class="min-w-0">
              <h3 class="truncate text-base font-semibold text-fg">{{ selectedRevision.title }}</h3>
              <p class="mt-1 text-xs text-muted">{{ selectedRevision.author || '—' }} · {{ formatDateTime(selectedRevision.createdAt, timeZone) }}</p>
            </div>
            <Button size="sm" :loading="restoringRevision" :icon-left="RotateCcw" @click="handleRestoreRevision(selectedRevision)">恢复此版本</Button>
          </div>
          <!-- eslint-disable-next-line vue/no-v-html —— sanitizedRevisionContent 已过白名单净化 -->
          <div class="rich-text mt-4 text-sm" v-html="sanitizedRevisionContent" />
        </div>
      </div>
    </Drawer>
  </div>
</template>
