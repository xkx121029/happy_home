import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Layers, ListTree, X } from 'lucide-react';
import { usePluginConfig } from '../../state/PluginContext';
import { useData } from '../../contexts/DataContext';
import { estimateReadingMinutes } from '../../lib/format';
import { cn } from '../../lib/cn';

/**
 * 内容增强类插件的组件实现。
 *
 * 这些组件都是「被插槽调用」的：插槽负责决定渲染不渲染（插件没启用就不渲染），
 * 组件自己只管拿到上下文（post / title 等 props）与配置后画出东西。
 * 组件不需要知道插件系统的存在，也不需要判断自己有没有被启用。
 *
 * 本文件只导出组件 —— 插件 id 与插槽的对应关系在 ../registry.js，
 * 元数据（名称、设置项）在后端目录里。这样这里能被 Fast Refresh 正常处理。
 */

// ---------------------------------------------------------------- 阅读时长

export function ReadingTime({ post, pluginId }) {
  const { wpm } = usePluginConfig(pluginId);
  const minutes = useMemo(
    () => estimateReadingMinutes(post?.content, wpm),
    [post?.content, wpm]
  );

  if (!minutes) return null;

  return (
    <p className="mb-4 flex items-center gap-1.5 text-sm text-muted">
      <Clock className="w-4 h-4" />
      全文约 {minutes} 分钟
    </p>
  );
}

// ---------------------------------------------------------------- 文章目录

