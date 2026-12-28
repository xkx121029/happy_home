<script setup>
/**
 * Markdown 编辑器：受控 value（Markdown 原文），工具栏 + 分屏实时预览。
 *
 * 设计取舍：
 * - 基于 textarea 而非 contenteditable：Markdown 是纯文本，原生选区/输入法/撤销
 *   行为稳定，不会被浏览器自动插 <div>/<br> 污染正文；
 * - 自维护轻量历史栈，保证工具栏插入、包裹、拖拽图片等程序化修改也能 Ctrl+Z 撤销；
 * - 预览与前台共用 useSanitize().html（contentToHtml + 白名单净化），所见即所得；
 * - 所有按钮使用 @mousedown.prevent 保持 textarea 选区不丢失。
 */
import {
  Undo2, Redo2, Heading1, Heading2, Heading3, Pilcrow, Bold, Italic, Strikethrough,
  Code, List, ListOrdered, ListTodo, Quote, Link2, Image as ImageIcon, FileCode2,
  Table, Minus, Columns2, PenLine, Eye, HelpCircle, ArrowLeftRight, Check,
} from 'lucide-vue-next';
import { useToast } from '~/composables/useModal';
import { useSanitize } from '~/composables/useSanitize';
import { markdownStats } from '~/lib/markdown';
import Dialog from '~/components/ui/Dialog.vue';
import Button from '~/components/ui/Button.vue';
import Input from '~/components/ui/Input.vue';
import Textarea from '~/components/ui/Textarea.vue';
import Select from '~/components/ui/Select.vue';

const props = defineProps({
  value: { type: String, default: '' },
  placeholder: { type: String, default: '用 Markdown 开始写作…\n\n# 标题\n**粗体** · *斜体* · `代码` · - 列表' },
  minHeight: { type: String, default: '28rem' },
});

const emit = defineEmits(['update:value']);
const { showToast } = useToast();
const { html: sanitizeHtml } = useSanitize();

const textareaRef = ref(null);
const previewRef = ref(null);
const viewMode = ref('split');
const mobileTab = ref('write');
const syncScroll = ref(true);
const showHelp = ref(false);
const showLinkModal = ref(false);
const showImageModal = ref(false);
const showCodeModal = ref(false);
const linkText = ref('');
const linkUrl = ref('');
const imageUrl = ref('');
const imageAlt = ref('');
const codeLanguage = ref('');
const codeContent = ref('');

const currentValue = ref(props.value || '');
const cursor = ref({ line: 1, col: 1, start: 0, end: 0 });
const sanitizedPreviewHtml = computed(() => sanitizeHtml(currentValue.value));
const stat = computed(() => markdownStats(currentValue.value));

const syntaxHelp = [
  { label: '标题', syntax: '# 一级 / ## 二级 / ### 三级' },
  { label: '强调', syntax: '**粗体** · *斜体* · ~~删除线~~' },
  { label: '行内代码', syntax: '`const x = 1`' },
  { label: '代码块', syntax: '```js\nconsole.log(1)\n```' },
  { label: '列表', syntax: '- 项目\n1. 有序项目' },
  { label: '任务列表', syntax: '- [ ] 待办\n- [x] 已完成' },
  { label: '引用', syntax: '> 引用内容' },
  { label: '链接与图片', syntax: '[文字](https://…) · ![说明](…)' },
  { label: '表格', syntax: '| A | B |\n|---|---|\n| 1 | 2 |' },
  { label: '分隔线', syntax: '---' },
];

watch(
  () => props.value,
  (incoming) => {
    const next = incoming || '';
    if (next !== currentValue.value) {
      currentValue.value = next;
      history.length = 0;
      history.push({ value: next, start: 0, end: 0 });
      historyIndex = 0;
    }
  }
);

// 轻量历史栈（最多 100 步），工具栏操作与输入都从这里撤销/重做
const history = [{ value: currentValue.value, start: 0, end: 0 }];
let historyIndex = 0;
let inputTimer = null;

function pushHistory(start, end) {
  const last = history[historyIndex];
  if (last && last.value === currentValue.value) return;
  history.splice(historyIndex + 1);
  history.push({ value: currentValue.value, start, end });
  if (history.length > 100) history.shift();
  historyIndex = history.length - 1;
}

