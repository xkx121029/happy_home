<script setup>
/**
 * 前台文章详情（SSR）。
 *
 * 与旧版的差异：
 *   - 文章按 id 单篇获取（posts 表没有 slug 列，旧版里 `p.slug === id` 是
 *     永假比较，slug 访问从来没有真正可用过），
 *     不再把全量文章拉到浏览器里 find；
 *   - 评论单独从公开端点取「已审核」的那部分 —— 旧版用 Context 里的
 *     后台全量评论，访客场景下根本不会被加载；
 *   - SEO 标签在服务端输出（usePublicSeo），这是本次迁移的核心收益。
 */
import { ArrowLeft, Calendar, User, Tag, MessageSquare, Send, Share2 } from 'lucide-vue-next';
import { postsAPI, commentsAPI } from '~/services/api';
import { useSiteSettings } from '~/composables/useSiteSettings';
import { useSanitize } from '~/composables/useSanitize';
import { usePublicSeo } from '~/composables/usePublicSeo';
import { usePublishedPostsIndex } from '~/composables/usePublishedPostsIndex';
import SidebarWidgets from '~/components/SidebarWidgets.vue';
import SocialShare from '~/components/SocialShare.vue';
import CommentThread from '~/components/CommentThread.vue';
import PluginSlot from '~/components/PluginSlot.vue';
import { SLOTS } from '~/plugin-system/slots';
import { htmlToPlainText } from '~/lib/sanitize';

definePageMeta({ layout: 'public' });

const route = useRoute();
const router = useRouter();
const requestUrl = useRequestURL();
const { settings } = useSiteSettings();
const { html: sanitizeHtml } = useSanitize();

const { data: postData, error: postError } = await useAsyncData(
  `post-${route.params.id}`,
  () => postsAPI.getById(route.params.id)
);

// 草稿与不存在的 id 都按 404 处理（后端对匿名就是把草稿当不存在）
if (postError.value || !postData.value?.data) {
  throw createError({ statusCode: 404, statusMessage: '文章不存在', fatal: true });
}

const post = computed(() => postData.value?.data);

// 对内容进行 XSS 防护后再渲染（v-html 护栏要求绑定 sanitized* 命名的变量）
const sanitizedContent = computed(() => sanitizeHtml(post.value?.content));

// 侧栏部件与相关文章 / 上下篇插件共用同一份已发布文章索引（同 key 去重）
const { posts: postsIndex } = usePublishedPostsIndex();

// 评论来自公开端点（已审核）
const { data: commentsData } = await useAsyncData(
  `post-comments-${route.params.id}`,
  () => postsAPI.getComments(route.params.id),
  { default: () => ({ data: [] }) }
);
const postComments = computed(() => commentsData.value?.data || []);

const replyForm = ref({ author: '', email: '', content: '' });
const replyingTo = ref(null);
const commentSubmitted = ref(false);
const submitError = ref('');
// 每次提交结束后自增，传给评论表单插槽 —— 验证码令牌是一次性的，
// 提交过一次（无论成功还是答错）都得换新题，否则第二次必然失败。
const commentAttempt = ref(0);
const replyAttempt = ref(0);

let submittedTimer = null;
onBeforeUnmount(() => clearTimeout(submittedTimer));

const topLevelComments = computed(() => postComments.value.filter((c) => !c.parentId));

const repliesOf = (parentId) => postComments.value.filter((c) => c.parentId === parentId);

/**
 * 从表单里取插件贡献的字段（目前是评论验证码的 token 与答案）。
 * 用 FormData 而不是把插槽的状态提到这里，是为了让插槽与宿主表单之间
 * 只需要约定 input 的 name —— 宿主不必知道有哪些插件、它们各自要什么参数。
 */
function readPluginFields(form) {
  if (!form) return {};
  const data = new FormData(form);
  const token = data.get('captchaToken');
  if (!token) return {};
  return { captchaToken: String(token), captchaAnswer: String(data.get('captchaAnswer') ?? '') };
}

