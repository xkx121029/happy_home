use crate::db::{exec_sql, get_str, query_rows, SqlVal};
use crate::common::backup_files as bf;
use crate::common::datetime::parse_js_date;
use crate::state::AppState;
use axum::http::HeaderMap;
use rand::Rng;
use regex::Regex;
use rusqlite::Connection;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};
use std::time::Duration;

const CATALOG_JSON: &str = include_str!("../data/catalog.json");

#[derive(Clone, Debug)]
pub struct PluginError {
    pub message: String,
    pub status: u16,
}

impl PluginError {
    pub fn new(message: impl Into<String>, status: u16) -> Self {
        Self { message: message.into(), status }
    }
}

type HookHandler = Arc<dyn Fn(&AppState, &mut Map<String, Value>) -> Result<(), PluginError> + Send + Sync>;

pub struct PluginHooks {
    handlers: Mutex<HashMap<String, Vec<(String, HookHandler)>>>,
}

impl PluginHooks {
    pub fn new() -> Self {
        Self { handlers: Mutex::new(HashMap::new()) }
    }
    pub fn register(&self, plugin_id: &str, hook_name: &str, handler: HookHandler) {
        self.handlers
            .lock()
            .unwrap()
            .entry(hook_name.to_string())
            .or_default()
            .push((plugin_id.to_string(), handler));
    }
    pub fn emit(&self, state: &AppState, hook_name: &str, payload: &mut Map<String, Value>) -> Result<(), PluginError> {
        let list = self.handlers.lock().unwrap().get(hook_name).cloned().unwrap_or_default();
        if list.is_empty() {
            return Ok(());
        }
        let enabled = enabled_plugin_ids(&state.db.lock().unwrap());
        for (plugin_id, handler) in list {
            if enabled.contains(&plugin_id) {
                handler(state, payload)?;
            }
        }
        Ok(())
    }
}

pub fn enabled_plugin_ids(db: &Connection) -> HashSet<String> {
    query_rows(db, "SELECT id FROM plugins WHERE enabled = 1", &[])
        .unwrap_or_default()
        .into_iter()
        .filter_map(|r| get_str(&r, "id"))
        .collect()
}

pub fn is_plugin_enabled(db: &Connection, plugin_id: &str) -> bool {
    query_rows(db, "SELECT enabled FROM plugins WHERE id = ?", &[SqlVal::text(plugin_id)])
        .ok()
        .and_then(|r| r.first().and_then(|row| row.get("enabled").and_then(|v| v.as_i64())))
        == Some(1)
}

#[derive(Clone, Debug)]
struct Challenge {
    answer: i64,
    expires_at_ms: i64,
}

#[derive(Clone, Debug)]
struct RemoteCacheEntry {
    at_ms: i64,
    status: String,
    message: String,
    plugins: Vec<Value>,
}

pub struct PluginRuntime {
    challenges: Mutex<HashMap<String, Challenge>>,
    seen_login_ips: Mutex<HashMap<String, HashSet<String>>>,
    last_scheduled_backup_at: Mutex<i64>,
    remote_cache: Mutex<HashMap<String, RemoteCacheEntry>>,
}

impl PluginRuntime {
    pub fn new() -> Self {
        Self {
            challenges: Mutex::new(HashMap::new()),
            seen_login_ips: Mutex::new(HashMap::new()),
            last_scheduled_backup_at: Mutex::new(chrono::Utc::now().timestamp_millis()),
            remote_cache: Mutex::new(HashMap::new()),
        }
    }
}

fn catalog_data() -> &'static Value {
    static DATA: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    DATA.get_or_init(|| serde_json::from_str(CATALOG_JSON).unwrap())
}

pub fn catalog_categories() -> &'static Value {
    &catalog_data()["categories"]
}

pub fn catalog_plugins() -> &'static Vec<Value> {
    catalog_data()["plugins"].as_array().unwrap()
}

pub fn catalog_by_id(id: &str) -> Option<&'static Value> {
    catalog_plugins().iter().find(|p| p["id"].as_str() == Some(id))
}

