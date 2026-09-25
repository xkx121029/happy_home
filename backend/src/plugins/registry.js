/**
 * 内置插件的后端实现。
 *
 * 只有「真的需要服务端才能做到」的插件才在这里有代码，纯前端插件（目录、灯箱、
 * 进度条…）在这里没有条目，它们的实现全部在 src/plugins/ 下。
 *
 * 每个服务端插件可以声明三样东西：
 *   hooks   挂到既有业务流程上的处理器（如提交评论前校验验证码）
 *   routes  自己的端点，挂在 /plugins/<插件 id>/ 下
 *   actions 后台可手动触发的动作（如压缩数据库），由插件页渲染成按钮
 *
 * 安全模型：插件代码随项目打包，能做什么完全由这份文件决定，
 * 数据库里只有「开没开」。所以插件本身不可能引入本文件之外的代码路径 ——
 * 这是「不做第三方代码上传」的直接结果，也是本项目当前的取舍。
 */
const fs = require('fs');
const { PluginError } = require('../lib/pluginHooks');
const catalog = require('./catalog');
const { createBackup, pruneBackups } = require('../lib/backupFiles');

/** 评论验证码：题目与答案只存在服务端内存，前端拿不到答案。 */
const CAPTCHA_SCOPE = 'comment-captcha';

