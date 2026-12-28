use crate::db::{exec_sql, get_settings, query_one, query_rows, settings_bool, uuid_v4, SqlVal};
use crate::common::auth::{check_access, AccessOptions, Identity};
use crate::common::permissions::{ROLE_ANY, ROLE_CONTENT};
use crate::common::response::{fail, ok, ok_status};
use crate::modules::{client_ip, plugin_error_response, JsonBody, P};
use crate::state::AppState;
use axum::extract::{ConnectInfo, Extension, Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use axum::routing::{delete, get, put};
use axum::Router;
use regex::Regex;
use serde_json::json;
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/comments", P), get(list_comments).post(create_comment))
        .route(&format!("{}/comments/recent", P), get(recent_comments))
        .route(&format!("{}/comments/{{id}}/status", P), put(update_comment_status))
        .route(&format!("{}/comments/{{id}}", P), delete(delete_comment))
        .route(&format!("{}/posts/{{id}}/comments", P), get(post_comments))
}

async fn create_comment(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    JsonBody(body): JsonBody,
) -> Response {
    let (settings, post_id, parent_id, author, email, content, mut plugin_payload) = {
        let db = state.db.lock().unwrap();
        if let Err(resp) = check_access(&mut ident, &db, "comments:write", AccessOptions::public(ROLE_ANY)) {
            return resp;
        }
        let settings = get_settings(&db);
        if settings_bool(&settings, "enableComments") == Some(false) {
            return fail(StatusCode::FORBIDDEN, "本站已关闭评论");
        }
        let author = body.get("author").and_then(|v| v.as_str()).unwrap_or("");
        let email = body.get("email").and_then(|v| v.as_str()).unwrap_or("");
        let content = body.get("content").and_then(|v| v.as_str()).unwrap_or("");
        if author.is_empty() || email.is_empty() || content.is_empty() {
            return fail(StatusCode::BAD_REQUEST, "请填写昵称、邮箱和评论内容");
        }
        let email_re = Regex::new(r"^[^\s@]+@[^\s@]+\.[^\s@]+$").unwrap();
        if !email_re.is_match(email) {
            return fail(StatusCode::BAD_REQUEST, "邮箱格式不正确");
        }
        if author.chars().count() > 50 {
            return fail(StatusCode::BAD_REQUEST, "昵称不能超过 50 个字符");
        }
        if content.chars().count() > 5000 {
            return fail(StatusCode::BAD_REQUEST, "评论内容不能超过 5000 个字符");
        }

        let rate_keys: Vec<String> = if ident.auth_type() == "user" {
            vec![format!("user:{}", ident.user().map(|u| u.id.as_str()).unwrap_or(""))]
        } else {
            vec![
                format!("ip:{}", client_ip(&headers, Some(addr))),
                format!("email:{}", email.to_lowercase()),
            ]
        };
        for key in &rate_keys {
            if !state.rate.check_comment_rate(key).0 {
                return fail(StatusCode::TOO_MANY_REQUESTS, "提交过于频繁，请稍后再试");
            }
        }

        let post_id = body.get("postId").and_then(|v| v.as_str()).unwrap_or("");
        if post_id.is_empty() {
            return fail(StatusCode::BAD_REQUEST, "缺少文章标识");
        }
        if query_one(&db, "SELECT id FROM posts WHERE id = ?", &[SqlVal::text(post_id)])
            .ok().flatten().is_none()
        {
            return fail(StatusCode::NOT_FOUND, "文章不存在");
        }

        let parent_id = body.get("parentId").and_then(|v| v.as_str()).unwrap_or("");
        let mut plugin_payload = body.as_object().cloned().unwrap_or_default();
        for (k, v) in [
            ("postId", json!(post_id)),
            ("parentId", json!(parent_id)),
            ("author", json!(author)),
            ("email", json!(email)),
            ("content", json!(content)),
        ] {
            plugin_payload.insert(k.to_string(), v);
        }
        (settings, post_id, parent_id, author, email, content, plugin_payload)
    };
    if let Err(e) = state.hooks.emit(&state, "comment.beforeCreate", &mut plugin_payload) {
        return plugin_error_response(e);
    }
    let db = state.db.lock().unwrap();

    let status = plugin_payload.get("status").and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| if settings_bool(&settings, "commentsModeration") == Some(false) { "approved" } else { "pending" }.to_string());
    let id = uuid_v4();
    let _ = exec_sql(
        &db,
        "INSERT INTO comments (id, post_id, parent_id, author, email, content, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(&id),
            SqlVal::text(post_id),
            SqlVal::from_str_opt(if parent_id.is_empty() { None } else { Some(parent_id) }),
            SqlVal::text(author.trim()),
            SqlVal::text(email.trim()),
            SqlVal::text(content.trim()),
            SqlVal::text(&status),
        ],
    );
    let _ = exec_sql(
        &db,
        "INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(uuid_v4()),
            SqlVal::Null,
            SqlVal::text("comment"),
            SqlVal::text("新评论"),
            SqlVal::text(if status == "approved" {
                format!("{} 发表了新评论", author)
            } else {
                format!("{} 发表了新评论，待审核", author)
            }),
            SqlVal::text("/admin/comments"),
        ],
    );
    let created = query_one(&db, "SELECT * FROM comments WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten();
    ok_status(
        json!({
            "data": created,
            "message": if status == "approved" { "评论已提交" } else { "评论已提交，审核通过后显示" },
        }),
        StatusCode::CREATED,
    )
}

