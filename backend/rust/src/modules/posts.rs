use crate::db::{exec_sql, get_settings, query_one, query_rows, settings_i64, settings_str, uuid_v4, SqlVal};
use crate::common::auth::{check_access, identity_username, AccessOptions, Identity};
use crate::common::datetime::wall_time_to_utc;
use crate::common::permissions::ROLE_CONTENT;
use crate::common::response::{fail, ok, ok_status};
use crate::common::revision::{has_content_change, snapshot_revision};
use crate::modules::{count_of, JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, Query, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::get;
use axum::Router;
use regex::Regex;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::{Arc, OnceLock};

const MAX_PER_PAGE: i64 = 100;
const ALL_POSTS_LIMIT: i64 = 1000;
/// 与 `SELECT *` 的字段顺序一致，仅省略 content 正文列。
const POSTS_LITE_COLUMNS: &str =
    "id, title, excerpt, category, status, author, sticky, created_at, updated_at, publish_date";

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/posts", P), get(list_posts).post(create_post))
        .route(&format!("{}/posts/{{id}}", P), get(get_post).put(update_post).delete(delete_post))
}

fn normalize_publish_date(value: &str, settings: &Map<String, Value>) -> String {
    if value.is_empty() {
        return String::new();
    }
    let tz = settings_str(settings, "timezone").unwrap_or("Asia/Shanghai");
    wall_time_to_utc(value, tz).unwrap_or_else(|| value.to_string())
}

/// 未显式填写摘要时，从 Markdown 原文或旧 HTML 正文生成纯文本摘要。
fn default_excerpt(content: &str) -> String {
    static TAG_RE: OnceLock<Regex> = OnceLock::new();
    static BLOCK_RE: OnceLock<Regex> = OnceLock::new();
    static INLINE_RE: OnceLock<Regex> = OnceLock::new();
    let tag_re = TAG_RE.get_or_init(|| Regex::new(r"<[^>]*>").unwrap());
    let block_re = BLOCK_RE.get_or_init(|| {
        Regex::new(r"(?m)^\s{0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+(?:\[[ xX]\]\s+)?|[-*_]{3,}\s*$)").unwrap()
    });
    let inline_re = INLINE_RE.get_or_init(|| {
        Regex::new(r"!\[([^\]]*)\]\([^)]*\)|\[([^\]]+)\]\([^)]*\)|`([^`]+)`|\*\*|__|\*|_|~~|\|").unwrap()
    });
    let no_tags = tag_re.replace_all(content, "");
    let no_blocks = block_re.replace_all(&no_tags, "");
    let plain = inline_re.replace_all(&no_blocks, |caps: &regex::Captures| {
        caps.get(1)
            .or_else(|| caps.get(2))
            .or_else(|| caps.get(3))
            .map(|m| m.as_str().to_string())
            .unwrap_or_default()
    });
    let normalized: String = plain.split_whitespace().collect::<Vec<_>>().join(" ");
    let chars: String = normalized.chars().take(100).collect();
    format!("{}...", chars)
}

fn refresh_tag_counts(db: &rusqlite::Connection) {
    let _ = exec_sql(db, "UPDATE tags SET count = (SELECT COUNT(*) FROM post_tags WHERE tag_id = tags.id)", &[]);
}

fn attach_post_tags(db: &rusqlite::Connection, rows: &mut [Map<String, Value>]) {
    if rows.is_empty() { return; }
    let ids: Vec<SqlVal> = rows.iter().filter_map(|r| r.get("id").and_then(|v| v.as_str())).map(SqlVal::text).collect();
    if ids.is_empty() { return; }
    let marks = vec!["?"; ids.len()].join(",");
    let sql = format!("SELECT pt.post_id, t.name FROM post_tags pt INNER JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id IN ({marks}) ORDER BY t.name");
    let links = query_rows(db, &sql, &ids).unwrap_or_default();
    let mut by_post: HashMap<String, Vec<Value>> = HashMap::new();
    for link in links {
        if let (Some(pid), Some(name)) = (link.get("post_id").and_then(|v| v.as_str()), link.get("name").and_then(|v| v.as_str())) {
            by_post.entry(pid.to_string()).or_default().push(Value::String(name.to_string()));
        }
    }
    for row in rows.iter_mut() {
        let key = row.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        row.insert("tags".to_string(), Value::Array(by_post.remove(&key).unwrap_or_default()));
    }
}

