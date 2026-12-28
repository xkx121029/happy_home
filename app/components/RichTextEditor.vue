<script setup>
/**
 * 富文本编辑器：命令式 DOM（document.execCommand + contenteditable）。
 *
 * 受控同步策略：
 * - 记录 lastEmittedValue，用户输入产生的 prop 回写直接忽略，绝不 patch innerHTML 打断光标；
 * - 外部 value 真正变化（异步加载完成、版本恢复）时才写入编辑区；
 * - 工具栏按钮使用 mousedown.prevent 保持编辑区选区，链接/图片/代码弹窗保存并恢复 Range。
 */
import {
  Bold, Italic, Underline, List, ListOrdered, AlignLeft, AlignCenter, AlignRight,
  Link as LinkIcon, Image as ImageIcon, Heading1, Heading2, Heading3, Quote, Strikethrough, Minus,
  Undo, Redo, Link2Off, Type, Terminal,
} from 'lucide-vue-next';
import { useToast } from '~/composables/useModal';
import { useSanitize } from '~/composables/useSanitize';
import Dialog from '~/components/ui/Dialog.vue';
import Button from '~/components/ui/Button.vue';
import Input from '~/components/ui/Input.vue';
import Textarea from '~/components/ui/Textarea.vue';
import Select from '~/components/ui/Select.vue';

const props = defineProps({
  value: { type: String, default: '' },
  placeholder: { type: String, default: '从这里开始写作…' },
});

const emit = defineEmits(['update:value']);
const { showToast } = useToast();
const { html: sanitizeHtml } = useSanitize();

const toolbarButtons = [
  { icon: Undo, command: 'undo', title: '撤销 (Ctrl+Z)' },
  { icon: Redo, command: 'redo', title: '重做 (Ctrl+Y)' },
  { type: 'divider' },
  { icon: Heading1, command: 'formatBlock', value: 'h1', title: '标题 1' },
  { icon: Heading2, command: 'formatBlock', value: 'h2', title: '标题 2' },
  { icon: Heading3, command: 'formatBlock', value: 'h3', title: '标题 3' },
  { icon: Type, command: 'formatBlock', value: 'p', title: '正文段落' },
  { type: 'divider' },
  { icon: Bold, command: 'bold', title: '粗体 (Ctrl+B)', state: 'bold' },
  { icon: Italic, command: 'italic', title: '斜体 (Ctrl+I)', state: 'italic' },
  { icon: Underline, command: 'underline', title: '下划线 (Ctrl+U)', state: 'underline' },
  { icon: Strikethrough, command: 'strikeThrough', title: '删除线', state: 'strikeThrough' },
  { type: 'divider' },
  { icon: List, command: 'insertUnorderedList', title: '无序列表', state: 'insertUnorderedList' },
  { icon: ListOrdered, command: 'insertOrderedList', title: '有序列表', state: 'insertOrderedList' },
  { type: 'divider' },
  { icon: AlignLeft, command: 'justifyLeft', title: '左对齐' },
  { icon: AlignCenter, command: 'justifyCenter', title: '居中对齐' },
  { icon: AlignRight, command: 'justifyRight', title: '右对齐' },
  { icon: Quote, command: 'formatBlock', value: 'blockquote', title: '引用块' },
  { icon: Minus, command: 'insertHorizontalRule', title: '分隔线' },
];

const editorRef = ref(null);
let lastEmittedValue = props.value || '';
let savedRange = null;

const activeStates = ref({});
const charCount = ref(0);
const isEmpty = computed(() => !props.value || props.value.replace(/<[^>]*>/g, '').trim() === '');

function updateCharCount() {
  if (!editorRef.value) return;
  charCount.value = editorRef.value.textContent.replace(/\s+/g, '').length;
}

function writeExternalValue(value) {
  if (!editorRef.value) return;
  editorRef.value.innerHTML = sanitizeHtml(value || '');
  lastEmittedValue = value || '';
  isEmptyTick.value += 1;
  updateCharCount();
}

const isEmptyTick = ref(0);
const showEmptyPlaceholder = computed(() => {
  isEmptyTick.value;
  if (!editorRef.value) return isEmpty.value;
  return !editorRef.value.textContent.trim() && !editorRef.value.querySelector('img, pre, hr');
});

