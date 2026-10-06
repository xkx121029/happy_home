<script setup>
/**
 * 继续上次阅读：进度存本地、只保留 30 篇，刻意不自动跳转。
 */
import { Bookmark } from 'lucide-vue-next';
import { usePluginConfig } from '~/composables/usePlugins';
import { STORAGE_KEYS, readJson, writeJson } from '~/lib/storage';

const props = defineProps({ post: { type: Object, default: null }, pluginId: String });

const config = usePluginConfig(props.pluginId);
const threshold = computed(() => Number(config.minProgress) || 15);

const postKey = computed(() => (props.post?.id ? `post:${props.post.id}` : null));

/** 进度表最多保留这么多篇，避免 localStorage 无限增长。 */
const POSITION_LIMIT = 30;

const saved = ref(null);

onMounted(() => {
  if (!postKey.value) {
    saved.value = null;
    return;
  }
  const table = readJson(STORAGE_KEYS.readingPositions, {}) || {};
  const item = table[postKey.value];
  const percent = Number(item?.percent);
  // 读得太少（还没进入正文）或已读完（不需要续读）都不提示
  saved.value = percent >= threshold.value && percent < 95 ? { percent } : null;
});

let frame = 0;
// 上次写盘的进度。滚动事件每帧都会来，但进度只在滚过约 1% 时才变 ——
// 不做这个判断的话，读一篇长文会在 localStorage 上写上千次，
// 而 localStorage 的写入是同步的，会把滚动卡出明显的掉帧。
let lastPercent = -1;

const save = (force = false) => {
  frame = 0;
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  if (scrollable <= 0) return;

  const percent = Math.round(Math.min(Math.max(window.scrollY / scrollable, 0), 1) * 100);
  if (!force && percent === lastPercent) return;
  lastPercent = percent;

  const table = readJson(STORAGE_KEYS.readingPositions, {}) || {};
  table[postKey.value] = { percent, at: Date.now() };
  const recent = Object.entries(table)
    .sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0))
    .slice(0, POSITION_LIMIT);
  writeJson(STORAGE_KEYS.readingPositions, Object.fromEntries(recent));
};

const onScroll = () => {
  if (!frame) frame = window.requestAnimationFrame(() => save());
};

onMounted(() => {
  if (!postKey.value) return;
  lastPercent = -1;
  window.addEventListener('scroll', onScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
  if (frame) window.cancelAnimationFrame(frame);
  // 离开页面时补记一次，否则「读到一半就点走」这种情况永远存不下来
  if (postKey.value) save(true);
});

const resume = () => {
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo({ top: (saved.value.percent / 100) * scrollable, behavior: 'smooth' });
};
</script>

<template>
  <button
    v-if="saved"
    type="button"
    class="mb-4 flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-muted transition-colors duration-100 hover:text-fg"
    @click="resume"
  >
    <Bookmark class="w-4 h-4" />
    继续上次阅读（读到 {{ saved.percent }}%）
  </button>
</template>