pub fn to_catalog_item(plugin: &Value) -> Value {
    json!({
        "id": plugin["id"],
        "name": plugin["name"],
        "version": plugin["version"],
        "category": plugin["category"],
        "author": plugin["author"],
        "icon": plugin["icon"],
        "surfaces": plugin["surfaces"],
        "server": plugin["server"],
        "recommended": plugin["recommended"],
        "description": plugin["description"],
        "detail": plugin["detail"],
        "tags": plugin.get("tags").cloned().unwrap_or(json!([])),
        "settings": plugin.get("settings").cloned().unwrap_or(json!([])),
        "actions": plugin.get("actions").cloned().unwrap_or(json!([])),
        "source": "builtin",
    })
}

pub fn read_config(db: &Connection, plugin_id: &str) -> Map<String, Value> {
    let row = match query_rows(db, "SELECT config FROM plugins WHERE id = ?", &[SqlVal::text(plugin_id)]) {
        Ok(mut r) if !r.is_empty() => r.remove(0),
        _ => return Map::new(),
    };
    let raw = get_str(&row, "config").unwrap_or_else(|| "{}".to_string());
    serde_json::from_str::<Map<String, Value>>(&raw).unwrap_or_default()
}

pub fn read_config_with_defaults(db: &Connection, plugin_id: &str) -> Map<String, Value> {
    let meta = catalog_by_id(plugin_id);
    let config = read_config(db, plugin_id);
    let mut out = Map::new();
    if let Some(fields) = meta.and_then(|m| m.get("settings")).and_then(|v| v.as_array()) {
        for field in fields {
            let key = field["key"].as_str().unwrap_or("");
            let default = field.get("defaultValue").cloned().unwrap_or(Value::Null);
            out.insert(key.to_string(), config.get(key).cloned().unwrap_or(default));
        }
    }
    for (k, v) in config {
        out.insert(k, v);
    }
    out
}

pub fn sanitize_config(meta: Option<&Value>, input: &Value) -> Map<String, Value> {
    let mut out = Map::new();
    let Some(obj) = input.as_object() else { return out };
    let fields = meta.and_then(|m| m.get("settings")).and_then(|v| v.as_array());
    let Some(fields) = fields else { return out };
    for field in fields {
        let key = field["key"].as_str().unwrap_or("");
        let Some(raw) = obj.get(key) else { continue };
        let ftype = field["type"].as_str().unwrap_or("");
        match ftype {
            "number" => {
                let num = match raw {
                    Value::Number(n) => n.as_f64(),
                    Value::String(s) => s.parse::<f64>().ok(),
                    _ => None,
                };
                if let Some(num) = num {
                    let min = field.get("min").and_then(|v| v.as_f64()).unwrap_or(f64::NEG_INFINITY);
                    let max = field.get("max").and_then(|v| v.as_f64()).unwrap_or(f64::INFINITY);
                    let clamped = num.min(max).max(min);
                    out.insert(key.to_string(), json!(clamped));
                }
            }
            "toggle" => {
                let b = match raw {
                    Value::Bool(b) => *b,
                    Value::String(s) => s == "true",
                    Value::Number(n) => n.as_i64() == Some(1),
                    _ => false,
                };
                out.insert(key.to_string(), json!(b));
            }
            "select" => {
                let allowed: Vec<&str> = field.get("options")
                    .and_then(|v| v.as_array())
                    .map(|arr| arr.iter().filter_map(|o| o["value"].as_str()).collect())
                    .unwrap_or_default();
                let s = match raw {
                    Value::String(s) => s.clone(),
                    other => other.to_string(),
                };
                if allowed.contains(&s.as_str()) {
                    out.insert(key.to_string(), json!(s));
                }
            }
            _ => {
                let s = match raw {
                    Value::String(s) => s.clone(),
                    other => other.to_string(),
                };
                let chars: String = s.chars().take(2000).collect();
                out.insert(key.to_string(), json!(chars));
            }
        }
    }
    out
}

fn config_num(cfg: &Map<String, Value>, key: &str, default: f64) -> f64 {
    match cfg.get(key) {
        Some(Value::Number(n)) => n.as_f64().unwrap_or(default),
        Some(Value::String(s)) => s.parse().unwrap_or(default),
        _ => default,
    }
}

fn config_toggle(cfg: &Map<String, Value>, key: &str, default: bool) -> bool {
    match cfg.get(key) {
        Some(Value::Bool(b)) => *b,
        Some(Value::String(s)) => s == "true",
        Some(Value::Number(n)) => n.as_i64() != Some(0),
        _ => default,
    }
}

