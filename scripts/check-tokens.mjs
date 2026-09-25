#!/usr/bin/env node
/**
 * 防回潮护栏：禁止 app/ 里再出现调色板类名与 dark: 颜色变体，
 * 并要求 v-html 只绑定已净化的变量。
 *
 * 阶段 3 把全站约 1500 处硬编码颜色换成语义 token 之后，必须有东西挡住下一次
 * 「顺手写个 bg-gray-100」—— 否则过两周又会长回原样，而且这次是长在 token
 * 之上，更难拆。用独立脚本而不是 ESLint no-restricted-syntax，是因为
 * className={`...`} 里的类名在 AST 上是 TemplateElement，选择器写起来很脆。
 *
 * 检查范围只到类名属性值内部，所以 alert 文案、注释、CustomCSS 里的
 * CSS 示例文本都不会被误报。
 *
 * 批次 1 起扫描根从 src/ 换成 app/（新 Nuxt 应用），属性名同时认 React 的
 * className 与 Vue 的 class / :class / v-bind:class —— :class 的值是 JS 表达式，
 * 因此额外抽一遍字符串字面量，才能覆盖 {'bg-gray-100': active} 这类写法。
 * 旧的 src/ 只剩迁移期兼容层（纯 re-export），本脚本不再扫它。
 *
 * 用法：npm run check:tokens
 */

import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(process.cwd(), 'app');

/** 主题定义自身必须能写调色板值，豁免。运行时的 CSS 变量也定义在 tokens.css。 */
const EXEMPT = new Set([
  'app/theme/palettes.js',
  'app/theme/apply.js',
  'app/assets/css/tokens.css',
]);

const PALETTE_UTILS = 'bg|text|border|divide|ring|from|via|to|fill|stroke|decoration|placeholder|outline|caret|shadow|accent';
const PALETTE_NAMES =
  'gray|slate|zinc|neutral|stone|blue|sky|cyan|teal|emerald|green|lime|yellow|amber|orange|red|rose|pink|purple|violet|indigo|fuchsia|primary';

const PALETTE_RE = new RegExp(
  `(?:^|\\s)((?:[a-z-]+:)*(?:${PALETTE_UTILS})-(?:${PALETTE_NAMES})-\\d{2,3})`
);
const DARK_RE = new RegExp(
  `(?:^|\\s)((?:[a-z-]+:)*dark:(?:[a-z-]+:)*(?:${PALETTE_UTILS})-(?:${PALETTE_NAMES}|white|black)(?:-\\d{2,3})?(?:/\\d{1,3})?)`
);

/* ---------- 只抽取 className 属性值 ---------- */

function findStringEnd(src, i) {
  const q = src[i];
  let j = i + 1;
  while (j < src.length) {
    if (src[j] === '\\') {
      j += 2;
      continue;
    }
    if (src[j] === q) return j;
    j++;
  }
  return -1;
}

function findBalanced(src, i) {
  let depth = 0;
  let j = i;
  while (j < src.length) {
    const ch = src[j];
    if (ch === '"' || ch === "'") {
      const e = findStringEnd(src, j);
      if (e === -1) return -1;
      j = e + 1;
      continue;
    }
    if (ch === '`') {
      const e = findTemplateEnd(src, j);
      if (e === -1) return -1;
      j = e + 1;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return j;
    }
    j++;
  }
  return -1;
}

function findTemplateEnd(src, i) {
  let j = i + 1;
  while (j < src.length) {
    const ch = src[j];
    if (ch === '\\') {
      j += 2;
      continue;
    }
    if (ch === '`') return j;
    if (ch === '$' && src[j + 1] === '{') {
      const e = findBalanced(src, j + 1);
      if (e === -1) return -1;
      j = e + 1;
      continue;
    }
    j++;
  }
  return -1;
}

function scanLiterals(src, start, end, out = []) {
  let i = start;
  while (i < end) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      const e = findStringEnd(src, i);
      if (e === -1 || e > end) break;
      out.push(src.slice(i + 1, e));
      i = e + 1;
      continue;
    }
    if (ch === '`') {
      let j = i + 1;
      let segStart = j;
      while (j < end) {
        const c = src[j];
        if (c === '\\') {
          j += 2;
          continue;
        }
        if (c === '`') break;
        if (c === '$' && src[j + 1] === '{') {
          if (j > segStart) out.push(src.slice(segStart, j));
          const e = findBalanced(src, j + 1);
          if (e === -1) return out;
          scanLiterals(src, j + 2, e, out);
          j = e + 1;
          segStart = j;
          continue;
        }
        j++;
      }
      if (j > segStart) out.push(src.slice(segStart, j));
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}

