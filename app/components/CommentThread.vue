<script setup>
/**
 * 评论节点（递归渲染）。
 *
 * 提交、回复状态这些行为由页面通过 provide('commentSection') 下发，
 * 节点组件只管渲染 —— 与旧 React 版在页面里递归 renderReplies 的行为一致，
 * 拆成组件是 Vue 里表达递归模板最直接的方式。
 */
import { Reply } from 'lucide-vue-next';
import PluginSlot from '~/components/PluginSlot.vue';
import { SLOTS } from '~/plugin-system/slots';

const props = defineProps({
  comment: { type: Object, required: true },
  level: { type: Number, default: 0 },
});

const ctx = inject('commentSection');

const replies = computed(() => ctx.repliesOf(props.comment.id));
</script>

<template>
  <div class="p-6 bg-surface rounded-xl shadow-sm">
    <div class="flex gap-3">
      <div class="w-10 h-10 bg-accent rounded-full flex items-center justify-center text-accent-fg font-medium shrink-0">
        {{ ctx.avatar(comment.author) }}
      </div>
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2 mb-1 flex-wrap">
          <span class="font-medium text-fg">{{ comment.author }}</span>
          <span class="text-sm text-muted">{{ comment.email }}</span>
          <span class="text-xs text-muted">{{ comment.createdAt }}</span>
        </div>
        <p class="text-muted mb-2">{{ comment.content }}</p>
        <div class="flex items-center gap-4 text-sm">
          <button
            type="button"
            class="flex items-center gap-1 text-accent hover:text-accent"
            @click="ctx.startReply(comment.id)"
          >
            <Reply class="w-3 h-3" />
            回复 {{ replies.length > 0 ? `(${replies.length})` : '' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Reply Form -->
    <form v-if="ctx.replyingTo.value === comment.id" class="mt-4 p-4 bg-bg rounded-lg" @submit.prevent="ctx.submitReply">
      <div class="grid grid-cols-2 gap-4 mb-4">
        <input
          v-model="ctx.replyForm.value.author"
          type="text"
          placeholder="昵称"
          class="px-3 py-2 border border-line rounded-lg bg-surface text-fg"
        />
        <input
          v-model="ctx.replyForm.value.email"
          type="email"
          placeholder="邮箱"
          class="px-3 py-2 border border-line rounded-lg bg-surface text-fg"
        />
      </div>
      <textarea
        v-model="ctx.replyForm.value.content"
        placeholder="回复内容..."
        rows="3"
        class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg mb-4"
      />
      <PluginSlot :name="SLOTS.commentForm" :attempt="ctx.replyAttempt.value" />
      <div class="flex gap-2">
        <button type="submit" class="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700">
          提交回复
        </button>
        <button type="button" class="px-4 py-2 bg-surface-2 text-fg rounded-lg hover:bg-line" @click="ctx.startReply(null)">
          取消
        </button>
      </div>
    </form>

    <!-- Nested Replies -->
    <div
      v-if="replies.length > 0"
      class="mt-4 space-y-4"
      :class="level > 0 ? 'ml-8 border-l-2 border-line pl-4' : ''"
    >
      <CommentThread v-for="reply in replies" :key="reply.id" :comment="reply" :level="level + 1" />
    </div>
  </div>
</template>