fn config_str<'a>(cfg: &'a Map<String, Value>, key: &str) -> &'a str {
    cfg.get(key).and_then(|v| v.as_str()).unwrap_or("")
}

// ------------------------------------------------------------------ 评论验证码
fn sweep_challenges(runtime: &PluginRuntime, now: i64) {
    runtime.challenges.lock().unwrap().retain(|_, item| item.expires_at_ms > now);
}

fn build_question(difficulty: &str) -> (String, i64) {
    let mut rng = rand::thread_rng();
    let mut rand_range = |min: i64, max: i64| rng.gen_range(min..=max);
    if difficulty == "multiply" {
        let a = rand_range(2, 9);
        let b = rand_range(2, 9);
        (format!("{} × {} = ?", a, b), a * b)
    } else if difficulty == "subtract" {
        let a = rand_range(20, 99);
        let b = rand_range(10, a);
        (format!("{} − {} = ?", a, b), a - b)
    } else {
        let a = rand_range(10, 49);
        let b = rand_range(10, 49);
        (format!("{} + {} = ?", a, b), a + b)
    }
}

pub fn issue_challenge(state: &AppState) -> Value {
    let db = state.db.lock().unwrap();
    let cfg = read_config_with_defaults(&db, "comment-captcha");
    drop(db);
    let ttl_minutes = config_num(&cfg, "ttl", 5.0).min(30.0).max(1.0) as i64;
    let (question, answer) = build_question(config_str(&cfg, "difficulty"));
    let now = chrono::Utc::now().timestamp_millis();
    sweep_challenges(&state.runtime, now);
    let token = crate::db::uuid_v4();
    state.runtime.challenges.lock().unwrap().insert(
        token.clone(),
        Challenge { answer, expires_at_ms: now + ttl_minutes * 60 * 1000 },
    );
    json!({ "token": token, "question": question, "expiresIn": ttl_minutes * 60 })
}

fn verify_challenge(state: &AppState, payload: &mut Map<String, Value>) -> Result<(), PluginError> {
    let token = payload.get("captchaToken").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let raw = payload.get("captchaAnswer").and_then(|v| match v {
        Value::String(s) => Some(s.clone()),
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    }).unwrap_or_default();
    if token.is_empty() {
        return Err(PluginError::new("请先完成验证码", 400));
    }
    let now = chrono::Utc::now().timestamp_millis();
    sweep_challenges(&state.runtime, now);
    let item = state.runtime.challenges.lock().unwrap().remove(&token);
    let Some(item) = item else {
        return Err(PluginError::new("验证码已失效，请重新获取", 400));
    };
    if raw.trim().is_empty() {
        return Err(PluginError::new("请填写验证码答案", 400));
    }
    let parsed = raw.trim().parse::<f64>().ok();
    if parsed != Some(item.answer as f64) {
        return Err(PluginError::new("验证码答案不正确，请重新作答", 400));
    }
    Ok(())
}

// ------------------------------------------------------------ 评论关键词过滤
fn normalize_for_match(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        let code = ch as u32;
        if (0xFF01..=0xFF5E).contains(&code) {
            out.push(char::from_u32(code - 0xFEE0).unwrap_or(ch));
        } else {
            out.push(ch);
        }
    }
    out.to_lowercase().chars().filter(|c| !c.is_whitespace()).collect()
}

fn run_spam_words_check(state: &AppState, payload: &mut Map<String, Value>) -> Result<(), PluginError> {
    let db = state.db.lock().unwrap();
    let cfg = read_config_with_defaults(&db, "comment-spam-words");
    drop(db);
    let words: Vec<&str> = config_str(&cfg, "words")
        .split('\n')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .collect();
    if words.is_empty() {
        return Ok(());
    }
    let author = if config_toggle(&cfg, "checkAuthor", true) {
        payload.get("author").and_then(|v| v.as_str()).unwrap_or("")
    } else {
        ""
    };
    let content = payload.get("content").and_then(|v| v.as_str()).unwrap_or("");
    let haystack = normalize_for_match(&format!("{}\n{}", content, author));
    let hit = words.iter().find(|w| haystack.contains(&normalize_for_match(w)));
    if let Some(_) = hit {
        if config_str(&cfg, "mode") == "reject" {
            return Err(PluginError::new("评论包含被屏蔽的内容，请修改后再提交", 400));
        }
        payload.insert("status".to_string(), json!("pending"));
    }
    Ok(())
}

