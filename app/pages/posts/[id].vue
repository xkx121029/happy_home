<script setup>
import { ArrowLeft, Calendar, MessageSquare, Send, Share2, Clock, Tag } from 'lucide-vue-next';
import { postsAPI, commentsAPI } from '~/services/api';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useSanitize } from '~/composables/useSanitize';
import { usePublicSeo } from '~/composables/usePublicSeo';
import { formatDate, formatDateTime, estimateReadingMinutes } from '~/lib/format';
import { normalizeTagNames } from '~/lib/navigation';
import SidebarWidgets from '~/components/SidebarWidgets.vue';
import SocialShare from '~/components/SocialShare.vue';
import CommentThread from '~/components/CommentThread.vue';
import PluginSlot from '~/components/PluginSlot.vue';
import Button from '~/components/ui/Button.vue';
import { SLOTS } from '~/plugin-system/slots';
import { htmlToPlainText } from '~/lib/sanitize';

definePageMeta({ layout: 'public' });

const route = useRoute();
const requestUrl = useRequestURL();
const { settings } = useSiteSettings();
const { html: sanitizeHtml } = useSanitize();

const postId = computed(() => String(route.params.id));

// 文章与评论并发请求，互不构成串行瀑布
const [
  { data: postData, error: postError, refresh: refreshPost },
  { data: commentsData, refresh: refreshComments },
] = await Promise.all([
  useAsyncData(`post-${route.params.id}`, () => postsAPI.getById(postId.value)),
  useAsyncData(
    `post-comments-${route.params.id}`,
    () => postsAPI.getComments(postId.value),
    { default: () => ({ data: [] }) }
  ),
]);

if (postError.value || !postData.value?.data) {
  const status = Number(postError.value?.status || postError.value?.statusCode || 404);
  throw createError({
    statusCode: status === 404 ? 404 : 500,
    statusMessage: status === 404 ? '文章不存在' : '文章加载失败，请稍后重试',
    fatal: true,
  });
}

const post = computed(() => postData.value?.data || {});
const postTags = computed(() =>
  Array.isArray(post.value.tags) ? post.value.tags : normalizeTagNames(post.value.tags)
);
const sanitizedContent = computed(() => sanitizeHtml(post.value.content));
const postComments = computed(() => commentsData.value?.data || []);
const timeZone = computed(() => settings.value?.timezone);
const dateLabel = computed(() => formatDate(post.value.createdAt, { style: 'date', timeZone: timeZone.value }));
const readingMinutes = computed(() => estimateReadingMinutes(post.value.content));

// 支持详情页之间 SPA 切换（相关文章 / 上下篇点击不会停留在旧文章）
const switchingPost = ref(false);
watch(postId, async (next, prev) => {
  if (!next || next === prev) return;
  switchingPost.value = true;
  replyingTo.value = null;
  await Promise.all([refreshPost(), refreshComments()]);
  switchingPost.value = false;
});

const replyForm = ref({ author: '', email: '', content: '' });
const commentForm = ref({ author: '', email: '', content: '' });
const commentFormEl = ref(null);
const replyingTo = ref(null);
const commentSubmitted = ref(false);
const submitError = ref('');
const submittingComment = ref(false);
const submittingReply = ref(false);
const commentAttempt = ref(0);
const replyAttempt = ref(0);

let submittedTimer = null;
onBeforeUnmount(() => clearTimeout(submittedTimer));

const topLevelComments = computed(() => postComments.value.filter((c) => !c.parentId));
const repliesOf = (parentId) => postComments.value.filter((c) => c.parentId === parentId);

function readPluginFields(form) {
  if (!form) return {};
  const data = new FormData(form);
  const token = data.get('captchaToken');
  if (!token) return {};
  return { captchaToken: String(token), captchaAnswer: String(data.get('captchaAnswer') ?? '') };
}

