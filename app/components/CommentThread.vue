<script setup>
import { Reply } from 'lucide-vue-next';
import { formatDate, formatRelativeTime } from '~/lib/format';
import PluginSlot from '~/components/PluginSlot.vue';
import Button from '~/components/ui/Button.vue';
import Input from '~/components/ui/Input.vue';
import Textarea from '~/components/ui/Textarea.vue';
import { SLOTS } from '~/plugin-system/slots';

const props = defineProps({
  comment: { type: Object, required: true },
  level: { type: Number, default: 0 },
});

const ctx = inject('commentSection');
const replies = computed(() => ctx.repliesOf(props.comment.id));
const dateTitle = computed(() => formatDate(props.comment.createdAt, { timeZone: ctx.timeZone?.value }));
const relativeDate = computed(() => formatRelativeTime(props.comment.createdAt));
</script>

<template>
  <div class="rounded-xl border border-line/80 bg-surface p-4 sm:p-5">
    <div class="flex items-start gap-3">
      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-100 text-xs font-semibold text-accent">
        {{ ctx.avatar(comment.author) }}
      </span>

      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span class="text-sm font-semibold text-fg">{{ comment.author }}</span>
          <time class="text-xs text-muted" :title="dateTitle">{{ relativeDate }}</time>
        </div>
        <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-fg/90">{{ comment.content }}</p>

        <div class="mt-2.5 flex items-center gap-4 text-xs">
          <button
            type="button"
            class="inline-flex items-center gap-1 font-medium text-muted transition-colors hover:text-accent"
            :aria-expanded="ctx.replyingTo.value === comment.id"
            @click="ctx.startReply(ctx.replyingTo.value === comment.id ? null : comment.id)"
          >
            <Reply class="h-3 w-3" aria-hidden="true" />
            回复<template v-if="replies.length">（{{ replies.length }}）</template>
          </button>
        </div>

        <form
          v-if="ctx.replyingTo.value === comment.id"
          class="mt-4 rounded-xl bg-bg/70 p-3.5 sm:p-4"
          aria-label="回复评论"
          @submit.prevent="ctx.submitReply"
        >
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label class="sr-only">昵称</label>
              <Input v-model="ctx.replyForm.value.author" data-reply-author type="text" required placeholder="昵称 *" autocomplete="name" />
            </div>
            <div>
              <label class="sr-only">邮箱</label>
              <Input v-model="ctx.replyForm.value.email" type="email" required placeholder="邮箱（不公开）*" autocomplete="email" />
            </div>
          </div>
          <Textarea
            v-model="ctx.replyForm.value.content"
            class="mt-3"
            rows="3"
            required
            maxlength="5000"
            placeholder="写下您的回复…"
            @keydown.ctrl.enter.prevent="ctx.submitReply"
            @keydown.meta.enter.prevent="ctx.submitReply"
          />
          <p class="mt-1 text-right text-[11px] tabular-nums text-muted">
            {{ ctx.replyForm.value.content.length }} / 5000 · Ctrl/⌘ + Enter 提交
          </p>
          <PluginSlot :name="SLOTS.commentForm" :attempt="ctx.replyAttempt.value" />
          <div class="mt-3 flex items-center gap-2">
            <Button type="submit" size="sm" :loading="ctx.submittingReply?.value">提交回复</Button>
            <Button type="button" size="sm" variant="ghost" @click="ctx.startReply(null)">取消</Button>
          </div>
        </form>

        <div
          v-if="replies.length > 0"
          class="mt-4 space-y-4 border-l-2 border-line pl-3 sm:pl-4"
          :class="level >= 1 && 'ml-2 sm:ml-4'"
        >
          <CommentThread v-for="reply in replies" :key="reply.id" :comment="reply" :level="level + 1" />
        </div>
      </div>
    </div>
  </div>
</template>