fn sync_post_tags(db: &rusqlite::Connection, post_id: &str, tags_value: Option<&Value>) {
    let Some(Value::Array(values)) = tags_value else { return; };
    let mut names: Vec<String> = Vec::new();
    for item in values {
        let raw = item.as_str().map(|s| s.to_string()).unwrap_or_else(|| item.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string());
        let name: String = raw.trim().chars().take(40).collect();
        if !name.is_empty() && !names.contains(&name) { names.push(name); }
    }

    let mut tag_ids: Vec<String> = Vec::new();
    for name in names {
        let existing = query_one(db, "SELECT id FROM tags WHERE name = ?", &[SqlVal::text(&name)]).ok().flatten();
        let tag_id = if let Some(row) = existing {
            row.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string()
        } else {
            let re = Regex::new(r"[^a-z0-9\u4e00-\u9fa5]+").unwrap();
            let base: String = re.replace_all(&name.to_lowercase(), "-").trim_matches('-').to_string();
            let base = if base.is_empty() { "tag".to_string() } else { base };
            let mut slug = base.clone();
            if query_one(db, "SELECT id FROM tags WHERE slug = ?", &[SqlVal::text(&slug)]).ok().flatten().is_some() {
                slug = format!("{}-{}", base, &uuid_v4()[..6]);
            }
            let id = uuid_v4();
            let _ = exec_sql(db, "INSERT INTO tags (id, name, slug) VALUES (?, ?, ?)", &[SqlVal::text(&id), SqlVal::text(&name), SqlVal::text(&slug)]);
            id
        };
        let _ = exec_sql(db, "INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)", &[SqlVal::text(post_id), SqlVal::text(&tag_id)]);
        tag_ids.push(tag_id);
    }

    if tag_ids.is_empty() {
        let _ = exec_sql(db, "DELETE FROM post_tags WHERE post_id = ?", &[SqlVal::text(post_id)]);
    } else {
        let marks = vec!["?"; tag_ids.len()].join(",");
        let mut params = vec![SqlVal::text(post_id)];
        params.extend(tag_ids.iter().map(|id| SqlVal::text(id)));
        let _ = exec_sql(db, &format!("DELETE FROM post_tags WHERE post_id = ? AND tag_id NOT IN ({marks})"), &params);
    }
    refresh_tag_counts(db);
}

async fn list_posts(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "posts:read", AccessOptions::public(ROLE_CONTENT)) {
        return resp;
    }
    let is_public = ident.is_public();
    let mut conditions: Vec<String> = Vec::new();
    let mut params: Vec<SqlVal> = Vec::new();

    if is_public {
        conditions.push("status = 'published'".to_string());
    } else if let Some(status) = q.get("status") {
        conditions.push("status = ?".to_string());
        params.push(SqlVal::text(status));
    }
    if let Some(category) = q.get("category") {
        conditions.push("category = ?".to_string());
        params.push(SqlVal::text(category));
    }
    if let Some(search) = q.get("search") {
        conditions.push("(title LIKE ? OR content LIKE ?)".to_string());
        let like = format!("%{}%", search);
        params.push(SqlVal::text(&like));
        params.push(SqlVal::text(&like));
    }
    if let Some(tag) = q.get("tag").filter(|s| !s.is_empty()) {
        conditions.push("EXISTS (SELECT 1 FROM post_tags pt INNER JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = posts.id AND (t.name = ? OR t.slug = ?))".to_string());
        params.push(SqlVal::text(tag));
        params.push(SqlVal::text(tag));
    }
    let where_sql = if conditions.is_empty() { String::new() } else { format!(" WHERE {}", conditions.join(" AND ")) };
    let lite = q.get("lite").map(|s| s.as_str()) == Some("1");
    let columns = if lite { POSTS_LITE_COLUMNS } else { "*" };

    if q.get("all").map(|s| s.as_str()) == Some("1") {
        if is_public {
            return fail(StatusCode::FORBIDDEN, "匿名调用不能使用全量模式");
        }
        params.push(SqlVal::int(ALL_POSTS_LIMIT));
        let mut posts = query_rows(
            &db,
            &format!("SELECT {} FROM posts{} ORDER BY created_at DESC LIMIT ?", columns, where_sql),
            &params,
        )
        .unwrap_or_default();
        attach_post_tags(&db, &mut posts);
        let count = posts.len();
        return ok(json!({ "data": posts, "count": count }));
    }

    let settings = get_settings(&db);
    let page = q.get("page").and_then(|s| s.parse::<i64>().ok()).unwrap_or(1).max(1);
    let default_per = settings_i64(&settings, "postsPerPage").unwrap_or(10);
    let per_page = q.get("perPage").and_then(|s| s.parse::<i64>().ok()).unwrap_or(default_per)
        .max(1).min(MAX_PER_PAGE);

    let total = query_one(&db, &format!("SELECT COUNT(*) AS total FROM posts{}", where_sql), &params)
        .ok().flatten().map(|r| count_of(&r, "total")).unwrap_or(0);
    let mut query_params = params.clone();
    query_params.push(SqlVal::int(per_page));
    query_params.push(SqlVal::int((page - 1) * per_page));
    let mut posts = query_rows(
        &db,
        &format!("SELECT {} FROM posts{} ORDER BY created_at DESC LIMIT ? OFFSET ?", columns, where_sql),
        &query_params,
    )
    .unwrap_or_default();
    attach_post_tags(&db, &mut posts);
    ok(json!({
        "data": posts,
        "count": posts.len(),
        "total": total,
        "page": page,
        "perPage": per_page,
        "totalPages": ((total + per_page - 1) / per_page).max(1),
    }))
}

