<script setup>
import { Link2, Check, Share2, ExternalLink } from 'lucide-vue-next';
import Dialog from '~/components/ui/Dialog.vue';
import Button from '~/components/ui/Button.vue';

const props = defineProps({
  url: { type: String, required: true },
  title: { type: String, default: '' },
  excerpt: { type: String, default: '' },
  enabledPlatforms: { type: Array, default: () => ['wechat', 'weibo', 'qq', 'qzone', 'facebook', 'twitter', 'linkedin'] },
  styleName: { type: String, default: 'circle' },
  showLabel: { type: Boolean, default: false },
  size: { type: String, default: 'medium' },
  position: { type: String, default: 'bottom' },
});

// 使用品牌强调色作悬停提示；品牌色不参与界面语义色阶
const sharePlatforms = {
  wechat: { name: '微信', icon: Share2, color: '#07c160' },
  weibo: {
    name: '微博', icon: Share2, color: '#e6162d',
    getUrl: (url, title) => `https://service.weibo.com/share/share.php?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`,
  },
  qq: {
    name: 'QQ', icon: Share2, color: '#1296db',
    getUrl: (url, title) => `https://connect.qq.com/widget/shareqq/index.html?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`,
  },
  qzone: {
    name: 'QQ空间', icon: Share2, color: '#ffc107',
    getUrl: (url, title, excerpt) => `https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(excerpt)}`,
  },
  facebook: {
    name: 'Facebook', icon: ExternalLink, color: '#1877f2',
    getUrl: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  twitter: {
    name: 'X / Twitter', icon: ExternalLink, color: '#1da1f2',
    getUrl: (url, title) => `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
  },
  linkedin: {
    name: 'LinkedIn', icon: ExternalLink, color: '#0a66c2',
    getUrl: (url, title) => `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`,
  },
};

defineExpose({ sharePlatforms });

const copied = ref(false);
// 悬停气泡与点击弹窗拆开：此前共用 showQR 导致悬停直接弹全屏遮罩、移开鼠标又关闭
const hoverPlatform = ref(null);
const wechatModalOpen = ref(false);

let copiedTimer = null;
onBeforeUnmount(() => clearTimeout(copiedTimer));

const handleShare = (platform) => {
  const info = sharePlatforms[platform];
  if (!info) return;
  if (platform === 'wechat') {
    hoverPlatform.value = null;
    wechatModalOpen.value = true;
    return;
  }
  window.open(info.getUrl(props.url, props.title, props.excerpt), '_blank', 'noopener,noreferrer,width=640,height=520');
};

const handleCopyLink = async () => {
  try {
    await navigator.clipboard.writeText(props.url);
  } catch {
    const input = document.createElement('input');
    input.value = props.url;
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    input.remove();
  }
  copied.value = true;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => { copied.value = false; }, 2000);
};

const sizeClasses = { small: 'w-8 h-8', medium: 'w-10 h-10', large: 'w-12 h-12' };
const iconSizes = { small: 'w-4 h-4', medium: 'w-4.5 h-4.5', large: 'w-5 h-5' };
const qrCodeUrl = computed(() =>
  props.url ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=12&data=${encodeURIComponent(props.url)}` : ''
);
</script>

<template>
  <div :class="position === 'top' ? 'mb-2' : ''">
    <div class="flex flex-wrap items-center gap-2.5">
      <span v-if="showLabel" class="mr-1 text-sm text-muted">分享到：</span>

      <div
        v-for="platform in enabledPlatforms"
        v-show="sharePlatforms[platform]"
        :key="platform"
        class="relative"
      >
        <button
          v-if="sharePlatforms[platform]"
          type="button"
          class="group flex items-center justify-center border border-line bg-surface text-muted transition-all duration-150 hover:-translate-y-0.5 hover:border-accent/40 hover:bg-surface-2 hover:text-fg focus-visible:z-10"
          :class="[sizeClasses[size], styleName === 'circle' ? 'rounded-full' : 'rounded-xl']"
          :title="`分享到${sharePlatforms[platform].name}`"
          :aria-label="`分享到${sharePlatforms[platform].name}`"
          @click="handleShare(platform)"
          @mouseenter="platform === 'wechat' && (hoverPlatform = 'wechat')"
          @mouseleave="hoverPlatform = null"
          @focus="platform === 'wechat' && (hoverPlatform = 'wechat')"
          @blur="hoverPlatform = null"
        >
          <component
            :is="sharePlatforms[platform].icon"
            :class="iconSizes[size]"
            class="transition-colors"
          />
        </button>

        <!-- 纯悬停/聚焦预览气泡：不再渲染全屏遮罩 -->
        <div
          v-if="platform === 'wechat' && hoverPlatform === 'wechat' && !wechatModalOpen"
          class="absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 rounded-xl border border-line bg-surface p-2 shadow-lg"
          aria-hidden="true"
        >
          <img :src="qrCodeUrl" alt="" width="128" height="128" class="h-32 w-32 rounded-md" loading="lazy" />
          <p class="mt-1 whitespace-nowrap text-center text-[11px] text-muted">点击放大，扫码分享</p>
        </div>
      </div>

      <button
        type="button"
        class="group flex items-center justify-center border border-line bg-surface transition-all duration-150 hover:-translate-y-0.5 hover:border-accent/40 hover:bg-surface-2"
        :class="[sizeClasses[size], styleName === 'circle' ? 'rounded-full' : 'rounded-xl']"
        :title="copied ? '已复制链接' : '复制链接'"
        :aria-label="copied ? '链接已复制' : '复制文章链接'"
        @click="handleCopyLink"
      >
        <Check v-if="copied" :class="iconSizes[size]" class="text-success" />
        <Link2 v-else :class="iconSizes[size]" class="text-muted transition-colors group-hover:text-accent" />
      </button>
      <span v-if="copied" class="text-xs font-medium text-success" role="status">链接已复制</span>
    </div>

    <Dialog :open="wechatModalOpen" title="微信扫码分享" description="使用微信「扫一扫」读取下方二维码" size="sm" @close="wechatModalOpen = false">
      <div class="text-center">
        <div class="mx-auto inline-block rounded-2xl border border-line bg-white p-3 shadow-xs">
          <img :src="qrCodeUrl" alt="文章分享二维码" width="220" height="220" class="h-52 w-52 rounded-lg" />
        </div>
        <p class="mt-3 text-xs text-muted">二维码内容：{{ url }}</p>
      </div>
      <template #footer>
        <div class="flex justify-end"><Button variant="outline" @click="wechatModalOpen = false">关闭</Button></div>
      </template>
    </Dialog>
  </div>
</template>