// ------------------------------------------------------------ 自动关闭旧评论
fn run_comment_auto_close(state: &AppState, payload: &mut Map<String, Value>) -> Result<(), PluginError> {
    let db = state.db.lock().unwrap();
    let cfg = read_config_with_defaults(&db, "comment-auto-close");
    let raw_days = config_num(&cfg, "days", f64::NAN);
    let days = if raw_days.is_finite() { raw_days.min(3650.0).max(0.0) } else { 365.0 };
    let post_id = payload.get("postId").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if post_id.is_empty() {
        return Ok(());
    }
    let row = query_rows(&db, "SELECT created_at FROM posts WHERE id = ?", &[SqlVal::text(&post_id)])
        .ok().and_then(|mut r| if r.is_empty() { None } else { Some(r.remove(0)) });
    drop(db);
    let Some(row) = row else { return Ok(()) };
    let Some(created) = get_str(&row, "created_at") else { return Ok(()) };
    let Some(created_ts) = parse_js_date(&format!("{}Z", created.replace(' ', "T"))) else { return Ok(()) };
    let age_days = (chrono::Utc::now().timestamp_millis() - created_ts.timestamp_millis()) as f64 / 86400000.0;
    if age_days > days {
        let days_str = if days.fract() == 0.0 { format!("{}", days as i64) } else { format!("{}", days) };
        return Err(PluginError::new(format!("该文章发表已超过 {} 天，评论已关闭", days_str), 403));
    }
    Ok(())
}

// -------------------------------------------------------------- 登录提醒
fn run_login_alert(state: &AppState, payload: &mut Map<String, Value>) -> Result<(), PluginError> {
    let db = state.db.lock().unwrap();
    let cfg = read_config_with_defaults(&db, "login-alert");
    let ip = payload.get("ip").and_then(|v| v.as_str()).unwrap_or("unknown").to_string();
    let user = payload.get("user").and_then(|v| v.as_object());
    let scope = if !config_toggle(&cfg, "trackByUser", true) {
        "all".to_string()
    } else {
        user.and_then(|u| get_str(u, "id"))
            .or_else(|| user.and_then(|u| get_str(u, "username")))
            .unwrap_or_else(|| "unknown".to_string())
    };
    let mut seen_map = state.runtime.seen_login_ips.lock().unwrap();
    let seen = seen_map.entry(scope).or_default();
    let is_new = !seen.contains(&ip);
    seen.insert(ip.clone());
    drop(seen_map);
    if !is_new {
        return Ok(());
    }
    let user_id = user.and_then(|u| get_str(u, "id")).unwrap_or_default();
    let username = user.and_then(|u| get_str(u, "username")).unwrap_or_else(|| "未知".to_string());
    let _ = exec_sql(
        &db,
        "INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(crate::db::uuid_v4()),
            if user_id.is_empty() { SqlVal::Null } else { SqlVal::text(&user_id) },
            SqlVal::text("warning"),
            SqlVal::text("新的登录来源"),
            SqlVal::text(format!("账号「{}」从 {} 登录成功。如果不是你本人，请立即修改密码。", username, ip)),
            SqlVal::text("/admin/settings"),
        ],
    );
    Ok(())
}

// ------------------------------------------------------------ 密码强度要求
fn run_password_policy(state: &AppState, payload: &mut Map<String, Value>) -> Result<(), PluginError> {
    let db = state.db.lock().unwrap();
    let cfg = read_config_with_defaults(&db, "password-policy");
    drop(db);
    let password = payload.get("password").and_then(|v| v.as_str()).unwrap_or("");
    let username = payload.get("username").and_then(|v| v.as_str()).unwrap_or("");
    if password.is_empty() {
        return Ok(());
    }
    let min_raw = config_num(&cfg, "minLength", 10.0);
    let min_length = if min_raw == 0.0 { 10.0 } else { min_raw.min(64.0).max(6.0) } as usize;
    if password.chars().count() < min_length {
        return Err(PluginError::new(format!("密码长度至少 {} 位", min_length), 400));
    }
    if config_toggle(&cfg, "requireMixed", true) {
        let has_alpha = password.chars().any(|c| c.is_ascii_alphabetic());
        let has_digit = password.chars().any(|c| c.is_ascii_digit());
        if !(has_alpha && has_digit) {
            return Err(PluginError::new("密码需要同时包含字母和数字", 400));
        }
    }
    if config_toggle(&cfg, "forbidUsername", true) && !username.is_empty()
        && password.to_lowercase().contains(&username.to_lowercase())
    {
        return Err(PluginError::new("密码不能包含用户名", 400));
    }
    Ok(())
}