export function TableOfContents({ post, pluginId }) {
  const { maxDepth, collapsible, numbered } = usePluginConfig(pluginId);
  const depth = Number(maxDepth) || 3;
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(true);

  // 标题在正文里是 dangerouslySetInnerHTML 塞进去的裸 HTML，没有对应的 React 组件，
  // 所以只能挂载后从 DOM 里找。顺带给没有 id 的标题补一个锚点 id，
  // 否则目录点不动 —— 这是这个插件最容易漏掉的一步。
  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) {
      setItems([]);
      return;
    }

    const headings = [...root.querySelectorAll('h2, h3, h4')].filter(
      (element) => Number(element.tagName.slice(1)) <= depth
    );

    const used = new Set();
    const next = headings
      .map((element, index) => {
        let id = element.id || `toc-${index + 1}`;
        while (used.has(id)) id = `${id}-x`;
        element.id = id;
        // 固定页头会盖住跳转目标，滚动时留出它的高度
        element.style.scrollMarginTop = '5rem';
        used.add(id);
        return {
          id,
          level: Number(element.tagName.slice(1)),
          text: element.textContent.trim(),
        };
      })
      .filter((item) => item.text);

    setItems(next);
  }, [post?.id, post?.content, depth]);

  // 只有一个标题时不值得单开一块目录
  if (items.length < 2) return null;

  return (
    <nav className="mb-6 rounded-lg border border-line bg-surface-2 p-4" aria-label="文章目录">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-medium text-fg">
          <ListTree className="w-4 h-4 text-muted" />
          文章目录
          <span className="text-xs font-normal text-muted">{items.length} 节</span>
        </p>
        {collapsible && (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="text-xs text-accent hover:opacity-80 transition-opacity duration-100"
          >
            {open ? '收起' : '展开'}
          </button>
        )}
      </div>

      {open && (
        <ol className="mt-3 space-y-1.5">
          {items.map((item, index) => (
            <li key={item.id} style={{ paddingLeft: `${(item.level - 2) * 14}px` }}>
              <a
                href={`#${item.id}`}
                className="flex gap-2 text-sm text-muted hover:text-accent transition-colors duration-100"
              >
                {numbered && (
                  <span className="shrink-0 text-xs tabular-nums mt-0.5">{index + 1}.</span>
                )}
                <span>{item.text}</span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </nav>
  );
}

// ---------------------------------------------------------------- 相关文章

export function RelatedPosts({ post, pluginId }) {
  const { posts = [] } = useData();
  const { count, by } = usePluginConfig(pluginId);
  const limit = Math.min(Math.max(Number(count) || 3, 1), 8);

  const related = useMemo(() => {
    if (!post) return [];

    const ownTags = new Set(post.tags || []);
    const others = posts.filter((item) => item.id !== post.id && item.status !== 'draft');

    const score = (item) => {
      if (by === 'recent') return 0;
      const shared = (item.tags || []).filter((tag) => ownTags.has(tag)).length;
      // 分类匹配只是「同一主题」的弱信号，所以权重远低于标签重合
      const sameCategory = item.category && item.category === post.category ? 1 : 0;
      if (by === 'category') return sameCategory * 10 + shared;
      return shared * 10 + sameCategory;
    };

    return others
      .map((item) => ({ item, value: score(item) }))
      .filter(({ value }) => by === 'recent' || value > 0)
      .sort(
        (a, b) =>
          b.value - a.value ||
          new Date(b.item.createdAt || 0) - new Date(a.item.createdAt || 0)
      )
      .slice(0, limit)
      .map(({ item }) => item);
  }, [posts, post, by, limit]);

  if (related.length === 0) return null;

  return (
    <section className="mt-10 border-t border-line pt-6">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-fg">
        <Layers className="w-5 h-5 text-muted" />
        相关文章
      </h2>
      <ul className="space-y-2">
        {related.map((item) => (
          <li key={item.id}>
            <Link
              to={`/posts/${item.id}`}
              className="flex items-start justify-between gap-4 rounded-lg border border-line px-4 py-3 hover:bg-surface-2 transition-colors duration-100"
            >
              <span className="text-sm text-fg">{item.title}</span>
              {item.category && (
                <span className="shrink-0 text-xs text-muted">{item.category}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- 图片灯箱

export function ImageLightbox() {
  const [viewing, setViewing] = useState(null);

  // 正文图片同样来自裸 HTML，用事件委托接管点击，而不是给每张图挂监听 ——
  // 正文重渲染后监听依然有效，不需要重新绑定。
  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) return undefined;

    const onClick = (event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement)) return;
      event.preventDefault();
      setViewing({ src: target.currentSrc || target.src, alt: target.alt || '' });
    };

    root.addEventListener('click', onClick);
    root.style.cursor = 'zoom-in';
    return () => {
      root.removeEventListener('click', onClick);
      root.style.cursor = '';
    };
  }, []);

  useEffect(() => {
    if (!viewing) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setViewing(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewing]);

  if (!viewing) return null;

  return (
    // 遮罩刻意用纯黑而不是语义 token：它是一个压暗底，明暗模式下都该是暗的。
    // 图上的文字同理用白色，跟随主题反而会在暗色模式下变成深色字压深色底。
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="查看大图"
      onClick={() => setViewing(null)}
    >
      <button
        type="button"
        onClick={() => setViewing(null)}
        aria-label="关闭"
        className="absolute right-4 top-4 rounded-lg p-2 text-white/70 hover:text-white transition-colors duration-100"
      >
        <X className="w-5 h-5" />
      </button>
      <img
        src={viewing.src}
        alt={viewing.alt}
        onClick={(event) => event.stopPropagation()}
        className="max-h-full max-w-full rounded-lg object-contain"
      />
    </div>
  );
}

// -------------------------------------------------------------- 代码块复制

export function CodeCopy({ post }) {
  // 正文里的代码块是裸 HTML，没有对应的 React 组件可以挂按钮，
  // 所以这里直接往每个 <pre> 里插一个真实按钮。插完打标记避免重复插入；
  // 正文变化时先清掉上一轮的按钮再重插，不会越积越多。
  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) return undefined;

    const buttons = [];

    for (const pre of root.querySelectorAll('pre')) {
      if (pre.dataset.copyButton === '1') continue;
      pre.dataset.copyButton = '1';
      pre.style.position = 'relative';

      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '复制';
      button.className =
        'absolute right-2 top-2 rounded border border-line bg-surface px-2 py-0.5 text-xs text-muted hover:text-fg transition-colors duration-100';
      button.addEventListener('click', async () => {
        const code = pre.querySelector('code') || pre;
        try {
          await navigator.clipboard.writeText(code.textContent || '');
          button.textContent = '已复制';
        } catch {
          // 非 https 环境或浏览器拒绝剪贴板权限时会走到这里
          button.textContent = '请手动复制';
        }
        window.setTimeout(() => {
          button.textContent = '复制';
        }, 2000);
      });

      pre.appendChild(button);
      buttons.push(button);
    }

    return () => {
      for (const button of buttons) button.remove();
      for (const pre of root.querySelectorAll('pre[data-copy-button="1"]')) {
        delete pre.dataset.copyButton;
      }
    };
  }, [post?.id, post?.content]);

  return null;
}

// -------------------------------------------------------- 上一篇 / 下一篇

export function PostNavigation({ post, pluginId }) {
  const { posts = [] } = useData();
  const { sameCategoryOnly, showTitles } = usePluginConfig(pluginId);

  const { previous, next } = useMemo(() => {
    if (!post) return { previous: null, next: null };

    // 把当前文章放回列表里再取邻居：分两次过滤（找更早的、找更晚的）在
    // 同一天发布多篇文章时会取错 —— 时间戳相同，谁在前谁在后不确定。
    const ordered = posts
      .filter((item) => item.status !== 'draft')
      .filter((item) => !sameCategoryOnly || item.category === post.category)
      .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

    const index = ordered.findIndex((item) => item.id === post.id);
    if (index < 0) return { previous: null, next: null };

    return {
      previous: index > 0 ? ordered[index - 1] : null,
      next: index < ordered.length - 1 ? ordered[index + 1] : null,
    };
  }, [posts, post, sameCategoryOnly]);

  if (!previous && !next) return null;

  const renderItem = (item, direction) => {
    if (!item) return <span className="flex-1" />;

    return (
      <Link
        to={`/posts/${item.id}`}
        className={cn(
          'group min-w-0 flex-1 rounded-lg border border-line px-4 py-3 hover:bg-surface-2 transition-colors duration-100',
          direction === 'next' && 'text-right'
        )}
      >
        <span className="block text-xs text-muted">
          {direction === 'previous' ? '上一篇' : '下一篇'}
        </span>
        <span className="mt-1 block truncate text-sm text-fg group-hover:text-accent transition-colors duration-100">
          {showTitles === false ? (direction === 'previous' ? '更早的文章' : '更晚的文章') : item.title}
        </span>
      </Link>
    );
  };

  return (
    <nav aria-label="文章导航" className="mt-10 flex gap-3 border-t border-line pt-6">
      {renderItem(previous, 'previous')}
      {renderItem(next, 'next')}
    </nav>
  );
}

// -------------------------------------------------------------- 外链标识

export function ExternalLinkIcon({ post, pluginId }) {
  const { newTab, showIcon } = usePluginConfig(pluginId);

  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) return undefined;

    const marked = [];

    for (const link of root.querySelectorAll('a[href]')) {
      let url;
      try {
        url = new URL(link.getAttribute('href'), window.location.origin);
      } catch {
        continue;
      }
      // 只处理 http(s) 外链：mailto、tel、页内锚点都不该被当成站外链接
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
      if (url.host === window.location.host) continue;

      if (newTab !== false) link.target = '_blank';
      // 合并而不是覆盖：另一个插件（外链 nofollow）也会往 rel 上写，
      // 谁后跑就把对方的结果冲掉，会让「两个插件都开着」变成随机行为。
      // 少了 noopener，被打开的页面能通过 window.opener 反向操作本站。
      const tokens = new Set(String(link.rel || '').split(/\s+/).filter(Boolean));
      tokens.add('noopener');
      tokens.add('noreferrer');
      link.rel = [...tokens].join(' ');

      if (showIcon !== false) {
        link.classList.add('hh-external-link');
        marked.push(link);
      }
    }

    return () => {
      for (const link of marked) link.classList.remove('hh-external-link');
    };
  }, [post?.id, post?.content, newTab, showIcon]);

  return null;
}

// ---------------------------------------------------------------- 提示块

const CALLOUT_KINDS = {
  NOTE: 'hh-callout-note',
  TIP: 'hh-callout-tip',
  WARNING: 'hh-callout-warning',
  DANGER: 'hh-callout-danger',
};

export function CalloutBlocks({ post }) {
  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) return undefined;

    const styled = [];

    for (const quote of root.querySelectorAll('blockquote')) {
      // 找「第一个有内容的文本节点」，而不是第一个文本节点：
      // 编辑器产出的引用块常常是 <blockquote>\n  <p>[!NOTE] …</p>\n</blockquote>，
      // 第一个文本节点只是一段换行缩进，直接拿它匹配会全部漏掉。
      //
      // 只认「标记就在开头」的情况 —— 标记写在引用块最前面才算提示块，
      // 遍历整棵树去找标记会把「正文里提到 [!NOTE] 这个词」也误判成提示块。
      let target = null;
      const walker = document.createTreeWalker(quote, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeValue.trim()) {
          target = node;
          break;
        }
      }
      if (!target) continue;

      const match = target.nodeValue.match(/^\s*\[!(NOTE|TIP|WARNING|DANGER)\]\s*/i);
      if (!match) continue;

      target.nodeValue = target.nodeValue.slice(match[0].length);
      quote.classList.add('hh-callout', CALLOUT_KINDS[match[1].toUpperCase()]);
      styled.push(quote);
    }

    return () => {
      for (const quote of styled) {
        quote.classList.remove('hh-callout', ...Object.values(CALLOUT_KINDS));
      }
    };
  }, [post?.id, post?.content]);

  return null;
}

