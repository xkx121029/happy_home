use crate::common::datetime::wall_time_to_utc;
use base64::Engine;
use rand::RngCore;
use rusqlite::types::{ToSqlOutput, ValueRef};
use rusqlite::{params_from_iter, Connection, OptionalExtension, ToSql};
use serde_json::{Map, Value};
use std::path::Path;

#[derive(Clone, Debug)]
#[allow(dead_code)] // Real/Blob 为 SQLite 值类型的完整映射，保留供后续迁移使用
pub enum SqlVal {
    Null,
    Int(i64),
    Real(f64),
    Text(String),
    Blob(Vec<u8>),
}

impl SqlVal {
    pub fn from_str_opt(v: Option<&str>) -> Self {
        match v {
            Some(s) => SqlVal::Text(s.to_string()),
            None => SqlVal::Null,
        }
    }
    pub fn from_string_opt(v: Option<String>) -> Self {
        match v {
            Some(s) => SqlVal::Text(s),
            None => SqlVal::Null,
        }
    }
    pub fn from_json_opt(v: Option<&Value>) -> Self {
        match v {
            None | Some(Value::Null) => SqlVal::Null,
            Some(Value::String(s)) => SqlVal::Text(s.clone()),
            Some(Value::Bool(b)) => SqlVal::Text(b.to_string()),
            Some(Value::Number(n)) => SqlVal::Text(n.to_string()),
            Some(other) => SqlVal::Text(other.to_string()),
        }
    }
    pub fn text(v: impl Into<String>) -> Self {
        SqlVal::Text(v.into())
    }
    pub fn int(v: i64) -> Self {
        SqlVal::Int(v)
    }
    pub fn bool_int(v: bool) -> Self {
        SqlVal::Int(if v { 1 } else { 0 })
    }
}

impl From<Option<String>> for SqlVal {
    fn from(v: Option<String>) -> Self {
        SqlVal::from_string_opt(v)
    }
}
impl From<Option<&str>> for SqlVal {
    fn from(v: Option<&str>) -> Self {
        SqlVal::from_str_opt(v)
    }
}
impl From<String> for SqlVal {
    fn from(v: String) -> Self {
        SqlVal::Text(v)
    }
}
impl From<&str> for SqlVal {
    fn from(v: &str) -> Self {
        SqlVal::Text(v.to_string())
    }
}
impl From<i64> for SqlVal {
    fn from(v: i64) -> Self {
        SqlVal::Int(v)
    }
}
impl From<Option<i64>> for SqlVal {
    fn from(v: Option<i64>) -> Self {
        match v {
            Some(n) => SqlVal::Int(n),
            None => SqlVal::Null,
        }
    }
}
impl From<bool> for SqlVal {
    fn from(v: bool) -> Self {
        SqlVal::bool_int(v)
    }
}
impl From<&Value> for SqlVal {
    fn from(v: &Value) -> Self {
        SqlVal::from_json_opt(Some(v))
    }
}

impl ToSql for SqlVal {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        match self {
            SqlVal::Null => Ok(ToSqlOutput::Owned(rusqlite::types::Value::Null)),
            SqlVal::Int(v) => Ok(ToSqlOutput::Owned(rusqlite::types::Value::Integer(*v))),
            SqlVal::Real(v) => Ok(ToSqlOutput::Owned(rusqlite::types::Value::Real(*v))),
            SqlVal::Text(v) => Ok(ToSqlOutput::Borrowed(ValueRef::Text(v.as_bytes()))),
            SqlVal::Blob(v) => Ok(ToSqlOutput::Borrowed(ValueRef::Blob(v))),
        }
    }
}

fn value_from_ref(v: ValueRef<'_>) -> Value {
    match v {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(i) => Value::from(i),
        ValueRef::Real(f) => Value::from(f),
        ValueRef::Text(bytes) => Value::String(String::from_utf8_lossy(bytes).to_string()),
        ValueRef::Blob(bytes) => Value::from(base64::engine::general_purpose::STANDARD.encode(bytes)),
    }
}

