const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const createSettings = require('./src/db/settings');
const repo = require('./src/db/repo');
const { wallTimeToUtc } = require('./src/lib/datetime');

const DB_PATH = path.join(__dirname, 'happyhome.db');

let db = null;
let SQL = null;

function initDatabase() {
  // 不用 `new Promise(async (resolve, reject) => ...)`：async 执行器抛出的异常
  // 不会走到 reject，而是变成一个没人处理的 Promise，初始化失败时
  // 进程会静默挂住。改成先建普通 Promise，内部用 IIFE 跑 async 逻辑。
  return new Promise((resolve, reject) => {
    (async () => {
      try {
        SQL = await initSqlJs({
          locateFile: file => `node_modules/sql.js/dist/${file}`
        });

        const dbExists = fs.existsSync(DB_PATH);

        if (dbExists) {
          const fileBuffer = fs.readFileSync(DB_PATH);
          db = new SQL.Database(fileBuffer);
          console.log('Database loaded from', DB_PATH);
        } else {
          db = new SQL.Database();
          console.log('New database created');

          createTables();
          insertInitialData();
        }

        // 老库也要补齐新增的列与索引，否则新功能会静默失效
        runMigrations({ isNewDatabase: !dbExists });

        resolve();
      } catch (error) {
        reject(error);
      }
    })();
  });
}

