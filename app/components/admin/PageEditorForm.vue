<script setup>
import { ArrowLeft, Save, Eye } from 'lucide-vue-next';
import RichTextEditor from '~/components/RichTextEditor.vue';
import ContentPreview from '~/components/ContentPreview.vue';
import Button from '~/components/ui/Button.vue';
import Input from '~/components/ui/Input.vue';
import StatusBadge from '~/components/ui/StatusBadge.vue';
import { usePagesStore } from '~/stores/pages';
import { useModal, useToast } from '~/composables/useModal';
import { useUnsavedChanges } from '~/composables/useUnsavedChanges';

const route = useRoute();
const router = useRouter();
const pagesStore = usePagesStore();
const { showToast } = useToast();
const { alert } = useModal();

const title = ref('');
const content = ref('');
const slug = ref('');
const status = ref('draft');
const showPreview = ref(false);
const pageId = ref(null);
const initialLoading = ref(Boolean(route.params.id));
const saving = ref(false);
const slugTouched = ref(false);
const initialSnapshot = ref('');
let loadSeq = 0;

const snapshot = () => JSON.stringify({ title: title.value, content: content.value, slug: slug.value, status: status.value });
const isDirty = computed(() => initialSnapshot.value !== snapshot());
const { allowLeave } = useUnsavedChanges(isDirty);

const generateSlug = (value) =>
  String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');

function fillForm(p) {
  pageId.value = p?.id || null;
  title.value = p?.title || '';
  content.value = p?.content || '';
  slug.value = p?.slug || '';
  status.value = p?.status || 'draft';
  slugTouched.value = Boolean(p?.id);
  initialSnapshot.value = snapshot();
}

async function loadForRoute(routeId) {
  const seq = ++loadSeq;
  if (!routeId) {
    fillForm(null);
    initialLoading.value = false;
    return;
  }
  initialLoading.value = true;
  try {
    const fetched = await pagesStore.fetchEntity(String(routeId), { force: true });
    if (seq !== loadSeq) return;
    if (!fetched) {
      showToast('页面不存在或已被删除', 'error');
      allowLeave();
      router.replace('/admin/pages');
      return;
    }
    fillForm(fetched);
  } catch (error) {
    if (seq === loadSeq) showToast(error.message || '页面加载失败', 'error');
  } finally {
    if (seq === loadSeq) initialLoading.value = false;
  }
}

watch(() => route.params.id, (next, prev) => { if (next !== prev) loadForRoute(next); });
loadForRoute(route.params.id);

function handleTitleInput(event) {
  title.value = event.target.value;
  if (!slugTouched.value) slug.value = generateSlug(title.value);
}

function handleSlugInput(value) {
  slugTouched.value = true;
  slug.value = String(value).replace(/\s+/g, '-');
}

const handleSave = async () => {
  if (!title.value.trim()) { await alert('请输入页面标题', 'warning'); return; }
  if (!content.value.trim()) { await alert('请输入页面内容', 'warning'); return; }
  const cleanSlug = slug.value.trim() || generateSlug(title.value);
  if (!cleanSlug) { await alert('请填写有效的 URL Slug', 'warning'); return; }

  saving.value = true;
  const payload = { title: title.value.trim(), content: content.value, slug: cleanSlug, status: status.value };
  try {
    const saved = pageId.value
      ? await pagesStore.updatePage(pageId.value, payload)
      : await pagesStore.createPage(payload);
    const nextId = saved?.id || pageId.value;
    fillForm({ ...payload, ...saved, id: nextId });
    allowLeave();
    showToast(status.value === 'published' ? '页面已保存并发布' : '页面草稿已保存', 'success');
    if (String(route.params.id || '') !== String(nextId)) router.replace(`/admin/pages/${nextId}/edit`);
    else router.push('/admin/pages');
  } catch (error) {
    showToast(error.message || '保存页面失败，请重试', 'error');
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <div class="admin-container">
    <div class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div class="flex min-w-0 items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="返回页面列表" :icon-left="ArrowLeft" @click="router.push('/admin/pages')" />
        <div>
          <div class="flex items-center gap-2.5">
            <h1 class="text-xl font-semibold tracking-tight text-fg sm:text-2xl">{{ pageId ? '编辑页面' : '新建页面' }}</h1>
            <StatusBadge :tone="status === 'published' ? 'success' : 'neutral'">{{ status === 'published' ? '已发布' : '草稿' }}</StatusBadge>
          </div>
          <p class="mt-1 text-xs text-muted">独立页面可通过固定链接直接访问</p>
        </div>
      </div>
      <div class="flex items-center gap-2.5">
        <Button variant="outline" :icon-left="Eye" @click="showPreview = true">预览</Button>
        <Button :icon-left="Save" :loading="saving" @click="handleSave">{{ status === 'published' ? '更新页面' : '保存页面' }}</Button>
      </div>
    </div>

    <LoadingState v-if="initialLoading" type="skeleton" :skeleton-rows="3" />

    <div v-else class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="surface-card p-4 sm:p-6">
        <label for="page-title-input" class="sr-only">页面标题</label>
        <input
          id="page-title-input"
          :value="title"
          type="text"
          placeholder="输入页面标题…"
          class="mb-5 w-full rounded-lg border-0 bg-transparent px-0 py-1 text-2xl font-semibold tracking-tight text-fg placeholder:text-muted/45 focus:outline-none focus:ring-0 focus-visible:outline-none sm:text-[32px]"
          @input="handleTitleInput"
        />
        <RichTextEditor v-model:value="content" />
      </div>

      <aside class="surface-card p-5 lg:sticky lg:top-20" aria-label="页面设置">
        <h2 class="text-sm font-semibold text-fg">页面设置</h2>
        <div class="mt-4 space-y-5">
          <fieldset>
            <legend class="mb-2 text-xs font-medium text-muted">发布状态</legend>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                :aria-pressed="status === 'draft'"
                class="h-9 rounded-lg text-xs font-medium transition-colors"
                :class="status === 'draft' ? 'bg-accent/12 text-accent ring-1 ring-accent/25' : 'bg-surface-2 text-muted hover:text-fg'"
                @click="status = 'draft'"
              >
                保存为草稿
              </button>
              <button
                type="button"
                :aria-pressed="status === 'published'"
                class="h-9 rounded-lg text-xs font-medium transition-colors"
                :class="status === 'published' ? 'bg-success/12 text-success ring-1 ring-success/25' : 'bg-surface-2 text-muted hover:text-fg'"
                @click="status = 'published'"
              >
                立即发布
              </button>
            </div>
          </fieldset>

          <div>
            <label for="page-slug-input" class="mb-1.5 block text-xs font-medium text-fg">URL Slug</label>
            <Input id="page-slug-input" :model-value="slug" placeholder="page-url" @update:model-value="handleSlugInput" />
            <p class="mt-2 break-all text-xs text-muted">访问地址：<span class="font-mono text-fg">/page/{{ slug || 'page-url' }}</span></p>
          </div>

          <p v-if="isDirty" class="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">当前有未保存的更改</p>
        </div>
      </aside>
    </div>

    <ContentPreview v-if="showPreview" :content="content" :title="title" type="page" @close="showPreview = false" />
  </div>
</template>