// -------------------------------------------------------------- 打印优化

export function PrintFriendly({ pluginId }) {
  const { showUrl } = usePluginConfig(pluginId);

  useEffect(() => {
    const STYLE_ID = 'happyhome-print';
    document.getElementById(STYLE_ID)?.remove();

    const rules = [
      // 页头、页脚、侧栏，以及自己声明了 hh-no-print 的浮动控件（进度条、
      // 返回顶部、字号控件、悬浮分享条）都不该印出来
      'header, footer, aside, .hh-no-print { display: none !important; }',
      'body { background: #fff !important; color: #000 !important; }',
      '.rich-text { font-size: 11.5pt; line-height: 1.65; }',
      '.rich-text h1, .rich-text h2, .rich-text h3, .rich-text h4 { color: #000 !important; page-break-after: avoid; }',
      '.rich-text a { color: #000 !important; text-decoration: underline; }',
      '.rich-text pre { border: 1px solid #bbb; background: #f6f6f6 !important; page-break-inside: avoid; }',
      '.rich-text blockquote { border-left: 3px solid #999; background: none !important; }',
      '.rich-text img, .rich-text table, .rich-text figure { page-break-inside: avoid; }',
      '.rich-text img { max-width: 100% !important; }',
      '@page { margin: 1.6cm; }',
    ];

    if (showUrl !== false) {
      // 纸上的链接点不动，不印出地址等于信息丢失
      rules.push(
        '.rich-text a[href^="http"]::after { content: " (" attr(href) ")"; font-size: 0.85em; color: #444; word-break: break-all; }'
      );
    }

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.media = 'print';
    style.textContent = rules.join('\n');
    document.head.appendChild(style);

    return () => document.getElementById(STYLE_ID)?.remove();
  }, [showUrl]);

  return null;
}

