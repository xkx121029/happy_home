import test from 'node:test';
import assert from 'node:assert/strict';
import { contentToHtml, markdownToHtml, looksLikeHtml, contentToPlainText, markdownStats } from '~/lib/markdown.js';

// 服务端净化插件依赖 Nuxt 的 defineNuxtPlugin 全局，测试里提供最小桩后再动态导入
globalThis.defineNuxtPlugin = (fn) => fn;
const { sanitizeHtml } = await import('~/plugins/sanitize.server.js');

test('Markdown 基础语法解析为语义 HTML', () => {
  const html = contentToHtml('# 标题\n\n**粗体** 与 *斜体*，还有 `code`。\n\n- 第一项\n- 第二项');
  assert.match(html, /<h1>标题<\/h1>/);
  assert.match(html, /<strong>粗体<\/strong>/);
  assert.match(html, /<em>斜体<\/em>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<li>第一项<\/li>/);
});

test('GFM 表格与任务列表可用且不依赖 input 标签', () => {
  const html = contentToHtml('| A | B |\n| --- | --- |\n| 1 | 2 |\n\n- [x] 完成\n- [ ] 待办');
  assert.match(html, /<table>/);
  assert.match(html, /<th>A<\/th>/);
  assert.match(html, /<li class="task-item"><span class="task-box is-checked"/);
  assert.match(html, /<li class="task-item"><span class="task-box"/);
  assert.doesNotMatch(html, /<input/);
});

test('外链自动补安全属性，站内链接保持相对路径', () => {
  const html = contentToHtml('[外链](https://example.com) 和 [站内](/posts/1)');
  assert.match(html, /href="https:\/\/example\.com"[^>]*target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /href="\/posts\/1"/);
  assert.doesNotMatch(html, /href="\/posts\/1"[^>]*target="_blank"/);
});

test('旧版 HTML 正文被识别并直通，Markdown 不被误判为 HTML', () => {
  assert.equal(looksLikeHtml('<p>旧文章</p><div>内容</div>'), true);
  assert.equal(looksLikeHtml('# 标题\n\n**粗体**'), false);
  assert.equal(looksLikeHtml('行内 <kbd>Ctrl</kbd> 快捷键'), false);
  assert.equal(contentToHtml('<p>旧文章</p>'), '<p>旧文章</p>');
});

test('纯文本提取会去掉 Markdown 标记与 HTML 标签', () => {
  assert.equal(contentToPlainText('## 标题\n\n**粗体** 与 [链接](https://a.com) 和 <b>旧标签</b>'), '标题 粗体 与 链接 和 旧标签');
  assert.equal(contentToPlainText('# 一二三四五六', 3), '一二三…');
});

test('字数与行数统计', () => {
  const stats = markdownStats('# 标题\n\n你好 world\n第二行');
  assert.equal(stats.lines, 4);
  assert.equal(stats.words, 8); // 标题2 + 你好2 + 第二行3 + world1
});

test('Markdown 经统一净化入口后仍保留正常结构且拦截脚本', () => {
  const html = sanitizeHtml('# 安全标题\n\n**重点**\n\n<script>alert(1)</script>\n\n[坏链](javascript:alert(1))');
  assert.match(html, /<h1>安全标题<\/h1>/);
  assert.match(html, /<strong>重点<\/strong>/);
  assert.doesNotMatch(html, /<script/);
  assert.doesNotMatch(html, /javascript:/);
  assert.match(sanitizeHtml('<p>旧 HTML</p><img src="x" onerror="alert(1)">'), /^<p>旧 HTML<\/p><img src="x" ?\/?>$/);
});

test('markdownToHtml 始终按 Markdown 解析', () => {
  assert.match(markdownToHtml('## 二级标题'), /<h2>二级标题<\/h2>/);
});
