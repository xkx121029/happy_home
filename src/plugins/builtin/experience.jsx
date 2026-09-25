import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUp, Bookmark, Eye, Keyboard, Megaphone, X } from 'lucide-react';
import { usePluginConfig } from '../../state/PluginContext';
import { useData } from '../../contexts/DataContext';
import { STORAGE_KEYS, readJson, readRaw, writeJson, writeRaw } from '../../lib/storage';
import { cn } from '../../lib/cn';
import { toneChip } from '../../lib/tones';

/**
 * 性能与阅读体验类插件的组件实现。
 *
 * 这一组插件多数是「无界面」的：它们挂在页面上只是为了让副作用有个宿主
 * （监听滚动、给图片补属性）。宿主组件返回 null 是正常的，不是写漏了 JSX。
 */

// ------------------------------------------------------------ 阅读进度条

export function ReadingProgress({ pluginId }) {
  const { position, thickness } = usePluginConfig(pluginId);
  const [ratio, setRatio] = useState(0);
  const height = Math.min(Math.max(Number(thickness) || 3, 2), 6);

  useEffect(() => {
    let frame = 0;

    const update = () => {
      frame = 0;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      setRatio(scrollable > 0 ? Math.min(Math.max(window.scrollY / scrollable, 0), 1) : 0);
    };

    // 滚动事件里直接 setState 会每个事件都重渲染一次，
    // 用 rAF 合到每帧最多一次
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  if (ratio <= 0) return null;

  return (
    <div
      aria-hidden="true"
      className={cn(
        // 页头是 sticky top-0 z-50，进度条压在它下面（top-16）才看得见
        'hh-no-print fixed left-0 right-0 z-40 bg-accent',
        position === 'bottom' ? 'bottom-0' : 'top-16'
      )}
      // 用 width 而不是 transform: scaleX —— 全站不接受缩放类动效，
      // 进度条属于状态指示，横向拉伸同样会让人觉得是「动画」
      style={{ height: `${height}px`, width: `${ratio * 100}%` }}
    />
  );
}

// -------------------------------------------------------------- 返回顶部

export function BackToTop({ pluginId }) {
  const { threshold, label } = usePluginConfig(pluginId);
  const [visible, setVisible] = useState(false);
  const limit = Math.max(Number(threshold) || 400, 100);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setVisible(window.scrollY > limit);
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
  }, [limit]);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="hh-no-print fixed bottom-6 right-6 z-40 flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-muted shadow-md hover:text-fg transition-colors duration-100"
    >
      <ArrowUp className="w-4 h-4" />
      {label || '返回顶部'}
    </button>
  );
}

// ------------------------------------------------------------ 站点公告条

const TONE_CLASSES = {
  info: toneChip('info'),
  success: toneChip('success'),
  warning: toneChip('warning'),
};

