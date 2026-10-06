<script setup>
/**
 * 富文本编辑器（document.execCommand + contenteditable，命令式 DOM）。
 *
 * 与旧 React 版保持同一个关键设计：**受控 innerHTML 不走双向绑定** ——
 * 框架化地每次 patch 覆盖 DOM 会丢光标，这里只在首次挂载时把外部 value
 * 写进编辑区，此后编辑区是内容的所有者，输入 / 插入时才通过 onChange
 * 向外回传，外部对 value 的后续变化不再写回。
 */
import {
  Bold, Italic, Underline, List, ListOrdered, AlignLeft, AlignCenter, AlignRight,
  Link as LinkIcon, Image as ImageIcon, Heading1, Heading2, Heading3, Quote, Code, Strikethrough, Minus,
  Undo, Redo, Link2Off, Type, X, Terminal,
} from 'lucide-vue-next';
import { useToast } from '~/composables/useModal';

const props = defineProps({
  value: { type: String, default: '' },
  placeholder: { type: String, default: '开始编写内容...' },
});

const emit = defineEmits(['update:value']);

const { showToast } = useToast();

const toolbarButtons = [
  { icon: Undo, command: 'undo', title: '撤销 (Ctrl+Z)' },
  { icon: Redo, command: 'redo', title: '重做 (Ctrl+Y)' },
  { type: 'divider' },
  { icon: Heading1, command: 'formatBlock', value: 'h1', title: '标题1' },
  { icon: Heading2, command: 'formatBlock', value: 'h2', title: '标题2' },
  { icon: Heading3, command: 'formatBlock', value: 'h3', title: '标题3' },
  { type: 'divider' },
  { icon: Type, command: 'formatBlock', value: 'p', title: '正文' },
  { icon: Bold, command: 'bold', title: '粗体 (Ctrl+B)' },
  { icon: Italic, command: 'italic', title: '斜体 (Ctrl+I)' },
  { icon: Underline, command: 'underline', title: '下划线 (Ctrl+U)' },
  { icon: Strikethrough, command: 'strikeThrough', title: '删除线' },
  { type: 'divider' },
  { icon: List, command: 'insertUnorderedList', title: '无序列表' },
  { icon: ListOrdered, command: 'insertOrderedList', title: '有序列表' },
  { type: 'divider' },
  { icon: AlignLeft, command: 'justifyLeft', title: '左对齐' },
  { icon: AlignCenter, command: 'justifyCenter', title: '居中对齐' },
  { icon: AlignRight, command: 'justifyRight', title: '右对齐' },
  { type: 'divider' },
  { icon: Minus, command: 'insertHorizontalRule', title: '分隔线' },
  { icon: Quote, command: 'formatBlock', value: 'blockquote', title: '引用' },
];

const editorRef = ref(null);

const showLinkModal = ref(false);
const showImageModal = ref(false);
const showCodeModal = ref(false);
const linkUrl = ref('');
const linkText = ref('');
const imageUrl = ref('');
const imageAlt = ref('');
const codeContent = ref('');
const codeLanguage = ref('');

onMounted(() => {
  if (editorRef.value && props.value) {
    editorRef.value.innerHTML = props.value;
  }
});

const emitValue = () => {
  if (editorRef.value) emit('update:value', editorRef.value.innerHTML);
};

const executeCommand = (command, cmdValue = null) => {
  // 只打开弹窗的命令，不触发内容更新
  if (command === 'createLink') {
    showLinkModal.value = true;
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
      linkText.value = selection.getRangeAt(0).toString();
    }
    return;
  } else if (command === 'insertImage') {
    showImageModal.value = true;
    return;
  } else if (command === 'insertCodeBlock') {
    showCodeModal.value = true;
    return;
  } else if (command === 'removeLink') {
    document.execCommand('unlink', false, null);
  } else {
    document.execCommand(command, false, cmdValue);
  }

  if (editorRef.value) {
    editorRef.value.focus();
    emitValue();
  }
};

const handleInsertLink = () => {
  if (!linkUrl.value) {
    showToast('请输入链接地址', 'warning');
    return;
  }

  let finalUrl = linkUrl.value.trim();
  if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
    finalUrl = 'https://' + finalUrl;
  }

  const selection = window.getSelection();
  const linkTextToUse = linkText.value.trim() || finalUrl;

  const anchor = document.createElement('a');
  anchor.href = finalUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.textContent = linkTextToUse;
  anchor.style.color = '#3b82f6';
  anchor.style.textDecoration = 'underline';

  editorRef.value.focus();

  if (selection.rangeCount > 0 && selection.toString().trim()) {
    const range = selection.getRangeAt(0);
    range.deleteContents();
    range.insertNode(anchor);
    range.collapse(false);
  } else {
    const range = document.createRange();
    range.selectNodeContents(editorRef.value);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
    editorRef.value.appendChild(anchor);
    editorRef.value.appendChild(document.createElement('br'));
  }

  showLinkModal.value = false;
  linkUrl.value = '';
  linkText.value = '';
  emitValue();
};

