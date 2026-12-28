import test from 'node:test';
import assert from 'node:assert/strict';

import {
  sanitizeNavigationUrl,
  isSafeInternalPath,
  normalizeMenuItems,
  buildMenuItemFromSelection,
  normalizeTagNames,
} from '../../app/lib/navigation.js';
import { parseDateValue, formatDateTime, estimateReadingMinutes } from '../../app/lib/format.js';
import { themeVars, buildAccentScale, resolveTheme } from '../../app/theme/apply.js';
import { PRESET_THEMES, ACCENT_SWATCHES, NEUTRALS } from '../../app/theme/palettes.js';

function relativeLuminance([r, g, b]) {
  const f = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a, b) {
  const [l1, l2] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const triplet = (s) => s.split(' ').map(Number);

test('菜单 URL 白名单阻止 javascript:、协议相对与反斜杠逃逸', () => {
  assert.equal(sanitizeNavigationUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizeNavigationUrl('//evil.example.com'), '#');
  assert.equal(sanitizeNavigationUrl('/\\evil.example.com'), '#');
  assert.equal(sanitizeNavigationUrl('/posts?category=前端'), '/posts?category=前端');
  assert.equal(sanitizeNavigationUrl('https://example.com/x'), 'https://example.com/x');
  assert.equal(sanitizeNavigationUrl('mailto:a@b.com'), 'mailto:a@b.com');
  assert.equal(sanitizeNavigationUrl('#'), '#');
  assert.equal(isSafeInternalPath('/admin/posts?status=draft'), true);
  assert.equal(isSafeInternalPath('//evil.test'), false);
});

test('菜单项构建：分类用 name 查询、标签用 slug 查询、页面用 slug 路径', () => {
  const catalogs = {
    posts: [{ id: 'p1', title: 'Hello' }],
    pages: [{ id: 'pg1', title: '关于', slug: 'about' }],
    categories: [{ id: 'c1', name: '前端笔记', slug: 'frontend' }],
    tags: [{ id: 't1', name: 'Vue', slug: 'vue-3' }],
  };
  assert.equal(buildMenuItemFromSelection({ type: 'category', selectedId: 'c1' }, catalogs).url, `/posts?category=${encodeURIComponent('前端笔记')}`);
  assert.equal(buildMenuItemFromSelection({ type: 'tag', selectedId: 't1' }, catalogs).url, '/posts?tag=vue-3');
  assert.equal(buildMenuItemFromSelection({ type: 'page', selectedId: 'pg1' }, catalogs).url, '/page/about');
  assert.throws(() => buildMenuItemFromSelection({ type: 'custom', title: 'X', url: 'javascript:1' }, catalogs));

  const sorted = normalizeMenuItems([
    { id: 'b', order: 9 },
    { id: 'a', order: 2 },
  ]);
  assert.deepEqual(sorted.map((i) => [i.id, i.order]), [['a', 1], ['b', 2]]);
});

test('标签输入归一化支持字符串、对象、JSON 字符串与去重', () => {
  assert.deepEqual(normalizeTagNames(' Vue, 设计 , Vue '), ['Vue', '设计']);
  assert.deepEqual(normalizeTagNames('["Rust","Rust","Nuxt"]'), ['Rust', 'Nuxt']);
  assert.deepEqual(normalizeTagNames([{ name: 'A' }, 'B', 'A', '  ']), ['A', 'B']);
});

test('UTC SQLite 时间戳按 UTC 解析而非浏览器本地时间', () => {
  const d = parseDateValue('2026-12-26 03:00:00');
  assert.equal(d.toISOString(), '2026-12-26T03:00:00.000Z');
  assert.equal(formatDateTime('2026-12-26 03:00:00', 'Asia/Shanghai').includes('11:00'), true);
  assert.equal(parseDateValue('invalid'), null);
  assert.ok(estimateReadingMinutes(`<p>${'中文测试字'.repeat(80)}</p>`) >= 1);
});

test('所有预设主题与色板在明暗模式下强调色文字对比度均 >= 4.5:1', () => {
  const themes = PRESET_THEMES.map((p) => resolveTheme({ theme: p }));
  for (const accent of ACCENT_SWATCHES) themes.push({ ...resolveTheme({}), accent: accent.hex });

  for (const theme of themes) {
    for (const mode of ['light', 'dark']) {
      const vars = themeVars(theme, mode);
      const accent = triplet(vars['--c-accent']);
      const accentFg = triplet(vars['--c-accent-fg']);
      const surface = triplet(vars['--c-surface']);
      assert.ok(contrast(accent, accentFg) >= 4.5, `accent-fg contrast failed for ${theme.accent}/${mode}`);
      assert.ok(contrast(accent, surface) >= 4.5, `accent-surface contrast failed for ${theme.accent}/${mode}`);
      assert.ok(vars['--c-surface-3'] && vars['--c-border-strong']);
    }
  }

  const scale = buildAccentScale('#B4552C', NEUTRALS.paper);
  assert.ok(Array.isArray(scale.light.accent));
});