function createTables() {
  console.log('Creating database tables...');
  
  db.run(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'author',
      status TEXT DEFAULT 'active',
      verification_code TEXT,
      verification_expires TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE posts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT,
      excerpt TEXT,
      category TEXT,
      status TEXT DEFAULT 'draft',
      author TEXT,
      sticky INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE pages (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT,
      slug TEXT UNIQUE,
      status TEXT DEFAULT 'draft',
      author TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE categories (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      slug TEXT UNIQUE,
      description TEXT,
      parent TEXT,
      count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE tags (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      slug TEXT UNIQUE,
      count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE post_tags (
      post_id TEXT,
      tag_id TEXT,
      PRIMARY KEY (post_id, tag_id)
    );

    CREATE TABLE post_categories (
      post_id TEXT,
      category_id TEXT,
      PRIMARY KEY (post_id, category_id)
    );

    CREATE TABLE comments (
      id TEXT PRIMARY KEY,
      post_id TEXT,
      author TEXT,
      email TEXT,
      content TEXT,
      status TEXT DEFAULT 'pending',
      parent_id TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE menus (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      location TEXT,
      items TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE widgets (
      id TEXT PRIMARY KEY,
      name TEXT,
      type TEXT,
      location TEXT,
      order_num INTEGER,
      enabled INTEGER DEFAULT 1,
      config TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE media (
      id TEXT PRIMARY KEY,
      name TEXT,
      url TEXT,
      size TEXT,
      type TEXT,
      uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE revisions (
      id TEXT PRIMARY KEY,
      post_id TEXT,
      title TEXT,
      content TEXT,
      excerpt TEXT,
      author TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE backups (
      id TEXT PRIMARY KEY,
      name TEXT,
      type TEXT,
      size INTEGER,
      data TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT,
      is_read INTEGER DEFAULT 0,
      link TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE register_codes (
      email TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
  `);
  
  console.log('Tables created successfully');
}

// 生成一个高强度随机口令（base64url，去掉易混淆字符）
function generateInitialPassword() {
  const { randomBytes } = require('crypto');
  return randomBytes(18).toString('base64url');
}

function insertInitialData() {
  console.log('Inserting initial data...');


  // 初始管理员口令不再硬编码。
  //
  // 原来这里写死 'admin123'，而这个口令已随 backend/.env 与 README 一起被推到公开仓库 ——
  // 任何人都能在全新部署上用公开口令登录管理员账号。
  // 现在优先读环境变量 INITIAL_ADMIN_PASSWORD；没配置就随机生成一个并打印一次，
  // 让运维能登录，然后立刻改掉。
  const initialPassword = process.env.INITIAL_ADMIN_PASSWORD || generateInitialPassword();

  db.run(
    `INSERT INTO users (id, username, email, password, role, status) VALUES (?, ?, ?, ?, ?, ?)`,
    [uuidv4(), 'admin', 'xkxxkx12345@hotmail.com', bcrypt.hashSync(initialPassword, 10), 'administrator', 'active']
  );

  if (!process.env.INITIAL_ADMIN_PASSWORD) {
    console.log('');
    console.log('====================================================');
    console.log('  已创建初始管理员账号');
    console.log('  用户名：admin');
    console.log('  初始口令：' + initialPassword);
    console.log('  请登录后立即修改，或在 .env 里设置 INITIAL_ADMIN_PASSWORD');
    console.log('====================================================');
    console.log('');
  }
  const initCategories = [
    { id: uuidv4(), name: '公告', slug: 'announcements', description: '网站公告' },
    { id: uuidv4(), name: '教程', slug: 'tutorials', description: '使用教程' },
    { id: uuidv4(), name: '博客', slug: 'blog', description: '博客文章' }
  ];

  initCategories.forEach(cat => {
    db.run(
      `INSERT INTO categories (id, name, slug, description) VALUES (?, ?, ?, ?)`,
      [cat.id, cat.name, cat.slug, cat.description]
    );
  });

  const initTags = [
    { id: uuidv4(), name: '欢迎', slug: 'welcome' },
    { id: uuidv4(), name: '教程', slug: 'tutorial' },
    { id: uuidv4(), name: '入门', slug: 'getting-started' }
  ];

  initTags.forEach(tag => {
    db.run(
      `INSERT INTO tags (id, name, slug) VALUES (?, ?, ?)`,
      [tag.id, tag.name, tag.slug]
    );
  });

  const initPost = {
    id: uuidv4(),
    title: '欢迎来到 HappyHome',
    content: '<h2>欢迎使用 HappyHome 建站平台！</h2><p>这是一个功能强大、易于使用的建站解决方案。</p><p>在这里，您可以轻松创建和管理您的网站内容。</p>',
    excerpt: '欢迎使用 HappyHome 建站平台！这是一个功能强大、易于使用的建站解决方案。',
    category: '公告',
    status: 'published',
    author: 'admin'
  };

  db.run(
    `INSERT INTO posts (id, title, content, excerpt, category, status, author) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [initPost.id, initPost.title, initPost.content, initPost.excerpt, initPost.category, initPost.status, initPost.author]
  );

  const initPage = {
    id: uuidv4(),
    title: '关于我们',
    content: '<h2>关于 HappyHome</h2><p>我们致力于为每个人提供简单易用的建站解决方案。</p>',
    slug: 'about',
    status: 'published',
    author: 'admin'
  };

  db.run(
    `INSERT INTO pages (id, title, content, slug, status, author) VALUES (?, ?, ?, ?, ?, ?)`,
    [initPage.id, initPage.title, initPage.content, initPage.slug, initPage.status, initPage.author]
  );

  const initSettings = [
    { key: 'siteName', value: 'HappyHome' },
    { key: 'siteDescription', value: '一个功能强大、易于使用的建站平台' },
    { key: 'siteUrl', value: 'http://localhost:3000' },
    { key: 'adminEmail', value: 'admin@example.com' },
    { key: 'timezone', value: 'Asia/Shanghai' },
    { key: 'language', value: 'zh-CN' },
    { key: 'postsPerPage', value: '10' },
    { key: 'commentsModeration', value: 'true' },
    { key: 'registrationEnabled', value: 'true' },
    { key: 'enableDarkMode', value: 'false' },
    { key: 'primaryColor', value: '#3b82f6' },
    { key: 'secondaryColor', value: '#8b5cf6' },
    { key: 'accentColor', value: '#ec4899' },
    { key: 'backgroundColor', value: '#ffffff' },
    { key: 'textColor', value: '#1f2937' },
    { key: 'fontFamily', value: 'system' },
    { key: 'layout', value: 'wide' }
  ];

  initSettings.forEach(setting => {
    db.run(
      `INSERT INTO settings (key, value) VALUES (?, ?)`,
      [setting.key, String(setting.value)]
    );
  });

  const initMenus = [
    { id: uuidv4(), title: '头部导航', location: 'header', items: JSON.stringify([{ id: '1', title: '首页', url: '/', target: '_self', type: 'custom', enabled: true, order: 1 }, { id: '2', title: '文章', url: '/posts', target: '_self', type: 'custom', enabled: true, order: 2 }]) },
    { id: uuidv4(), title: '页脚导航', location: 'footer', items: JSON.stringify([{ id: '3', title: '关于我们', url: '/page/about', target: '_self', type: 'page', enabled: true, order: 1 }]) }
  ];

  initMenus.forEach(menu => {
    db.run(
      `INSERT INTO menus (id, title, location, items) VALUES (?, ?, ?, ?)`,
      [menu.id, menu.title, menu.location, menu.items]
    );
  });

  const initWidgets = [
    { id: uuidv4(), name: '搜索', type: 'search', location: 'sidebar', order_num: 0, config: JSON.stringify({}) },
    { id: uuidv4(), name: '最新文章', type: 'recent_posts', location: 'sidebar', order_num: 1, config: JSON.stringify({ count: 5 }) },
    { id: uuidv4(), name: '分类目录', type: 'categories', location: 'sidebar', order_num: 2, config: JSON.stringify({ count: 10 }) },
    { id: uuidv4(), name: '标签云', type: 'tags', location: 'sidebar', order_num: 3, config: JSON.stringify({ count: 20 }) }
  ];

  initWidgets.forEach(widget => {
    db.run(
      `INSERT INTO widgets (id, name, type, location, order_num, config) VALUES (?, ?, ?, ?, ?, ?)`,
      [widget.id, widget.name, widget.type, widget.location, widget.order_num, widget.config]
    );
  });

  const initMedia = [
    { id: uuidv4(), name: 'sample-image.jpg', url: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800', size: '256 KB', type: 'image/jpeg' }
  ];

  initMedia.forEach(item => {
    db.run(
      `INSERT INTO media (id, name, url, size, type) VALUES (?, ?, ?, ?, ?)`,
      [item.id, item.name, item.url, item.size, item.type]
    );
  });

  const initComment = {
    id: uuidv4(),
    post_id: initPost.id,
    author: '张三',
    email: 'zhangsan@example.com',
    content: '这是一篇非常好的文章，学到了很多！',
    status: 'approved'
  };

  db.run(
    `INSERT INTO comments (id, post_id, author, email, content, status) VALUES (?, ?, ?, ?, ?, ?)`,
    [initComment.id, initComment.post_id, initComment.author, initComment.email, initComment.content, initComment.status]
  );

  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);

  console.log('Initial data inserted successfully');
}

// 同步小睡。Node 主线程允许 Atomics.wait（浏览器里不允许），
// 用来给重试之间留出一点间隔，避免忙等到处占用 CPU。
function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function saveDatabase() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  // 原来是直接 writeFileSync 覆盖原文件：一旦进程在写入中途退出，数据库就废了。
  // 改为「先写临时文件，再原子替换」，任何时刻磁盘上至少有一份完整可用的库。
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, buffer);

  // Windows 上 rename 覆盖已存在的文件时，如果有别的进程正打开着目标文件
  // （文件监视、索引、杀软扫描都可能），会抛 EPERM 而不是等待。
  // 保存失败意味着这次修改只留在内存里，所以重试几次、再退回直接覆盖写。
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      fs.renameSync(tmpPath, DB_PATH);
      return;
    } catch (error) {
      if (error.code !== 'EPERM' && error.code !== 'EACCES' && error.code !== 'EBUSY') {
        throw error;
      }
      sleepSync(30 * (attempt + 1));
    }
  }

  console.warn('数据库临时文件替换失败，退回直接覆盖写入');
  fs.writeFileSync(DB_PATH, buffer);
  try {
    fs.unlinkSync(tmpPath);
  } catch {
    // 临时文件清不掉不影响正确性，下次写入会覆盖它
  }
}

// ------------------------------------------------------------------ 迁移
//
// 背景：schema 曾经在 init-db.js 与 db.js 里各写一份，而且只在「库文件不存在」时
// 执行建表。结果是已经存在的 happyhome.db 永远拿不到后来新增的列 —— posts.publish_date
// 就是这样丢失的，前端的「定时发布」写不进任何数据，从头到尾都是空转。
//
// 这里用 SQLite 内建的 PRAGMA user_version 做一个最小可用的迁移器：
// 每个迁移只做一件幂等的事（加列 / 加索引），执行后推进版本号。
// 只允许「可逆性最好」的操作：ADD COLUMN 与 CREATE INDEX，不重建表。

function columnExists(database, table, column) {
  const rows = database.exec(`PRAGMA table_info(${table})`);
  if (!rows.length) return false;
  const nameIndex = rows[0].columns.indexOf('name');
  return rows[0].values.some((row) => row[nameIndex] === column);
}

function getUserVersion(database) {
  const result = database.exec('PRAGMA user_version');
  return result.length ? result[0].values[0][0] : 0;
}

const MIGRATIONS = [
  {
    id: 1,
    name: 'posts 增加 publish_date 列（定时发布所需）',
    up(database) {
      if (!columnExists(database, 'posts', 'publish_date')) {
        database.run('ALTER TABLE posts ADD COLUMN publish_date TEXT');
      }
    },
  },
  {
    id: 2,
    name: '常用查询索引',
    up(database) {
      database.run('CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status)');
      database.run('CREATE INDEX IF NOT EXISTS idx_posts_publish_date ON posts(publish_date)');
      database.run('CREATE INDEX IF NOT EXISTS idx_comments_post_status ON comments(post_id, status)');
      database.run('CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read)');
    },
  },
  {
    id: 3,
    name: 'registrationEnabled 修正为开启（该键此前从未被读取）',
    up(database) {
      // 这个键从建库起就存在，种子值是 'false'，但代码从未读过它 ——
      // 也就是说注册一直是开放的。现在要把它真正接进注册接口，
      // 若放着 'false' 不管，接线那一刻起注册会突然被禁掉，
      // 而用户从未做过「关闭注册」这个决定。改成 'true' 才与既有行为一致。
      database.run(
        "UPDATE settings SET value = 'true' WHERE key = 'registrationEnabled' AND value = 'false'"
      );
    },
  },
  {
    id: 4,
    name: 'publish_date 统一为 UTC ISO（修掉定时发布提前 8 小时触发）',
    up(database) {
      // 前端提交的是没有时区的墙上时间（2026-09-23T10:00），而 SQLite 的
      // datetime() 把它当 UTC 解析、datetime('now') 也是 UTC —— 于是
      // Asia/Shanghai 下定时发布提前 8 小时触发。这里把历史值按站点时区
      // 换算成 UTC，之后写入路径也统一用 UTC，读的时候不必再做时区运算。
      let timeZone = 'Asia/Shanghai';
      const settingsRows = database.exec("SELECT value FROM settings WHERE key = 'timezone'");
      if (settingsRows.length && settingsRows[0].values.length) {
        const stored = settingsRows[0].values[0][0];
        try {
          timeZone = JSON.parse(stored);
        } catch {
          timeZone = stored;
        }
      }

      const result = database.exec(
        'SELECT id, publish_date FROM posts WHERE publish_date IS NOT NULL'
      );
      if (!result.length) return;

      const idIndex = result[0].columns.indexOf('id');
      const dateIndex = result[0].columns.indexOf('publish_date');

      for (const row of result[0].values) {
        const id = row[idIndex];
        const raw = row[dateIndex];
        const converted = wallTimeToUtc(raw, timeZone);
        // 已经带时区的值（冒烟测试写的 ISO Z 串）会被规整成同一格式，
        // 没有时区的才真正发生偏移
        if (converted && converted !== raw) {
          database.run('UPDATE posts SET publish_date = ? WHERE id = ?', [converted, id]);
        }
      }
    },
  },
  {
    id: 5,
    name: 'api_keys 表（对外开放 API 的密钥）',
    up(database) {
      // 明文不落库：key_hash 是 bcrypt 结果，key_prefix 只存前 8 位用于列表辨认。
      // 明文只在创建响应里返回一次，之后任何地方都取不回来 —— 与密码同一套处理。
      database.run(`CREATE TABLE IF NOT EXISTS api_keys (
        id            TEXT PRIMARY KEY,
        name          TEXT NOT NULL,
        key_hash      TEXT NOT NULL,
        key_prefix    TEXT NOT NULL,
        scopes        TEXT NOT NULL DEFAULT '[]',
        expires_at    TEXT,
        last_used_at  TEXT,
        request_count INTEGER NOT NULL DEFAULT 0,
        created_by    TEXT,
        created_at    TEXT NOT NULL DEFAULT (datetime('now')),
        revoked_at    TEXT
      )`);
      database.run('CREATE INDEX IF NOT EXISTS idx_api_keys_prefix ON api_keys(key_prefix)');
    },
  },
  {
    id: 6,
    name: 'plugins 表（插件安装与启用状态）',
    up(database) {
      // 这张表只记录「装了哪些插件、开没开、各自的配置是什么」，
      // 插件的代码本身随项目打包（内置插件），所以这里没有代码列 ——
      // 允许往库里塞可执行代码是另一套安全模型，见 modules/plugins 的说明。
      //
      // 列名沿用 widgets 的约定：enabled 存 0/1、config 存 JSON 字符串，
      // 这样前端 api 层既有的归一化（布尔转换 + JSON 解析）直接就能用。
      database.run(`CREATE TABLE IF NOT EXISTS plugins (
        id           TEXT PRIMARY KEY,
        name         TEXT NOT NULL,
        version      TEXT NOT NULL,
        source       TEXT NOT NULL DEFAULT 'builtin',
        enabled      INTEGER NOT NULL DEFAULT 0,
        config       TEXT NOT NULL DEFAULT '{}',
        installed_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
      )`);
      database.run('CREATE INDEX IF NOT EXISTS idx_plugins_enabled ON plugins(enabled)');
    },
  },
];

function backupDatabaseFile() {
  if (!fs.existsSync(DB_PATH)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${DB_PATH}.bak-${stamp}`;
  fs.copyFileSync(DB_PATH, backupPath);
  console.log('数据库已备份到', backupPath);
  return backupPath;
}

function runMigrations({ isNewDatabase = false } = {}) {
  if (!db) return;
  const current = getUserVersion(db);
  const pending = MIGRATIONS.filter((m) => m.id > current);
  if (pending.length === 0) return;

  // sql.js 是整库导出后覆盖写盘，迁移中途失败会毁库，所以先备份再动。
  // 全新库没有可丢的数据，跳过备份以免堆一堆无意义的 .bak 文件。
  if (!isNewDatabase) {
    backupDatabaseFile();
  }

  for (const migration of pending) {
    console.log(`应用迁移 ${migration.id}: ${migration.name}`);
    migration.up(db);
    db.run(`PRAGMA user_version = ${migration.id}`);
  }
  saveDatabase();
  console.log(`迁移完成，user_version = ${getUserVersion(db)}`);
}

// settings 读写已抽到 src/db/settings.js，这里注入 db 实例与写盘函数后继续对外暴露
const dbHelpers = createSettings({ getDb: () => db, saveDatabase });

module.exports = {
  initDatabase,
  getDb: () => db,
  getSql: () => SQL,
  dbHelpers,
  saveDatabase,
  runMigrations,
  backupDatabaseFile,
  // 数据库文件路径。插件（如数据库维护）要报告压缩前后的体积，得知道文件在哪，
  // 而 DB_PATH 只在本模块里推导，所以显式导出而不是让调用方自己拼路径。
  dbPath: DB_PATH,
  // 参数化查询助手：从 src/db/repo.js 再导出以兼容旧引用
  execQuery: repo.execQuery,
  getSingle: repo.getSingle,
  bindable: repo.bindable,
  run: repo.run
};