function extractClassNames(src) {
  const out = [];
  // className 必须排在 class 前面：否则在 className="..." 上会先匹配到 class，
  // 把剩下的 Name=" 当成值解析。
  const re = /(?:className|v-bind:class|:class|class)\s*=\s*/g;
  let m;
  while ((m = re.exec(src))) {
    const before = src[m.index - 1];
    if (before && /[A-Za-z0-9_$.\-]/.test(before)) continue;
    const line = src.slice(0, m.index).split('\n').length;
    const i = re.lastIndex;
    if (src[i] === '"' || src[i] === "'") {
      const end = findStringEnd(src, i);
      if (end === -1) continue;
      pushValue(src.slice(i + 1, end), line, out);
      re.lastIndex = end + 1;
    } else if (src[i] === '{') {
      const end = findBalanced(src, i);
      if (end === -1) continue;
      const lits = [];
      scanLiterals(src, i + 1, end, lits);
      for (const l of lits) out.push({ text: l, line });
      re.lastIndex = end + 1;
    }
  }
  return out;
}

/**
 * 属性值入账。
 *
 * 原样收下整段值，再补一遍字符串字面量：Vue 的 :class 与 React 的
 * className={...} 里放的都是 JS 表达式，`{'bg-gray-100': active}` 这种写法
 * 只有连字面量一起抽才看得见；而普通的 `class="p-4"` 本身没有引号，
 * 抽字面量会得到空数组，所以整段值也必须收。
 */
function pushValue(raw, line, out) {
  out.push({ text: raw, line });
  const lits = scanLiterals(raw, 0, raw.length);
  for (const l of lits) {
    if (l !== raw) out.push({ text: l, line });
  }
}

/**
 * v-html 只允许绑定「名字就写明已净化」的单个变量。
 *
 * 服务端渲染 + 客户端 hydration 的组件里直接塞 v-html 等于把 XSS 的可能性
 * 交给每个调用点去回忆：必须先用 sanitizeHtml() 处理过再渲染。静态检查没法
 * 追踪数据流，所以用命名约定兜住 —— 变量名以 sanitized / safe / clean / trusted
 * 开头才算数，复杂表达式（函数调用、属性访问）一律拒绝。
 */
const VHTML_RE = /v-html\s*=\s*("|')([\s\S]*?)\1/g;
const SANITIZED_NAME_RE = /^(sanitized|safe|clean|trusted)/i;
const IDENTIFIER_RE = /^[A-Za-z_$][\w$]*$/;

function checkVHtml(src, rel, problems) {
  for (const m of src.matchAll(VHTML_RE)) {
    const expr = m[2].trim();
    const line = src.slice(0, m.index).split('\n').length;
    if (!IDENTIFIER_RE.test(expr)) {
      problems.push(
        `${rel}:${line}  v-html 只能绑定单个变量，不能是表达式「${expr}」——先算出已净化的值再渲染`
      );
    } else if (!SANITIZED_NAME_RE.test(expr)) {
      problems.push(
        `${rel}:${line}  v-html 绑定的「${expr}」看起来没有净化过，请先经 app/lib/sanitize.js 的 sanitizeHtml()，并把变量命名为 sanitized* / safe* / trusted*`
      );
    }
  }
}

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else if (/\.(vue|jsx|tsx|js|ts)$/.test(e.name)) acc.push(full);
  }
  return acc;
}

const problems = [];
for (const file of walk(SRC)) {
  const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');
  if (EXEMPT.has(rel)) continue;
  const source = fs.readFileSync(file, 'utf8');

  checkVHtml(source, rel, problems);

  for (const { text, line } of extractClassNames(source)) {
    for (const m of text.matchAll(new RegExp(PALETTE_RE.source, 'g'))) {
      problems.push(`${rel}:${line}  调色板类名「${m[1]}」`);
    }
    for (const m of text.matchAll(new RegExp(DARK_RE.source, 'g'))) {
      problems.push(`${rel}:${line}  dark: 颜色变体「${m[1]}」`);
    }
  }
}

if (problems.length) {
  console.error('发现硬编码颜色类名或未净化的 v-html（请改用语义 token，见 app/assets/css/tokens.css）：\n');
  for (const p of problems) console.error('  ' + p);
  console.error(`\n共 ${problems.length} 处。`);
  process.exit(1);
}

console.log('OK：app 内没有硬编码的调色板类名 / dark: 颜色变体，v-html 也都绑定了已净化的变量。');
