<script setup>
/**
 * 悬浮分享条：滚过开头才出现，平台与样式沿用「设置 → 社交分享」，不另配一套。
 */
import { useSiteSettings } from '~/composables/useSiteSettings';
import SocialShare from '~/components/SocialShare.vue';

const props = defineProps({ post: { type: Object, default: null } });

const { settings } = useSiteSettings();

const visible = ref(false);

let frame = 0;
const update = () => {
  frame = 0;
  visible.value = window.scrollY > 400;
};
const onScroll = () => {
  if (!frame) frame = window.requestAnimationFrame(update);
};

onMounted(() => {
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
  if (frame) window.cancelAnimationFrame(frame);
});

const shareConfig = computed(() => ({
  enabled: true,
  platforms: ['wechat', 'weibo', 'qq', 'qzone', 'facebook', 'twitter', 'linkedin'],
  style: 'circle',
  ...(settings.value?.socialShare || {}),
}));

const url = computed(() =>
  `${settings.value?.siteUrl || window.location.origin}/posts/${props.post?.id}`
);
</script>

<template>
  <!-- 不加带边框的容器：SocialShare 自己带一层外边距，套进有底色的盒子里
       会在按钮上方留出一条空白。它自己的按钮本来就是圆的、带底色，
       直接浮在页面上就够清楚。 -->
  <div v-if="post?.title && visible && shareConfig.enabled !== false" class="hh-no-print fixed bottom-6 left-1/2 z-40 hidden -translate-x-1/2 lg:block">
    <SocialShare
      :url="url"
      :title="post.title"
      :excerpt="post.excerpt"
      :enabled-platforms="shareConfig.platforms"
      :style-name="shareConfig.style"
      size="small"
      :show-label="false"
    />
  </div>
</template>
