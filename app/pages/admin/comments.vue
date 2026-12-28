<script setup>
import { storeToRefs } from 'pinia';
import { useCommentsStore } from '~/stores/comments';
import { usePostsStore } from '~/stores/posts';
const commentsStore = useCommentsStore();
const postsStore = usePostsStore();
const { comments } = storeToRefs(commentsStore);
const posts = ref([]);
const commentsCrud = commentsStore.commentsCrud;
const ensureLoaded = (options = {}) => Promise.all([commentsStore.ensureLoaded(options), postsStore.fetchPage({ page: 1, perPage: 100, lite: 1 }).then((res) => { posts.value = res?.data || []; })]);
/**
 * 评论管理。
 *
 * 顺手修掉旧版两个字段名错误：api 层已把行规整为 camelCase（postId /
 * parentId / createdAt），旧页面读的是 post_id / parent_id / created_at，
 * 全是 undefined —— 结果嵌套回复永远平铺、文章链接全是 /posts/undefined。
 * 状态徽标的调色板类名也换成语义 token。
 */
import { Mail, User, Check, AlertTriangle, Trash2, Reply, MessageSquare, Search } from 'lucide-vue-next';
import Modal from '~/components/Modal.vue';
import { useToast } from '~/composables/useModal';
definePageMeta({ layout: 'admin' });

const { showToast } = useToast();


const activeTab = ref('all');
const searchQuery = ref('');
const selectedComments = ref([]);
const replyingTo = ref(null);
const replyForm = ref({ author: '', email: '', content: '' });
const { confirm } = useModal();

onMounted(() => ensureLoaded());

const tabs = computed(() => [
  { id: 'all', label: '全部', count: comments.value.length },
  { id: 'pending', label: '待审核', count: comments.value.filter((c) => c.status === 'pending').length },
  { id: 'approved', label: '已通过', count: comments.value.filter((c) => c.status === 'approved').length },
  { id: 'spam', label: '垃圾评论', count: comments.value.filter((c) => c.status === 'spam').length },
]);

const topLevelComments = computed(() =>
  comments.value
    .filter((comment) => {
      if (activeTab.value !== 'all' && comment.status !== activeTab.value) return false;
      if (searchQuery.value) {
        const query = searchQuery.value.toLowerCase();
        return (
          (comment.author || '').toLowerCase().includes(query) ||
          (comment.email || '').toLowerCase().includes(query) ||
          (comment.content || '').toLowerCase().includes(query)
        );
      }
      return true;
    })
    .filter((c) => !c.parentId)
);

const STATUS_BADGES = {
  pending: { class: 'bg-warning/14 text-warning', label: '待审核' },
  approved: { class: 'bg-success/12 text-success', label: '已通过' },
  spam: { class: 'bg-danger/12 text-danger', label: '垃圾评论' },
  trash: { class: 'bg-surface-2 text-muted', label: '回收站' },
};

const getPostTitle = (postId) => {
  const post = posts.value.find((p) => p.id === postId);
  return post ? post.title : '未知文章';
};

const getAvatar = (author) => (author || '').charAt(0).toUpperCase() || '?';

const repliesOf = (parentId) => comments.value.filter((c) => c.parentId === parentId);

const handleSelect = (id) => {
  selectedComments.value = selectedComments.value.includes(id)
    ? selectedComments.value.filter((i) => i !== id)
    : [...selectedComments.value, id];
};

const handleApprove = (id) => commentsCrud.updateStatus(id, 'approved');
const handleSpam = (id) => commentsCrud.updateStatus(id, 'spam');

const handleTrash = async (id) => {
  if (await confirm({ title: '确认移到回收站', message: '确定要将这条评论移到回收站吗？' })) {
    await commentsCrud.updateStatus(id, 'trash');
  }
};

const handleDelete = async (id) => {
  if (await confirm({ title: '确认删除', message: '确定要永久删除这条评论及其回复吗？', type: 'error', confirmText: '删除' })) {
    await commentsCrud.delete(id);
  }
};

const handleBulkApprove = () => {
  selectedComments.value.forEach((id) => commentsCrud.updateStatus(id, 'approved'));
  selectedComments.value = [];
};

const handleBulkDelete = async () => {
  if (!selectedComments.value.length) return;
  const ids = [...selectedComments.value];
  if (await confirm({ title: '确认批量删除', message: `确定要永久删除选中的 ${ids.length} 条评论吗？`, type: 'error', confirmText: '删除所选' })) {
    await Promise.allSettled(ids.map((id) => commentsCrud.delete(id)));
    selectedComments.value = selectedComments.value.filter((id) => !ids.includes(id));
  }
};

const handleReply = (commentId) => {
  replyingTo.value = commentId;
  replyForm.value = { author: '', email: '', content: '' };
};