function emitValue(next, start, end) {
  currentValue.value = next;
  emit('update:value', next);
  history.splice(historyIndex + 1);
  history.push({ value: next, start, end });
  if (history.length > 100) history.shift();
  historyIndex = history.length - 1;
  nextTick(() => {
    const el = textareaRef.value;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(start, end);
    updateCursor();
  });
}

function restoreHistory(entry) {
  currentValue.value = entry.value;
  emit('update:value', entry.value);
  nextTick(() => {
    const el = textareaRef.value;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(entry.start, entry.end);
    updateCursor();
  });
}

function undo() {
  if (historyIndex <= 0) return;
  historyIndex -= 1;
  restoreHistory(history[historyIndex]);
}

function redo() {
  if (historyIndex >= history.length - 1) return;
  historyIndex += 1;
  restoreHistory(history[historyIndex]);
}

function getRange() {
  const el = textareaRef.value;
  const max = currentValue.value.length;
  const start = Math.min(el?.selectionStart ?? max, max);
  const end = Math.min(el?.selectionEnd ?? start, max);
  return { start, end };
}

function updateCursor() {
  const el = textareaRef.value;
  if (!el) return;
  const before = el.value.slice(0, el.selectionStart).split('\n');
  cursor.value = {
    line: before.length,
    col: before[before.length - 1].length + 1,
    start: el.selectionStart,
    end: el.selectionEnd,
  };
}

function handleInput(event) {
  const el = event.target;
  currentValue.value = el.value;
  emit('update:value', el.value);
  updateCursor();
  clearTimeout(inputTimer);
  inputTimer = setTimeout(() => pushHistory(el.selectionStart, el.selectionEnd), 350);
}

onBeforeUnmount(() => clearTimeout(inputTimer));

function wrapSelection(before, after = before, placeholder = '文本') {
  const { start, end } = getRange();
  const selected = currentValue.value.slice(start, end);
  const inner = selected || placeholder;
  const insert = before + inner + after;
  const selStart = start + before.length;
  emitValue(
    currentValue.value.slice(0, start) + insert + currentValue.value.slice(end),
    selStart,
    selStart + inner.length
  );
}

function prefixLines(prefixFn, placeholder = '内容') {
  const { start, end } = getRange();
  const val = currentValue.value;
  const lineStart = val.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = val.indexOf('\n', end);
  if (lineEnd === -1) lineEnd = val.length;
  const block = val.slice(lineStart, lineEnd);
  const lines = block ? block.split('\n') : [placeholder];
  const replaced = lines.map((line, i) => prefixFn(line, i)).join('\n');
  emitValue(
    val.slice(0, lineStart) + replaced + val.slice(lineEnd),
    lineStart,
    lineStart + replaced.length
  );
}

function insertBlock(text, caretOffset = text.length) {
  const { start, end } = getRange();
  const val = currentValue.value;
  const before = val.slice(0, start);
  const after = val.slice(end);
  const prefix = !before ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const suffix = !after ? '\n' : after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
  const insert = prefix + text + suffix;
  const pos = start + prefix.length + caretOffset;
  emitValue(before + insert + after, pos, pos);
}