async function submitComment(payload, form, { isReply = false } = {}) {
  submitError.value = '';
  if (!payload.author || !payload.email || !payload.content) {
    submitError.value = isReply ? '请填写昵称、邮箱和回复内容' : '请填写昵称、邮箱和评论内容';
    return;
  }
  try {
    await commentsAPI.submit({ ...payload, ...readPluginFields(form) });
    commentSubmitted.value = true;
    clearTimeout(submittedTimer);
    submittedTimer = setTimeout(() => {
      commentSubmitted.value = false;
    }, 4000);
  } catch (err) {
    submitError.value = err.message || (isReply ? '回复失败，请稍后重试' : '提交失败，请稍后重试');
  } finally {
    if (isReply) replyAttempt.value += 1;
    else commentAttempt.value += 1;
  }
}

const handleCommentSubmit = async (event) => {
  await submitComment(
    {
      postId: post.value.id,
      author: event.target.elements.author.value,
      email: event.target.elements.email.value,
      content: event.target.elements.content.value,
      parentId: null,
    },
    event.target
  );
  if (!submitError.value) event.target.reset();
};

const handleReplySubmit = async (event) => {
  await submitComment(
    {
      postId: post.value.id,
      author: event.target.elements.author.value,
      email: event.target.elements.email.value,
      content: event.target.elements.content.value,
      parentId: replyingTo.value,
    },
    event.target,
    { isReply: true }
  );
  if (!submitError.value) {
    replyForm.value = { author: '', email: '', content: '' };
    replyingTo.value = null;
  }
};

// 「评论」页的启用开关。关掉后不再渲染表单；后端也会拒绝提交。
// 已通过的评论仍然照常显示，关评论不等于删评论。
const commentsEnabled = computed(() => settings.value?.enableComments !== false);

// 分享设置由「社交分享」页维护，平台列表、样式、尺寸、是否显示文字全部由设置驱动。
const shareConfig = computed(() => ({
  enabled: true,
  platforms: ['wechat', 'weibo', 'qq', 'qzone', 'facebook', 'twitter', 'linkedin'],
  position: 'bottom',
  style: 'circle',
  size: 'medium',
  showLabel: false,
  ...(settings.value?.socialShare || {}),
}));

const siteOrigin = computed(() => String(settings.value?.siteUrl || requestUrl.origin).replace(/\/$/, ''));
const shareUrl = computed(() => `${siteOrigin.value}/posts/${post.value.id}`);

usePublicSeo({
  title: computed(() => post.value?.title),
  description: computed(() => {
    const seo = settings.value?.seo || {};
    return seo.siteDescription || post.value?.excerpt || htmlToPlainText(post.value?.content, 160);
  }),
  keywords: computed(() => {
    const seo = settings.value?.seo || {};
    return seo.siteKeywords || (post.value?.tags || []).join(', ') || '';
  }),
  type: 'article',
  url: shareUrl,
});

const getAvatar = (author) => (author || '').charAt(0).toUpperCase() || '?';

// 递归评论节点共享的状态与行为
provide('commentSection', {
  replyingTo,
  replyForm,
  replyAttempt,
  repliesOf,
  startReply: (id) => {
    replyingTo.value = id;
  },
  submitReply: handleReplySubmit,
  avatar: getAvatar,
});
</script>

