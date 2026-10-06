<script setup>
/**
 * 社交分享按钮组。
 *
 * react 版叫 `style` 的 prop 在 Vue 里与原生 style 属性冲突，改名为 styleName。
 * 微信分享没有网页版，弹二维码；其余平台开分享窗。
 */
import { Link2, Check, Share2, ExternalLink } from 'lucide-vue-next';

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

// 使用通用图标替代不存在的社交图标
const sharePlatforms = {
  wechat: {
    name: '微信',
    icon: Share2,
    color: '#07c160',
  },
  weibo: {
    name: '微博',
    icon: Share2,
    color: '#e6162d',
    getUrl: (url, title) => `http://service.weibo.com/share/share.php?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`,
  },
  qq: {
    name: 'QQ',
    icon: Share2,
    color: '#1296db',
    getUrl: (url, title, excerpt) => `http://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(excerpt)}`,
  },
  qzone: {
    name: 'QQ空间',
    icon: Share2,
    color: '#ffc107',
    getUrl: (url, title, excerpt) => `http://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(excerpt)}`,
  },
  facebook: {
    name: 'Facebook',
    icon: ExternalLink,
    color: '#1877f2',
    getUrl: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  twitter: {
    name: 'Twitter',
    icon: ExternalLink,
    color: '#1da1f2',
    getUrl: (url, title) => `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
  },
  linkedin: {
    name: 'LinkedIn',
    icon: ExternalLink,
    color: '#0a66c2',
    getUrl: (url, title, excerpt) => `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(excerpt)}`,
  },
};

defineExpose({ sharePlatforms });

const copied = ref(false);
const showQR = ref(null);

const handleShare = (platform) => {
  const platformInfo = sharePlatforms[platform];
  if (!platformInfo) return;

  if (platform === 'wechat') {
    showQR.value = platform;
    return;
  }

  const shareUrl = platformInfo.getUrl(props.url, props.title, props.excerpt);
  window.open(shareUrl, '_blank', 'width=600,height=400');
};

const handleCopyLink = async () => {
  try {
    await navigator.clipboard.writeText(props.url);
  } catch {
    // 非 https 环境或浏览器拒绝剪贴板权限时退回 execCommand
    const input = document.createElement('input');
    input.value = props.url;
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    document.body.removeChild(input);
  }
  copied.value = true;
  setTimeout(() => {
    copied.value = false;
  }, 2000);
};

const sizeClasses = {
  small: 'w-8 h-8',
  medium: 'w-10 h-10',
  large: 'w-12 h-12',
};

const iconSizes = {
  small: 'w-4 h-4',
  medium: 'w-5 h-5',
  large: 'w-6 h-6',
};

const qrCodeUrl = computed(() =>
  props.url ? `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(props.url)}` : ''
);
</script>

<template>
  <div :class="position === 'top' ? 'mb-6' : 'mt-8'">
    <div class="flex items-center gap-3 flex-wrap">
      <span v-if="showLabel" class="text-sm text-muted mr-2">分享到：</span>

      <div v-for="platform in enabledPlatforms" :key="platform" class="relative">
        <button
          v-if="sharePlatforms[platform]"
          type="button"
          class="flex items-center justify-center bg-surface-2 hover:bg-line transition-colors group"
          :class="[sizeClasses[size], styleName === 'circle' ? 'rounded-full' : 'rounded-lg']"
          :title="sharePlatforms[platform].name"
          @click="handleShare(platform)"
          @mouseenter="platform === 'wechat' && (showQR = 'wechat')"
          @mouseleave="showQR = null"
        >
          <component
            :is="sharePlatforms[platform].icon"
            class="text-muted group-hover:text-fg transition-colors"
            :class="iconSizes[size]"
            :style="showQR === platform ? { color: sharePlatforms[platform].color } : {}"
          />
        </button>

        <!-- QR Code Tooltip for WeChat -->
        <div
          v-if="platform === 'wechat' && showQR === 'wechat'"
          class="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-surface rounded-lg shadow-lg z-10 border border-line"
        >
          <img :src="qrCodeUrl" alt="QR Code" class="w-32 h-32" />
          <p class="text-xs text-center text-muted mt-1">扫码分享到微信</p>
        </div>
      </div>

      <!-- Copy Link Button -->
      <button
        type="button"
        class="flex items-center justify-center bg-surface-2 hover:bg-line transition-colors group"
        :class="[sizeClasses[size], styleName === 'circle' ? 'rounded-full' : 'rounded-lg']"
        title="复制链接"
        @click="handleCopyLink"
      >
        <Check v-if="copied" :class="iconSizes[size]" class="text-success" />
        <Link2 v-else :class="iconSizes[size]" class="text-muted group-hover:text-fg transition-colors" />
      </button>
    </div>

    <!-- QR Code Modal for WeChat -->
    <div
      v-if="showQR === 'wechat'"
      class="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      @click="showQR = null"
    >
      <div class="bg-surface rounded-xl p-6 max-w-sm w-full mx-4" @click.stop>
        <h3 class="text-lg font-semibold text-fg mb-4 text-center">微信分享</h3>
        <div class="flex justify-center mb-4">
          <img :src="qrCodeUrl" alt="QR Code" class="w-48 h-48" />
        </div>
        <p class="text-sm text-muted text-center">使用微信扫描二维码分享</p>
        <button
          type="button"
          class="mt-4 w-full px-4 py-2 bg-surface-2 text-fg rounded-lg hover:bg-line transition-colors"
          @click="showQR = null"
        >
          关闭
        </button>
      </div>
    </div>
  </div>
</template>