async function submitComment(payload, form, { isReply = false } = {}) {
  submitError.value = '';
  if (!payload.author.trim() || !payload.email.trim() || !payload.content.trim()) {
    submitError.value = '请填写昵称、邮箱和评论内容';
    return false;
  }
  const flag = isReply ? submittingReply : submittingComment;
  flag.value = true;
  try {
    await commentsAPI.submit({ ...payload, ...readPluginFields(form) });
    commentSubmitted.value = true;
    clearTimeout(submittedTimer);
    submittedTimer = setTimeout(() => { commentSubmitted.value = false; }, 6000);
    return true;
  } catch (err) {
    submitError.value = err.message || (isReply ? '回复失败，请稍后重试' : '提交失败，请稍后重试');
    return false;
  } finally {
    flag.value = false;
    if (isReply) replyAttempt.value += 1;
    else commentAttempt.value += 1;
  }
}

const handleCommentSubmit = async () => {
  const ok = await submitComment(
    {
      postId: post.value.id,
      author: commentForm.value.author,
      email: commentForm.value.email,
      content: commentForm.value.content,
      parentId: null,
    },
    commentFormEl.value
  );
  if (ok) {
    commentForm.value = { author: '', email: '', content: '' };
    commentFormEl.value?.reset?.();
  }
};

const handleReplySubmit = async (event) => {
  // 支持表单 submit 与文本域 Ctrl/⌘ + Enter 两种触发方式
  const target = event?.target;
  const form = target instanceof HTMLFormElement ? target : target?.closest?.('form');
  if (!form) return;
  const ok = await submitComment(
    {
      postId: post.value.id,
      author: replyForm.value.author,
      email: replyForm.value.email,
      content: replyForm.value.content,
      parentId: replyingTo.value,
    },
    form,
    { isReply: true }
  );
  if (ok) {
    replyForm.value = { author: '', email: '', content: '' };
    replyingTo.value = null;
  }
};

const commentsEnabled = computed(() => settings.value?.enableComments !== false);

const shareConfig = computed(() => ({
  enabled: true,
  platforms: ['wechat', 'weibo', 'qq', 'qzone', 'facebook', 'twitter', 'linkedin'],
  position: 'bottom',
  style: 'circle',
  size: 'medium',
  showLabel: false,
  customTitle: '分享这篇文章',
  ...(settings.value?.socialShare || {}),
}));

const siteOrigin = computed(() => String(settings.value?.siteUrl || requestUrl.origin).replace(/\/$/, ''));
const shareUrl = computed(() => `${siteOrigin.value}/posts/${post.value.id}`);

usePublicSeo({
  title: computed(() => post.value.title),
  description: computed(() => {
    const seo = settings.value?.seo || {};
    // 文章摘要优先于站点描述，避免所有文章 og:description 都变成同一句话
    return post.value.excerpt || htmlToPlainText(post.value.content, 160) || seo.siteDescription || '';
  }),
  keywords: computed(() => {
    const seo = settings.value?.seo || {};
    return seo.siteKeywords || postTags.value.join(', ') || '';
  }),
  type: 'article',
  url: shareUrl,
});

const getAvatar = (author) => (author || '').charAt(0).toUpperCase() || '?';

provide('commentSection', {
  replyingTo,
  replyForm,
  replyAttempt,
  submittingReply,
  repliesOf,
  startReply: (id) => {
    replyingTo.value = id;
    if (id) nextTick(() => document.querySelector('[data-reply-author]')?.focus());
  },
  submitReply: handleReplySubmit,
  avatar: getAvatar,
  timeZone,
});
</script>

