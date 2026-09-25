/**
 * 内置插件目录 —— 插件元数据的唯一真源。
 *
 * 为什么元数据在后端而不在前端：
 *   插件名、简介、设置项、动作列表这些要在三处出现（后台插件页、插件市场页、
 *   前台插槽）。若前端各写一份，必然漂移成「市场里写 3 个设置项、装完只渲染 2 个」。
 *   所以前端只保留「插件 id → React 组件」这一件事（src/plugins/registry.js），
 *   其余全部由 /plugins 端点下发。
 *
 * 为什么目录是内置的而不是从远端拉代码：
 *   插件代码随项目打包，安装只是「在 plugins 表里登记 + 启用」。
 *   允许往站点里上传并执行任意代码需要另一套安全模型（沙箱、签名、权限隔离），
 *   这里不做。远端市场源只贡献**元数据**，用来提示「有更新版本可用」，
 *   不会把远端代码拉进来执行。
 *
 * 字段说明：
 *   surfaces    影响面，'public' 前台 / 'admin' 后台，界面据此显示徽标
 *   recommended 官方推荐，仅影响市场页的徽标与排序，与「安装后是否启用」无关
 *   server      是否有后端实现（钩子或动作），没有则纯前端
 *   actions     后台可手动触发的动作（如压缩数据库），由插件页渲染成按钮
 *   settings    插件自己的设置项，schema 与 src/config/settings.js 同构，
 *               插件页用同一套渲染逻辑生成表单，插件代码通过 usePluginConfig 读取
 */

/** 市场里的分类分组。插件卡片与筛选器都从这里派生。 */
const PLUGIN_CATEGORIES = [
  { id: 'content', label: '内容增强', description: '正文侧的能力：目录、相关文章、代码与图片' },
  { id: 'experience', label: '性能与阅读体验', description: '滚动、图片加载与阅读辅助' },
  { id: 'seo', label: 'SEO 与分享', description: '结构化数据、面包屑与内容质量检查' },
  { id: 'ops', label: '安全与运维', description: '评论防刷、数据库维护与内容导出' },
];