fn row_to_map(row: &rusqlite::Row<'_>, cols: &[String]) -> Result<Map<String, Value>, rusqlite::Error> {
    let mut map = Map::new();
    for (i, col) in cols.iter().enumerate() {
        map.insert(col.clone(), value_from_ref(row.get_ref(i)?));
    }
    Ok(map)
}

/// 预编译语句统一走连接级缓存（容量在连接初始化时设为 256，rusqlite 默认 16 不够用）。
/// CachedStatement 离开作用域会自动 reset 并归还缓存，不跨请求保留执行状态。
pub fn query_rows(db: &Connection, sql: &str, params: &[SqlVal]) -> Result<Vec<Map<String, Value>>, rusqlite::Error> {
    let mut stmt = db.prepare_cached(sql)?;
    let cols: Vec<String> = stmt.column_names().into_iter().map(|s| s.to_string()).collect();
    let mut rows = stmt.query(params_from_iter(params.iter()))?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        out.push(row_to_map(row, &cols)?);
    }
    Ok(out)
}

/// 只取第一行：原实现调 query_rows 会把满足条件的所有行全部转成 JSON Map 再 remove(0)。
pub fn query_one(db: &Connection, sql: &str, params: &[SqlVal]) -> Result<Option<Map<String, Value>>, rusqlite::Error> {
    let mut stmt = db.prepare_cached(sql)?;
    let cols: Vec<String> = stmt.column_names().into_iter().map(|s| s.to_string()).collect();
    let mut rows = stmt.query(params_from_iter(params.iter()))?;
    match rows.next()? {
        Some(row) => row_to_map(row, &cols).map(Some),
        None => Ok(None),
    }
}

pub fn exec_sql(db: &Connection, sql: &str, params: &[SqlVal]) -> Result<usize, rusqlite::Error> {
    let mut stmt = db.prepare_cached(sql)?;
    stmt.execute(params_from_iter(params.iter()))
}

pub fn get_str(row: &Map<String, Value>, key: &str) -> Option<String> {
    match row.get(key) {
        Some(Value::String(s)) => Some(s.clone()),
        Some(Value::Null) | None => None,
        Some(v) => Some(v.to_string()),
    }
}

pub fn as_i64(v: &Value) -> Option<i64> {
    match v {
        Value::Number(n) => n.as_i64().or_else(|| n.as_f64().map(|f| f as i64)),
        Value::String(s) => s.parse().ok(),
        _ => None,
    }
}

pub fn uuid_v4() -> String {
    let mut b = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    format!(
        "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]
    )
}

fn random_token(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buf);
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(&buf)
}

pub fn get_settings(db: &Connection) -> Map<String, Value> {
    let mut settings = Map::new();
    if let Ok(rows) = query_rows(db, "SELECT key, value FROM settings", &[]) {
        for row in rows {
            let key = row.get("key").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let raw = row.get("value").and_then(|v| v.as_str()).unwrap_or("");
            let parsed: Value = serde_json::from_str(raw).unwrap_or_else(|_| Value::String(raw.to_string()));
            settings.insert(key, parsed);
        }
    }
    settings
}

pub fn settings_bool(settings: &Map<String, Value>, key: &str) -> Option<bool> {
    match settings.get(key) {
        Some(Value::Bool(b)) => Some(*b),
        Some(Value::String(s)) => match s.as_str() {
            "true" => Some(true),
            "false" => Some(false),
            _ => None,
        },
        _ => None,
    }
}

pub fn settings_i64(settings: &Map<String, Value>, key: &str) -> Option<i64> {
    match settings.get(key) {
        Some(Value::Number(n)) => n.as_i64(),
        Some(Value::String(s)) => s.parse().ok(),
        _ => None,
    }
}

pub fn settings_str<'a>(settings: &'a Map<String, Value>, key: &str) -> Option<&'a str> {
    settings.get(key).and_then(|v| v.as_str())
}