pub fn install_hooks(state: &AppState) {
    state.hooks.register("comment-captcha", "comment.beforeCreate", Arc::new(verify_challenge));
    state.hooks.register("comment-spam-words", "comment.beforeCreate", Arc::new(run_spam_words_check));
    state.hooks.register("comment-auto-close", "comment.beforeCreate", Arc::new(run_comment_auto_close));
    state.hooks.register("login-alert", "auth.loginSucceeded", Arc::new(run_login_alert));
    state.hooks.register("password-policy", "user.beforeSave", Arc::new(run_password_policy));
}

// ---------------------------------------------------------------- 插件动作
fn file_size_bytes(path: &std::path::Path) -> u64 {
    std::fs::metadata(path).map(|m| m.len()).unwrap_or(0)
}

fn run_vacuum(state: &AppState) -> Result<Value, String> {
    let before = file_size_bytes(&state.config.db_path);
    let backup_path = {
        let db = state.db.lock().unwrap();
        crate::db::backup_database_file(&db)
    };
    let db = state.db.lock().unwrap();
    db.execute_batch("VACUUM").map_err(|e| e.to_string())?;
    drop(db);
    let after = file_size_bytes(&state.config.db_path);
    Ok(json!({
        "beforeBytes": before,
        "afterBytes": after,
        "freedBytes": before.saturating_sub(after),
        "backup": backup_path.and_then(|p| std::path::Path::new(&p).file_name().map(|s| s.to_string_lossy().to_string())),
    }))
}

fn export_content(state: &AppState) -> Result<Value, String> {
    let db = state.db.lock().unwrap();
    let cfg = read_config_with_defaults(&db, "content-export");
    let include_drafts = config_toggle(&cfg, "includeDrafts", false);
    let all = |table: &str| query_rows(&db, &format!("SELECT * FROM {}", table), &[]).unwrap_or_default();
    let posts: Vec<Value> = all("posts").into_iter()
        .filter(|r| include_drafts || get_str(r, "status").as_deref() == Some("published"))
        .map(Value::Object).collect();
    let pages: Vec<Value> = all("pages").into_iter()
        .filter(|r| include_drafts || get_str(r, "status").as_deref() == Some("published"))
        .map(Value::Object).collect();
    let content = json!({
        "exportedAt": crate::db::now_iso(),
        "includesDrafts": include_drafts,
        "note": "内容快照：不含用户、评论与站点设置（其中含 SMTP 凭据）。完整备份请用系统 → 备份。",
        "posts": posts,
        "pages": pages,
        "categories": all("categories").into_iter().map(Value::Object).collect::<Vec<_>>(),
        "tags": all("tags").into_iter().map(Value::Object).collect::<Vec<_>>(),
        "post_tags": all("post_tags").into_iter().map(Value::Object).collect::<Vec<_>>(),
        "post_categories": all("post_categories").into_iter().map(Value::Object).collect::<Vec<_>>(),
        "menus": all("menus").into_iter().map(Value::Object).collect::<Vec<_>>(),
        "widgets": all("widgets").into_iter().map(Value::Object).collect::<Vec<_>>(),
    });
    let date = chrono::Utc::now().format("%Y-%m-%d").to_string();
    Ok(json!({
        "filename": format!("happyhome-content-{}.json", date),
        "count": posts.len() + pages.len(),
        "content": serde_json::to_string_pretty(&content).map_err(|e| e.to_string())?,
    }))
}

fn collect_pattern(re: &Regex, html: &str) -> Vec<String> {
    re.captures_iter(html).map(|c| c[1].to_string()).collect()
}