export function AnnouncementBar({ pluginId }) {
  const { text, link, linkLabel, dismissible, tone } = usePluginConfig(pluginId);
  const [dismissed, setDismissed] = useState(true);

  // 关掉状态按公告原文比对：改了文案，之前关过的访客会重新看到。
  // 初值给 true 是为了首屏不闪一下 —— 挂载后立刻按存储校正。
  useEffect(() => {
    if (!text) return;
    setDismissed(readRaw(STORAGE_KEYS.announcementDismissed) === text);
  }, [text]);

  if (!text || dismissed) return null;

  const close = () => {
    setDismissed(true);
    if (dismissible) writeRaw(STORAGE_KEYS.announcementDismissed, text);
  };

  return (
    <div className={cn('border-b border-line', TONE_CLASSES[tone] || TONE_CLASSES.info)}>
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-6 py-2.5">
        <Megaphone className="w-4 h-4 shrink-0" />
        <p className="min-w-0 flex-1 text-sm">{text}</p>
        {link && (
          <Link to={link} className="shrink-0 text-sm font-medium underline underline-offset-2">
            {linkLabel || '了解详情'}
          </Link>
        )}
        {dismissible && (
          <button
            type="button"
            onClick={close}
            aria-label="关闭公告"
            className="shrink-0 rounded p-1 hover:bg-black/5 transition-colors duration-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

// -------------------------------------------------------------- 图片懒加载

export function LazyImages() {
  const { pathname } = useLocation();

  // 依赖 pathname 而不是空数组：正文节点是 React 渲染出来的，
  // 换一篇文章时整个 .rich-text 会被替换成新节点。只在挂载时 observe 一次的话，
  // 观察的会是已经被丢弃的旧节点，之后新增的图永远不会被处理。
  useEffect(() => {
    const apply = (root) => {
      const images = root instanceof HTMLImageElement
        ? [root]
        : [...root.querySelectorAll?.('img') || []];
      for (const image of images) {
        // 已经写死 loading 的图不动 —— 那多半是有意的（首屏主图要 eager）
        if (!image.hasAttribute('loading')) image.loading = 'lazy';
        if (!image.hasAttribute('decoding')) image.decoding = 'async';
      }
    };

    // 只盯正文。之前 observe 的是 document.body，页面上任何一次 DOM 变动
    // （包括其他插件插行号、插按钮）都会触发回调，而真正的图只在正文里。
    const root = document.querySelector('.rich-text') || document.body;
    apply(root);

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          // 插件自己插进来的节点（行号旁栏、复制按钮、锚点）里不会有新图，
          // 跳过它们，省掉一次无谓的子树遍历
          const className = typeof node.className === 'string' ? node.className : '';
          if (className.startsWith('hh-')) continue;
          apply(node);
        }
      }
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, [pathname]);

  return null;
}

// ------------------------------------------------------------ 正文字号调节

/** 把档位夹到 [min, max] 并对齐到 step，避免出现 87% 这种用户没选过的值。 */
function clampScale(value, min, max, step) {
  const safe = Number.isFinite(value) ? value : 100;
  const stepped = Math.round(safe / step) * step;
  return Math.min(Math.max(stepped, min), max);
}

export function FontSizeControl({ pluginId }) {
  const { min, max, step } = usePluginConfig(pluginId);

  const minScale = Number(min) || 85;
  const maxScale = Number(max) || 150;
  const stepSize = Number(step) || 10;

  const [scale, setScale] = useState(() => {
    // 没存过时用 100，不能拿 Number(null) 的结果 —— 那是 0，
    // 会被下面的夹取推到最小值，新访客一进来正文就是最小字号
    const stored = readRaw(STORAGE_KEYS.readerFontScale, null);
    return clampScale(stored === null ? 100 : Number(stored), minScale, maxScale, stepSize);
  });

  // 只改正文的字号。整个界面一起放大的话，页头会占掉半屏，正文反而更少。
  // 写成一份动态样式表而不是内联样式，理由同主题色：内联样式的优先级
  // 会压过将来任何一处针对 .rich-text 的规则。
  useEffect(() => {
    const STYLE_ID = 'happyhome-reader-font-size';
    let element = document.getElementById(STYLE_ID);
    if (!element) {
      element = document.createElement('style');
      element.id = STYLE_ID;
      document.head.appendChild(element);
    }
    element.textContent = `.rich-text { font-size: ${scale}%; }`;

    // 卸载时清空规则：插件被停用后这份样式不该继续留在 head 里，
    // 否则读者会看到「插件已经关了、字号还是被改过」的怪状态
    return () => {
      element.textContent = '';
    };
  }, [scale]);

  useEffect(() => {
    writeRaw(STORAGE_KEYS.readerFontScale, String(scale));
  }, [scale]);

  const apply = (next) => setScale(clampScale(next, minScale, maxScale, stepSize));

  return (
    <div className="hh-no-print fixed bottom-6 left-6 z-40 hidden items-center gap-1 rounded-lg border border-line bg-surface px-1.5 py-1 shadow-md sm:flex">
      <button
        type="button"
        onClick={() => apply(scale - stepSize)}
        disabled={scale <= minScale}
        aria-label="缩小正文字号"
        className="rounded px-2 py-1 text-sm text-muted hover:text-fg transition-colors duration-100 disabled:opacity-40"
      >
        A−
      </button>
      <button
        type="button"
        onClick={() => apply(100)}
        title="恢复默认字号"
        className="w-12 rounded px-1 py-1 text-xs tabular-nums text-muted hover:text-fg transition-colors duration-100"
      >
        {scale}%
      </button>
      <button
        type="button"
        onClick={() => apply(scale + stepSize)}
        disabled={scale >= maxScale}
        aria-label="放大正文字号"
        className="rounded px-2 py-1 text-sm text-muted hover:text-fg transition-colors duration-100 disabled:opacity-40"
      >
        A+
      </button>
    </div>
  );
}

// ---------------------------------------------------------- 继续上次阅读

/** 进度表最多保留这么多篇，避免 localStorage 无限增长。 */
const POSITION_LIMIT = 30;

export function ReadingPositionRestore({ post, pluginId }) {
  const { minProgress } = usePluginConfig(pluginId);
  const threshold = Number(minProgress) || 15;
  const [saved, setSaved] = useState(null);

  const postKey = post?.id ? `post:${post.id}` : null;

  // 读上次的进度。初值给 null，挂载后按存储校正 —— 首屏不该先闪一个
  // 「继续阅读」再消失。
  useEffect(() => {
    if (!postKey) {
      setSaved(null);
      return;
    }
    const table = readJson(STORAGE_KEYS.readingPositions, {}) || {};
    const item = table[postKey];
    const percent = Number(item?.percent);
    // 读得太少（还没进入正文）或已读完（不需要续读）都不提示
    setSaved(percent >= threshold && percent < 95 ? { percent } : null);
  }, [postKey, threshold]);

  useEffect(() => {
    if (!postKey) return undefined;

    let frame = 0;
    // 上次写盘的进度。滚动事件每帧都会来，但进度只在滚过约 1% 时才变 ——
    // 不做这个判断的话，读一篇长文会在 localStorage 上写上千次，
    // 而 localStorage 的写入是同步的，会把滚动卡出明显的掉帧。
    let lastPercent = -1;

    const save = (force = false) => {
      frame = 0;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) return;

      const percent = Math.round(Math.min(Math.max(window.scrollY / scrollable, 0), 1) * 100);
      if (!force && percent === lastPercent) return;
      lastPercent = percent;

      const table = readJson(STORAGE_KEYS.readingPositions, {}) || {};
      table[postKey] = { percent, at: Date.now() };

      const recent = Object.entries(table)
        .sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0))
        .slice(0, POSITION_LIMIT);
      writeJson(STORAGE_KEYS.readingPositions, Object.fromEntries(recent));
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(save);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      // 离开页面时补记一次，否则「读到一半就点走」这种情况永远存不下来
      save(true);
    };
  }, [postKey]);

  if (!saved) return null;

  const resume = () => {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: (saved.percent / 100) * scrollable, behavior: 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={resume}
      className="mb-4 flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-muted hover:text-fg transition-colors duration-100"
    >
      <Bookmark className="w-4 h-4" />
      继续上次阅读（读到 {saved.percent}%）
    </button>
  );
}