// ---------------------------------------------------------------- 代码行号

/** 行号旁栏的类名。样式在 base.css 里，见「代码行号」那一段。 */
const GUTTER_CLASS = 'hh-code-gutter';

export function CodeLineNumbers({ post, pluginId }) {
  const { startAt } = usePluginConfig(pluginId);
  const first = Number(startAt);
  const start = Number.isFinite(first) ? first : 1;

  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) return undefined;

    const gutters = [];

    for (const pre of root.querySelectorAll('pre')) {
      if (pre.querySelector(`.${GUTTER_CLASS}`)) continue;
      const code = pre.querySelector('code') || pre;

      // 行数按 code 的文本算，而不是 pre —— 行号旁栏是 pre 的子元素，
      // 用 pre.textContent 会把上一轮的行号也算进去
      const lineCount = String(code.textContent || '').replace(/\n$/, '').split('\n').length;
      if (lineCount < 2) continue;

      const gutter = document.createElement('span');
      gutter.className = GUTTER_CLASS;
      gutter.setAttribute('aria-hidden', 'true');
      gutter.textContent = Array.from({ length: lineCount }, (_, index) => start + index).join('\n');

      pre.style.position = 'relative';
      pre.classList.add('hh-code-with-gutter');
      pre.insertBefore(gutter, pre.firstChild);
      gutters.push({ pre, gutter });
    }

    return () => {
      for (const { pre, gutter } of gutters) {
        gutter.remove();
        pre.classList.remove('hh-code-with-gutter');
      }
    };
  }, [post?.id, post?.content, start]);

  return null;
}

