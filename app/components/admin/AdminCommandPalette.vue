<script setup>
import { Search, ArrowRight, CornerDownLeft, FilePlus2, FileText, FolderOpen } from 'lucide-vue-next';
import Dialog from '~/components/ui/Dialog.vue';
import { useUiStore } from '~/stores/ui';
import { ADMIN_NAV_GROUPS, ADMIN_FOOTER_ITEMS } from '~/routes/paths';
import { ADMIN_ICONS } from '~/lib/adminIcons';
import { postsAPI } from '~/services/api';

const ui = useUiStore();
const router = useRouter();

const query = ref('');
const activeIndex = ref(0);
const remotePosts = ref([]);
const searching = ref(false);
let debounceTimer = null;
let searchSeq = 0;

const staticCommands = [
  { id: 'new-post', label: '新建文章', hint: '快速创建', icon: FilePlus2, to: '/admin/posts/new' },
  { id: 'new-page', label: '新建页面', hint: '快速创建', icon: FolderOpen, to: '/admin/pages/new' },
  ...ADMIN_NAV_GROUPS.flatMap((group) =>
    group.items.map((item) => ({
      id: `nav-${item.id}`,
      label: item.label,
      hint: group.label,
      icon: ADMIN_ICONS[item.icon],
      to: item.path,
    }))
  ),
  ...ADMIN_FOOTER_ITEMS.filter((item) => !item.external).map((item) => ({
    id: `footer-${item.id}`,
    label: item.label,
    hint: '帮助',
    icon: ADMIN_ICONS[item.icon],
    to: item.path,
  })),
];

const filteredStatic = computed(() => {
  const keyword = query.value.trim().toLowerCase();
  if (!keyword) return staticCommands.slice(0, 10);
  return staticCommands.filter(
    (item) => item.label.toLowerCase().includes(keyword) || item.hint.toLowerCase().includes(keyword)
  ).slice(0, 8);
});

const results = computed(() => [
  ...filteredStatic.value,
  ...remotePosts.value.map((post) => ({
    id: `post-${post.id}`,
    label: post.title || '无标题文章',
    hint: `文章 · ${post.status === 'published' ? '已发布' : post.status === 'future' ? '定时' : '草稿'}`,
    icon: FileText,
    to: `/admin/posts/${post.id}/edit`,
  })),
]);

watch(query, (value) => {
  activeIndex.value = 0;
  clearTimeout(debounceTimer);
  const keyword = value.trim();
  searchSeq += 1;
  const seq = searchSeq;

  if (!keyword) {
    remotePosts.value = [];
    searching.value = false;
    return;
  }

  debounceTimer = setTimeout(async () => {
    searching.value = true;
    try {
      const res = await postsAPI.getPage({ search: keyword, page: 1, perPage: 5 });
      if (seq !== searchSeq) return;
      remotePosts.value = res?.data || [];
    } catch {
      if (seq === searchSeq) remotePosts.value = [];
    } finally {
      if (seq === searchSeq) searching.value = false;
    }
  }, 220);
});

watch(results, () => {
  if (activeIndex.value >= results.value.length) activeIndex.value = Math.max(0, results.value.length - 1);
});

onBeforeUnmount(() => clearTimeout(debounceTimer));

function go(item) {
  if (!item) return;
  ui.closeCommandPalette();
  router.push(item.to);
}

function handleInputKeydown(event) {
  const count = results.value.length;
  if (event.key === 'ArrowDown' && count) {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % count;
  } else if (event.key === 'ArrowUp' && count) {
    event.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + count) % count;
  } else if (event.key === 'Enter') {
    event.preventDefault();
    go(results.value[activeIndex.value] || filteredStatic.value[0]);
  }
}
</script>

<template>
  <Dialog :open="ui.commandPaletteOpen" size="lg" :show-close="false" @close="ui.closeCommandPalette()">
    <div class="-mx-5 -my-5 sm:-mx-6 sm:-my-6">
      <div class="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <Search class="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
        <input
          v-model="query"
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls="command-results"
          :aria-activedescendant="results[activeIndex] ? `cmd-${results[activeIndex].id}` : undefined"
          aria-label="搜索命令、文章或页面"
          placeholder="输入功能名称或文章关键词…"
          class="h-10 min-w-0 flex-1 border-0 bg-transparent px-0 text-[15px] text-fg placeholder:text-muted/70 focus:outline-none focus-visible:outline-none"
          data-autofocus
          @keydown="handleInputKeydown"
        />
        <kbd class="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">ESC</kbd>
      </div>

      <div class="max-h-[58vh] overflow-y-auto scrollbar-thin p-2.5">
        <p class="px-2.5 pb-2 pt-1 text-[11px] font-medium text-muted">
          {{ query.trim() ? '搜索结果' : '快速导航与常用操作' }}
          <span v-if="searching" class="ml-2 text-accent">搜索中…</span>
        </p>

        <ul id="command-results" role="listbox" aria-label="可选命令">
          <li
            v-for="(item, index) in results"
            :id="`cmd-${item.id}`"
            :key="item.id"
            role="option"
            :aria-selected="index === activeIndex"
          >
            <button
              type="button"
              class="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors"
              :class="index === activeIndex ? 'bg-accent/10 text-accent' : 'text-fg hover:bg-surface-2'"
              @mouseenter="activeIndex = index"
              @click="go(item)"
            >
              <span
                class="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
                :class="index === activeIndex ? 'bg-accent/15 text-accent' : 'bg-surface-2 text-muted'"
              >
                <component :is="item.icon || ArrowRight" class="h-4 w-4" aria-hidden="true" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{{ item.label }}</span>
                <span class="block text-xs text-muted">{{ item.hint }}</span>
              </span>
              <CornerDownLeft v-if="index === activeIndex" class="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            </button>
          </li>
        </ul>

        <p v-if="!results.length && !searching" class="px-3 py-10 text-center text-sm text-muted">
          没有找到与「{{ query }}」匹配的功能或文章
        </p>
      </div>

      <div class="flex items-center justify-between border-t border-line bg-surface-2/40 px-5 py-2.5 text-[11px] text-muted">
        <div class="flex items-center gap-3">
          <span>↑↓ 选择</span>
          <span>↵ 打开</span>
        </div>
        <span class="hidden items-center gap-1 sm:flex"><Search class="h-3 w-3" /> 全局快捷检索</span>
      </div>
    </div>
  </Dialog>
</template>