onMounted(() => {
  if (props.value) editorRef.value.innerHTML = sanitizeHtml(props.value);
  lastEmittedValue = props.value || '';
  updateCharCount();
  document.addEventListener('selectionchange', handleSelectionChange);
});

onBeforeUnmount(() => {
  document.removeEventListener('selectionchange', handleSelectionChange);
});

watch(
  () => props.value,
  (value) => {
    const next = value || '';
    if (!editorRef.value) return;
    // 自己输入引起的回显不覆盖 DOM，避免光标跳动
    if (next === lastEmittedValue || next === editorRef.value.innerHTML) return;
    writeExternalValue(next);
  }
);

function isInsideEditor(node) {
  if (!editorRef.value || !node) return false;
  const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentNode;
  return editorRef.value === element || editorRef.value.contains(element);
}

function handleSelectionChange() {
  if (!editorRef.value) return;
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !isInsideEditor(selection.getRangeAt(0).commonAncestorContainer)) return;
  savedRange = selection.getRangeAt(0).cloneRange();

  const next = {};
  for (const btn of toolbarButtons) {
    if (!btn.state) continue;
    try { next[btn.state] = document.queryCommandState(btn.state); } catch { next[btn.state] = false; }
  }
  activeStates.value = next;
}

function saveSelection() {
  const selection = window.getSelection();
  if (selection?.rangeCount && isInsideEditor(selection.getRangeAt(0).commonAncestorContainer)) {
    savedRange = selection.getRangeAt(0).cloneRange();
    return selection.toString();
  }
  return '';
}

function restoreSelection() {
  if (!editorRef.value) return;
  editorRef.value.focus({ preventScroll: true });
  const selection = window.getSelection();
  selection.removeAllRanges();
  try {
    if (savedRange && isInsideEditor(savedRange.commonAncestorContainer)) selection.addRange(savedRange);
    else throw new Error('no range');
  } catch {
    const range = document.createRange();
    range.selectNodeContents(editorRef.value);
    range.collapse(false);
    selection.addRange(range);
    savedRange = range.cloneRange();
  }
}

function insertNodeAtSelection(node) {
  restoreSelection();
  const selection = window.getSelection();
  const range = selection.getRangeAt(0);
  range.deleteContents();
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  savedRange = range.cloneRange();
  emitValue();
}

const emitValue = () => {
  if (!editorRef.value) return;
  const html = editorRef.value.innerHTML;
  lastEmittedValue = html;
  emit('update:value', html);
  updateCharCount();
  isEmptyTick.value += 1;
};

const executeCommand = (command, cmdValue = null) => {
  if (command === 'createLink') {
    const selectedText = saveSelection();
    linkText.value = selectedText;
    linkUrl.value = '';
    showLinkModal.value = true;
    return;
  }
  if (command === 'insertImage') {
    saveSelection();
    imageUrl.value = '';
    imageAlt.value = '';
    showImageModal.value = true;
    return;
  }
  if (command === 'insertCodeBlock') {
    saveSelection();
    codeContent.value = '';
    codeLanguage.value = '';
    showCodeModal.value = true;
    return;
  }

  editorRef.value?.focus({ preventScroll: true });
  try { document.execCommand(command, false, cmdValue); } catch { /* 浏览器不支持时忽略 */ }
  emitValue();
  handleSelectionChange();
};