// ------------------------------------------------------------ 代码语言标签

export function CodeLanguageBadge({ post, pluginId }) {
  const { uppercase } = usePluginConfig(pluginId);

  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) return undefined;

    const badges = [];

    for (const code of root.querySelectorAll('pre code')) {
      const pre = code.parentElement;
      if (!pre || pre.querySelector('.hh-code-lang')) continue;

      // 语言来自 class="language-xxx"（编辑器插入代码块时写的）。
      // 没写语言的代码块跳过，不显示一个空角标。
      const match = String(code.className).match(/language-([\w+#-]+)/i);
      if (!match) continue;

      const label = match[1];
      const badge = document.createElement('span');
      badge.className = 'hh-code-lang';
      badge.textContent = uppercase === false ? label : label.toUpperCase();

      pre.style.position = 'relative';
      pre.appendChild(badge);
      badges.push({ pre, badge });
    }

    return () => {
      for (const { pre, badge } of badges) {
        badge.remove();
        // 与行号插件的定位声明互不影响：这里不动 pre 的 position
        if (!pre.querySelector('.hh-code-gutter')) pre.style.removeProperty('position');
      }
    };
  }, [post?.id, post?.content, uppercase]);

  return null;
}

// ---------------------------------------------------------- 宽表格横向滚动

export function TableScroll({ post }) {
  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) return undefined;

    const wrapped = [];

    for (const table of root.querySelectorAll('table')) {
      // 已经被包过就跳过（正文重渲染后 effect 会重跑）
      if (table.parentElement?.classList.contains('hh-table-scroll')) continue;

      const wrapper = document.createElement('div');
      wrapper.className = 'hh-table-scroll';
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);
      wrapped.push({ wrapper, table });
    }

    return () => {
      for (const { wrapper, table } of wrapped) {
        // 还原时把表格放回原来的位置，再扔掉包裹层 ——
        // 直接删 wrapper 会把表格一起从 DOM 里带走
        if (wrapper.parentNode) wrapper.parentNode.insertBefore(table, wrapper);
        wrapper.remove();
      }
    };
  }, [post?.id, post?.content]);

  return null;
}

// -------------------------------------------------------------- 标题锚点

export function HeadingAnchors({ post, pluginId }) {
  const { copyOnClick } = usePluginConfig(pluginId);

  useEffect(() => {
    const root = document.querySelector('.rich-text');
    if (!root) return undefined;

    const added = [];

    for (const [index, heading] of [...root.querySelectorAll('h2, h3, h4')].entries()) {
      if (heading.querySelector('.hh-heading-anchor')) continue;

      // 没有 id 的标题补一个，否则锚点跳不过去。
      // 「文章目录」也做同一件事，谁先跑谁补上，后跑的直接用现成的。
      if (!heading.id) {
        let id = `section-${index + 1}`;
        while (document.getElementById(id)) id = `${id}-x`;
        heading.id = id;
      }
      heading.style.scrollMarginTop = '5rem';

      const link = document.createElement('a');
      link.className = 'hh-heading-anchor';
      link.href = `#${heading.id}`;
      link.setAttribute('aria-label', '复制这一节的链接');
      link.textContent = '#';
      link.addEventListener('click', async () => {
        if (copyOnClick === false) return;
        try {
          await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#${heading.id}`);
          link.textContent = '已复制';
        } catch {
          // 非 https 或浏览器拒绝剪贴板权限时退回纯跳转
          link.textContent = '#';
        }
        window.setTimeout(() => {
          link.textContent = '#';
        }, 1500);
      });

      heading.appendChild(link);
      added.push({ heading, link });
    }

    return () => {
      for (const { heading, link } of added) {
        link.remove();
        heading.style.removeProperty('scroll-margin-top');
      }
    };
  }, [post?.id, post?.content, copyOnClick]);

  return null;
}