/// 单条 UPSERT + 单事务批量写入设置。
/// 原实现每个键先 SELECT 判断存在再 UPDATE 或 INSERT（2N 条 SQL、每条独立提交 fsync、无整体原子性）；
/// 这里保持键值序列化与过滤条件完全一致，把写入收敛到一次事务内的缓存 UPSERT。
pub fn update_settings(db: &Connection, input: &Map<String, Value>) -> Result<(), String> {
    let tx = db.unchecked_transaction().map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare_cached(
                "INSERT INTO settings (key, value) VALUES (?1, ?2) \
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
            )
            .map_err(|e| e.to_string())?;
        for (key, value) in input {
            let str_value = match value {
                Value::String(s) => s.clone(),
                Value::Null => "null".to_string(),
                Value::Bool(b) => b.to_string(),
                Value::Number(n) => n.to_string(),
                other => serde_json::to_string(other).map_err(|e| e.to_string())?,
            };
            if !key.is_empty() && str_value.len() <= 100000 {
                stmt.execute(rusqlite::params![key, str_value])
                    .map_err(|e| e.to_string())?;
            }
        }
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

fn create_tables(db: &Connection) -> Result<(), rusqlite::Error> {
    println!("Creating database tables...");
    db.execute_batch(
        r#"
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
    "#,
    )?;
    println!("Tables created successfully");
    Ok(())
}

fn insert_initial_data(db: &Connection) -> Result<(), String> {
    println!("Inserting initial data...");
    let initial_password = std::env::var("INITIAL_ADMIN_PASSWORD")
        .unwrap_or_else(|_| random_token(18));
    let hash = bcrypt::hash(&initial_password, 10).map_err(|e| e.to_string())?;
    exec_sql(
        db,
        "INSERT INTO users (id, username, email, password, role, status) VALUES (?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(uuid_v4()),
            SqlVal::text("admin"),
            SqlVal::text("xkxxkx12345@hotmail.com"),
            SqlVal::text(hash),
            SqlVal::text("administrator"),
            SqlVal::text("active"),
        ],
    )
    .map_err(|e| e.to_string())?;
    if std::env::var("INITIAL_ADMIN_PASSWORD").is_err() {
        println!("");
        println!("====================================================");
        println!("  已创建初始管理员账号");
        println!("  用户名：admin");
        println!("  初始口令：{}", initial_password);
        println!("  请登录后立即修改，或在 .env 里设置 INITIAL_ADMIN_PASSWORD");
        println!("====================================================");
        println!("");
    }

    for (name, slug, desc) in [
        ("公告", "announcements", "网站公告"),
        ("教程", "tutorials", "使用教程"),
        ("博客", "blog", "博客文章"),
    ] {
        exec_sql(
            db,
            "INSERT INTO categories (id, name, slug, description) VALUES (?, ?, ?, ?)",
            &[
                SqlVal::text(uuid_v4()),
                SqlVal::text(name),
                SqlVal::text(slug),
                SqlVal::text(desc),
            ],
        )
        .map_err(|e| e.to_string())?;
    }
    for (name, slug) in [("欢迎", "welcome"), ("教程", "tutorial"), ("入门", "getting-started")] {
        exec_sql(
            db,
            "INSERT INTO tags (id, name, slug) VALUES (?, ?, ?)",
            &[SqlVal::text(uuid_v4()), SqlVal::text(name), SqlVal::text(slug)],
        )
        .map_err(|e| e.to_string())?;
    }

    let init_post_id = uuid_v4();
    exec_sql(
        db,
        "INSERT INTO posts (id, title, content, excerpt, category, status, author) VALUES (?, ?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(&init_post_id),
            SqlVal::text("欢迎来到 HappyHome"),
            SqlVal::text("<h2>欢迎使用 HappyHome 建站平台！</h2><p>这是一个功能强大、易于使用的建站解决方案。</p><p>在这里，您可以轻松创建和管理您的网站内容。</p>"),
            SqlVal::text("欢迎使用 HappyHome 建站平台！这是一个功能强大、易于使用的建站解决方案。"),
            SqlVal::text("公告"),
            SqlVal::text("published"),
            SqlVal::text("admin"),
        ],
    )
    .map_err(|e| e.to_string())?;

    exec_sql(
        db,
        "INSERT INTO pages (id, title, content, slug, status, author) VALUES (?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(uuid_v4()),
            SqlVal::text("关于我们"),
            SqlVal::text("<h2>关于 HappyHome</h2><p>我们致力于为每个人提供简单易用的建站解决方案。</p>"),
            SqlVal::text("about"),
            SqlVal::text("published"),
            SqlVal::text("admin"),
        ],
    )
    .map_err(|e| e.to_string())?;

    let init_settings = [
        ("siteName", "HappyHome"),
        ("siteDescription", "一个功能强大、易于使用的建站平台"),
        ("siteUrl", "http://localhost:3000"),
        ("adminEmail", "admin@example.com"),
        ("timezone", "Asia/Shanghai"),
        ("language", "zh-CN"),
        ("postsPerPage", "10"),
        ("commentsModeration", "true"),
        ("registrationEnabled", "true"),
        ("enableDarkMode", "false"),
        ("primaryColor", "#3b82f6"),
        ("secondaryColor", "#8b5cf6"),
        ("accentColor", "#ec4899"),
        ("backgroundColor", "#ffffff"),
        ("textColor", "#1f2937"),
        ("fontFamily", "system"),
        ("layout", "wide"),
        // 新库补齐默认键：此前这些键只有在用户保存过设置后才出现，
        // 导致全新库 GET /settings 的形状与有状态基线漂移，且主题等设置无默认值。
        ("customCSS", ""),
        ("customJS", ""),
        ("headCode", ""),
        ("footerCode", ""),
        ("smtpHost", ""),
        ("smtpUser", ""),
        ("smtpPass", ""),
        ("theme", r##"{"presetId":"paper-ochre","neutral":"paper","accent":"#B4552C","radius":"default","font":"system"}"##),
    ];
    for (k, v) in init_settings {
        exec_sql(
            db,
            "INSERT INTO settings (key, value) VALUES (?, ?)",
            &[SqlVal::text(k), SqlVal::text(v)],
        )
        .map_err(|e| e.to_string())?;
    }

    let init_menus = [
        ("头部导航", "header", r#"[{"id":"1","title":"首页","url":"/","target":"_self","type":"custom","enabled":true,"order":1},{"id":"2","title":"文章","url":"/posts","target":"_self","type":"custom","enabled":true,"order":2}]"#),
        ("页脚导航", "footer", r#"[{"id":"3","title":"关于我们","url":"/page/about","target":"_self","type":"page","enabled":true,"order":1}]"#),
    ];
    for (title, loc, items) in init_menus {
        exec_sql(
            db,
            "INSERT INTO menus (id, title, location, items) VALUES (?, ?, ?, ?)",
            &[
                SqlVal::text(uuid_v4()),
                SqlVal::text(title),
                SqlVal::text(loc),
                SqlVal::text(items),
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    let init_widgets = [
        ("搜索", "search", "sidebar", 0, "{}"),
        ("最新文章", "recent_posts", "sidebar", 1, r#"{"count":5}"#),
        ("分类目录", "categories", "sidebar", 2, r#"{"count":10}"#),
        ("标签云", "tags", "sidebar", 3, r#"{"count":20}"#),
    ];
    for (name, wtype, loc, ord, cfg) in init_widgets {
        exec_sql(
            db,
            "INSERT INTO widgets (id, name, type, location, order_num, config) VALUES (?, ?, ?, ?, ?, ?)",
            &[
                SqlVal::text(uuid_v4()),
                SqlVal::text(name),
                SqlVal::text(wtype),
                SqlVal::text(loc),
                SqlVal::int(ord),
                SqlVal::text(cfg),
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    exec_sql(
        db,
        "INSERT INTO media (id, name, url, size, type) VALUES (?, ?, ?, ?, ?)",
        &[
            SqlVal::text(uuid_v4()),
            SqlVal::text("sample-image.jpg"),
            SqlVal::text("https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800"),
            SqlVal::text("256 KB"),
            SqlVal::text("image/jpeg"),
        ],
    )
    .map_err(|e| e.to_string())?;

    exec_sql(
        db,
        "INSERT INTO comments (id, post_id, author, email, content, status) VALUES (?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(uuid_v4()),
            SqlVal::text(&init_post_id),
            SqlVal::text("张三"),
            SqlVal::text("zhangsan@example.com"),
            SqlVal::text("这是一篇非常好的文章，学到了很多！"),
            SqlVal::text("approved"),
        ],
    )
    .map_err(|e| e.to_string())?;

    println!("Initial data inserted successfully");
    Ok(())
}

fn column_exists(db: &Connection, table: &str, column: &str) -> bool {
    let rows = query_rows(db, &format!("PRAGMA table_info({})", table), &[])
        .unwrap_or_default();
    rows.iter().any(|r| get_str(r, "name").as_deref() == Some(column))
}

fn get_user_version(db: &Connection) -> i64 {
    query_rows(db, "PRAGMA user_version", &[])
        .ok()
        .and_then(|r| r.first().and_then(|row| row.values().next()).and_then(as_i64))
        .unwrap_or(0)
}

fn run_migrations(db: &Connection, is_new_database: bool) -> Result<(), String> {
    const LATEST_MIGRATION: i64 = 7;
    let current = get_user_version(db);
    if current >= LATEST_MIGRATION {
        return Ok(());
    }
    if !is_new_database {
        if let Some(path_str) = backup_database_file(db) {
            println!("数据库已备份到 {}", path_str);
        }
    }
    for id in (current + 1)..=LATEST_MIGRATION {
        match id {
            1 => {
                println!("应用迁移 1: posts 增加 publish_date 列（定时发布所需）");
                if !column_exists(db, "posts", "publish_date") {
                    db.execute_batch("ALTER TABLE posts ADD COLUMN publish_date TEXT").map_err(|e| e.to_string())?;
                }
            }
            2 => {
                println!("应用迁移 2: 常用查询索引");
                db.execute_batch(
                    r#"
                    CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status);
                    CREATE INDEX IF NOT EXISTS idx_posts_publish_date ON posts(publish_date);
                    CREATE INDEX IF NOT EXISTS idx_comments_post_status ON comments(post_id, status);
                    CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);
                    "#,
                )
                .map_err(|e| e.to_string())?;
            }
            3 => {
                println!("应用迁移 3: registrationEnabled 修正为开启（该键此前从未被读取）");
                exec_sql(
                    db,
                    "UPDATE settings SET value = 'true' WHERE key = 'registrationEnabled' AND value = 'false'",
                    &[],
                )
                .map_err(|e| e.to_string())?;
            }
            4 => {
                println!("应用迁移 4: publish_date 统一为 UTC ISO（修掉定时发布提前 8 小时触发）");
                let settings = get_settings(db);
                let mut time_zone = "Asia/Shanghai".to_string();
                if let Some(stored) = settings_str(&settings, "timezone") {
                    time_zone = serde_json::from_str::<String>(stored).unwrap_or_else(|_| stored.to_string());
                }
                let rows = query_rows(db, "SELECT id, publish_date FROM posts WHERE publish_date IS NOT NULL", &[])
                    .map_err(|e| e.to_string())?;
                for row in rows {
                    let id = get_str(&row, "id").unwrap_or_default();
                    let raw = get_str(&row, "publish_date").unwrap_or_default();
                    if let Some(converted) = wall_time_to_utc(&raw, &time_zone) {
                        if converted != raw {
                            exec_sql(
                                db,
                                "UPDATE posts SET publish_date = ? WHERE id = ?",
                                &[SqlVal::text(&converted), SqlVal::text(&id)],
                            )
                            .map_err(|e| e.to_string())?;
                        }
                    }
                }
            }
            5 => {
                println!("应用迁移 5: api_keys 表（对外开放 API 的密钥）");
                db.execute_batch(
                    r#"
                    CREATE TABLE IF NOT EXISTS api_keys (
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
                    );
                    CREATE INDEX IF NOT EXISTS idx_api_keys_prefix ON api_keys(key_prefix);
                    "#,
                )
                .map_err(|e| e.to_string())?;
            }
            6 => {
                println!("应用迁移 6: plugins 表（插件安装与启用状态）");
                db.execute_batch(
                    r#"
                    CREATE TABLE IF NOT EXISTS plugins (
                      id           TEXT PRIMARY KEY,
                      name         TEXT NOT NULL,
                      version      TEXT NOT NULL,
                      source       TEXT NOT NULL DEFAULT 'builtin',
                      enabled      INTEGER NOT NULL DEFAULT 0,
                      config       TEXT NOT NULL DEFAULT '{}',
                      installed_at TEXT NOT NULL DEFAULT (datetime('now')),
                      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
                    );
                    CREATE INDEX IF NOT EXISTS idx_plugins_enabled ON plugins(enabled);
                    "#,
                )
                .map_err(|e| e.to_string())?;
            }
            7 => {
                println!("应用迁移 7: 文章分页排序复合索引");
                db.execute_batch(
                    r#"
                    CREATE INDEX IF NOT EXISTS idx_posts_status_created ON posts(status, created_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);
                    "#,
                )
                .map_err(|e| e.to_string())?;
            }
            _ => {}
        }
        db.execute_batch(&format!("PRAGMA user_version = {}", id))
            .map_err(|e| e.to_string())?;
    }
    println!("迁移完成，user_version = {}", get_user_version(db));
    Ok(())
}

pub fn backup_database_file(db: &Connection) -> Option<String> {
    let path_str: String = db
        .query_row("PRAGMA database_list", [], |row| row.get::<_, String>(2))
        .optional()
        .ok()
        .flatten()?;
    let path = Path::new(&path_str);
    if !path.exists() {
        return None;
    }
    let stamp = now_iso().replace([':', '.'], "-");
    let backup = path.with_file_name(format!("{}.bak-{}", path.file_name()?.to_string_lossy(), stamp));
    std::fs::copy(path, &backup).ok()?;
    Some(backup.to_string_lossy().to_string())
}

const PREPARED_STATEMENT_CACHE_CAPACITY: usize = 256;

pub fn init_database(path: &Path) -> Result<Connection, String> {
    let db_exists = path.exists();
    let db = if db_exists {
        let c = Connection::open(path).map_err(|e| e.to_string())?;
        println!("Database loaded from {}", path.display());
        c
    } else {
        let c = Connection::open(path).map_err(|e| e.to_string())?;
        println!("New database created");
        create_tables(&c).map_err(|e| e.to_string())?;
        insert_initial_data(&c)?;
        c
    };
    db.set_prepared_statement_cache_capacity(PREPARED_STATEMENT_CACHE_CAPACITY);
    run_migrations(&db, !db_exists)?;
    Ok(db)
}

pub fn reload_database(path: &Path) -> Result<Connection, String> {
    let db = Connection::open(path).map_err(|e| e.to_string())?;
    db.set_prepared_statement_cache_capacity(PREPARED_STATEMENT_CACHE_CAPACITY);
    run_migrations(&db, false)?;
    Ok(db)
}

pub fn now_iso() -> String {
    now_iso_from_millis(chrono::Utc::now().timestamp_millis())
}

pub fn now_iso_from_millis(ms: i64) -> String {
    match chrono::DateTime::from_timestamp_millis(ms) {
        Some(dt) => dt.to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
        None => String::new(),
    }
}