<template>
  <article class="pb-4">
    <!-- 阅读向头部 -->
    <header class="border-b border-line bg-surface-2/45">
      <div class="container-public py-10 sm:py-16">
        <div class="mx-auto max-w-4xl">
          <NuxtLink to="/posts" class="inline-flex items-center gap-2 rounded-lg py-1 text-xs font-medium text-muted transition-colors hover:text-accent sm:text-sm">
            <ArrowLeft class="h-4 w-4" aria-hidden="true" />返回文章列表
          </NuxtLink>

          <div class="mt-7 flex flex-wrap items-center gap-2">
            <NuxtLink
              v-if="post.category"
              :to="{ path: '/posts', query: { category: post.category } }"
              class="rounded-full bg-accent/10 px-3 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent/15"
            >
              {{ post.category }}
            </NuxtLink>
            <NuxtLink
              v-for="tag in postTags"
              :key="tag"
              :to="{ path: '/posts', query: { tag } }"
              class="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-muted transition-colors hover:border-accent/30 hover:text-accent"
            >
              <Tag class="h-3 w-3" aria-hidden="true" />{{ tag }}
            </NuxtLink>
          </div>

          <h1 class="mt-5 text-balance text-3xl font-semibold leading-[1.2] tracking-tight text-fg sm:text-4xl lg:text-[2.85rem]">
            {{ post.title }}
          </h1>

          <p v-if="post.excerpt" class="mt-4 max-w-3xl text-base leading-relaxed text-muted">{{ post.excerpt }}</p>

          <div class="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-muted sm:text-sm">
            <span class="inline-flex items-center gap-2.5">
              <span class="grid h-8 w-8 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-fg">
                {{ (post.author || '作').charAt(0).toUpperCase() }}
              </span>
              <span class="font-medium text-fg">{{ post.author || '佚名' }}</span>
            </span>
            <span class="inline-flex items-center gap-1.5">
              <Calendar class="h-3.5 w-3.5" aria-hidden="true" />{{ dateLabel || formatDateTime(post.createdAt, timeZone) }}
            </span>
            <span v-if="readingMinutes" class="inline-flex items-center gap-1.5">
              <Clock class="h-3.5 w-3.5" aria-hidden="true" />约 {{ readingMinutes }} 分钟读完
            </span>
          </div>
        </div>
      </div>
    </header>

    <div class="container-public py-10 sm:py-14">
      <div class="grid items-start justify-center gap-10 lg:grid-cols-[minmax(0,46rem)_20rem] lg:gap-12">
        <div class="min-w-0" :class="switchingPost && 'opacity-60 transition-opacity'">
          <PluginSlot :name="SLOTS.postBefore" :post="post" />

          <div v-if="shareConfig.enabled && shareConfig.position === 'top'" class="mb-8 rounded-xl border border-line bg-surface p-4">
            <div class="mb-3 flex items-center gap-2 text-xs font-medium text-muted">
              <Share2 class="h-4 w-4" aria-hidden="true" /><span>{{ shareConfig.customTitle }}</span>
            </div>
            <SocialShare
              :url="shareUrl"
              :title="post.title"
              :excerpt="post.excerpt"
              :enabled-platforms="shareConfig.platforms"
              :style-name="shareConfig.style"
              :size="shareConfig.size"
              :show-label="shareConfig.showLabel"
              :position="shareConfig.position"
            />
          </div>

          <!-- eslint-disable-next-line vue/no-v-html —— sanitizedContent 已过白名单净化 -->
          <div class="rich-text mx-auto max-w-[72ch]" v-html="sanitizedContent" />

          <PluginSlot :name="SLOTS.postAfter" :post="post" />

          <div v-if="shareConfig.enabled && shareConfig.position !== 'top'" class="mt-12 rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div class="mb-3.5 flex items-center gap-2.5 text-sm font-medium text-fg">
              <Share2 class="h-4 w-4 text-accent" aria-hidden="true" /><span>{{ shareConfig.customTitle }}</span>
            </div>
            <SocialShare
              :url="shareUrl"
              :title="post.title"
              :excerpt="post.excerpt"
              :enabled-platforms="shareConfig.platforms"
              :style-name="shareConfig.style"
              :size="shareConfig.size"
              :show-label="shareConfig.showLabel"
              :position="shareConfig.position"
            />
          </div>

          <!-- 评论区 -->
          <section id="comments" aria-labelledby="comments-heading" class="mt-14 border-t border-line pt-10">
            <h2 id="comments-heading" class="flex items-center gap-2.5 text-xl font-semibold text-fg sm:text-2xl">
              <MessageSquare class="h-5 w-5 text-accent" aria-hidden="true" />
              评论
              <span class="text-sm font-normal text-muted tabular-nums">({{ postComments.length }})</span>
            </h2>

            <div v-if="commentSubmitted" class="mt-5 rounded-xl border border-success/20 bg-success/10 px-4 py-3 text-sm text-success" role="status">
              评论已提交，审核通过后将公开展示。
            </div>
            <div v-if="submitError" class="mt-5 rounded-xl border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
              {{ submitError }}
            </div>

            <form
              v-if="commentsEnabled"
              ref="commentFormEl"
              class="surface-card mt-6 p-5 sm:p-6"
              aria-label="发表评论"
              @submit.prevent="handleCommentSubmit"
            >
              <h3 class="text-base font-semibold text-fg">参与讨论</h3>
              <p class="mt-1 text-xs text-muted">邮箱仅用于评论通知，不会公开显示。</p>

              <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label for="comment-author" class="mb-1.5 block text-xs font-medium text-fg">昵称 <span class="text-danger">*</span></label>
                  <input id="comment-author" v-model="commentForm.author" name="author" type="text" required maxlength="50" autocomplete="name" placeholder="您的昵称" class="h-10 w-full rounded-lg border border-line bg-bg/40 px-3 text-sm text-fg focus:border-accent focus:bg-surface focus:outline-none focus:ring-[3px] focus:ring-accent/12" />
                </div>
                <div>
                  <label for="comment-email" class="mb-1.5 block text-xs font-medium text-fg">邮箱 <span class="text-danger">*</span></label>
                  <input id="comment-email" v-model="commentForm.email" name="email" type="email" required autocomplete="email" placeholder="name@example.com" class="h-10 w-full rounded-lg border border-line bg-bg/40 px-3 text-sm text-fg focus:border-accent focus:bg-surface focus:outline-none focus:ring-[3px] focus:ring-accent/12" />
                </div>
              </div>

              <div class="mt-4">
                <label for="comment-content" class="mb-1.5 block text-xs font-medium text-fg">评论内容 <span class="text-danger">*</span></label>
                <textarea
                  id="comment-content"
                  v-model="commentForm.content"
                  name="content"
                  rows="4"
                  required
                  maxlength="5000"
                  placeholder="写下您的想法…"
                  class="w-full rounded-lg border border-line bg-bg/40 px-3 py-2.5 text-sm leading-relaxed text-fg focus:border-accent focus:bg-surface focus:outline-none focus:ring-[3px] focus:ring-accent/12"
                  @keydown.ctrl.enter.prevent="handleCommentSubmit"
                  @keydown.meta.enter.prevent="handleCommentSubmit"
                />
                <p class="mt-1 text-right text-[11px] tabular-nums text-muted">
                  {{ commentForm.content.length }} / 5000 · Ctrl/⌘ + Enter 提交
                </p>
              </div>

              <PluginSlot :name="SLOTS.commentForm" :attempt="commentAttempt" />

              <div class="mt-4 flex items-center justify-between gap-3">
                <span class="text-xs text-muted">请友善交流，尊重彼此</span>
                <Button type="submit" :loading="submittingComment" :icon-left="Send">提交评论</Button>
              </div>
            </form>
            <p v-else class="mt-6 rounded-xl bg-surface-2 p-4 text-sm text-muted">本站已关闭评论。</p>

            <div v-if="topLevelComments.length === 0" class="py-10 text-center text-sm text-muted">暂无评论，期待您的第一条留言。</div>
            <div v-else class="mt-7 space-y-5">
              <CommentThread v-for="comment in topLevelComments" :key="comment.id" :comment="comment" />
            </div>
          </section>
        </div>

        <aside v-if="$route.path !== ''" aria-label="文章侧栏" class="min-w-0 lg:sticky lg:top-24">
          <SidebarWidgets :settings="settings" />
        </aside>
      </div>
    </div>
  </article>
</template>
