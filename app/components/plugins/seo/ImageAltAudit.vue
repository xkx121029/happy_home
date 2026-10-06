<script setup>
/**
 * 图片替代文本检查（编辑器侧栏）。点一条跳到编辑器里对应的那张图并高亮。
 */
import { AlertTriangle, Check, ImageOff } from 'lucide-vue-next';

const props = defineProps({ content: { type: String, default: '' } });

/** 从编辑器里的 HTML 串取出所有图片的 src / alt。 */
const images = computed(() => {
  if (!props.content) return [];
  const doc = new DOMParser().parseFromString(String(props.content), 'text/html');
  return [...doc.querySelectorAll('img')].map((img, index) => ({
    index,
    src: img.getAttribute('src') || '',
    alt: (img.getAttribute('alt') || '').trim(),
  }));
});

const missing = computed(() => images.value.filter((image) => !image.alt));

/** 只留文件名，完整 URL 太长会把这一栏撑破。 */
function fileNameOf(src) {
  if (!src) return '（没有图片地址）';
  try {
    const path = new URL(src, window.location.origin).pathname;
    return decodeURIComponent(path.split('/').pop() || src);
  } catch {
    return src;
  }
}

// 点一条跳到编辑器里对应的那张图。用 [contenteditable="true"] 定位编辑器 ——
// 那是浏览器自己维护的属性，不依赖某个 class 名，改动编辑器样式也不会失效。
const locate = (index) => {
  const target = document.querySelectorAll('[contenteditable="true"] img')[index];
  if (!target) return;
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const previous = target.style.outline;
  target.style.outline = '2px solid rgb(var(--c-accent))';
  target.style.outlineOffset = '2px';
  window.setTimeout(() => {
    target.style.outline = previous;
    target.style.outlineOffset = '';
  }, 1200);
};
</script>

<template>
  <div class="rounded-xl border border-line bg-surface p-6 shadow-sm">
    <h3 class="mb-1 flex items-center gap-2 font-semibold text-fg">
      <ImageOff class="w-4 h-4 text-muted" />
      图片替代文本
      <span class="text-xs font-normal text-muted">
        {{ images.length - missing.length }} / {{ images.length }} 有 alt
      </span>
    </h3>
    <p class="mb-4 text-xs text-muted">
      alt 是读屏软件与图片加载失败时读者唯一能拿到的信息，也是搜索引擎判断图片内容的依据。
    </p>

    <p v-if="images.length === 0" class="text-sm text-muted">正文里还没有图片。</p>
    <p v-else-if="missing.length === 0" class="flex items-center gap-1.5 text-sm text-success">
      <Check class="w-4 h-4" />
      所有图片都写了 alt
    </p>
    <ul v-else class="space-y-1.5">
      <li v-for="image in missing" :key="`${image.index}-${image.src}`">
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-muted transition-colors duration-100 hover:bg-surface-2 hover:text-fg"
          @click="locate(image.index)"
        >
          <AlertTriangle class="w-3.5 h-3.5 shrink-0 text-warning" />
          <span class="shrink-0 text-xs tabular-nums">第 {{ image.index + 1 }} 张</span>
          <span class="min-w-0 flex-1 truncate">{{ fileNameOf(image.src) }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