async fn get_post(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "posts:read", AccessOptions::public(ROLE_CONTENT)) {
        return resp;
    }
    let sql = if ident.is_public() {
        "SELECT * FROM posts WHERE id = ? AND status = 'published'"
    } else {
        "SELECT * FROM posts WHERE id = ?"
    };
    let post = query_one(&db, sql, &[SqlVal::text(&id)]).ok().flatten();
    let Some(post) = post else { return fail(StatusCode::NOT_FOUND, "文章不存在"); };
    let mut rows = vec![post];
    attach_post_tags(&db, &mut rows);
    ok(json!({ "data": rows.into_iter().next() }))
}

async fn create_post(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "posts:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let title = body.get("title").and_then(|v| v.as_str()).unwrap_or("");
    let content = body.get("content").and_then(|v| v.as_str()).unwrap_or("");
    if title.is_empty() || content.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请填写标题和内容");
    }
    let excerpt = body.get("excerpt").and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| default_excerpt(content));
    let category = body.get("category").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or("未分类");
    let status = body.get("status").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or("draft");
    let sticky = body.get("sticky").and_then(|v| v.as_bool()).unwrap_or(false);
    let publish_date = body.get("publishDate").and_then(|v| v.as_str()).unwrap_or("");
    let settings = get_settings(&db);
    let publish_date = normalize_publish_date(publish_date, &settings);
    let new_id = uuid_v4();
    let author = identity_username(&ident);
    let _ = exec_sql(
        &db,
        "INSERT INTO posts (id, title, content, excerpt, category, status, author, sticky, publish_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(&new_id),
            SqlVal::text(title),
            SqlVal::text(content),
            SqlVal::text(&excerpt),
            SqlVal::text(category),
            SqlVal::text(status),
            SqlVal::text(&author),
            SqlVal::int(if sticky { 1 } else { 0 }),
            SqlVal::from_str_opt(if publish_date.is_empty() { None } else { Some(&publish_date) }),
        ],
    );
    sync_post_tags(&db, &new_id, body.get("tags"));
    let post = query_one(&db, "SELECT * FROM posts WHERE id = ?", &[SqlVal::text(&new_id)])
        .ok().flatten();
    ok_status(json!({ "message": "文章创建成功", "data": post }), StatusCode::CREATED)
}

async fn update_post(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    axum::extract::Path(id): axum::extract::Path<String>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "posts:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(post) = query_one(&db, "SELECT * FROM posts WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "文章不存在"); };
    let settings = get_settings(&db);
    if has_content_change(&post, body.as_object().unwrap_or(&Map::new())) {
        snapshot_revision(&db, &post, &settings, &uuid_v4());
    }
    let title = body.get("title");
    let content = body.get("content");
    let excerpt = body.get("excerpt");
    let category = body.get("category");
    let status = body.get("status");
    let sticky = body.get("sticky").map(|v| SqlVal::int(if v.as_bool().unwrap_or(false) { 1 } else { 0 }))
        .unwrap_or(SqlVal::Null);
    let publish_date = body.get("publishDate").and_then(|v| v.as_str()).unwrap_or("");
    let publish_date = if publish_date.is_empty() { SqlVal::Null } else { SqlVal::text(normalize_publish_date(publish_date, &settings)) };
    let _ = exec_sql(
        &db,
        "UPDATE posts SET title = COALESCE(?, title), content = COALESCE(?, content), excerpt = COALESCE(?, excerpt), category = COALESCE(?, category), status = COALESCE(?, status), sticky = COALESCE(?, sticky), publish_date = COALESCE(?, publish_date), updated_at = datetime(\"now\") WHERE id = ?",
        &[
            SqlVal::from_json_opt(title),
            SqlVal::from_json_opt(content),
            SqlVal::from_json_opt(excerpt),
            SqlVal::from_json_opt(category),
            SqlVal::from_json_opt(status),
            sticky,
            publish_date,
            SqlVal::text(&id),
        ],
    );
    if let Some(pd) = body.get("publishDate") {
        if pd.is_null() || pd == "" || pd == false {
            let _ = exec_sql(&db, "UPDATE posts SET publish_date = NULL WHERE id = ?", &[SqlVal::text(&id)]);
        }
    }
    sync_post_tags(&db, &id, body.get("tags"));
    let updated = query_one(&db, "SELECT * FROM posts WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten();
    ok(json!({ "message": "文章更新成功", "data": updated }))
}

async fn delete_post(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "posts:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(post) = query_one(&db, "SELECT * FROM posts WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "文章不存在"); };
    for sql in [
        "DELETE FROM posts WHERE id = ?",
        "DELETE FROM post_tags WHERE post_id = ?",
        "DELETE FROM post_categories WHERE post_id = ?",
        "DELETE FROM comments WHERE post_id = ?",
        "DELETE FROM revisions WHERE post_id = ?",
    ] {
        let _ = exec_sql(&db, sql, &[SqlVal::text(&id)]);
    }
    refresh_tag_counts(&db);
    ok(json!({ "message": "文章删除成功", "data": post }))
}