const handleInsertImage = () => {
  if (!imageUrl.value) {
    showToast('请输入图片地址', 'warning');
    return;
  }

  let finalUrl = imageUrl.value.trim();
  if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
    finalUrl = 'https://' + finalUrl;
  }

  const img = document.createElement('img');
  img.src = finalUrl;
  img.alt = imageAlt.value.trim() || '图片';
  img.style.maxWidth = '100%';
  img.style.height = 'auto';
  img.style.display = 'block';
  img.style.margin = '1rem 0';
  img.style.borderRadius = '0.5rem';

  editorRef.value.focus();

  const selection = window.getSelection();
  if (selection.rangeCount > 0) {
    const range = selection.getRangeAt(0);
    range.deleteContents();
    range.insertNode(img);
    range.collapse(false);
  } else {
    editorRef.value.appendChild(img);
    editorRef.value.appendChild(document.createElement('br'));
  }

  showImageModal.value = false;
  imageUrl.value = '';
  imageAlt.value = '';
  emitValue();
};

const handleInsertCodeBlock = () => {
  if (codeContent.value && codeContent.value.trim()) {
    const pre = document.createElement('pre');
    pre.style.cssText = `
      background-color: #1e293b;
      color: #e2e8f0;
      padding: 1rem;
      border-radius: 0.5rem;
      overflow-x: auto;
      font-family: 'Courier New', Courier, monospace;
      font-size: 0.875rem;
      line-height: 1.5;
      margin: 1rem 0;
    `;

    const code = document.createElement('code');
    if (codeLanguage.value) code.className = `language-${codeLanguage.value}`;
    code.textContent = codeContent.value;

    pre.appendChild(code);

    editorRef.value.focus();
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(pre);
      range.collapse(false);
    } else {
      editorRef.value.appendChild(pre);
      editorRef.value.appendChild(document.createElement('br'));
    }

    showCodeModal.value = false;
    codeContent.value = '';
    codeLanguage.value = '';
    emitValue();
  }
};

const handleKeyDown = (e) => {
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'b') {
      e.preventDefault();
      executeCommand('bold');
    } else if (e.key === 'i') {
      e.preventDefault();
      executeCommand('italic');
    } else if (e.key === 'u') {
      e.preventDefault();
      executeCommand('underline');
    } else if (e.key === 'k') {
      e.preventDefault();
      executeCommand('createLink');
    }
  }
};

const handleDrop = (e) => {
  e.preventDefault();
  const html = e.dataTransfer.getData('text/html');

  if (html) {
    const temp = document.createElement('div');
    temp.innerHTML = html;
    const img = temp.querySelector('img');
    if (img && img.src) {
      const newImg = document.createElement('img');
      newImg.src = img.src;
      newImg.alt = img.alt || '图片';
      newImg.style.maxWidth = '100%';
      newImg.style.height = 'auto';

      const selection = window.getSelection();
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        range.insertNode(newImg);
      }

      emitValue();
    }
  }
};
</script>