function normalizeLinkHref(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  if (value.startsWith('#')) return value;
  if (/^https?:\/\//i.test(value) || /^mailto:/i.test(value) || /^tel:/i.test(value)) return value;
  return `https://${value.replace(/^javascript:/i, '')}`;
}

const showLinkModal = ref(false);
const showImageModal = ref(false);
const showCodeModal = ref(false);
const linkUrl = ref('');
const linkText = ref('');
const imageUrl = ref('');
const imageAlt = ref('');
const codeContent = ref('');
const codeLanguage = ref('');

const handleInsertLink = () => {
  const href = normalizeLinkHref(linkUrl.value);
  if (!href || href === 'https://') {
    showToast('请输入有效的链接地址', 'warning');
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.textContent = linkText.value.trim() || href;
  if (/^https?:\/\//i.test(href)) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  insertNodeAtSelection(anchor);
  showLinkModal.value = false;
};

function buildImage(url, alt) {
  const img = document.createElement('img');
  img.src = url;
  img.alt = alt || '插图';
  img.loading = 'lazy';
  img.style.maxWidth = '100%';
  img.style.height = 'auto';
  return img;
}

const handleInsertImage = () => {
  const raw = imageUrl.value.trim();
  if (!raw) {
    showToast('请输入图片地址或选择本地图片', 'warning');
    return;
  }
  const src = raw.startsWith('/') || /^https?:\/\//i.test(raw) || raw.startsWith('data:image/') ? raw : `https://${raw}`;
  insertNodeAtSelection(buildImage(src, imageAlt.value.trim()));
  showImageModal.value = false;
};

const handleImageFileChange = (event) => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (file) insertLocalImageFile(file);
};

const handleInsertCodeBlock = () => {
  if (!codeContent.value.trim()) {
    showToast('请输入代码内容', 'warning');
    return;
  }
  const pre = document.createElement('pre');
  const code = document.createElement('code');
  if (codeLanguage.value) code.className = `language-${codeLanguage.value}`;
  code.textContent = codeContent.value;
  pre.appendChild(code);
  insertNodeAtSelection(pre);
  const paragraph = document.createElement('p');
  paragraph.innerHTML = '<br>';
  insertNodeAtSelection(paragraph);
  showCodeModal.value = false;
};

function insertLocalImageFile(file) {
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
    insertNodeAtSelection(buildImage(String(event.target.result), file.name.replace(/\.[^.]+$/, '')));
  };
  reader.onerror = () => showToast('读取图片失败，请重试', 'error');
  reader.readAsDataURL(file);
}

const handleKeyDown = (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (key === 'b') { e.preventDefault(); executeCommand('bold'); }
  else if (key === 'i') { e.preventDefault(); executeCommand('italic'); }
  else if (key === 'u') { e.preventDefault(); executeCommand('underline'); }
  else if (key === 'k') { e.preventDefault(); executeCommand('createLink'); }
};

const handleDrop = (e) => {
  const files = [...(e.dataTransfer?.files || [])].filter((file) => file.type.startsWith('image/'));
  if (files.length) {
    e.preventDefault();
    const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    if (range && isInsideEditor(range.commonAncestorContainer)) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      savedRange = range.cloneRange();
    }
    files.forEach(insertLocalImageFile);
    return;
  }
  // 外部 HTML 拖拽只保留纯文本或安全图片地址，避免带入脚本样式
  const html = e.dataTransfer?.getData('text/html');
  if (html) {
    e.preventDefault();
    const temp = document.createElement('div');
    temp.innerHTML = html;
    const imgs = [...temp.querySelectorAll('img')].map((img) => buildImage(img.src, img.alt));
    if (imgs.length) imgs.forEach((img) => insertNodeAtSelection(img));
    else {
      const plain = temp.textContent || '';
      if (plain) document.execCommand('insertText', false, plain);
      emitValue();
    }
  }
};
</script>