function normalizeHref(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  if (value.startsWith('#')) return value;
  if (/^https?:\/\//i.test(value) || /^mailto:/i.test(value)) return value;
  return `https://${value.replace(/^javascript:/i, '')}`;
}

function insertLinkMarkdown(text, href) {
  const label = String(text || '').trim() || '链接文字';
  const insert = `[${label}](${href})`;
  const { start, end } = getRange();
  const sel = currentValue.value.slice(start, end);
  if (sel) {
    emitValue(
      currentValue.value.slice(0, start) + `[${sel}](${href})` + currentValue.value.slice(end),
      start + sel.length + 3,
      start + sel.length + 3 + href.length
    );
  } else {
    emitValue(currentValue.value.slice(0, start) + insert + currentValue.value.slice(end), start + 1, start + 1 + label.length);
  }
}

function insertImageMarkdown(url, alt = '') {
  const src = String(url || '').trim();
  if (!src) return;
  const safeSrc = src.startsWith('/') || /^https?:\/\//i.test(src) || src.startsWith('data:image/') ? src : `https://${src}`;
  const insert = `![${String(alt || '').trim() || '图片'}](${safeSrc})`;
  const { start, end } = getRange();
  emitValue(currentValue.value.slice(0, start) + insert + currentValue.value.slice(end), start + insert.length, start + insert.length);
}

function handleInsertLink() {
  const href = normalizeHref(linkUrl.value);
  if (!href || href === 'https://') {
    showToast('请输入有效的链接地址', 'warning');
    return;
  }
  insertLinkMarkdown(linkText.value, href);
  linkText.value = '';
  linkUrl.value = '';
  showLinkModal.value = false;
}

function handleInsertImage() {
  const raw = imageUrl.value.trim();
  if (!raw) {
    showToast('请输入图片地址或选择本地图片', 'warning');
    return;
  }
  insertImageMarkdown(raw, imageAlt.value);
  imageUrl.value = '';
  imageAlt.value = '';
  showImageModal.value = false;
}

function handleInsertCode() {
  if (!codeContent.value.trim()) {
    showToast('请输入代码内容', 'warning');
    return;
  }
  const lang = codeLanguage.value || '';
  insertBlock(`\`\`\`${lang}\n${codeContent.value.trimEnd()}\n\`\`\``, 0);
  codeContent.value = '';
  codeLanguage.value = '';
  showCodeModal.value = false;
}

function readLocalImage(file) {
  const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    showToast('仅支持 JPG、PNG、GIF 或 WebP 图片', 'warning');
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    showToast('图片大小不能超过 2MB', 'warning');
    return;
  }
  const reader = new FileReader();
  reader.onload = (event) => {
    const dataUrl = String(event.target.result);
    if (showImageModal.value) {
      imageUrl.value = dataUrl;
      if (!imageAlt.value) imageAlt.value = file.name.replace(/\.[^.]+$/, '');
      return;
    }
    insertImageMarkdown(dataUrl, file.name.replace(/\.[^.]+$/, ''));
  };
  reader.onerror = () => showToast('读取图片失败，请重试', 'error');
  reader.readAsDataURL(file);
}

function handleImageFileChange(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (file) readLocalImage(file);
}