<template>
  <div class="border border-line rounded-lg overflow-hidden bg-surface">
    <div class="flex flex-wrap items-center gap-1 p-2 bg-bg border-b border-line">
      <template v-for="(btn, index) in toolbarButtons" :key="btn.type === 'divider' ? `divider-${index}` : `btn-${index}`">
        <div v-if="btn.type === 'divider'" class="w-px h-6 bg-line mx-1" />
        <button
          v-else
          type="button"
          class="p-2 text-muted hover:text-fg hover:bg-surface-2 rounded transition-colors"
          :title="btn.title"
          @click="executeCommand(btn.command, btn.value)"
        >
          <component :is="btn.icon" class="w-4 h-4" />
        </button>
      </template>

      <div class="w-px h-6 bg-line mx-1" />
      <button
        type="button"
        class="p-2 text-muted hover:text-accent hover:bg-surface-2 rounded transition-colors"
        title="插入链接 (Ctrl+K)"
        @click="executeCommand('createLink')"
      >
        <LinkIcon class="w-4 h-4" />
      </button>
      <button
        type="button"
        class="p-2 text-muted hover:text-danger hover:bg-surface-2 rounded transition-colors"
        title="移除链接"
        @click="executeCommand('removeLink')"
      >
        <Link2Off class="w-4 h-4" />
      </button>
      <button
        type="button"
        class="p-2 text-muted hover:text-info hover:bg-surface-2 rounded transition-colors"
        title="插入图片"
        @click="executeCommand('insertImage')"
      >
        <ImageIcon class="w-4 h-4" />
      </button>

      <div class="w-px h-6 bg-line mx-1" />
      <button
        type="button"
        class="p-2 text-muted hover:text-success hover:bg-surface-2 rounded transition-colors"
        title="插入代码块"
        @click="executeCommand('insertCodeBlock')"
      >
        <Terminal class="w-4 h-4" />
      </button>
    </div>

    <div
      ref="editorRef"
      contenteditable="true"
      class="min-h-[400px] p-4 focus:outline-none text-fg bg-surface"
      :data-placeholder="placeholder"
      @input="emitValue"
      @keydown="handleKeyDown"
      @drop="handleDrop"
      @dragover.prevent
    />

    <!-- 链接弹窗 -->
    <div v-if="showLinkModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-lg p-6 w-full max-w-md mx-4">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-lg font-semibold text-fg">插入链接</h3>
          <button type="button" class="text-muted hover:text-fg" @click="showLinkModal = false">
            <X class="w-5 h-5" />
          </button>
        </div>
        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-fg mb-1">链接文本</label>
            <input
              v-model="linkText"
              type="text"
              placeholder="输入链接显示文本"
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-fg mb-1">链接地址</label>
            <input
              v-model="linkUrl"
              type="text"
              placeholder="https://example.com"
              autofocus
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div class="flex gap-3">
            <button type="button" class="flex-1 px-4 py-2 border border-line text-fg rounded-lg hover:bg-surface-2" @click="showLinkModal = false">
              取消
            </button>
            <button
              type="button"
              :disabled="!linkUrl"
              class="flex-1 px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700 disabled:opacity-50 disabled:cursor-not-allowed"
              @click="handleInsertLink"
            >
              插入链接
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 图片弹窗 -->
    <div v-if="showImageModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-lg p-6 w-full max-w-md mx-4">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-lg font-semibold text-fg">插入图片</h3>
          <button type="button" class="text-muted hover:text-fg" @click="showImageModal = false">
            <X class="w-5 h-5" />
          </button>
        </div>
        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-fg mb-1">图片地址</label>
            <input
              v-model="imageUrl"
              type="text"
              placeholder="https://example.com/image.jpg"
              autofocus
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-fg mb-1">图片描述（可选）</label>
            <input
              v-model="imageAlt"
              type="text"
              placeholder="图片描述文字"
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div class="flex gap-3">
            <button type="button" class="flex-1 px-4 py-2 border border-line text-fg rounded-lg hover:bg-surface-2" @click="showImageModal = false">
              取消
            </button>
            <button
              type="button"
              :disabled="!imageUrl"
              class="flex-1 px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-700 disabled:opacity-50 disabled:cursor-not-allowed"
              @click="handleInsertImage"
            >
              插入图片
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 代码块弹窗 -->
    <div v-if="showCodeModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-surface rounded-lg p-6 w-full max-w-2xl mx-4">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-lg font-semibold text-fg">插入代码块</h3>
          <button type="button" class="text-muted hover:text-fg" @click="showCodeModal = false">
            <X class="w-5 h-5" />
          </button>
        </div>
        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-fg mb-1">编程语言（可选）</label>
            <select
              v-model="codeLanguage"
              class="w-full px-3 py-2 border border-line rounded-lg bg-surface text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="">自动检测</option>
              <option value="javascript">JavaScript</option>
              <option value="python">Python</option>
              <option value="html">HTML</option>
              <option value="css">CSS</option>
              <option value="java">Java</option>
              <option value="cpp">C++</option>
              <option value="csharp">C#</option>
              <option value="php">PHP</option>
              <option value="ruby">Ruby</option>
              <option value="go">Go</option>
              <option value="rust">Rust</option>
              <option value="sql">SQL</option>
              <option value="bash">Bash</option>
              <option value="json">JSON</option>
              <option value="xml">XML</option>
              <option value="yaml">YAML</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-fg mb-1">代码内容</label>
            <textarea
              v-model="codeContent"
              placeholder="在这里输入代码..."
              rows="10"
              class="w-full px-3 py-2 border border-line rounded-lg bg-bg text-line font-mono text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div class="flex gap-3">
            <button type="button" class="flex-1 px-4 py-2 border border-line text-fg rounded-lg hover:bg-surface-2" @click="showCodeModal = false">
              取消
            </button>
            <button type="button" class="flex-1 px-4 py-2 bg-success text-success-fg rounded-lg hover:bg-success" @click="handleInsertCodeBlock">
              插入代码
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
