<script setup>
/**
 * 分享图兜底：只在页面没配 og:image 时补一张正文首图，
 * 绝不覆盖人工指定的分享图 —— 覆盖人工指定的东西比不补更糟。
 */
const props = defineProps({ post: { type: Object, default: null } });

/** 标记这个 og:image 标签是插件加的，卸载时要能精确删掉自己那一个。 */
const OG_OWNED = 'hhOgImage';

let ownedTag = null;

function apply() {
  ownedTag?.remove();
  ownedTag = null;

  const existing = document.querySelector('meta[property="og:image"]');
  if (existing && existing.dataset[OG_OWNED] !== '1') return;
  if (!props.post?.id) return;

  const image = document.querySelector('.rich-text img');
  const src = image?.currentSrc || image?.src;
  if (!src) return;

  let absolute;
  try {
    absolute = new URL(src, window.location.origin).href;
  } catch {
    return;
  }

  const tag = existing || document.createElement('meta');
  tag.setAttribute('property', 'og:image');
  tag.dataset[OG_OWNED] = '1';
  tag.setAttribute('content', absolute);
  if (!existing) document.head.appendChild(tag);
  ownedTag = tag;
}

watch(
  () => [props.post?.id, props.post?.content],
  () => apply(),
  { flush: 'post' }
);

onMounted(apply);
onBeforeUnmount(() => {
  // 只删自己加的那个；如果是页面本来就有的（只是被我们标记过），
  // 这里也一并清掉，下一篇文章会重新判断
  if (ownedTag?.dataset[OG_OWNED] === '1') ownedTag.remove();
  ownedTag = null;
});
</script>

<template>
  <!-- 无界面插件：挂在页面上只是为了让副作用有宿主 -->
  <div v-if="false" />
</template>