// ------------------------------------------------------------ 行高与段距

/** 允许的行高。白名单而不是直接用配置值 —— 它会被拼进 CSS 文本里。 */
const LINE_HEIGHTS = ['1.6', '1.75', '2', '2.2'];

export function ReadingDensity({ pluginId }) {
  const { lineHeight, paragraphGap } = usePluginConfig(pluginId);

  const height = LINE_HEIGHTS.includes(String(lineHeight)) ? String(lineHeight) : '1.75';
  const gap = Math.min(Math.max(Number(paragraphGap) || 1.1, 0.5), 3);

  useEffect(() => {
    const STYLE_ID = 'happyhome-reading-density';
    let element = document.getElementById(STYLE_ID);
    if (!element) {
      element = document.createElement('style');
      element.id = STYLE_ID;
      document.head.appendChild(element);
    }
    element.textContent = [
      `.rich-text { line-height: ${height}; }`,
      `.rich-text > * + * { margin-top: ${gap}em; }`,
    ].join('\n');

    // 插件停用后这份规则不该继续生效
    return () => {
      element.textContent = '';
    };
  }, [height, gap]);

  return null;
}

// -------------------------------------------------------------- 键盘快捷键

export function KeyboardShortcuts({ post }) {
  const { posts = [] } = useData();
  const navigate = useNavigate();
  const [showHelp, setShowHelp] = useState(false);

  const { previous, next } = useMemo(() => {
    if (!post) return { previous: null, next: null };
    const ordered = posts
      .filter((item) => item.status !== 'draft')
      .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    const index = ordered.findIndex((item) => item.id === post.id);
    if (index < 0) return { previous: null, next: null };
    return {
      previous: index > 0 ? ordered[index - 1] : null,
      next: index < ordered.length - 1 ? ordered[index + 1] : null,
    };
  }, [posts, post]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;

      // 在输入框里打字不触发快捷键：否则评论里写个 j 就跳走了。
      // 组合键也不接管 —— 那是浏览器和系统的地盘。
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (
        target instanceof HTMLElement
        && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === '?') {
        setShowHelp((value) => !value);
        return;
      }
      if (key === 'escape') {
        setShowHelp(false);
        return;
      }
      if (key === 't') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (key === 'j' && next) navigate(`/posts/${next.id}`);
      if (key === 'k' && previous) navigate(`/posts/${previous.id}`);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [next, previous, navigate]);

  if (!showHelp) return null;

  const rows = [
    { keys: 'J', label: '下一篇', disabled: !next },
    { keys: 'K', label: '上一篇', disabled: !previous },
    { keys: 'T', label: '回到顶部' },
    { keys: '?', label: '显示 / 收起这张表' },
    { keys: 'Esc', label: '关闭这张表' },
  ];

  return (
    <div className="hh-no-print fixed bottom-6 left-1/2 z-50 w-64 -translate-x-1/2 rounded-lg border border-line bg-surface p-4 shadow-lg">
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-medium text-fg">
          <Keyboard className="w-4 h-4 text-muted" />
          键盘快捷键
        </p>
        <button
          type="button"
          onClick={() => setShowHelp(false)}
          aria-label="关闭"
          className="rounded p-1 text-muted hover:text-fg transition-colors duration-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <ul className="space-y-1.5">
        {rows.map((row) => (
          <li key={row.keys} className={cn('flex items-center gap-3 text-sm', row.disabled ? 'text-muted opacity-50' : 'text-fg')}>
            <kbd className="min-w-8 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-center font-mono text-xs">
              {row.keys}
            </kbd>
            <span>{row.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// -------------------------------------------------------------- 沉浸阅读

export function FocusMode() {
  const [active, setActive] = useState(() => readRaw(STORAGE_KEYS.focusMode) === '1');

  useEffect(() => {
    const STYLE_ID = 'happyhome-focus-mode';
    document.getElementById(STYLE_ID)?.remove();
    if (!active) return undefined;

    // 收起页头与侧栏。正文一个字不少，只是把周围让出来。
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = 'header, aside { display: none !important; }';
    document.head.appendChild(style);

    return () => document.getElementById(STYLE_ID)?.remove();
  }, [active]);

  useEffect(() => {
    writeRaw(STORAGE_KEYS.focusMode, active ? '1' : '0');
  }, [active]);

  return (
    <button
      type="button"
      onClick={() => setActive((value) => !value)}
      aria-pressed={active}
      className={cn(
        'hh-no-print fixed right-6 top-20 z-40 flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs shadow-md transition-colors duration-100',
        active
          ? 'border-accent bg-accent-50 text-accent'
          : 'border-line bg-surface text-muted hover:text-fg'
      )}
    >
      <Eye className="w-3.5 h-3.5" />
      {active ? '退出沉浸' : '沉浸阅读'}
    </button>
  );
}