const PLUGINS = [
  // ------------------------------------------------------------------ 内容增强
  {
    id: 'table-of-contents',
    name: '文章目录',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'ListTree',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '从正文标题生成可跳转的目录，长文阅读时不用来回滚。',
    detail:
      '扫描正文里的 h2 / h3 / h4，生成锚点与目录列表。标题没有 id 时自动补一个，' +
      '所以同一篇文章里的重复标题也不会互相覆盖。目录只出现在正文上方，' +
      '不吸附跟随滚动 —— 吸附的目录会盖住正文，读起来更累。',
    tags: ['文章', '导航', '长文'],
    settings: [
      {
        key: 'maxDepth',
        label: '收录到几级标题',
        type: 'select',
        defaultValue: '3',
        options: [
          { value: '2', label: '只收 h2' },
          { value: '3', label: 'h2 + h3' },
          { value: '4', label: 'h2 + h3 + h4' },
        ],
      },
      { key: 'collapsible', label: '允许读者折叠', type: 'toggle', defaultValue: true },
      { key: 'numbered', label: '显示章节序号', type: 'toggle', defaultValue: false },
    ],
  },
  {
    id: 'reading-time',
    name: '阅读时长',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'Clock',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '在正文开头标出预计阅读时间，读者可以先判断要不要现在读。',
    detail: '按正文字数与设定速度估算，中文按字计、英文按词计，向上取整到分钟。',
    tags: ['文章', '阅读'],
    settings: [
      {
        key: 'wpm',
        label: '每分钟阅读量',
        type: 'number',
        min: 100,
        max: 1000,
        defaultValue: 300,
        hint: '中文读者的常见速度在 300～500 字之间',
      },
    ],
  },
  {
    id: 'related-posts',
    name: '相关文章',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'Layers',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '在正文末尾推荐几篇相关文章，把读者留在站内。',
    detail: '按标签重合度打分排序，标签相同时再按分类匹配。找不到相关文章时按发布时间兜底。',
    tags: ['文章', '推荐'],
    settings: [
      { key: 'count', label: '推荐篇数', type: 'number', min: 1, max: 8, defaultValue: 3 },
      {
        key: 'by',
        label: '匹配依据',
        type: 'select',
        defaultValue: 'tag',
        options: [
          { value: 'tag', label: '标签优先' },
          { value: 'category', label: '分类优先' },
          { value: 'recent', label: '只看最新' },
        ],
      },
    ],
  },
  {
    id: 'image-lightbox',
    name: '图片灯箱',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'Maximize2',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '点击正文图片原地放大查看，不用离开页面。',
    detail: '只接管正文区域内的图片，页头与侧栏的图片不受影响。按 Esc 或点击遮罩关闭。',
    tags: ['文章', '图片'],
    settings: [],
  },
  {
    id: 'code-copy',
    name: '代码块复制',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'Copy',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '给正文里的每个代码块加一个复制按钮。',
    detail: '复制的是代码块的纯文本，不带行号与高亮标记。非 https 环境下浏览器可能拒绝剪贴板权限，此时按钮会提示手动复制。',
    tags: ['文章', '代码'],
    settings: [],
  },

  {
    id: 'post-navigation',
    name: '上一篇 / 下一篇',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'ArrowLeftRight',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '文章末尾给出相邻文章的入口，读完一篇可以接着往下读。',
    detail:
      '按发布时间排序取相邻的两篇。可以选择只在同一分类内前后跳转 —— ' +
      '分类很细的站点里，跨分类的「下一篇」往往和当前文章毫无关系。',
    tags: ['文章', '导航'],
    settings: [
      { key: 'sameCategoryOnly', label: '只在同一分类内跳转', type: 'toggle', defaultValue: false },
      { key: 'showTitles', label: '显示文章标题', type: 'toggle', defaultValue: true, hint: '关闭后只显示「上一篇 / 下一篇」' },
    ],
  },
  {
    id: 'external-link-icon',
    name: '外链标识',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'ExternalLink',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '正文里的站外链接自动加上标识，并在新标签页打开。',
    detail:
      '只处理正文内的链接，页头页脚的导航不受影响。' +
      '外链一律补 rel="noopener noreferrer" —— 少了它，被打开的页面能通过 window.opener 反过来操作你的站点。',
    tags: ['文章', '链接', '安全'],
    settings: [
      { key: 'newTab', label: '在新标签页打开', type: 'toggle', defaultValue: true },
      { key: 'showIcon', label: '显示外链图标', type: 'toggle', defaultValue: true },
    ],
  },
  {
    id: 'callout-blocks',
    name: '提示块',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'Quote',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '把带标记的引用块渲染成有颜色的提示块（注意 / 提示 / 警告 / 危险）。',
    detail:
      '在正文里插入引用块，开头写 [!NOTE]、[!TIP]、[!WARNING] 或 [!DANGER]，' +
      '插件会把标记去掉并渲染成对应样式的提示块。没写标记的引用块保持原样，' +
      '所以普通引用不受影响。',
    tags: ['文章', '排版'],
    settings: [],
  },
  {
    id: 'print-friendly',
    name: '打印优化',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'Printer',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '打印或另存为 PDF 时自动隐藏页头、页脚、侧栏与浮动控件，只留正文。',
    detail:
      '注入一份 @media print 样式表，只在打印时生效，屏幕上完全看不到变化。' +
      '打开「链接后打印网址」后，正文里的链接会把地址一并印出来 —— ' +
      '纸上的链接点不动，不印地址等于信息丢失。',
    tags: ['文章', '打印'],
    settings: [
      { key: 'showUrl', label: '在链接后打印网址', type: 'toggle', defaultValue: true },
    ],
  },

  {
    id: 'code-line-numbers',
    name: '代码行号',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'ListOrdered',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '给正文里的代码块加上行号，讨论「第 12 行」时有共同参照。',
    detail:
      '行号是独立的旁栏元素，不改动代码本身的文本 —— 所以「代码块复制」复制出来的' +
      '仍然是干净的代码，不带行号。行数很多时也不会把代码挤变形。',
    tags: ['文章', '代码'],
    settings: [
      { key: 'startAt', label: '从第几行开始编号', type: 'number', min: 0, max: 100, defaultValue: 1 },
    ],
  },
  {
    id: 'code-language-badge',
    name: '代码语言标签',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'FileCode2',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '在代码块右上角标出语言，读者一眼知道这段是什么。',
    detail:
      '语言取自代码块的 class（编辑器插入代码块时写的 language-xxx）。' +
      '没写语言的代码块不显示标签，不会出现一个空的角标。',
    tags: ['文章', '代码'],
    settings: [
      { key: 'uppercase', label: '标签用大写', type: 'toggle', defaultValue: true },
    ],
  },
  {
    id: 'table-scroll',
    name: '宽表格横向滚动',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'Columns3',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '列数多的表格在窄屏上可以左右滑动，而不是把整页撑宽。',
    detail:
      '给正文里的表格套一层可横向滚动的容器。只有真的超出容器宽度时才出现滚动条，' +
      '并把表格的最小宽度交给内容决定 —— 强行拉伸列宽会让表头与数据错位。',
    tags: ['文章', '移动端', '排版'],
    settings: [],
  },
  {
    id: 'heading-anchors',
    name: '标题锚点链接',
    version: '1.0.0',
    category: 'content',
    author: 'HappyHome 官方',
    icon: 'Hash',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '鼠标移到正文标题上时出现一个链接图标，点击即复制该小节的地址。',
    detail:
      '链接是 #小节 id 的形式，粘到聊天里对方点开就能直接跳到那一段。' +
      '与「文章目录」共存没问题：两者都会给没有 id 的标题补 id，先跑的那个补上，' +
      '后跑的直接用。',
    tags: ['文章', '导航'],
    settings: [
      { key: 'copyOnClick', label: '点击即复制到剪贴板', type: 'toggle', defaultValue: true, hint: '关闭后点击只跳转，不复制' },
    ],
  },

  // ---------------------------------------------------------- 性能与阅读体验
  {
    id: 'reading-progress',
    name: '阅读进度条',
    version: '1.0.0',
    category: 'experience',
    author: 'HappyHome 官方',
    icon: 'Gauge',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '页面顶（或底）部一条细进度条，显示这篇文章读了多少。',
    detail: '进度按「已滚过的高度 / 可滚动的总高度」计算，只占几个像素，不遮挡内容。',
    tags: ['阅读', '滚动'],
    settings: [
      {
        key: 'position',
        label: '显示位置',
        type: 'select',
        defaultValue: 'top',
        options: [
          { value: 'top', label: '页面顶部' },
          { value: 'bottom', label: '页面底部' },
        ],
      },
      { key: 'thickness', label: '线条粗细（像素）', type: 'number', min: 2, max: 6, defaultValue: 3 },
    ],
  },
  {
    id: 'back-to-top',
    name: '返回顶部',
    version: '1.0.0',
    category: 'experience',
    author: 'HappyHome 官方',
    icon: 'ArrowUp',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '滚动一段距离后右下角出现返回顶部按钮。',
    detail: '按钮只在滚过设定的距离后出现，避免一进页面就有个浮层压着内容。',
    tags: ['滚动', '导航'],
    settings: [
      { key: 'threshold', label: '出现前需滚动的距离（像素）', type: 'number', min: 100, max: 3000, defaultValue: 400 },
      { key: 'label', label: '按钮文案', type: 'text', defaultValue: '返回顶部' },
    ],
  },
  {
    id: 'announcement-bar',
    name: '站点公告条',
    version: '1.0.0',
    category: 'experience',
    author: 'HappyHome 官方',
    icon: 'Megaphone',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '在页面最顶部挂一条公告，可以带链接，也可以让访客关掉。',
    detail: '关闭状态按公告内容记在浏览器本地：改了公告文案，之前关掉过的访客会重新看到。',
    tags: ['公告', '运营'],
    settings: [
      { key: 'text', label: '公告内容', type: 'textarea', defaultValue: '', placeholder: '例如：本站已迁移到新域名' },
      { key: 'link', label: '链接地址', type: 'text', defaultValue: '', placeholder: '/page/about' },
      { key: 'linkLabel', label: '链接文字', type: 'text', defaultValue: '了解详情' },
      { key: 'dismissible', label: '允许访客关闭', type: 'toggle', defaultValue: true },
      {
        key: 'tone',
        label: '样式',
        type: 'select',
        defaultValue: 'info',
        options: [
          { value: 'info', label: '信息（蓝）' },
          { value: 'success', label: '成功（绿）' },
          { value: 'warning', label: '提醒（黄）' },
        ],
      },
    ],
  },
  {
    id: 'lazy-images',
    name: '图片懒加载',
    version: '1.0.0',
    category: 'experience',
    author: 'HappyHome 官方',
    icon: 'Image',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '给页面图片补上浏览器原生懒加载，首屏之外的图不抢占带宽。',
    detail:
      '只给没有设置 loading 属性的图片补默认值，不会覆盖你手写的 fetchpriority。' +
      '异步解码一并打开，滚动时不易卡顿。' +
      '监听范围优先收在正文区域（列表页没有正文时退回整页），' +
      '避免页面其它部分的每次 DOM 变动都触发一次检查。',
    tags: ['性能', '图片'],
    settings: [],
  },

  {
    id: 'font-size-control',
    name: '正文字号调节',
    version: '1.0.0',
    category: 'experience',
    author: 'HappyHome 官方',
    icon: 'CaseSensitive',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '读者可以自己调正文字号，选择记在本地，下次访问仍是这个大小。',
    detail:
      '只改正文（.rich-text）的字号，导航与侧栏不动 —— 把整个界面一起放大，' +
      '页头会占掉半屏，正文反而更少。左下角一个小控件，两档加减。',
    tags: ['阅读', '无障碍'],
    settings: [
      { key: 'min', label: '最小档位（%）', type: 'number', min: 70, max: 100, defaultValue: 85 },
      { key: 'max', label: '最大档位（%）', type: 'number', min: 110, max: 200, defaultValue: 150 },
      { key: 'step', label: '每次调整幅度（%）', type: 'number', min: 5, max: 25, defaultValue: 10 },
    ],
  },
  {
    id: 'reading-position-restore',
    name: '继续上次阅读',
    version: '1.0.0',
    category: 'experience',
    author: 'HappyHome 官方',
    icon: 'Bookmark',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '长文读到一半离开后，回来时给一个「继续上次阅读」的入口。',
    detail:
      '进度记在浏览器本地，不上传任何数据，只保留最近 30 篇。' +
      '刻意不自动跳转 —— 读者回到页面时多半想先看看开头或目录，' +
      '被直接甩到中间会更困惑，所以只给一个可点的提示。读完（超过 95%）后不再提示。',
    tags: ['阅读', '长文'],
    settings: [
      { key: 'minProgress', label: '超过多少进度才提示（%）', type: 'number', min: 5, max: 80, defaultValue: 15 },
    ],
  },

  {
    id: 'reading-density',
    name: '行高与段距',
    version: '1.0.0',
    category: 'experience',
    author: 'HappyHome 官方',
    icon: 'AlignLeft',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '调整正文的行高与段间距，中文长文读起来更透气。',
    detail:
      '只作用于正文，不动界面其余部分。默认值就是现在的观感，' +
      '改动是「让站点更符合你的排版偏好」，而不是「修一个错误」。',
    tags: ['阅读', '排版'],
    settings: [
      {
        key: 'lineHeight',
        label: '行高',
        type: 'select',
        defaultValue: '1.75',
        options: [
          { value: '1.6', label: '紧凑（1.6）' },
          { value: '1.75', label: '标准（1.75）' },
          { value: '2', label: '宽松（2.0）' },
          { value: '2.2', label: '很宽松（2.2）' },
        ],
      },
      { key: 'paragraphGap', label: '段间距（em）', type: 'number', min: 0.5, max: 3, defaultValue: 1.1, hint: '1 em 约等于一个字的宽度' },
    ],
  },
  {
    id: 'keyboard-shortcuts',
    name: '键盘快捷键',
    version: '1.0.0',
    category: 'experience',
    author: 'HappyHome 官方',
    icon: 'Keyboard',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '用键盘翻文章：J / K 下一篇上一篇，T 回到顶部，? 看快捷键说明。',
    detail:
      '在输入框、文本域里打字时快捷键不生效 —— 否则评论里打个 j 就跳走了。' +
      '按下 ? 会浮出一张快捷键说明，再按 Esc 关掉。',
    tags: ['阅读', '键盘'],
    settings: [],
  },
  {
    id: 'focus-mode',
    name: '沉浸阅读',
    version: '1.0.0',
    category: 'experience',
    author: 'HappyHome 官方',
    icon: 'Eye',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '一个开关收起页头与侧栏，正文占满整屏。',
    detail:
      '开关状态记在本地，翻页后保持。收起的是页头与侧栏，正文里的内容一个字不少 —— ' +
      '需要导航时点一下浮动按钮就能退出，不会把人困在页面里。',
    tags: ['阅读', '专注'],
    settings: [],
  },

  // -------------------------------------------------------------- SEO 与分享
  {
    id: 'structured-data',
    name: '结构化数据',
    version: '1.0.0',
    category: 'seo',
    author: 'HappyHome 官方',
    icon: 'FileJson',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '给文章页注入 schema.org 的 JSON-LD，让搜索引擎更准确地理解内容。',
    detail:
      '输出 BlogPosting / Article 结构化数据，含标题、摘要、作者、发布时间与站点地址。' +
      '不输出任何访客看不到的字段，避免与页面内容不一致反而被判为作弊。',
    tags: ['SEO', '结构化数据'],
    settings: [
      {
        key: 'type',
        label: '内容类型',
        type: 'select',
        defaultValue: 'BlogPosting',
        options: [
          { value: 'BlogPosting', label: 'BlogPosting（博客文章）' },
          { value: 'Article', label: 'Article（通用文章）' },
          { value: 'NewsArticle', label: 'NewsArticle（新闻）' },
        ],
      },
    ],
  },
  {
    id: 'breadcrumbs',
    name: '面包屑导航',
    version: '1.0.0',
    category: 'seo',
    author: 'HappyHome 官方',
    icon: 'Route',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '在文章页显示当前位置路径，读者随时知道自己在哪一层。',
    detail: '路径由路由推导，不需要手动维护。链接结构同时也是搜索引擎判断站点层级的依据。',
    tags: ['SEO', '导航'],
    settings: [
      { key: 'showHome', label: '显示「首页」起点', type: 'toggle', defaultValue: true },
      {
        key: 'separator',
        label: '分隔符',
        type: 'select',
        defaultValue: '/',
        options: [
          { value: '/', label: '/ 斜杠' },
          { value: '›', label: '› 单尖括号' },
          { value: '→', label: '→ 箭头' },
        ],
      },
    ],
  },
  {
    id: 'seo-audit',
    name: '内容 SEO 检查',
    version: '1.0.0',
    category: 'seo',
    author: 'HappyHome 官方',
    icon: 'ScanSearch',
    surfaces: ['admin'],
    server: false,
    recommended: false,
    description: '在文章编辑器侧栏实时检查标题长度、摘要、正文字数与标签。',
    detail:
      '只做能给出明确依据的检查（标题过长会被搜索结果截断、没有摘要则由正文截取等），' +
      '不做「关键词密度」这类没有可靠标准的打分，避免把编辑引向无意义的数字优化。',
    tags: ['SEO', '编辑器'],
    settings: [
      { key: 'titleMax', label: '标题建议上限（字符）', type: 'number', min: 20, max: 120, defaultValue: 60 },
      { key: 'minWords', label: '正文建议最少字数', type: 'number', min: 100, max: 3000, defaultValue: 300 },
      { key: 'requireExcerpt', label: '要求手写摘要', type: 'toggle', defaultValue: true },
    ],
  },

  {
    id: 'image-alt-audit',
    name: '图片替代文本检查',
    version: '1.0.0',
    category: 'seo',
    author: 'HappyHome 官方',
    icon: 'ImageOff',
    surfaces: ['admin'],
    server: false,
    recommended: false,
    description: '在文章编辑器里列出所有没写 alt 的图片，点一条就能跳到那张图。',
    detail:
      'alt 是给读屏软件和图片加载失败时的读者看的，也是搜索引擎判断图片内容的唯一依据。' +
      '这里只统计与定位，不自动生成 alt —— 机器猜出来的描述常常是错的，' +
      '错的 alt 比没有 alt 更糟。',
    tags: ['SEO', '无障碍', '编辑器'],
    settings: [],
  },
  {
    id: 'floating-share',
    name: '悬浮分享条',
    version: '1.0.0',
    category: 'seo',
    author: 'HappyHome 官方',
    icon: 'Share2',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '阅读过程中在页面底部中间浮出一条分享入口，随时可以分享当前文章。',
    detail:
      '滚过文章开头后才出现，回到顶部即隐藏 —— 一进页面就挂着一条分享栏会挡住内容。' +
      '平台列表与样式沿用「设置 → 社交分享」，不必配两遍。' +
      '只在宽屏显示：小屏上它和「返回顶部」会挤在一起。' +
      '文章末尾本来也有一条分享栏，两者出现的时机不同（一个在阅读中、一个在读完后），' +
      '觉得重复可以在「社交分享」里关掉末尾那条。',
    tags: ['分享', '阅读'],
    settings: [],
  },

  {
    id: 'og-image-fallback',
    name: '分享图兜底',
    version: '1.0.0',
    category: 'seo',
    author: 'HappyHome 官方',
    icon: 'ImagePlus',
    surfaces: ['public'],
    server: false,
    recommended: true,
    description: '文章没配分享图时，用正文里的第一张图补上 og:image。',
    detail:
      '没有 og:image 的链接分享出去是一块灰底方框，点开率明显更低。' +
      '只在「页面自己没配」时才补，绝不覆盖「SEO 设置」里指定的图 —— ' +
      '覆盖人工指定的东西比不补更糟。',
    tags: ['SEO', '分享'],
    settings: [],
  },
  {
    id: 'outbound-nofollow',
    name: '外链 nofollow',
    version: '1.0.0',
    category: 'seo',
    author: 'HappyHome 官方',
    icon: 'Link2Off',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '给正文里的站外链接加 rel="nofollow"，表明这不是本站的推荐。',
    detail:
      '适用于正文里大量引用外部来源的站点：告诉搜索引擎这些链接不是背书，' +
      '避免被当成链接交换。与「外链标识」共存时会合并 rel，不会互相覆盖。' +
      '注意这是站点级策略，不是每篇文章能单独开关的。',
    tags: ['SEO', '链接'],
    settings: [
      { key: 'sponsored', label: '同时标记为 sponsored', type: 'toggle', defaultValue: false, hint: '用于广告或付费链接，比 nofollow 语义更准确' },
    ],
  },

  // -------------------------------------------------------------- 安全与运维
  {
    id: 'comment-captcha',
    name: '评论验证码',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'ShieldCheck',
    surfaces: ['public'],
    server: true,
    recommended: false,
    description: '提交评论前先答一道算术题，挡住脚本批量刷评论。',
    detail:
      '题目与答案都由后端签发，答案只存在于服务端内存里，前端拿不到。' +
      '令牌一次性使用、有有效期，答错需要重新取题。' +
      '启用后所有评论提交（含回复）都要通过校验，不存在「加个 parentId 就绕过」的路径。',
    tags: ['安全', '评论', '防刷'],
    settings: [
      {
        key: 'difficulty',
        label: '题目难度',
        type: 'select',
        defaultValue: 'add',
        options: [
          { value: 'add', label: '两位数加法' },
          { value: 'subtract', label: '两位数减法' },
          { value: 'multiply', label: '个位数乘法' },
        ],
      },
      { key: 'ttl', label: '题目有效期（分钟）', type: 'number', min: 1, max: 30, defaultValue: 5 },
    ],
  },
  {
    id: 'db-maintenance',
    name: '数据库维护',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'Database',
    surfaces: ['admin'],
    server: true,
    recommended: false,
    description: '手动触发一次 SQLite 空间回收，把删除内容留下的空洞还回磁盘。',
    detail:
      '执行 VACUUM：重建数据库文件并整理碎片。删除大量文章或评论后体积不会自动变小，' +
      '跑一次这里才会真正释放。过程中会先落一份备份，失败可以回退。',
    tags: ['运维', '数据库'],
    settings: [],
    actions: [
      {
        id: 'vacuum',
        label: '立即回收空间',
        description: '重建数据库文件并整理碎片，执行前会自动备份当前数据库。',
        confirmText: '执行回收',
        tone: 'default',
      },
    ],
  },
  {
    id: 'content-export',
    name: '内容导出',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'FileDown',
    surfaces: ['admin'],
    server: true,
    recommended: false,
    description: '把文章、页面、分类、标签、菜单、部件导出成一份 JSON 文件。',
    detail:
      '导出的是内容本身，不含用户、评论与 SMTP 凭据 —— 这份文件常常要被分享或' +
      '提交到仓库，把账号信息一起带出去是最常见的泄露途径。',
    tags: ['运维', '备份', '导出'],
    settings: [
      { key: 'includeDrafts', label: '包含草稿与待审内容', type: 'toggle', defaultValue: false },
    ],
    actions: [
      {
        id: 'export',
        label: '导出内容 JSON',
        description: '生成一份可直接保存的内容快照，浏览器会下载这个文件。',
        confirmText: '开始导出',
        tone: 'default',
      },
    ],
  },
  {
    id: 'comment-spam-words',
    name: '评论关键词过滤',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'Filter',
    surfaces: ['public'],
    server: true,
    recommended: false,
    description: '命中屏蔽词的评论直接拒绝，或强制转入待审核队列。',
    detail:
      '在服务端校验，绕不过前端。两种处理方式：直接拒绝（访客看到提示），' +
      '或转待审核（不告诉对方被拦了，避免对方换个写法继续试）。' +
      '关键词按行填写，比对前会把大小写、空格与全角半角归一化 —— ' +
      '只做字面匹配，不做变体猜测：误伤率低，但拦不住刻意变形的内容。',
    tags: ['安全', '评论', '防刷'],
    settings: [
      {
        key: 'words',
        label: '屏蔽词（每行一个）',
        type: 'textarea',
        defaultValue: '',
        placeholder: '例如：\n加微信\n办证\n代开发票',
      },
      {
        key: 'mode',
        label: '命中后怎么处理',
        type: 'select',
        defaultValue: 'hold',
        options: [
          { value: 'hold', label: '转入待审核（不提示对方）' },
          { value: 'reject', label: '直接拒绝并提示' },
        ],
      },
      { key: 'checkAuthor', label: '同时检查昵称', type: 'toggle', defaultValue: true },
    ],
  },
  {
    id: 'login-alert',
    name: '登录提醒',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'BellRing',
    surfaces: ['admin'],
    server: true,
    recommended: true,
    description: '账号从没见过的 IP 登录时，往通知中心写一条提醒。',
    detail:
      '只对「本次运行中没见过的 IP」提醒，所以自己天天登录不会刷屏。' +
      '代价是进程重启后第一次登录也会提醒一次 —— 判定用的 IP 记录只在内存里，不落库；' +
      '要精确到「7 天内见过」需要额外的存储，这里没做。' +
      '提醒写进通知中心（后台铃铛），不发邮件：发信通道要单独配 SMTP，' +
      '而登录提醒恰恰是 SMTP 挂掉时最需要看到的东西。',
    tags: ['安全', '通知'],
    settings: [
      {
        key: 'trackByUser',
        label: '按账号分别记录 IP',
        type: 'toggle',
        defaultValue: true,
        hint: '关闭后所有账号共用一份 IP 记录',
      },
    ],
  },
  {
    id: 'content-integrity-check',
    name: '内容体检',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'Stethoscope',
    surfaces: ['admin'],
    server: true,
    recommended: true,
    description: '扫一遍全站内容，列出失效内链、没分类的文章、缺 alt 的图片与没被引用的媒体。',
    detail:
      '只读检查，不会自动改任何东西 —— 自动「修复」内容很容易把作者的本意改掉。' +
      '检查项都能给出明确依据：链接指向的页面不存在、文章没有分类、图片没有 alt、' +
      '媒体库里的文件没有被任何内容引用。' +
      '链接只校验 /posts/<id> 与 /page/<slug> 这两种形式 —— 其他站内路径无从判断是否存在，' +
      '不做断言，免得报出一堆假问题。',
    tags: ['运维', '内容', 'SEO'],
    settings: [
      { key: 'includeDrafts', label: '把草稿也纳入检查', type: 'toggle', defaultValue: true },
    ],
    actions: [
      {
        id: 'scan',
        label: '开始体检',
        description: '扫描全站内容并列出问题，不会修改任何数据。',
        confirmText: '开始扫描',
        tone: 'default',
      },
    ],
  },
  {
    id: 'maintenance-mode',
    name: '维护模式',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'Wrench',
    surfaces: ['public'],
    server: false,
    recommended: false,
    description: '前台只显示一条维护公告，管理员照常访问。',
    detail:
      '给访客看的公告，**不是访问控制** —— 页面资源仍然会下发到浏览器，' +
      '真要拦住访问得在反向代理或服务端做。' +
      '管理员登录后不受影响，不必为了改一句话先把自己关在门外。' +
      '忘记关掉时，直接访问 /login 进去关即可。',
    tags: ['运维', '公告'],
    settings: [
      { key: 'title', label: '公告标题', type: 'text', defaultValue: '站点维护中' },
      {
        key: 'message',
        label: '公告正文',
        type: 'textarea',
        defaultValue: '我们正在对站点做一些调整，稍后回来。',
      },
      { key: 'allowAdmins', label: '管理员不受影响', type: 'toggle', defaultValue: true },
    ],
  },
  {
    id: 'comment-auto-close',
    name: '自动关闭旧评论',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'CalendarX',
    surfaces: ['public'],
    server: true,
    recommended: false,
    description: '发表超过设定天数的文章不再接受新评论。',
    detail:
      '老文章下的评论多半是垃圾推广，而作者早已不再维护那篇内容。' +
      '按文章的发布时间判断，在服务端拦截 —— 已有的评论照常显示，只是不再收新的。' +
      '管理员也不放行：需要继续讨论时应该更新那篇文章或另发一篇。',
    tags: ['安全', '评论'],
    settings: [
      {
        key: 'days',
        label: '发布后多少天关闭（天）',
        type: 'number',
        min: 0,
        max: 3650,
        defaultValue: 365,
        hint: '填 0 表示所有文章的评论都关闭',
      },
    ],
  },
  {
    id: 'password-policy',
    name: '密码强度要求',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'KeySquare',
    surfaces: ['admin'],
    server: true,
    recommended: false,
    description: '把密码门槛从「至少 6 位」提高到可配置的强度要求。',
    detail:
      '程序内置的下限是 6 位，这里可以要求更长、必须含字母与数字、' +
      '不能与用户名相同。生效范围：后台新建/修改用户，以及开放注册。' +
      '改自己的密码也走同一条规则，不存在「管理员例外」。',
    tags: ['安全', '账号'],
    settings: [
      { key: 'minLength', label: '最短长度', type: 'number', min: 6, max: 64, defaultValue: 10 },
      { key: 'requireMixed', label: '必须同时含字母和数字', type: 'toggle', defaultValue: true },
      { key: 'forbidUsername', label: '不能包含用户名', type: 'toggle', defaultValue: true },
    ],
  },
  {
    id: 'scheduled-backup',
    name: '定时备份',
    version: '1.0.0',
    category: 'ops',
    author: 'HappyHome 官方',
    icon: 'History',
    surfaces: ['admin'],
    server: true,
    recommended: true,
    description: '按固定间隔自动备份数据库，并只保留最近若干份。',
    detail:
      '备份类型标记为「自动」，与手动备份区分开；清理只动自动备份，' +
      '手动备份是有人特意留的，定时任务不该替人做删除决定。' +
      '计时从进程启动开始算（不落库），所以重启后要等满一个间隔才会再备份 —— ' +
      '想立刻验证效果，用下面的「立即备份一次」。',
    tags: ['运维', '备份'],
    settings: [
      { key: 'intervalHours', label: '备份间隔（小时）', type: 'number', min: 1, max: 720, defaultValue: 24 },
      { key: 'keep', label: '最多保留几份自动备份', type: 'number', min: 1, max: 60, defaultValue: 7 },
    ],
    actions: [
      {
        id: 'run',
        label: '立即备份一次',
        description: '按当前配置立刻创建一份自动备份，并清理超出保留份数的旧备份。',
        confirmText: '开始备份',
        tone: 'default',
      },
    ],
  },
];

/** 目录索引：id → 元数据。 */
const CATALOG_BY_ID = new Map(PLUGINS.map((plugin) => [plugin.id, plugin]));

/**
 * 把一条目录项裁剪成市场列表要的形状。
 *
 * 市场里同时展示已安装与未安装的插件，所以这里不带安装状态 ——
 * 状态由调用方按 plugins 表补上。
 */
function toCatalogItem(plugin) {
  return {
    id: plugin.id,
    name: plugin.name,
    version: plugin.version,
    category: plugin.category,
    author: plugin.author,
    icon: plugin.icon,
    surfaces: plugin.surfaces,
    server: plugin.server,
    recommended: plugin.recommended,
    description: plugin.description,
    detail: plugin.detail,
    tags: plugin.tags || [],
    settings: plugin.settings || [],
    actions: plugin.actions || [],
    source: 'builtin',
  };
}

module.exports = {
  PLUGIN_CATEGORIES,
  PLUGINS,
  CATALOG_BY_ID,
  toCatalogItem,
};