const handleReplySubmit = () => {
  const form = replyForm.value;
  if (!form.author || !form.email || !form.content) {
    showToast('请填写所有字段', 'warning');
    return;
  }
  const parentComment = comments.value.find((c) => c.id === replyingTo.value);
  commentsCrud.create({
    postId: parentComment ? parentComment.postId || null : null,
    parentId: replyingTo.value,
    author: form.author,
    email: form.email,
    content: form.content,
  });
  replyingTo.value = null;
  replyForm.value = { author: '', email: '', content: '' };
};

const cancelReply = () => {
  replyingTo.value = null;
  replyForm.value = { author: '', email: '', content: '' };
};
</script>

<template>
  <div class="admin-container">
    <div class="mb-6">
      <h1 class="text-2xl font-semibold tracking-tight text-fg">评论管理</h1>
      <p class="text-muted mt-1">管理用户评论和回复</p>
    </div>

    <div class="flex gap-2 mb-6 border-b border-line">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        class="px-4 py-2 text-sm font-medium border-b-2 transition-colors"
        :class="activeTab === tab.id ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-fg'"
        @click="activeTab = tab.id; selectedComments = []"
      >
        {{ tab.label }}
        <span v-if="tab.count > 0" class="ml-2 px-2 py-0.5 text-xs rounded-full bg-surface-2">{{ tab.count }}</span>
      </button>
    </div>

    <div class="mb-6">
      <div class="relative">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="搜索评论..."
          class="w-full pl-10 pr-4 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
        />
      </div>
    </div>

    <div v-if="selectedComments.length > 0" class="mb-4 p-3 bg-accent/12 rounded-lg flex items-center justify-between">
      <span class="text-sm text-accent">已选择 {{ selectedComments.length }} 条评论</span>
      <div class="flex gap-2">
        <button type="button" class="px-3 py-1 text-sm bg-success text-success-fg rounded-lg hover:bg-success" @click="handleBulkApprove">
          批量通过
        </button>
        <button type="button" class="px-3 py-1 text-sm bg-danger text-danger-fg rounded-lg hover:bg-danger" @click="handleBulkDelete">
          批量删除
        </button>
      </div>
    </div>

    <div class="bg-surface rounded-xl shadow-sm border border-line">
      <div v-if="topLevelComments.length === 0" class="py-12 text-center">
        <MessageSquare class="w-12 h-12 mx-auto text-line mb-4" />
        <p class="text-muted">没有找到评论</p>
      </div>
      <div v-else class="divide-y divide-line">
        <div v-for="comment in topLevelComments" :key="comment.id" class="p-6">
          <div class="flex gap-3">
            <input
              type="checkbox"
              :checked="selectedComments.includes(comment.id)"
              class="mt-1 w-4 h-4 text-accent rounded border-line"
              @change="handleSelect(comment.id)"
            />
            <div class="w-10 h-10 bg-accent rounded-full flex items-center justify-center text-accent-fg font-medium shrink-0">
              {{ getAvatar(comment.author) }}
            </div>
            <div class="flex-1">
              <div class="flex items-center gap-2 mb-1 flex-wrap">
                <span class="font-medium text-fg">{{ comment.author }}</span>
                <span class="text-sm text-muted flex items-center gap-1">
                  <Mail class="w-3 h-3" />
                  {{ comment.email }}
                </span>
                <span v-if="STATUS_BADGES[comment.status]" class="px-2 py-1 text-xs font-medium rounded-full" :class="STATUS_BADGES[comment.status].class">
                  {{ STATUS_BADGES[comment.status].label }}
                </span>
                <span v-if="repliesOf(comment.id).length > 0" class="text-xs text-muted flex items-center gap-1">
                  <MessageSquare class="w-3 h-3" />
                  {{ repliesOf(comment.id).length }} 条回复
                </span>
              </div>
              <p class="text-muted mb-2">{{ comment.content }}</p>
              <div class="flex items-center gap-4 text-sm">
                <NuxtLink
                  :to="`/posts/${comment.postId}`"
                  class="text-accent hover:text-accent flex items-center gap-1"
                >
                  <User class="w-3 h-3" />
                  {{ getPostTitle(comment.postId) }}
                </NuxtLink>
                <span class="text-muted">{{ comment.createdAt }}</span>
              </div>
              <div class="flex items-center gap-2 mt-3 flex-wrap">
                <template v-if="comment.status === 'pending'">
                  <button type="button" class="flex items-center gap-1 px-3 py-1 text-sm bg-success text-success-fg rounded-lg hover:bg-success" @click="handleApprove(comment.id)">
                    <Check class="w-3 h-3" />
                    通过
                  </button>
                  <button type="button" class="flex items-center gap-1 px-3 py-1 text-sm bg-warning text-warning-fg rounded-lg hover:bg-warning" @click="handleSpam(comment.id)">
                    <AlertTriangle class="w-3 h-3" />
                    标记垃圾
                  </button>
                </template>
                <button
                  v-if="comment.status === 'approved'"
                  type="button"
                  class="flex items-center gap-1 px-3 py-1 text-sm bg-accent text-accent-fg rounded-lg hover:bg-accent-700"
                  @click="handleReply(comment.id)"
                >
                  <Reply class="w-3 h-3" />
                  回复
                </button>
                <button type="button" class="flex items-center gap-1 px-3 py-1 text-sm bg-surface-2 text-fg rounded-lg hover:bg-line" @click="handleTrash(comment.id)">
                  <Trash2 class="w-3 h-3" />
                  移至回收站
                </button>
                <button type="button" class="flex items-center gap-1 px-3 py-1 text-sm bg-danger/12 text-danger rounded-lg" @click="handleDelete(comment.id)">
                  <Trash2 class="w-3 h-3" />
                  永久删除
                </button>
              </div>
            </div>
          </div>

          <!-- Reply Form -->
          <form v-if="replyingTo === comment.id" class="mt-4 p-4 bg-bg rounded-lg" @submit.prevent="handleReplySubmit">
            <div class="grid grid-cols-2 gap-4 mb-4">
              <input
                v-model="replyForm.author"
                type="text"
                placeholder="昵称"
                class="px-3 py-2 border border-line rounded-lg bg-surface text-fg"
              />
              <input
                v-model="replyForm.email"
                type="email"
                placeholder="邮箱"
                class="px-3 py-2 border border-line rounded-lg bg-surface text-fg"
              />
            </div>
            <textarea
              v-model="replyForm.content"
              placeholder="回复内容..."
              rows="3"
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg mb-4"
            />
            <div class="flex gap-2">
              <button type="submit" class="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700">提交回复</button>
              <button type="button" class="px-4 py-2 bg-surface-2 text-fg rounded-lg hover:bg-line" @click="cancelReply">取消</button>
            </div>
          </form>

          <!-- Nested Replies -->
          <div v-if="repliesOf(comment.id).length > 0" class="mt-4 space-y-4 ml-8 border-l-2 border-line pl-4">
            <div v-for="reply in repliesOf(comment.id)" :key="reply.id" class="relative">
              <div class="flex gap-3">
                <div class="w-10 h-10 bg-accent rounded-full flex items-center justify-center text-accent-fg font-medium shrink-0">
                  {{ getAvatar(reply.author) }}
                </div>
                <div class="flex-1">
                  <div class="flex items-center gap-2 mb-1 flex-wrap">
                    <span class="font-medium text-fg">{{ reply.author }}</span>
                    <span class="text-sm text-muted">{{ reply.email }}</span>
                    <span v-if="STATUS_BADGES[reply.status]" class="px-2 py-1 text-xs font-medium rounded-full" :class="STATUS_BADGES[reply.status].class">
                      {{ STATUS_BADGES[reply.status].label }}
                    </span>
                  </div>
                  <p class="text-muted mb-2">{{ reply.content }}</p>
                  <div class="flex items-center gap-4 text-sm">
                    <span class="text-muted">{{ reply.createdAt }}</span>
                    <button
                      v-if="reply.status === 'approved'"
                      type="button"
                      class="flex items-center gap-1 text-accent hover:text-accent"
                      @click="handleReply(reply.id)"
                    >
                      <Reply class="w-3 h-3" />
                      回复
                    </button>
                    <button type="button" class="flex items-center gap-1 text-danger hover:text-danger" @click="handleDelete(reply.id)">
                      <Trash2 class="w-3 h-3" />
                      删除
                    </button>
                  </div>
                </div>
              </div>

              <form v-if="replyingTo === reply.id" class="mt-4 p-4 bg-bg rounded-lg" @submit.prevent="handleReplySubmit">
                <div class="grid grid-cols-2 gap-4 mb-4">
                  <input v-model="replyForm.author" type="text" placeholder="昵称" class="px-3 py-2 border border-line rounded-lg bg-surface text-fg" />
                  <input v-model="replyForm.email" type="email" placeholder="邮箱" class="px-3 py-2 border border-line rounded-lg bg-surface text-fg" />
                </div>
                <textarea v-model="replyForm.content" placeholder="回复内容..." rows="3" class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg mb-4" />
                <div class="flex gap-2">
                  <button type="submit" class="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700">提交回复</button>
                  <button type="button" class="px-4 py-2 bg-surface-2 text-fg rounded-lg hover:bg-line" @click="cancelReply">取消</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>

  </div>
</template>
