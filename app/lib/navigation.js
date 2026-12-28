/**
 * 导航与菜单相关的纯函数工具（不依赖 Nuxt，可直接单元测试）。
 */

export function sanitizeNavigationUrl(raw) {
  if (typeof raw !== 'string') return '#';
  const url = raw.trim();
  if (!url) return '#';
  // 内部路径禁止 // 与 /\ 开头的协议相对/反斜杠逃逸
  if (url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\')) return url;
  if (/^https:\/\//i.test(url) || /^http:\/\//i.test(url)) return url;
  if (/^(mailto|tel):/i.test(url) || url.startsWith('#')) return url;
  return '#';
}

export function isSafeInternalPath(raw) {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\');
}

export function isExternalUrl(url) {
  return /^https?:\/\//i.test(String(url || ''));
}

export function normalizeMenuItems(items) {
  if (!Array.isArray(items)) return [];
  return [...items]
    .map((item, index) => ({ ...item, _index: index }))
    .sort((a, b) => (a.order ?? a._index + 1) - (b.order ?? b._index + 1))
    .map(({ _index, ...item }, index) => ({ ...item, order: index + 1 }));
}

/**
 * 根据菜单项表单类型推导标准菜单项（文章 / 页面 / 分类 / 标签 / 自定义）。
 * catalogs: { posts, pages, categories, tags }
 */
export function buildMenuItemFromSelection(form, catalogs = {}) {
  const type = form.type || 'custom';
  const target = form.target === '_blank' ? '_blank' : '_self';

  if (type === 'custom') {
    const title = String(form.title || '').trim();
    const rawUrl = String(form.url || '').trim();
    if (!title) throw new Error('请填写菜单项标题');
    if (!rawUrl) throw new Error('请填写链接地址');
    const url = sanitizeNavigationUrl(rawUrl);
    if (url === '#' && rawUrl !== '#') throw new Error('链接地址仅支持站内路径、http(s)、mailto、tel 或锚点');
    return { title, url, type, target, enabled: true };
  }

  const listMap = { post: catalogs.posts, page: catalogs.pages, category: catalogs.categories, tag: catalogs.tags };
  const item = (listMap[type] || []).find((entry) => String(entry.id) === String(form.selectedId));
  if (!item) throw new Error('请选择要添加的内容');

  if (type === 'post') {
    return { title: item.title, url: `/posts/${encodeURIComponent(item.id)}`, type, target, enabled: true };
  }
  if (type === 'page') {
    return { title: item.title, url: `/page/${encodeURIComponent(item.slug || item.id)}`, type, target, enabled: true };
  }
  if (type === 'category') {
    return { title: item.name, url: `/posts?category=${encodeURIComponent(item.name)}`, type, target, enabled: true };
  }
  return { title: item.name, url: `/posts?tag=${encodeURIComponent(item.slug || item.name)}`, type: 'tag', target, enabled: true };
}

/** 归一化后端 / 表单传来的标签输入为去重字符串数组。 */
export function normalizeTagNames(input) {
  let source = input;
  if (typeof source === 'string' && source.trim().startsWith('[')) {
    try { source = JSON.parse(source); } catch { source = [source]; }
  }
  if (typeof source === 'string') source = source.split(/[,，]/);
  if (!Array.isArray(source)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of source) {
    const name = String(typeof entry === 'object' && entry !== null ? entry.name || '' : entry || '').trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      out.push(name.slice(0, 40));
    }
  }
  return out;
}