async fn post_comments(State(state): State<Arc<AppState>>, Path(id): Path<String>) -> Response {
    let db = state.db.lock().unwrap();
    let comments = query_rows(
        &db,
        "SELECT id, post_id, parent_id, author, content, created_at FROM comments WHERE post_id = ? AND status = ? ORDER BY created_at ASC",
        &[SqlVal::text(&id), SqlVal::text("approved")],
    )
    .unwrap_or_default();
    let count = comments.len();
    ok(json!({ "data": comments, "count": count }))
}

async fn recent_comments(
    State(state): State<Arc<AppState>>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let db = state.db.lock().unwrap();
    let limit = q.get("limit").and_then(|s| s.parse::<i64>().ok()).unwrap_or(5).max(1).min(20);
    let comments = query_rows(
        &db,
        "SELECT c.id, c.post_id, c.author, c.content, c.created_at, p.title AS post_title
         FROM comments c
         JOIN posts p ON p.id = c.post_id
         WHERE c.status = 'approved' AND c.parent_id IS NULL AND p.status = 'published'
         ORDER BY c.created_at DESC
         LIMIT ?",
        &[SqlVal::int(limit)],
    )
    .unwrap_or_default();
    let count = comments.len();
    ok(json!({ "data": comments, "count": count }))
}

async fn list_comments(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "comments:read", AccessOptions::roles(ROLE_ANY)) {
        return resp;
    }
    let mut conditions = Vec::new();
    let mut params = Vec::new();
    if let Some(status) = q.get("status") {
        conditions.push("status = ?".to_string());
        params.push(SqlVal::text(status));
    }
    if let Some(post_id) = q.get("postId") {
        conditions.push("post_id = ?".to_string());
        params.push(SqlVal::text(post_id));
    }
    let mut sql = "SELECT * FROM comments".to_string();
    if !conditions.is_empty() {
        sql.push_str(" WHERE ");
        sql.push_str(&conditions.join(" AND "));
    }
    sql.push_str(" ORDER BY created_at DESC");
    let comments = query_rows(&db, &sql, &params).unwrap_or_default();
    let count = comments.len();
    ok(json!({ "data": comments, "count": count }))
}

async fn update_comment_status(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "comments:moderate", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    if query_one(&db, "SELECT * FROM comments WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten().is_none() {
        return fail(StatusCode::NOT_FOUND, "评论不存在");
    }
    let status = body.get("status").and_then(|v| v.as_str()).unwrap_or("");
    let _ = exec_sql(
        &db,
        "UPDATE comments SET status = ?, updated_at = datetime(\"now\") WHERE id = ?",
        &[SqlVal::text(status), SqlVal::text(&id)],
    );
    let updated = query_one(&db, "SELECT * FROM comments WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten();
    ok(json!({ "message": "评论状态更新成功", "data": updated }))
}

async fn delete_comment(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "comments:moderate", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(comment) = query_one(&db, "SELECT * FROM comments WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "评论不存在"); };
    let _ = exec_sql(
        &db,
        "DELETE FROM comments WHERE id = ? OR parent_id = ?",
        &[SqlVal::text(&id), SqlVal::text(&id)],
    );
    ok(json!({ "message": "评论删除成功", "data": comment }))
}
