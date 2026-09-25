/* 批次 1 的临时校验脚本（跑完即删，不进仓库）。
   目的：证明平移到 app/ 的框架无关层，纯函数行为与平移前一致。 */

import { strict as assert } from 'node:assert';

const { NEUTRALS, ACCENT_SWATCHES, PRESET_THEMES, RADIUS_SCALES, FONT_STACKS, DEFAULT_THEME } =
  await import('./app/theme/palettes.js');
const { themeVars, globalThemeCss, resolveTheme, matchPresetId, buildAccentScale, hexToHsl, hslToHex } =
  await import('./app/theme/apply.js');
const { hasPermission, getUserPermissions, canAccess, getAllPermissions, getRolePermissionList } =
  await import('./app/utils/permissions.js');
const { sanitizeCss, htmlToLines, htmlToPlainText } = await import('./app/lib/sanitize.js');
const { diffLines, summarizeDiff } = await import('./app/lib/diff.js');

/* ---------- 1. 调色对比度推导 ---------- */
const toRgb = (token) => token.split(' ').map(Number);
const lum = ([r, g, b]) => {
  const ch = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};
const contrast = (a, b) => {
  const [la, lb] = [lum(a), lum(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

let checkedPairs = 0;
for (const neutral of Object.keys(NEUTRALS)) {
  for (const swatch of ACCENT_SWATCHES) {
    for (const mode of ['light', 'dark']) {
      const vars = themeVars({ neutral, accent: swatch.hex, radius: 'default', font: 'system' }, mode);
      const accent = toRgb(vars['--c-accent']);
      for (const surfaceToken of ['--c-accent-fg', '--c-surface', '--c-accent-50', '--c-accent-100']) {
        const ratio = contrast(accent, toRgb(vars[surfaceToken]));
        assert.ok(
          ratio >= 4.5,
          `${neutral}/${swatch.label}/${mode}: ${surfaceToken} 对比度只有 ${ratio.toFixed(2)}:1`
        );
        checkedPairs += 1;
      }
    }
  }
}

// 变量表完整：圆角七档与字体栈都必须在，缺一个就会回落成 Tailwind 内置值
const sample = themeVars(DEFAULT_THEME, 'light');
for (const key of ['--r-sm', '--r', '--r-md', '--r-lg', '--r-xl', '--r-2xl', '--r-3xl', '--font-sans']) {
  assert.ok(sample[key], `缺少变量 ${key}`);
}
for (const scale of Object.values(RADIUS_SCALES)) {
  assert.equal(Object.keys(scale.vars).length, 7, '圆角档位必须 sm~3xl 齐全');
}

// 全站样式表：明暗两条规则都要有，暗色不靠内联样式覆盖
const css = globalThemeCss(DEFAULT_THEME);
assert.ok(css.startsWith(':root{'), 'globalThemeCss 必须从 :root 开始');
assert.ok(css.includes("html[data-theme='dark']{"), '缺少暗色规则');
assert.ok(!/:\s*;/.test(css), 'CSS 里出现了空声明');

// hex ⇄ hsl 往返不许漂色
for (const swatch of ACCENT_SWATCHES) {
  const [h, s, l] = hexToHsl(swatch.hex);
  assert.equal(hslToHex(h, s, l), swatch.hex.toUpperCase(), `${swatch.hex} 往返漂色`);
}

// 预设与本地的主题必须能互相识别
for (const preset of PRESET_THEMES) {
  assert.equal(matchPresetId(preset), preset.id, `预设 ${preset.id} 认不出自己`);
}
assert.equal(matchPresetId({ ...DEFAULT_THEME, accent: '#123456' }), 'custom');

// 历史数据兼容：旧主题页的 colors.primary 与更早的 primaryColor 都要读得出来
assert.equal(resolveTheme({ theme: { colors: { primary: '#2f6b4f' } } }).accent, '#2F6B4F');
assert.equal(resolveTheme({ primaryColor: '#2f6b4f' }).accent, '#2F6B4F');
assert.deepEqual(resolveTheme({}), { ...DEFAULT_THEME });
assert.deepEqual(resolveTheme({ theme: { neutral: '不存在' } }), { ...DEFAULT_THEME });
assert.ok(FONT_STACKS[resolveTheme({ theme: { neutral: 'sage', accent: '#2F6B4F', font: '不存在' } }).font]);

/* ---------- 2. 权限 ---------- */
assert.equal(hasPermission({ role: 'administrator' }, 'users.delete'), true);
assert.equal(hasPermission({ role: 'subscriber' }, 'users.read'), false);
assert.equal(hasPermission({ role: 'subscriber' }, 'posts.read'), true);
assert.equal(hasPermission(null, 'posts.read'), false);
assert.equal(hasPermission({ role: 'editor' }, 'users.read'), false);

const editorPerms = getUserPermissions({ role: 'editor' });
assert.ok(editorPerms.includes('posts.delete') && editorPerms.includes('media.upload'));
assert.ok(!editorPerms.includes('settings.edit'), 'editor 不该拿到 settings 权限');

assert.equal(getRolePermissionList('administrator').length, getAllPermissions().length);
assert.ok(getRolePermissionList('author').includes('posts.edit:own'));
assert.equal(canAccess({ role: 'author' }, 'posts'), true);
assert.equal(canAccess({ role: 'author' }, 'users'), false);
assert.equal(getAllPermissions().length, 24, '权限条目数变化了，检查 permissions 表');

/* ---------- 3. 自定义 CSS 净化 ---------- */
assert.equal(sanitizeCss('@import url("//evil.com/x.css");'), '');
assert.equal(sanitizeCss('a { color: expression(alert(1)) }'), 'a { color: alert(1)) }');
assert.equal(sanitizeCss('a{background:url(javascript:alert(1))}'), 'a{background:url(alert(1))}');
// data: 只放行图片类型。非图片的 data URI 会被剥掉 data: 这个 scheme，
// 剩下的位置失去协议头，浏览器不会再当数据文档解析。
assert.equal(
  sanitizeCss('.x{background:url(data:text/html;base64,PHNjcmlwdD4=)}'),
  '.x{background:url(text/html;base64,PHNjcmlwdD4=)}'
);
assert.ok(!/data\s*:/i.test(sanitizeCss('a{background:url(data:text/html,x)}')));
assert.ok(sanitizeCss('.x{background:url(data:image/svg+xml;base64,x)}').includes('data:image/svg+xml'));
assert.ok(sanitizeCss('.x{background:url(data:image/png;base64,AAA)}').includes('data:image/png'));
assert.equal(
  sanitizeCss('.card { padding: var(--r-lg); color: rgb(var(--c-fg)) }'),
  '.card { padding: var(--r-lg); color: rgb(var(--c-fg)) }',
  '正常 CSS 不能被改动'
);
assert.equal(sanitizeCss(''), '');
assert.equal(sanitizeCss(null), '');

/* ---------- 4. 行级 diff ---------- */
const parts = diffLines('第一行\n第二行\n第三行', '第一行\n改过的\n第三行');
assert.deepEqual(summarizeDiff(parts), { added: 1, removed: 1, changed: 2 });
assert.equal(parts.filter((p) => p.type === 'same').length, 2);
assert.deepEqual(diffLines('', ''), []);
assert.deepEqual(diffLines('a\r\nb', 'a\nb').map((p) => p.type), ['same', 'same'], 'CRLF 与 LF 必须视为相同');
assert.equal(diffLines('x', 'y').length, 2, '整行替换应产出 del + add');
// 超阈值退化为逐行对位，不能建 2500 万格的表
const long = Array.from({ length: 1500 }, (_, i) => `line ${i}`).join('\n');
assert.equal(diffLines(long, long).every((p) => p.type === 'same'), true);

/* ---------- 5. 正文 HTML 的展示层工具 ---------- */
assert.deepEqual(htmlToLines('<p>一</p><p>二</p>'), ['一', '二']);
// 实体解码顺序：&amp; 必须最后解，否则 &amp;lt; 会被解成 <
assert.deepEqual(htmlToLines('<p>a<br>b &amp;lt;</p>'), ['a', 'b &lt;']);
assert.equal(htmlToPlainText('<p>甲&nbsp;乙</p>', 0), '甲&nbsp;乙');
assert.equal(htmlToPlainText('<p>一二三四五</p>', 3), '一二三…');

console.log(`批次 1 断言全部通过（含 ${checkedPairs} 组对比度校验）`);