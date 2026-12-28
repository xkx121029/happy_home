<script setup>
/**
 * 图片灯箱：正文图片来自裸 HTML，用事件委托接管点击，而不是给每张图挂监听 ——
 * 正文重渲染后监听依然有效，不需要重新绑定。
 */
import { X } from 'lucide-vue-next';
import { useDialogFocus } from '~/composables/useDialogFocus';

const viewing = ref(null);
const panelRef = ref(null);
useDialogFocus(computed(() => Boolean(viewing.value)), panelRef, () => { viewing.value = null; });

function onRootClick(event) {
  const target = event.target;
  if (!(target instanceof HTMLImageElement)) return;
  event.preventDefault();
  viewing.value = { src: target.currentSrc || target.src, alt: target.alt || '' };
}

let root = null;

onMounted(() => {
  root = document.querySelector('.rich-text');
  if (!root) return;
  root.addEventListener('click', onRootClick);
  root.classList.add('hh-lightbox-enabled');
});

onBeforeUnmount(() => {
  if (!root) return;
  root.removeEventListener('click', onRootClick);
  root.classList.remove('hh-lightbox-enabled');
});


</script>

<template>
  <!-- 遮罩刻意用纯黑而不是语义 token：它是一个压暗底，明暗模式下都该是暗的。
       图上的文字同理用白色，跟随主题反而会在暗色模式下变成深色字压深色底。 -->
  <div
    v-if="viewing"
    class="fixed inset-0 z-modal flex items-center justify-center bg-black/80 p-4"
    role="dialog"
    aria-modal="true"
    aria-label="查看大图"
    @click="viewing = null"
  >
    <button
      type="button"
      aria-label="关闭"
      class="absolute right-4 top-4 rounded-lg p-2 text-white/70 transition-colors duration-100 hover:text-white"
      @click="viewing = null"
    >
      <X class="w-5 h-5" />
    </button>
    <div ref="panelRef" tabindex="-1" class="outline-none">
    <img
      :src="viewing.src"
      :alt="viewing.alt"
      class="max-h-full max-w-full rounded-lg object-contain"
      @click.stop
    />
    </div>
  </div>
</template>