<template>
  <div class="rounded-xl border border-line bg-surface focus-within:border-accent/50 focus-within:ring-[3px] focus-within:ring-accent/8">
    <div
      role="toolbar"
      aria-label="富文本编辑工具栏"
      class="scrollbar-thin flex flex-nowrap items-center gap-0.5 overflow-x-auto rounded-t-xl border-b border-line bg-surface-2/55 p-2 md:flex-wrap md:overflow-x-visible"
    >
      <template v-for="(btn, index) in toolbarButtons" :key="btn.type === 'divider' ? `divider-${index}` : `btn-${index}`">
        <span v-if="btn.type === 'divider'" class="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
        <button
          v-else
          type="button"
          class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-fg"
          :class="btn.state && activeStates[btn.state] && 'bg-accent/12 text-accent'"
          :title="btn.title"
          :aria-label="btn.title"
          :aria-pressed="btn.state ? Boolean(activeStates[btn.state]) : undefined"
          @mousedown.prevent
          @click="executeCommand(btn.command, btn.value)"
        >
          <component :is="btn.icon" class="h-4 w-4" aria-hidden="true" />
        </button>
      </template>

      <span class="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
      <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-accent" title="插入链接 (Ctrl+K)" aria-label="插入链接" @mousedown.prevent @click="executeCommand('createLink')">
        <LinkIcon class="h-4 w-4" />
      </button>
      <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-fg" title="移除链接" aria-label="移除链接" @mousedown.prevent @click="executeCommand('unlink')">
        <Link2Off class="h-4 w-4" />
      </button>
      <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-accent" title="插入图片" aria-label="插入图片" @mousedown.prevent @click="executeCommand('insertImage')">
        <ImageIcon class="h-4 w-4" />
      </button>
      <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-accent" title="插入代码块" aria-label="插入代码块" @mousedown.prevent @click="executeCommand('insertCodeBlock')">
        <Terminal class="h-4 w-4" />
      </button>
    </div>

    <div
      ref="editorRef"
      contenteditable="true"
      role="textbox"
      aria-multiline="true"
      aria-label="正文内容"
      spellcheck="true"
      class="rich-text-editor min-h-[26rem] px-4 py-5 focus:outline-none sm:px-6 sm:py-6"
      :class="{ 'is-empty': showEmptyPlaceholder }"
      :data-placeholder="placeholder"
      @input="emitValue"
      @keydown="handleKeyDown"
      @drop="handleDrop"
      @paste="($event) => { const files = [...($event.clipboardData?.files || [])].filter(f => f.type.startsWith('image/')); if (files.length) { $event.preventDefault(); files.forEach(insertLocalImageFile); } }"
      @dragover.prevent
    />

    <div class="flex items-center justify-between border-t border-line/80 bg-surface-2/30 px-4 py-2 text-[11px] text-muted">
      <span>支持拖拽或粘贴图片直接插入</span>
      <span class="tabular-nums">{{ charCount.toLocaleString() }} 字</span>
    </div>

    <!-- 插入链接 -->
    <Dialog :open="showLinkModal" title="插入链接" size="sm" @close="showLinkModal = false">
      <form id="link-form" class="space-y-4" @submit.prevent="handleInsertLink">
        <div>
          <label for="link-text-input" class="mb-1.5 block text-xs font-medium text-fg">链接文字</label>
          <Input id="link-text-input" v-model="linkText" placeholder="显示在正文中的文字" />
        </div>
        <div>
          <label for="link-url-input" class="mb-1.5 block text-xs font-medium text-fg">链接地址</label>
          <Input id="link-url-input" v-model="linkUrl" type="text" required placeholder="https://example.com 或 /posts/1" data-autofocus />
        </div>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <Button variant="outline" @click="showLinkModal = false">取消</Button>
          <Button type="submit" form="link-form">插入链接</Button>
        </div>
      </template>
    </Dialog>

    <!-- 插入图片 -->
    <Dialog :open="showImageModal" title="插入图片" size="sm" @close="showImageModal = false">
      <form id="image-form" class="space-y-4" @submit.prevent="handleInsertImage">
        <div>
          <label for="image-url-input" class="mb-1.5 block text-xs font-medium text-fg">图片地址</label>
          <Input id="image-url-input" v-model="imageUrl" placeholder="https://… 或站内图片路径" data-autofocus />
        </div>
        <div>
          <label for="image-alt-input" class="mb-1.5 block text-xs font-medium text-fg">替代文本（无障碍描述）</label>
          <Input id="image-alt-input" v-model="imageAlt" placeholder="描述图片内容，便于读屏器朗读" />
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
          <Button type="submit" form="image-form">插入图片</Button>
        </div>
      </template>
    </Dialog>

    <!-- 插入代码块 -->
    <Dialog :open="showCodeModal" title="插入代码块" size="lg" @close="showCodeModal = false">
      <form id="code-form" class="space-y-4" @submit.prevent="handleInsertCodeBlock">
        <div>
          <label for="code-lang-select" class="mb-1.5 block text-xs font-medium text-fg">编程语言</label>
          <Select id="code-lang-select" v-model="codeLanguage">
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
          <label for="code-content-input" class="mb-1.5 block text-xs font-medium text-fg">代码内容</label>
          <Textarea id="code-content-input" v-model="codeContent" rows="10" required placeholder="在这里输入代码…" class="font-mono" data-autofocus />
        </div>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <Button variant="outline" @click="showCodeModal = false">取消</Button>
          <Button type="submit" form="code-form">插入代码</Button>
        </div>
      </template>
    </Dialog>
  </div>
</template>