<template>
  <div class="min-h-screen bg-bg">
    <article>
      <!-- Hero -->
      <div class="bg-surface-2 py-16">
        <div class="max-w-4xl mx-auto px-6">
          <button
            type="button"
            class="flex items-center gap-2 text-muted hover:text-accent mb-8"
            @click="router.back()"
          >
            <ArrowLeft class="w-5 h-5" />
            返回
          </button>
          <div class="flex flex-wrap items-center gap-3 mb-4">
            <span class="px-3 py-1 bg-accent/12 text-accent rounded-full text-sm font-medium">
              {{ post.category }}
            </span>
            <span
              v-for="tag in post.tags"
              :key="tag"
              class="flex items-center gap-1 px-2 py-1 bg-surface-2 text-muted rounded-full text-xs"
            >
              <Tag class="w-3 h-3" />
              {{ tag }}
            </span>
          </div>
          <h1 class="text-4xl md:text-5xl font-bold text-fg mb-6">
            {{ post.title }}
          </h1>
          <div class="flex items-center gap-6 text-muted">
            <div class="flex items-center gap-2">
              <div class="w-10 h-10 bg-accent/12 rounded-full flex items-center justify-center">
                <User class="w-5 h-5 text-accent" />
              </div>
              <div>
                <p class="font-medium text-fg">{{ post.author }}</p>
                <p class="text-sm">作者</p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <Calendar class="w-5 h-5" />
              <span>{{ post.createdAt }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Content with Sidebar -->
      <div class="max-w-6xl mx-auto px-6 py-12">
        <div class="flex flex-col lg:flex-row gap-8">
          <div class="flex-1">
            <!-- 正文前后的插件插槽：目录 / 面包屑 / 阅读时长在上，相关文章在下 -->
            <PluginSlot :name="SLOTS.postBefore" :post="post" />

            <!-- eslint-disable-next-line vue/no-v-html —— sanitizedContent 已过白名单净化 -->
            <div class="rich-text max-w-none" v-html="sanitizedContent" />

            <PluginSlot :name="SLOTS.postAfter" :post="post" />

            <!-- Social Share Bar -->
            <div v-if="shareConfig.enabled" class="mt-8 pt-6 border-t border-line">
              <div class="flex items-center gap-3 text-muted mb-3">
                <Share2 class="w-5 h-5" />
                <span class="font-medium">分享这篇文章</span>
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

            <!-- Comments Section -->
            <div class="mt-12 pt-8 border-t border-line">
              <h2 class="text-2xl font-bold text-fg mb-6 flex items-center gap-2">
                <MessageSquare class="w-6 h-6" />
                评论 ({{ postComments.length }})
              </h2>

              <div v-if="commentSubmitted" class="mb-4 p-3 bg-success/12 text-success rounded-lg">
                评论已提交，等待审核后显示
              </div>
              <div v-if="submitError" class="mb-4 p-3 bg-danger/12 text-danger rounded-lg">
                {{ submitError }}
              </div>

              <!-- Comment Form -->
              <form v-if="commentsEnabled" class="mb-8 p-6 bg-surface rounded-xl shadow-sm" @submit.prevent="handleCommentSubmit">
                <h3 class="font-semibold text-fg mb-4">发表评论</h3>
                <div class="grid grid-cols-2 gap-4 mb-4">
                  <input
                    name="author"
                    type="text"
                    placeholder="昵称 *"
                    class="px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                  <input
                    name="email"
                    type="email"
                    placeholder="邮箱 *"
                    class="px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
                <textarea
                  name="content"
                  placeholder="评论内容 *"
                  rows="4"
                  class="w-full px-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent mb-4"
                />
                <!-- 插件往表单里塞的字段（评论验证码）。提交时由 FormData 统一收集。 -->
                <PluginSlot :name="SLOTS.commentForm" :attempt="commentAttempt" />
                <button
                  type="submit"
                  class="px-6 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-700 transition-colors flex items-center gap-2"
                >
                  <Send class="w-4 h-4" />
                  提交评论
                </button>
              </form>
              <p v-else class="mb-8 text-sm text-muted">本站已关闭评论。</p>

              <!-- Comments List -->
              <div v-if="topLevelComments.length === 0" class="text-center py-8 text-muted">
                暂无评论，来说两句吧
              </div>
              <div v-else class="space-y-6">
                <CommentThread v-for="comment in topLevelComments" :key="comment.id" :comment="comment" />
              </div>
            </div>
          </div>

          <!-- Sidebar -->
          <aside class="lg:w-80">
            <SidebarWidgets :posts="postsIndex" :settings="settings" />
          </aside>
        </div>
      </div>
    </article>
  </div>
</template>