function handlePaste(event) {
  const files = [...(event.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (files.length) {
    event.preventDefault();
    files.forEach(readLocalImage);
  }
}

function handleDrop(event) {
  const files = [...(event.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (!files.length) return;
  event.preventDefault();
  const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);
  if (range && textareaRef.value?.contains(range.commonAncestorContainer)) {
    textareaRef.value.focus({ preventScroll: true });
    textareaRef.value.setSelectionRange(range.startOffset, range.endOffset);
  }
  files.forEach(readLocalImage);
}

const LIST_PREFIX_RE = /^(\s*)([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?(.*)$/;
const QUOTE_PREFIX_RE = /^(\s*)>\s?(.*)$/;

function handleEnter(event) {
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  const { start, end } = getRange();
  if (start !== end) return;
  const val = currentValue.value;
  const lineStart = val.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = val.indexOf('\n', start);
  if (lineEnd === -1) lineEnd = val.length;
  const fullLine = val.slice(lineStart, lineEnd);
  const listMatch = fullLine.match(LIST_PREFIX_RE);
  const quoteMatch = !listMatch && fullLine.match(QUOTE_PREFIX_RE);

  // 空列表项或空引用：按 Enter 退出列表/引用
  if (listMatch && !listMatch[4].trim()) {
    event.preventDefault();
    emitValue(val.slice(0, lineStart) + val.slice(lineEnd), lineStart, lineStart);
    return;
  }
  if (quoteMatch && !quoteMatch[2].trim()) {
    event.preventDefault();
    emitValue(val.slice(0, lineStart) + val.slice(lineEnd), lineStart, lineStart);
    return;
  }

  let continuation = '';
  if (listMatch) {
    const indent = listMatch[1];
    const marker = /^\d/.test(listMatch[2])
      ? `${parseInt(listMatch[2], 10) + 1}. `
      : `${listMatch[2]} `;
    const taskPrefix = listMatch[3] ? '[ ] ' : '';
    continuation = `${indent}${marker}${taskPrefix}`;
  } else if (quoteMatch) {
    continuation = `${quoteMatch[1]}> `;
  }
  if (!continuation) return;

  event.preventDefault();
  const insert = `\n${continuation}`;
  emitValue(val.slice(0, start) + insert + val.slice(start), start + insert.length, start + insert.length);
}

function handleTab(event) {
  event.preventDefault();
  const { start, end } = getRange();
  const val = currentValue.value;
  if (start === end && !event.shiftKey) {
    emitValue(val.slice(0, start) + '  ' + val.slice(end), start + 2, start + 2);
    return;
  }
  const lineStart = val.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = val.indexOf('\n', end);
  if (lineEnd === -1) lineEnd = val.length;
  const lines = val.slice(lineStart, lineEnd).split('\n');
  const replaced = lines
    .map((line) => (event.shiftKey ? line.replace(/^ {1,2}/, '') : `  ${line}`))
    .join('\n');
  emitValue(val.slice(0, lineStart) + replaced + val.slice(lineEnd), lineStart, lineStart + replaced.length);
}

function handleKeydown(event) {
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (mod && !event.altKey) {
    if (key === 'z' && !event.shiftKey) { event.preventDefault(); undo(); return; }
    if (key === 'y' || (key === 'z' && event.shiftKey)) { event.preventDefault(); redo(); return; }
    if (key === 'b') { event.preventDefault(); wrapSelection('**', '**', '粗体文字'); return; }
    if (key === 'i') { event.preventDefault(); wrapSelection('*', '*', '斜体文字'); return; }
    if (key === 'k') { event.preventDefault(); runAction('link'); return; }
    if (key === 'x' && event.shiftKey) { event.preventDefault(); wrapSelection('~~', '~~', '删除线文字'); return; }
    if (key === 'c' && event.shiftKey) { event.preventDefault(); wrapSelection('`', '`', '代码'); return; }
  }
  if (event.altKey && !mod && ['1', '2', '3'].includes(event.key)) {
    event.preventDefault();
    runAction(`h${event.key}`);
    return;
  }
  if (event.key === 'Enter') handleEnter(event);
  else if (event.key === 'Tab') handleTab(event);
}

const toolbarGroups = [
  [
    { icon: Undo2, action: 'undo', title: '撤销 (Ctrl+Z)' },
    { icon: Redo2, action: 'redo', title: '重做 (Ctrl+Y)' },
  ],
  [
    { icon: Heading1, action: 'h1', title: '一级标题 (Alt+1)' },
    { icon: Heading2, action: 'h2', title: '二级标题 (Alt+2)' },
    { icon: Heading3, action: 'h3', title: '三级标题 (Alt+3)' },
    { icon: Pilcrow, action: 'paragraph', title: '正文段落' },
  ],
  [
    { icon: Bold, action: 'bold', title: '粗体 (Ctrl+B)' },
    { icon: Italic, action: 'italic', title: '斜体 (Ctrl+I)' },
    { icon: Strikethrough, action: 'strike', title: '删除线 (Ctrl+Shift+X)' },
    { icon: Code, action: 'inlineCode', title: '行内代码 (Ctrl+Shift+C)' },
  ],
  [
    { icon: List, action: 'ul', title: '无序列表' },
    { icon: ListOrdered, action: 'ol', title: '有序列表' },
    { icon: ListTodo, action: 'task', title: '任务列表' },
    { icon: Quote, action: 'quote', title: '引用块' },
  ],
  [
    { icon: Link2, action: 'link', title: '插入链接 (Ctrl+K)' },
    { icon: ImageIcon, action: 'image', title: '插入图片' },
    { icon: FileCode2, action: 'code', title: '插入代码块' },
    { icon: Table, action: 'table', title: '插入表格' },
    { icon: Minus, action: 'hr', title: '分隔线' },
  ],
];

function runAction(action) {
  switch (action) {
    case 'undo': undo(); return;
    case 'redo': redo(); return;
    case 'h1': prefixLines((l) => `# ${l.replace(/^#{1,6}\s+/, '') || '一级标题'}`); return;
    case 'h2': prefixLines((l) => `## ${l.replace(/^#{1,6}\s+/, '') || '二级标题'}`); return;
    case 'h3': prefixLines((l) => `### ${l.replace(/^#{1,6}\s+/, '') || '三级标题'}`); return;
    case 'paragraph': prefixLines((l) => l.replace(/^#{1,6}\s+|^>\s?|^[-*+]\s+|^\d+[.)]\s+/, '') || '正文段落'); return;
    case 'bold': wrapSelection('**', '**', '粗体文字'); return;
    case 'italic': wrapSelection('*', '*', '斜体文字'); return;
    case 'strike': wrapSelection('~~', '~~', '删除线文字'); return;
    case 'inlineCode': wrapSelection('`', '`', '代码'); return;
    case 'ul': prefixLines((l) => `- ${l.replace(/^[-*+]\s+|^>\s?/, '') || '列表项'}`); return;
    case 'ol': prefixLines((l, i) => `${i + 1}. ${l.replace(/^\d+[.)]\s+|^[-*+]\s+/, '') || '列表项'}`); return;
    case 'task': prefixLines((l) => `- [ ] ${l.replace(/^[-*+]\s+(\[[ xX]\]\s+)?|^>\s?/, '') || '待办事项'}`); return;
    case 'quote': prefixLines((l) => `> ${l.replace(/^>\s?/, '') || '引用内容'}`); return;
    case 'link': {
      const sel = currentValue.value.slice(getRange().start, getRange().end);
      linkText.value = sel;
      linkUrl.value = '';
      showLinkModal.value = true;
      return;
    }
    case 'image':
      imageUrl.value = '';
      imageAlt.value = '';
      showImageModal.value = true;
      return;
    case 'code':
      codeContent.value = '';
      codeLanguage.value = '';
      showCodeModal.value = true;
      return;
    case 'table':
      insertBlock('| 列一 | 列二 | 列三 |\n| --- | --- | --- |\n| 内容 | 内容 | 内容 |', 2);
      return;
    case 'hr':
      insertBlock('---', 0);
      return;
    default: return;
  }
}

function handleEditorScroll() {
  if (!syncScroll.value || viewMode.value !== 'split' || !textareaRef.value || !previewRef.value) return;
  const editor = textareaRef.value;
  const preview = previewRef.value;
  const ratio = editor.scrollTop / Math.max(1, editor.scrollHeight - editor.clientHeight);
  preview.scrollTop = ratio * Math.max(0, preview.scrollHeight - preview.clientHeight);
}

function cycleViewMode() {
  const modes = ['split', 'write', 'preview'];
  const next = modes[(modes.indexOf(viewMode.value) + 1) % modes.length];
  viewMode.value = next;
  mobileTab.value = next === 'preview' ? 'preview' : 'write';
}
</script>

<template>
  <div class="markdown-editor overflow-hidden rounded-xl border border-line bg-surface focus-within:border-accent/50 focus-within:ring-[3px] focus-within:ring-accent/8">
    <!-- 顶部工具条 -->
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/55 px-2 py-2">
      <div
        role="toolbar"
        aria-label="Markdown 编辑工具栏"
        class="scrollbar-thin flex min-w-0 flex-1 flex-nowrap items-center gap-0.5 overflow-x-auto"
      >
        <template v-for="(group, gi) in toolbarGroups" :key="`group-${gi}`">
          <span v-if="gi" class="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
          <button
            v-for="btn in group"
            :key="btn.action"
            type="button"
            class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            :title="btn.title"
            :aria-label="btn.title"
            @mousedown.prevent
            @click="runAction(btn.action)"
          >
            <component :is="btn.icon" class="h-4 w-4" aria-hidden="true" />
          </button>
        </template>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          class="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-fg"
          :title="viewMode === 'split' ? '切换到仅编辑' : viewMode === 'write' ? '切换到仅预览' : '切换到分屏'"
          :aria-label="viewMode === 'split' ? '切换到仅编辑' : viewMode === 'write' ? '切换到仅预览' : '切换到分屏'"
          @click="cycleViewMode"
        >
          <Columns2 class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-fg"
          title="Markdown 语法速查"
          aria-label="Markdown 语法速查"
          @click="showHelp = true"
        >
          <HelpCircle class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- 移动端写/预览切换 -->
    <div class="flex items-center gap-1 border-b border-line bg-surface-2/30 p-1.5 lg:hidden">
      <button
        type="button"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors"
        :class="mobileTab === 'write' ? 'bg-surface text-fg shadow-xs' : 'text-muted'"
        @click="mobileTab = 'write'"
      >
        <PenLine class="h-3.5 w-3.5" />编辑
      </button>
      <button
        type="button"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors"
        :class="mobileTab === 'preview' ? 'bg-surface text-fg shadow-xs' : 'text-muted'"
        @click="mobileTab = 'preview'"
      >
        <Eye class="h-3.5 w-3.5" />预览
      </button>
    </div>

    <!-- 编辑区 + 实时预览 -->
    <div
      class="grid min-w-0"
      :class="viewMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'"
      :style="{ height: minHeight }"
    >
      <div
        class="relative min-w-0"
        :class="[
          viewMode === 'split' && 'lg:border-r lg:border-line',
          mobileTab === 'preview' ? 'hidden lg:block' : 'block',
          viewMode === 'preview' ? 'hidden' : '',
        ]"
      >
        <label for="markdown-editor-input" class="sr-only">Markdown 正文</label>
        <textarea
          id="markdown-editor-input"
          ref="textareaRef"
          :value="currentValue"
          :placeholder="placeholder"
          spellcheck="true"
          aria-label="Markdown 正文"
          class="markdown-source scrollbar-thin block h-full w-full resize-none overflow-y-auto bg-transparent px-4 py-4 font-mono text-[14px] leading-[1.8] text-fg placeholder:text-muted/45 focus:outline-none sm:px-5 sm:py-5"
          @input="handleInput"
          @keydown="handleKeydown"
          @click="updateCursor"
          @keyup="updateCursor"
          @select="updateCursor"
          @scroll="handleEditorScroll"
          @paste="handlePaste"
          @drop="handleDrop"
          @dragover.prevent
        />
      </div>

      <div
        v-if="viewMode !== 'write'"
        class="min-w-0 overflow-hidden"
        :class="mobileTab === 'write' ? 'hidden lg:block' : 'block'"
      >
        <div class="border-b border-line/70 bg-surface-2/30 px-4 py-1.5 text-[11px] font-medium text-muted sm:px-5">
          实时预览
        </div>
        <div ref="previewRef" class="markdown-preview scrollbar-thin h-full overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          <p v-if="!currentValue.trim()" class="text-sm text-muted/55">开始输入后，这里会实时显示排版效果。</p>
          <!-- eslint-disable-next-line vue/no-v-html —— sanitizedPreviewHtml 已解析 Markdown 并过白名单净化 -->
          <div v-else class="rich-text text-sm" v-html="sanitizedPreviewHtml" />
        </div>
      </div>
    </div>

    <!-- 状态栏 -->
    <div class="flex flex-wrap items-center justify-between gap-2 border-t border-line/80 bg-surface-2/30 px-4 py-2 text-[11px] text-muted">
      <div class="flex flex-wrap items-center gap-3">
        <span class="tabular-nums">{{ stat.words.toLocaleString() }} 字</span>
        <span class="tabular-nums">{{ stat.lines }} 行</span>
        <span class="hidden tabular-nums sm:inline">行 {{ cursor.line }}，列 {{ cursor.col }}</span>
        <span class="hidden md:inline">支持拖拽 / 粘贴图片 · Ctrl+B / I / K · Tab 缩进</span>
      </div>
      <button
        v-if="viewMode === 'split'"
        type="button"
        class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors hover:bg-surface-2 hover:text-fg"
        :class="syncScroll && 'text-accent'"
        :aria-pressed="syncScroll"
        title="同步编辑区与预览区滚动"
        @click="syncScroll = !syncScroll"
      >
        <ArrowLeftRight class="h-3 w-3" aria-hidden="true" />同步滚动
        <Check v-if="syncScroll" class="h-3 w-3" aria-hidden="true" />
      </button>
    </div>

    <!-- 插入链接 -->
    <Dialog :open="showLinkModal" title="插入链接" size="sm" @close="showLinkModal = false">
      <form id="md-link-form" class="space-y-4" @submit.prevent="handleInsertLink">
        <div>
          <label for="md-link-text-input" class="mb-1.5 block text-xs font-medium text-fg">链接文字</label>
          <Input id="md-link-text-input" v-model="linkText" placeholder="显示在正文中的文字（留空则使用选中文本）" />
        </div>
        <div>
          <label for="md-link-url-input" class="mb-1.5 block text-xs font-medium text-fg">链接地址</label>
          <Input id="md-link-url-input" v-model="linkUrl" type="text" required placeholder="https://example.com 或 /posts/1" data-autofocus />
        </div>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <Button variant="outline" @click="showLinkModal = false">取消</Button>
          <Button type="submit" form="md-link-form">插入链接</Button>
        </div>
      </template>
    </Dialog>

    <!-- 插入图片 -->
    <Dialog :open="showImageModal" title="插入图片" size="sm" @close="showImageModal = false">
      <form id="md-image-form" class="space-y-4" @submit.prevent="handleInsertImage">
        <div>
          <label for="md-image-url-input" class="mb-1.5 block text-xs font-medium text-fg">图片地址</label>
          <Input id="md-image-url-input" v-model="imageUrl" placeholder="https://… 或站内图片路径" data-autofocus />
        </div>
        <div>
          <label for="md-image-alt-input" class="mb-1.5 block text-xs font-medium text-fg">替代文本（无障碍描述）</label>
          <Input id="md-image-alt-input" v-model="imageAlt" placeholder="描述图片内容，便于读屏器朗读" />
        </div>
        <div class="rounded-xl border border-dashed border-line p-3 text-center">
          <label class="cursor-pointer text-xs font-medium text-accent hover:underline">
            或从本机选择图片（≤ 2MB）
            <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="sr-only" @change="handleImageFileChange" />
          </label>
        </div>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <Button variant="outline" @click="showImageModal = false">取消</Button>
          <Button type="submit" form="md-image-form">插入图片</Button>
        </div>
      </template>
    </Dialog>

    <!-- 插入代码块 -->
    <Dialog :open="showCodeModal" title="插入代码块" size="lg" @close="showCodeModal = false">
      <form id="md-code-form" class="space-y-4" @submit.prevent="handleInsertCode">
        <div>
          <label for="md-code-lang-select" class="mb-1.5 block text-xs font-medium text-fg">编程语言</label>
          <Select id="md-code-lang-select" v-model="codeLanguage">
            <option value="">纯文本 / 自动</option>
            <option value="javascript">JavaScript</option>
            <option value="typescript">TypeScript</option>
            <option value="python">Python</option>
            <option value="html">HTML</option>
            <option value="css">CSS</option>
            <option value="java">Java</option>
            <option value="cpp">C++</option>
            <option value="go">Go</option>
            <option value="rust">Rust</option>
            <option value="sql">SQL</option>
            <option value="bash">Bash</option>
            <option value="json">JSON</option>
            <option value="yaml">YAML</option>
          </Select>
        </div>
        <div>
          <label for="md-code-content-input" class="mb-1.5 block text-xs font-medium text-fg">代码内容</label>
          <Textarea id="md-code-content-input" v-model="codeContent" rows="10" required placeholder="在这里输入代码…" class="font-mono" data-autofocus />
        </div>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <Button variant="outline" @click="showCodeModal = false">取消</Button>
          <Button type="submit" form="md-code-form">插入代码</Button>
        </div>
      </template>
    </Dialog>

    <!-- 语法速查 -->
    <Dialog :open="showHelp" title="Markdown 语法速查" size="md" @close="showHelp = false">
      <div class="grid gap-3 text-xs sm:grid-cols-2">
        <div v-for="row in syntaxHelp" :key="row.label" class="surface-card p-3">
          <p class="font-medium text-fg">{{ row.label }}</p>
          <code class="mt-1.5 block whitespace-pre-wrap rounded-md bg-surface-2 px-2 py-1 font-mono text-[11px] text-accent">{{ row.syntax }}</code>
        </div>
      </div>
    </Dialog>
  </div>
</template>
