import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, Check, ImageOff, ScanSearch } from 'lucide-react';
import { usePluginConfig } from '../../state/PluginContext';
import { useSiteSettings } from '../../state/SiteSettingsContext';
import SocialShare from '../../components/SocialShare';

/**
 * SEO 与分享类插件的组件实现。
 *
 * 这一组只做「有明确依据」的事：结构化数据按 schema.org 的字段填，
 * 面包屑按路由推导，内容检查只报能说清后果的问题（标题会被截断、
 * 没有摘要就只能从正文截）。刻意不做关键词密度之类的打分 ——
 * 那类数字没有可靠标准，只会把编辑引向无意义的优化。
 */

// ------------------------------------------------------------ 结构化数据

/** 去掉空值字段：schema.org 里出现 null 会被判为无效数据。 */
function pruneEmpty(value) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined && item !== null && item !== '')
  );
}

/** 库里存的是 "2026-09-24 12:00:00"（UTC），schema.org 要 ISO 8601。 */
function toIso(value) {
  if (!value) return undefined;
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function StructuredData({ post, pluginId }) {
  const { type } = usePluginConfig(pluginId);
  const { settings } = useSiteSettings();

  useEffect(() => {
    const SCRIPT_ID = 'happyhome-structured-data';
    document.getElementById(SCRIPT_ID)?.remove();
    if (!post?.title) return undefined;

    const siteUrl = String(settings?.siteUrl || window.location.origin).replace(/\/$/, '');
    const siteName = settings?.siteName || 'HappyHome';
    const url = `${siteUrl}/posts/${post.id}`;

    const payload = pruneEmpty({
      '@context': 'https://schema.org',
      '@type': type || 'BlogPosting',
      headline: post.title,
      description: post.excerpt || undefined,
      url,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      datePublished: toIso(post.createdAt),
      dateModified: toIso(post.updatedAt || post.createdAt),
      author: { '@type': 'Person', name: post.author || siteName },
      publisher: { '@type': 'Organization', name: siteName },
      articleSection: post.category || undefined,
      keywords: (post.tags || []).join(', ') || undefined,
    });

    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = SCRIPT_ID;
    script.textContent = JSON.stringify(payload);
    document.head.appendChild(script);

    return () => document.getElementById(SCRIPT_ID)?.remove();
  }, [post, type, settings?.siteUrl, settings?.siteName]);

  return null;
}

// ------------------------------------------------------------ 面包屑导航

const SEPARATOR_CLASSES = 'shrink-0 text-muted';

export function Breadcrumbs({ post, pluginId }) {
  const { showHome, separator } = usePluginConfig(pluginId);
  const { pathname } = useLocation();

  // 路径由路由推导，不手工维护 —— 手写的路径迟早会和路由改动脱节
  const isList = pathname.startsWith('/posts') && !post;
  const mark = separator || '/';

  const crumbs = [
    ...(showHome !== false ? [{ label: '首页', to: '/' }] : []),
    { label: '文章', to: isList ? null : '/posts' },
    ...(post?.title ? [{ label: post.title, to: null }] : []),
  ];

  if (crumbs.length < 2) return null;

  return (
    <nav aria-label="当前位置" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm">
        {crumbs.map((crumb, index) => (
          <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
            {index > 0 && <span className={SEPARATOR_CLASSES}>{mark}</span>}
            {crumb.to ? (
              <Link to={crumb.to} className="text-muted hover:text-accent transition-colors duration-100">
                {crumb.label}
              </Link>
            ) : (
              <span className="truncate text-fg">{crumb.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

// -------------------------------------------------------- 内容 SEO 检查

/** 正文的纯文本长度：去掉标签与实体，中文按字算。 */
function plainTextLength(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&[a-z#0-9]+;/gi, '')
    .replace(/\s+/g, '').length;
}

export function SeoAudit({ title, content, excerpt, tags, pluginId }) {
  const { titleMax, minWords, requireExcerpt } = usePluginConfig(pluginId);

  const titleLimit = Number(titleMax) || 60;
  const minLength = Number(minWords) || 300;
  const titleLength = String(title || '').trim().length;
  const bodyLength = plainTextLength(content);
  const tagCount = (tags || []).length;

  const checks = [
    {
      label: '文章标题',
      ok: titleLength > 0 && titleLength <= titleLimit,
      detail:
        titleLength === 0
          ? '还没有标题'
          : titleLength > titleLimit
            ? `${titleLength} 字，超过建议的 ${titleLimit} 字，搜索结果里会被截断`
            : `${titleLength} / ${titleLimit} 字`,
    },
    {
      label: '正文长度',
      ok: bodyLength >= minLength,
      detail:
        bodyLength >= minLength
          ? `${bodyLength} 字`
          : `${bodyLength} 字，少于建议的 ${minLength} 字`,
    },
    {
      label: '文章摘要',
      ok: !requireExcerpt || String(excerpt || '').trim().length > 0,
      detail: String(excerpt || '').trim()
        ? `${String(excerpt).trim().length} 字`
        : requireExcerpt
          ? '没有手写摘要，列表页与分享卡片会从正文截取'
          : '未手写，将从正文截取（当前设置允许）',
    },
    {
      label: '标签',
      ok: tagCount > 0,
      detail: tagCount > 0 ? `${tagCount} 个` : '没有标签，相关文章推荐会失效',
    },
  ];

  const passed = checks.filter((check) => check.ok).length;

  return (
    <div className="rounded-xl border border-line bg-surface p-6 shadow-sm">
      <h3 className="mb-1 flex items-center gap-2 font-semibold text-fg">
        <ScanSearch className="w-4 h-4 text-muted" />
        内容检查
        <span className="text-xs font-normal text-muted">
          {passed} / {checks.length} 项通过
        </span>
      </h3>
      <p className="mb-4 text-xs text-muted">只检查有明确依据的项目，不做关键词密度打分。</p>

      <ul className="space-y-2.5">
        {checks.map((check) => (
          <li key={check.label} className="flex gap-2 text-sm">
            {check.ok ? (
              <Check className="mt-0.5 w-4 h-4 shrink-0 text-success" />
            ) : (
              <AlertTriangle className="mt-0.5 w-4 h-4 shrink-0 text-warning" />
            )}
            <div className="min-w-0">
              <span className="font-medium text-fg">{check.label}</span>
              <span className="ml-2 text-xs text-muted">{check.detail}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------ 图片替代文本检查

/** 从编辑器里的 HTML 串取出所有图片的 src / alt。 */
function parseImages(html) {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  return [...doc.querySelectorAll('img')].map((img, index) => ({
    index,
    src: img.getAttribute('src') || '',
    alt: (img.getAttribute('alt') || '').trim(),
  }));
}

/** 只留文件名，完整 URL 太长会把这一栏撑破。 */
function fileNameOf(src) {
  if (!src) return '（没有图片地址）';
  try {
    const path = new URL(src, window.location.origin).pathname;
    return decodeURIComponent(path.split('/').pop() || src);
  } catch {
    return src;
  }
}

export function ImageAltAudit({ content }) {
  const images = useMemo(() => parseImages(content), [content]);
  const missing = images.filter((image) => !image.alt);

  // 点一条跳到编辑器里对应的那张图。用 [contenteditable="true"] 定位编辑器 ——
  // 那是浏览器自己维护的属性，不依赖某个 class 名，改动编辑器样式也不会失效。
  const locate = (index) => {
    const target = document.querySelectorAll('[contenteditable="true"] img')[index];
    if (!target) return;
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const previous = target.style.outline;
    target.style.outline = '2px solid rgb(var(--c-accent))';
    target.style.outlineOffset = '2px';
    window.setTimeout(() => {
      target.style.outline = previous;
      target.style.outlineOffset = '';
    }, 1200);
  };

  return (
    <div className="rounded-xl border border-line bg-surface p-6 shadow-sm">
      <h3 className="mb-1 flex items-center gap-2 font-semibold text-fg">
        <ImageOff className="w-4 h-4 text-muted" />
        图片替代文本
        <span className="text-xs font-normal text-muted">
          {images.length - missing.length} / {images.length} 有 alt
        </span>
      </h3>
      <p className="mb-4 text-xs text-muted">
        alt 是读屏软件与图片加载失败时读者唯一能拿到的信息，也是搜索引擎判断图片内容的依据。
      </p>

      {images.length === 0 ? (
        <p className="text-sm text-muted">正文里还没有图片。</p>
      ) : missing.length === 0 ? (
        <p className="flex items-center gap-1.5 text-sm text-success">
          <Check className="w-4 h-4" />
          所有图片都写了 alt
        </p>
      ) : (
        <ul className="space-y-1.5">
          {missing.map((image) => (
            <li key={`${image.index}-${image.src}`}>
              <button
                type="button"
                onClick={() => locate(image.index)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-muted hover:bg-surface-2 hover:text-fg transition-colors duration-100"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-warning" />
                <span className="shrink-0 text-xs tabular-nums">第 {image.index + 1} 张</span>
                <span className="min-w-0 flex-1 truncate">{fileNameOf(image.src)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// -------------------------------------------------------------- 悬浮分享条

export function FloatingShare({ post }) {
  const { settings } = useSiteSettings();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setVisible(window.scrollY > 400);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  if (!post?.title || !visible) return null;

  // 平台与样式沿用「设置 → 社交分享」，不另配一套
  const shareConfig = {
    enabled: true,
    platforms: ['wechat', 'weibo', 'qq', 'qzone', 'facebook', 'twitter', 'linkedin'],
    style: 'circle',
    ...(settings?.socialShare || {}),
  };
  if (shareConfig.enabled === false) return null;

  const url = `${settings?.siteUrl || window.location.origin}/posts/${post.id}`;

  return (
    // 不加带边框的容器：SocialShare 自己带一层外边距，套进有底色的盒子里
    // 会在按钮上方留出一条空白。它自己的按钮本来就是圆的、带底色，
    // 直接浮在页面上就够清楚。
    <div className="hh-no-print fixed bottom-6 left-1/2 z-40 hidden -translate-x-1/2 lg:block">
      <SocialShare
        url={url}
        title={post.title}
        excerpt={post.excerpt}
        enabledPlatforms={shareConfig.platforms}
        style={shareConfig.style}
        size="small"
        showLabel={false}
      />
    </div>
  );
}

// ------------------------------------------------------------ 分享图兜底

/** 标记这个 og:image 标签是插件加的，卸载时要能精确删掉自己那一个。 */
const OG_OWNED = 'hhOgImage';

export function OgImageFallback({ post }) {
  useEffect(() => {
    const existing = document.querySelector('meta[property="og:image"]');

    // 页面自己配了分享图就不动它 —— 覆盖人工指定的东西比不补更糟
    if (existing && existing.dataset[OG_OWNED] !== '1') return undefined;
    if (!post?.id) return undefined;

    const image = document.querySelector('.rich-text img');
    const src = image?.currentSrc || image?.src;
    if (!src) return undefined;

    let absolute;
    try {
      absolute = new URL(src, window.location.origin).href;
    } catch {
      return undefined;
    }

    const tag = existing || document.createElement('meta');
    tag.setAttribute('property', 'og:image');
    tag.dataset[OG_OWNED] = '1';
    tag.setAttribute('content', absolute);
    if (!existing) document.head.appendChild(tag);

    return () => {
      // 只删自己加的那个；如果是页面本来就有的（只是被我们标记过），
      // 这里也一并清掉，下一篇文章会重新判断
      if (tag.dataset[OG_OWNED] === '1') tag.remove();
    };
  }, [post?.id, post?.content]);

  return null;
}

// ---------------------------------------------------------- 外链 nofollow

export function OutboundNofollow({ post, pluginId }) {
  const { sponsored } = usePluginConfig(pluginId);

  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) return undefined;

    const touched = [];

    for (const link of root.querySelectorAll('a[href]')) {
      let url;
      try {
        url = new URL(link.getAttribute('href'), window.location.origin);
      } catch {
        continue;
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
      if (url.host === window.location.host) continue;

      // 合并而不是覆盖：另一个插件（外链标识）也会往 rel 上写 noopener，
      // 谁后跑就把对方的结果冲掉，会让「两个插件都开着」变成随机行为
      const tokens = new Set(String(link.rel || '').split(/\s+/).filter(Boolean));
      tokens.add('nofollow');
      if (sponsored === true) tokens.add('sponsored');
      link.rel = [...tokens].join(' ');
      touched.push(link);
    }

    return () => {
      for (const link of touched) {
        const tokens = String(link.rel || '')
          .split(/\s+/)
          .filter((token) => token && token !== 'nofollow' && token !== 'sponsored');
        if (tokens.length) link.rel = tokens.join(' ');
        else link.removeAttribute('rel');
      }
    };
  }, [post?.id, post?.content, sponsored]);

  return null;
}