module.exports = function createPluginRegistry({
  getDb,
  getSingle,
  execQuery,
  saveDatabase,
  backupDatabaseFile,
  dbPath,
  uuidv4,
}) {
  // ------------------------------------------------------------------ 工具
  /** 读取某个插件的配置（plugins.config 是 JSON 字符串）。 */
  function readConfig(pluginId) {
    try {
      const db = getDb();
      const row = getSingle(db, 'SELECT config FROM plugins WHERE id = ?', [pluginId]);
      if (!row) return {};
      return JSON.parse(row.config || '{}');
    } catch (error) {
      console.error(`读取插件配置失败（${pluginId}）:`, error);
      return {};
    }
  }

  /** 按 schema 的默认值补齐配置：插件没配过的键也要有值，否则组件会读到 undefined。 */
  function readConfigWithDefaults(pluginId) {
    const meta = catalog.CATALOG_BY_ID.get(pluginId);
    const config = readConfig(pluginId);
    const out = {};
    for (const field of meta?.settings || []) {
      out[field.key] = config[field.key] !== undefined ? config[field.key] : field.defaultValue;
    }
    return { ...out, ...config };
  }

  // ------------------------------------------------------- 评论验证码实现
  //
  // token → { answer, expiresAt }
  //
  // 用内存存而不是数据库：题目是几秒钟的临时凭据，写库既无必要也会让
  // 「一次性」变成需要额外清理的负担。代价是进程重启后未作答的题目失效 ——
  // 访客重新取一次题即可，不影响正确性。
  const challenges = new Map();

  function sweepChallenges(now) {
    for (const [token, item] of challenges) {
      if (item.expiresAt <= now) challenges.delete(token);
    }
  }

  /** 按难度生成一道题。减法保证结果非负，避免出现 -3 这种要用户算负数的题。 */
  function buildQuestion(difficulty) {
    const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
    if (difficulty === 'multiply') {
      const a = rand(2, 9);
      const b = rand(2, 9);
      return { question: `${a} × ${b} = ?`, answer: a * b };
    }
    if (difficulty === 'subtract') {
      const a = rand(20, 99);
      const b = rand(10, a);
      return { question: `${a} − ${b} = ?`, answer: a - b };
    }
    const a = rand(10, 49);
    const b = rand(10, 49);
    return { question: `${a} + ${b} = ?`, answer: a + b };
  }

  function issueChallenge() {
    const config = readConfigWithDefaults(CAPTCHA_SCOPE);
    const ttlMinutes = Math.min(Math.max(Number(config.ttl) || 5, 1), 30);
    const { question, answer } = buildQuestion(config.difficulty);
    const now = Date.now();

    sweepChallenges(now);

    const token = uuidv4();
    challenges.set(token, { answer, expiresAt: now + ttlMinutes * 60 * 1000 });
    return { token, question, expiresIn: ttlMinutes * 60 };
  }

  /** 校验作答。无论对错都消费掉这个 token，答错必须重新取题。 */
  function verifyChallenge(payload) {
    const token = payload.captchaToken;
    const raw = payload.captchaAnswer;

    if (!token) {
      throw new PluginError('请先完成验证码', 400);
    }

    const now = Date.now();
    sweepChallenges(now);

    const item = challenges.get(token);
    if (!item) {
      throw new PluginError('验证码已失效，请重新获取', 400);
    }
    challenges.delete(token);

    if (String(raw ?? '').trim() === '') {
      throw new PluginError('请填写验证码答案', 400);
    }
    if (Number(String(raw).trim()) !== item.answer) {
      throw new PluginError('验证码答案不正确，请重新作答', 400);
    }
  }

  // ------------------------------------------------------------ 数据库维护
  function fileSizeBytes() {
    try {
      return fs.statSync(dbPath).size;
    } catch {
      return 0;
    }
  }

  function runVacuum() {
    const before = fileSizeBytes();

    // sql.js 是整库导出后写盘，VACUUM 中途失败会毁库，所以先落一份备份
    const backupPath = backupDatabaseFile();

    const db = getDb();
    db.run('VACUUM');
    saveDatabase();

    const after = fileSizeBytes();
    return {
      beforeBytes: before,
      afterBytes: after,
      freedBytes: Math.max(before - after, 0),
      backup: backupPath ? backupPath.split(/[\\/]/).pop() : null,
    };
  }

  // -------------------------------------------------------- 评论关键词过滤
  //
  // 归一化之后做字面匹配：大小写、空格、全角半角都不影响命中。
  // 刻意不做变体猜测（拼音、同音字、拆字），那类规则误伤率很高，
  // 而误伤一条正常评论的代价比漏掉一条垃圾评论大得多。
  function normalizeForMatch(value) {
    return String(value || '')
      .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .toLowerCase()
      .replace(/\s+/g, '');
  }

  function runSpamWordsCheck(payload) {
    const config = readConfigWithDefaults('comment-spam-words');
    const words = String(config.words || '')
      .split('\n')
      .map((word) => word.trim())
      .filter(Boolean);
    if (words.length === 0) return;

    const haystack = normalizeForMatch(
      [payload.content, config.checkAuthor === false ? '' : payload.author].join('\n')
    );
    const hit = words.find((word) => haystack.includes(normalizeForMatch(word)));
    if (!hit) return;

    if (config.mode === 'reject') {
      throw new PluginError(`评论包含被屏蔽的内容，请修改后再提交`, 400);
    }
    // 转待审核：不告诉对方被拦了，否则对方换个写法接着试
    payload.status = 'pending';
  }

  // -------------------------------------------------------------- 登录提醒
  //
  // scope → 见过的 IP 集合。只存在内存里，进程重启后重新学习（已在插件说明里写明）。
  const seenLoginIps = new Map();

  function runLoginAlert(payload) {
    const config = readConfigWithDefaults('login-alert');
    const ip = String(payload.ip || 'unknown');
    const user = payload.user || {};
    const scope = config.trackByUser === false ? 'all' : String(user.id || user.username || 'unknown');

    const seen = seenLoginIps.get(scope) || new Set();
    const isNewIp = !seen.has(ip);
    seen.add(ip);
    seenLoginIps.set(scope, seen);
    if (!isNewIp) return;

    const db = getDb();
    db.run(
      'INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)',
      [
        uuidv4(),
        user.id || null,
        // 用既有的 warning 类型：通知中心已经为它配了图标与配色，
        // 新造一个类型只会显示成默认的「信息」
        'warning',
        '新的登录来源',
        `账号「${user.username || '未知'}」从 ${ip} 登录成功。如果不是你本人，请立即修改密码。`,
        '/admin/settings',
      ]
    );
    saveDatabase();
  }

  // -------------------------------------------------------------- 内容体检
  //
  // 只读扫描。用正则从 HTML 里取链接与图片：这里只是「看」内容，
  // 不需要 DOM，也不必为一次体检引入解析器。
  const LINK_PATTERN = /<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi;
  const IMG_PATTERN = /<img\b[^>]*>/gi;
  const ATTR_PATTERN = (name) => new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, 'i');

  function collectLinks(html) {
    return [...String(html || '').matchAll(LINK_PATTERN)].map((match) => match[1]);
  }

  function collectImageTags(html) {
    return [...String(html || '').matchAll(IMG_PATTERN)].map((match) => match[0]);
  }

  function runIntegrityCheck() {
    const config = readConfigWithDefaults('content-integrity-check');
    const includeDrafts = config.includeDrafts !== false;
    const db = getDb();

    const posts = execQuery(db, 'SELECT id, title, content, category, status FROM posts').filter(
      (post) => includeDrafts || post.status === 'published'
    );
    const pages = execQuery(db, 'SELECT id, title, slug, content, status FROM pages').filter(
      (page) => includeDrafts || page.status === 'published'
    );
    const media = execQuery(db, 'SELECT id, name, url FROM media');

    const postIds = new Set(execQuery(db, 'SELECT id FROM posts').map((row) => row.id));
    const pageSlugs = new Set(execQuery(db, 'SELECT slug FROM pages').map((row) => row.slug));

    const documents = [
      ...posts.map((post) => ({ kind: '文章', title: post.title, content: post.content, row: post })),
      ...pages.map((page) => ({ kind: '页面', title: page.title, content: page.content, row: page })),
    ];

    const brokenLinks = [];
    const missingAlt = [];
    const noCategory = [];
    const referencedUrls = new Set();

    for (const doc of documents) {
      for (const href of collectLinks(doc.content)) {
        // 只校验两种能确定的站内链接形式；其他站内路径无从判断，不做断言
        if (href.startsWith('/posts/')) {
          const id = href.slice('/posts/'.length).split(/[?#]/)[0];
          if (id && !postIds.has(id)) {
            brokenLinks.push({ title: doc.title, detail: `${href}（文章不存在）` });
          }
        } else if (href.startsWith('/page/')) {
          const slug = href.slice('/page/'.length).split(/[?#]/)[0];
          if (slug && !pageSlugs.has(slug)) {
            brokenLinks.push({ title: doc.title, detail: `${href}（页面不存在）` });
          }
        }
      }

      for (const tag of collectImageTags(doc.content)) {
        const src = (tag.match(ATTR_PATTERN('src')) || [])[1] || '';
        const alt = (tag.match(ATTR_PATTERN('alt')) || [])[1] || '';
        if (src) referencedUrls.add(src);
        if (!alt.trim()) {
          missingAlt.push({ title: doc.title, detail: src || '（没有 src）' });
        }
      }

      if (doc.kind === '文章' && !String(doc.row.category || '').trim()) {
        noCategory.push({ title: doc.title, detail: '没有分类' });
      }
    }

    const orphanMedia = media
      .filter((item) => item.url && !referencedUrls.has(item.url))
      .map((item) => ({ title: item.name || item.url, detail: item.url }));

    const sections = [
      { key: 'brokenLinks', label: '失效的内部链接', items: brokenLinks },
      { key: 'noCategory', label: '没有分类的文章', items: noCategory },
      { key: 'missingAlt', label: '没有 alt 的图片', items: missingAlt },
      { key: 'orphanMedia', label: '没有被引用的媒体', items: orphanMedia },
    ];

    const total = sections.reduce((sum, section) => sum + section.items.length, 0);
    const lines = [
      `扫描范围：文章 ${posts.length} 篇${includeDrafts ? '（含草稿）' : '（仅已发布）'}、页面 ${pages.length} 个、媒体 ${media.length} 个`,
      `链接只校验 /posts/<id> 与 /page/<slug> 两种站内形式，其他站内路径无法判断是否存在。`,
      '',
    ];

    if (total === 0) {
      lines.push('没有发现问题。');
    } else {
      for (const section of sections) {
        lines.push(`【${section.label}】${section.items.length} 处`);
        if (section.items.length === 0) {
          lines.push('  （无）');
        } else {
          for (const item of section.items.slice(0, 50)) {
            lines.push(`  · 《${item.title}》 ${item.detail}`);
          }
          if (section.items.length > 50) {
            lines.push(`  …还有 ${section.items.length - 50} 处未列出`);
          }
        }
        lines.push('');
      }
    }

    return {
      total,
      counts: Object.fromEntries(sections.map((section) => [section.key, section.items.length])),
      report: lines.join('\n'),
      message: total === 0 ? '没有发现问题' : `发现 ${total} 处问题`,
    };
  }

  // ---------------------------------------------------------- 自动关闭旧评论
  function runCommentAutoClose(payload) {
    const config = readConfigWithDefaults('comment-auto-close');
    // 不能用 `Number(x) || 365`：填 0 时会被当成「没配」而回退到 365 天，
    // 而 0 在这里是有意义的值（所有文章的评论都关闭）
    const raw = Number(config.days);
    const days = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 3650) : 365;
    if (!payload.postId) return;

    const db = getDb();
    const post = getSingle(db, 'SELECT created_at FROM posts WHERE id = ?', [payload.postId]);
    if (!post?.created_at) return;

    // 库里的 created_at 是 'YYYY-MM-DD HH:MM:SS'（UTC），补上 Z 再解析，
    // 否则会被当成当地时间，时区差几小时就可能提前或延后一天关闭
    const createdAt = new Date(`${String(post.created_at).replace(' ', 'T')}Z`).getTime();
    if (Number.isNaN(createdAt)) return;

    const ageDays = (Date.now() - createdAt) / (24 * 60 * 60 * 1000);
    if (ageDays > days) {
      throw new PluginError(`该文章发表已超过 ${days} 天，评论已关闭`, 403);
    }
  }

  // ------------------------------------------------------------ 密码强度要求
  function runPasswordPolicy(payload) {
    const config = readConfigWithDefaults('password-policy');
    const password = String(payload.password || '');
    const username = String(payload.username || '');

    // 没传密码（例如只改角色）不校验 —— 这里不是「密码必填」的检查点
    if (!password) return;

    const minLength = Math.min(Math.max(Number(config.minLength) || 10, 6), 64);
    if (password.length < minLength) {
      throw new PluginError(`密码长度至少 ${minLength} 位`, 400);
    }
    if (config.requireMixed !== false && !(/[A-Za-z]/.test(password) && /\d/.test(password))) {
      throw new PluginError('密码需要同时包含字母和数字', 400);
    }
    if (config.forbidUsername !== false && username && password.toLowerCase().includes(username.toLowerCase())) {
      throw new PluginError('密码不能包含用户名', 400);
    }
  }

  // -------------------------------------------------------------- 定时备份
  //
  // 上次执行时刻只存在内存里：进程重启后要重新等满一个间隔才会再备份。
  // 这一点写在插件说明里，没有偷偷落库 —— 落库需要一张新表，而它的唯一用途
  // 就是记住一个时间戳，不值得。
  let lastScheduledBackupAt = Date.now();

  function runScheduledBackup() {
    const config = readConfigWithDefaults('scheduled-backup');
    const intervalHours = Math.min(Math.max(Number(config.intervalHours) || 24, 1), 720);
    const keep = Math.min(Math.max(Number(config.keep) || 7, 1), 60);

    if (Date.now() - lastScheduledBackupAt < intervalHours * 60 * 60 * 1000) {
      return null;
    }
    lastScheduledBackupAt = Date.now();

    const backup = createBackup('auto');
    const removed = pruneBackups(keep);
    return { ...backup, removed, message: `已创建备份 ${backup.name}${removed ? `，清理 ${removed} 份旧备份` : ''}` };
  }

  /** 插件是否已启用。定时任务用它判断要不要跑。 */
  function isPluginEnabled(pluginId) {
    try {
      const db = getDb();
      const row = getSingle(db, 'SELECT enabled FROM plugins WHERE id = ?', [pluginId]);
      return row?.enabled === 1;
    } catch {
      return false;
    }
  }

  /** 需要周期执行的插件任务。间隔取一个较短的轮询值，真正的节流交给 run 自己。 */
  const TIMERS = [
    { pluginId: 'scheduled-backup', everyMs: 5 * 60 * 1000, run: runScheduledBackup },
  ];

  /**
   * 启动插件定时任务。在数据库就绪之后调用一次。
   *
   * 每次触发都重新判断插件是否启用 —— 否则「停用插件」要等重启才生效，
   * 而停用一个会自动写盘的插件恰恰是用户最想立刻生效的操作。
   */
  function startTimers() {
    for (const timer of TIMERS) {
      const handle = setInterval(() => {
        try {
          if (isPluginEnabled(timer.pluginId)) timer.run();
        } catch (error) {
          console.error(`插件定时任务失败（${timer.pluginId}）:`, error);
        }
      }, timer.everyMs);
      // 定时任务不该拖住进程退出
      handle.unref();
    }
  }

  // ------------------------------------------------------------ 内容导出
  //
  // 刻意不含 users / comments / settings：
  // 这份文件常被分享或提交到仓库，带上账号与 SMTP 凭据是最常见的泄露途径。
  // 需要完整备份请用「系统 → 备份」，那一条路径有独立的权限与下载控制。
  function exportContent() {
    const config = readConfigWithDefaults('content-export');
    const includeDrafts = config.includeDrafts === true;

    const db = getDb();
    const all = (table) => execQuery(db, `SELECT * FROM ${table}`);
    const posts = all('posts').filter((row) => includeDrafts || row.status === 'published');
    const pages = all('pages').filter((row) => includeDrafts || row.status === 'published');

    return {
      filename: `happyhome-content-${new Date().toISOString().slice(0, 10)}.json`,
      count: posts.length + pages.length,
      content: JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          includesDrafts: includeDrafts,
          note: '内容快照：不含用户、评论与站点设置（其中含 SMTP 凭据）。完整备份请用系统 → 备份。',
          posts,
          pages,
          categories: all('categories'),
          tags: all('tags'),
          post_tags: all('post_tags'),
          post_categories: all('post_categories'),
          menus: all('menus'),
          widgets: all('widgets'),
        },
        null,
        2
      ),
    };
  }

  // -------------------------------------------------------------- 注册表
  const SERVER_PLUGINS = {
    [CAPTCHA_SCOPE]: {
      hooks: {
        /**
         * 提交评论前校验验证码。
         *
         * 对所有评论提交生效（含回复）—— 只在顶层评论上校验的话，
         * 刷评论的脚本加一个 parentId 就能绕过去，那等于没装。
         */
        'comment.beforeCreate': (payload) => {
          verifyChallenge(payload);
        },
      },
      routes(router, { requireAccess, ROLE_ANY, ok }) {
        // 取题本身要放给匿名访客：它就是「提交评论」这一步的前置动作。
        // 用 comments:write 这个 scope，而不是 plugins:read —— 前者本来就在
        // 匿名白名单里，语义也对得上。
        router.get('/challenge', requireAccess('comments:write', { roles: ROLE_ANY, anonymous: true }), (req, res) => {
          ok(res, { data: issueChallenge() });
        });
      },
    },

    'db-maintenance': {
      actions: {
        vacuum: () => runVacuum(),
      },
    },

    'content-export': {
      actions: {
        export: () => exportContent(),
      },
    },

    'comment-spam-words': {
      hooks: {
        // 与验证码同一个把关点。两个插件都启用时按登记顺序执行：
        // 先验证码（证明是人在提交），再关键词过滤（判断内容该不该进）。
        'comment.beforeCreate': (payload) => runSpamWordsCheck(payload),
      },
    },

    'login-alert': {
      hooks: {
        'auth.loginSucceeded': (payload) => runLoginAlert(payload),
      },
    },

    'content-integrity-check': {
      actions: {
        scan: () => runIntegrityCheck(),
      },
    },

    'comment-auto-close': {
      hooks: {
        // 与验证码、关键词过滤同一个把关点。登记顺序决定执行顺序：
        // 验证码 → 关键词 → 关闭旧评论。三者互不依赖，顺序只影响先报哪个错。
        'comment.beforeCreate': (payload) => runCommentAutoClose(payload),
      },
    },

    'password-policy': {
      hooks: {
        'user.beforeSave': (payload) => runPasswordPolicy(payload),
      },
    },

    'scheduled-backup': {
      actions: {
        // 手动触发时无视间隔，直接备份 —— 「立即备份一次」的意义就是不等
        run: () => {
          const config = readConfigWithDefaults('scheduled-backup');
          const keep = Math.min(Math.max(Number(config.keep) || 7, 1), 60);
          const backup = createBackup('auto');
          const removed = pruneBackups(keep);
          lastScheduledBackupAt = Date.now();
          return {
            ...backup,
            removed,
            message: `已创建备份 ${backup.name}${removed ? `，清理 ${removed} 份旧备份` : ''}`,
          };
        },
      },
    },
  };

  /** 把带 hooks 的插件登记到钩子总线上。启动时调用一次。 */
  function install(hooks) {
    for (const [pluginId, impl] of Object.entries(SERVER_PLUGINS)) {
      if (impl.hooks) hooks.register(pluginId, impl.hooks);
    }
  }

  return {
    install,
    startTimers,
    get: (pluginId) => SERVER_PLUGINS[pluginId] || null,
    ids: Object.keys(SERVER_PLUGINS),
    readConfigWithDefaults,
  };
};