fn attr_value(tag: &str, name: &str) -> String {
    let pattern = format!(r#"{}\s*=\s*["']([^"']*)["']"#, name);
    Regex::new(&pattern).ok()
        .and_then(|re| re.captures(tag).map(|c| c[1].to_string()))
        .unwrap_or_default()
}

fn run_integrity_check(state: &AppState) -> Result<Value, String> {
    let db = state.db.lock().unwrap();
    let cfg = read_config_with_defaults(&db, "content-integrity-check");
    let include_drafts = config_toggle(&cfg, "includeDrafts", true);
    let link_re = Regex::new(r#"(?i)<a\b[^>]*href=["']([^"']+)["'][^>]*>"#).unwrap();
    let img_re = Regex::new(r"(?i)<img\b[^>]*>").unwrap();

    let posts: Vec<Map<String, Value>> = query_rows(&db, "SELECT id, title, content, category, status FROM posts", &[])
        .unwrap_or_default().into_iter()
        .filter(|p| include_drafts || get_str(p, "status").as_deref() == Some("published"))
        .collect();
    let pages: Vec<Map<String, Value>> = query_rows(&db, "SELECT id, title, slug, content, status FROM pages", &[])
        .unwrap_or_default().into_iter()
        .filter(|p| include_drafts || get_str(p, "status").as_deref() == Some("published"))
        .collect();
    let media = query_rows(&db, "SELECT id, name, url FROM media", &[]).unwrap_or_default();
    let post_ids: HashSet<String> = query_rows(&db, "SELECT id FROM posts", &[]).unwrap_or_default()
        .into_iter().filter_map(|r| get_str(&r, "id")).collect();
    let page_slugs: HashSet<String> = query_rows(&db, "SELECT slug FROM pages", &[]).unwrap_or_default()
        .into_iter().filter_map(|r| get_str(&r, "slug")).collect();

    let mut documents: Vec<(&str, String, String, &Map<String, Value>)> = Vec::new();
    for p in &posts {
        documents.push(("文章", get_str(p, "title").unwrap_or_default(), get_str(p, "content").unwrap_or_default(), p));
    }
    for p in &pages {
        documents.push(("页面", get_str(p, "title").unwrap_or_default(), get_str(p, "content").unwrap_or_default(), p));
    }

    let mut broken_links: Vec<(String, String)> = Vec::new();
    let mut missing_alt: Vec<(String, String)> = Vec::new();
    let mut no_category: Vec<(String, String)> = Vec::new();
    let mut referenced_urls: HashSet<String> = HashSet::new();

    for (kind, title, content, row) in documents {
        for href in collect_pattern(&link_re, &content) {
            if let Some(rest) = href.strip_prefix("/posts/") {
                let id = rest.split(['?', '#']).next().unwrap_or("");
                if !id.is_empty() && !post_ids.contains(id) {
                    broken_links.push((title.clone(), format!("{}（文章不存在）", href)));
                }
            } else if let Some(rest) = href.strip_prefix("/page/") {
                let slug = rest.split(['?', '#']).next().unwrap_or("");
                if !slug.is_empty() && !page_slugs.contains(slug) {
                    broken_links.push((title.clone(), format!("{}（页面不存在）", href)));
                }
            }
        }
        for tag in img_re.find_iter(&content).map(|m| m.as_str()) {
            let src = attr_value(tag, "src");
            let alt = attr_value(tag, "alt");
            if !src.is_empty() { referenced_urls.insert(src.clone()); }
            if alt.trim().is_empty() {
                missing_alt.push((title.clone(), if src.is_empty() { "（没有 src）".to_string() } else { src }));
            }
        }
        if kind == "文章" && get_str(row, "category").unwrap_or_default().trim().is_empty() {
            no_category.push((title.clone(), "没有分类".to_string()));
        }
    }
    let orphan_media: Vec<(String, String)> = media.iter()
        .filter(|m| {
            let url = get_str(m, "url").unwrap_or_default();
            !url.is_empty() && !referenced_urls.contains(&url)
        })
        .map(|m| (get_str(m, "name").or_else(|| get_str(m, "url")).unwrap_or_default(), get_str(m, "url").unwrap_or_default()))
        .collect();

    let sections = [
        ("brokenLinks", "失效的内部链接", broken_links),
        ("noCategory", "没有分类的文章", no_category),
        ("missingAlt", "没有 alt 的图片", missing_alt),
        ("orphanMedia", "没有被引用的媒体", orphan_media),
    ];
    let total: usize = sections.iter().map(|(_, _, items)| items.len()).sum();
    let mut lines = vec![
        format!("扫描范围：文章 {} 篇{}、页面 {} 个、媒体 {} 个",
            posts.len(),
            if include_drafts { "（含草稿）" } else { "（仅已发布）" },
            pages.len(), media.len()),
        "链接只校验 /posts/<id> 与 /page/<slug> 两种站内形式，其他站内路径无法判断是否存在。".to_string(),
        String::new(),
    ];
    if total == 0 {
        lines.push("没有发现问题。".to_string());
    } else {
        for (_, label, items) in &sections {
            lines.push(format!("【{}】{} 处", label, items.len()));
            if items.is_empty() {
                lines.push("  （无）".to_string());
            } else {
                for (title, detail) in items.iter().take(50) {
                    lines.push(format!("  · 《{}》 {}", title, detail));
                }
                if items.len() > 50 {
                    lines.push(format!("  …还有 {} 处未列出", items.len() - 50));
                }
            }
            lines.push(String::new());
        }
    }
    let counts = json!({
        "brokenLinks": sections[0].2.len(),
        "noCategory": sections[1].2.len(),
        "missingAlt": sections[2].2.len(),
        "orphanMedia": sections[3].2.len(),
    });
    Ok(json!({
        "total": total,
        "counts": counts,
        "report": lines.join("\n"),
        "message": if total == 0 { "没有发现问题".to_string() } else { format!("发现 {} 处问题", total) },
    }))
}

fn do_scheduled_backup(state: &AppState, keep: i64) -> Result<Value, String> {
    let backup = bf::create_backup(&state.config, "auto")?;
    let removed = bf::prune_backups(&state.config, keep.max(1) as usize);
    let message = if removed > 0 {
        format!("已创建备份 {}，清理 {} 份旧备份", backup["name"], removed)
    } else {
        format!("已创建备份 {}", backup["name"])
    };
    let mut out = backup.as_object().cloned().unwrap_or_default();
    out.insert("removed".to_string(), json!(removed));
    out.insert("message".to_string(), json!(message));
    Ok(Value::Object(out))
}

pub fn run_scheduled_backup_now(state: &AppState) -> Result<Value, String> {
    let db = state.db.lock().unwrap();
    let cfg = read_config_with_defaults(&db, "scheduled-backup");
    drop(db);
    let keep = config_num(&cfg, "keep", 7.0).min(60.0).max(1.0) as i64;
    let result = do_scheduled_backup(state, keep);
    *state.runtime.last_scheduled_backup_at.lock().unwrap() = chrono::Utc::now().timestamp_millis();
    result
}

pub fn run_scheduled_backup(state: &AppState) -> Option<Value> {
    if !is_plugin_enabled(&state.db.lock().unwrap(), "scheduled-backup") {
        return None;
    }
    let db = state.db.lock().unwrap();
    let cfg = read_config_with_defaults(&db, "scheduled-backup");
    drop(db);
    let interval_hours = config_num(&cfg, "intervalHours", 24.0).min(720.0).max(1.0) as i64;
    let keep = config_num(&cfg, "keep", 7.0).min(60.0).max(1.0) as i64;
    let now = chrono::Utc::now().timestamp_millis();
    let mut last = state.runtime.last_scheduled_backup_at.lock().unwrap();
    if now - *last < interval_hours * 60 * 60 * 1000 {
        return None;
    }
    *last = now;
    drop(last);
    match do_scheduled_backup(state, keep) {
        Ok(v) => Some(v),
        Err(e) => {
            eprintln!("插件定时任务失败（scheduled-backup）: {}", e);
            None
        }
    }
}

pub fn run_action(state: &AppState, plugin_id: &str, action_id: &str) -> Result<Value, String> {
    match (plugin_id, action_id) {
        ("db-maintenance", "vacuum") => run_vacuum(state),
        ("content-export", "export") => export_content(state),
        ("content-integrity-check", "scan") => run_integrity_check(state),
        ("scheduled-backup", "run") => run_scheduled_backup_now(state),
        _ => Err("该插件没有这个动作".to_string()),
    }
}

pub fn client_ip(headers: &HeaderMap, addr: Option<std::net::SocketAddr>) -> String {
    if let Some(forwarded) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
        if let Some(first) = forwarded.split(',').next() {
            let first = first.trim();
            if !first.is_empty() {
                return first.to_string();
            }
        }
    }
    addr.map(|a| a.ip().to_string()).unwrap_or_else(|| "unknown".to_string())
}

// ---------------------------------------------------------------- 远端市场
pub async fn load_remote_catalog(state: &AppState, url: &str) -> (String, String, Vec<Value>) {
    if url.is_empty() {
        return ("not-configured".to_string(), String::new(), Vec::new());
    }
    let now = chrono::Utc::now().timestamp_millis();
    if let Some(entry) = state.runtime.remote_cache.lock().unwrap().get(url) {
        if now - entry.at_ms < 5 * 60 * 1000 {
            return (entry.status.clone(), entry.message.clone(), entry.plugins.clone());
        }
    }
    let mut status = "failed".to_string();
    let mut message = String::new();
    let mut plugins = Vec::new();
    let url_owned = url.to_string();
    match tokio::task::spawn_blocking(move || crate::common::http_get::http_get_json(&url_owned)).await {
        Ok(Ok((code, payload))) => {
            if !(200..300).contains(&code) {
                message = format!("远端市场源返回 HTTP {}", code);
            } else {
                let list = if let Some(arr) = payload.as_array() {
                    Some(arr)
                } else {
                    payload.get("plugins").and_then(|v| v.as_array())
                };
                match list {
                    Some(arr) => {
                        status = "ok".to_string();
                        plugins = arr.iter().filter_map(normalize_remote_item).collect();
                    }
                    None => message = "远端市场源格式不正确：需要数组或 { plugins: [...] }".to_string(),
                }
            }
        }
        Ok(Err(e)) => {
            message = if e.contains("超时") || e.contains("timeout") {
                "远端市场源响应超时".to_string()
            } else {
                format!("远端市场源不可用：{}", e)
            };
        }
        Err(e) => message = format!("远端市场源不可用：{}", e),
    }
    state.runtime.remote_cache.lock().unwrap().insert(url.to_string(), RemoteCacheEntry {
        at_ms: now,
        status: status.clone(),
        message: message.clone(),
        plugins: plugins.clone(),
    });
    (status, message, plugins)
}

fn normalize_remote_item(item: &Value) -> Option<Value> {
    let obj = item.as_object()?;
    let id = obj.get("id")?.as_str()?.trim();
    if id.is_empty() { return None; }
    let text = |key: &str, max: usize| obj.get(key).and_then(|v| v.as_str()).map(|s| s.chars().take(max).collect::<String>()).unwrap_or_default();
    let category_ids: Vec<&str> = catalog_categories().as_array().unwrap().iter()
        .filter_map(|c| c["id"].as_str()).collect();
    let cat = obj.get("category").and_then(|v| v.as_str()).unwrap_or("");
    let category = if category_ids.contains(&cat) { cat } else { "content" };
    let name = text("name", 80);
    Some(json!({
        "id": text("id", 80),
        "name": if name.is_empty() { text("id", 80) } else { name },
        "version": text("version", 32),
        "description": text("description", 500),
        "author": text("author", 80),
        "category": category,
        "homepage": text("homepage", 300),
    }))
}

pub fn is_newer_version(candidate: &str, current: &str) -> bool {
    let parse = |v: &str| -> Option<Vec<i64>> {
        let parts: Vec<i64> = v.split('.').map(|p| p.trim().parse::<i64>().ok()).collect::<Option<_>>()?;
        if parts.is_empty() { None } else { Some(parts) }
    };
    let (Some(next), Some(now)) = (parse(candidate), parse(current)) else { return false };
    let len = next.len().max(now.len());
    for i in 0..len {
        let a = *next.get(i).unwrap_or(&0);
        let b = *now.get(i).unwrap_or(&0);
        if a != b { return a > b; }
    }
    false
}

// 后台周期清理（限流/验证码）
pub fn start_housekeeping(state: Arc<AppState>) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(60));
        loop {
            interval.tick().await;
            state.rate.sweep();
            let now = chrono::Utc::now().timestamp_millis();
            sweep_challenges(&state.runtime, now);
            state.verification_codes.lock().unwrap().retain(|_, c| c.expires_at_ms > now);
        }
    });
}
