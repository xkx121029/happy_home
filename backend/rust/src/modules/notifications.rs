use crate::db::{exec_sql, query_one, query_rows, uuid_v4, SqlVal};
use crate::common::auth::{check_access, identity_user_id, AccessOptions, Identity};
use crate::common::permissions::ROLE_ANY;
use crate::common::response::{fail, ok};
use crate::modules::{count_of, JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{delete, get, post, put};
use axum::Router;
use serde_json::{json, Value};
use std::sync::Arc;

fn no_key_access() -> AccessOptions {
    AccessOptions { roles: ROLE_ANY, anonymous: false, allow_key: false }
}

fn with_is_read(mut row: serde_json::Map<String, Value>) -> serde_json::Map<String, Value> {
    let is_read = row.get("is_read").and_then(|v| v.as_i64()) == Some(1);
    row.insert("isRead".to_string(), json!(is_read));
    row
}

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/notifications", P), get(list_notifications))
        .route(&format!("{}/notifications/unread", P), get(unread_notifications))
        .route(&format!("{}/notifications/count", P), get(notification_count))
        .route(&format!("{}/notifications/read-all", P), put(read_all))
        .route(&format!("{}/notifications/clear", P), delete(clear_all))
        .route(&format!("{}/notifications/demo", P), post(create_demo))
        .route(&format!("{}/notifications/{{id}}/read", P), put(mark_read))
        .route(&format!("{}/notifications/{{id}}", P), delete(delete_notification))
}

async fn list_notifications(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "notifications:read", no_key_access()) {
        return resp;
    }
    let uid = identity_user_id(&ident).unwrap_or_default();
    let rows = query_rows(
        &db,
        "SELECT * FROM notifications WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC LIMIT 50",
        &[SqlVal::text(&uid)],
    )
    .unwrap_or_default().into_iter().map(with_is_read).collect::<Vec<_>>();
    let unread = query_one(
        &db,
        "SELECT COUNT(*) as count FROM notifications WHERE (user_id = ? OR user_id IS NULL) AND is_read = 0",
        &[SqlVal::text(&uid)],
    )
    .ok().flatten().map(|r| count_of(&r, "count")).unwrap_or(0);
    ok(json!({ "notifications": rows, "unreadCount": unread }))
}

async fn unread_notifications(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "notifications:read", no_key_access()) {
        return resp;
    }
    let uid = identity_user_id(&ident).unwrap_or_default();
    let rows = query_rows(
        &db,
        "SELECT * FROM notifications WHERE (user_id = ? OR user_id IS NULL) AND is_read = 0 ORDER BY created_at DESC",
        &[SqlVal::text(&uid)],
    )
    .unwrap_or_default().into_iter().map(with_is_read).collect::<Vec<_>>();
    ok(json!({ "notifications": rows }))
}

async fn notification_count(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "notifications:read", no_key_access()) {
        return resp;
    }
    let uid = identity_user_id(&ident).unwrap_or_default();
    let count = query_one(
        &db,
        "SELECT COUNT(*) as count FROM notifications WHERE (user_id = ? OR user_id IS NULL) AND is_read = 0",
        &[SqlVal::text(&uid)],
    )
    .ok().flatten().map(|r| count_of(&r, "count")).unwrap_or(0);
    ok(json!({ "count": count }))
}

async fn mark_read(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "notifications:write", no_key_access()) {
        return resp;
    }
    if exec_sql(&db, "UPDATE notifications SET is_read = 1 WHERE id = ?", &[SqlVal::text(&id)]).is_err() {
        return fail(StatusCode::INTERNAL_SERVER_ERROR, "通知操作失败");
    }
    ok(json!({ "message": "通知已标记为已读" }))
}

async fn read_all(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "notifications:write", no_key_access()) {
        return resp;
    }
    let uid = identity_user_id(&ident).unwrap_or_default();
    if exec_sql(&db, "UPDATE notifications SET is_read = 1 WHERE user_id = ? OR user_id IS NULL", &[SqlVal::text(&uid)]).is_err() {
        return fail(StatusCode::INTERNAL_SERVER_ERROR, "通知操作失败");
    }
    ok(json!({ "message": "所有通知已标记为已读" }))
}

async fn delete_notification(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "notifications:write", no_key_access()) {
        return resp;
    }
    if exec_sql(&db, "DELETE FROM notifications WHERE id = ?", &[SqlVal::text(&id)]).is_err() {
        return fail(StatusCode::INTERNAL_SERVER_ERROR, "通知操作失败");
    }
    ok(json!({ "message": "通知已删除" }))
}

async fn clear_all(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "notifications:write", no_key_access()) {
        return resp;
    }
    if exec_sql(&db, "DELETE FROM notifications", &[]).is_err() {
        return fail(StatusCode::INTERNAL_SERVER_ERROR, "通知操作失败");
    }
    ok(json!({ "message": "所有通知已清空" }))
}

async fn create_demo(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(_body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "notifications:write", no_key_access()) {
        return resp;
    }
    let uid = identity_user_id(&ident).unwrap_or_default();
    let demos = [
        ("success", "系统启动成功", "HappyHome 系统已成功启动并运行"),
        ("post", "新文章发布", "文章《欢迎使用 HappyHome》已发布"),
        ("comment", "新评论", "用户发表了新评论：非常棒的系统！"),
        ("error", "SMTP 配置提醒", "请配置 SMTP 以启用邮件发送功能"),
        ("info", "数据库已更新", "数据库表结构已更新到最新版本"),
    ];
    for (ntype, title, message) in demos {
        let _ = exec_sql(
            &db,
            "INSERT INTO notifications (id, user_id, type, title, message) VALUES (?, ?, ?, ?, ?)",
            &[SqlVal::text(uuid_v4()), SqlVal::text(&uid), SqlVal::text(ntype), SqlVal::text(title), SqlVal::text(message)],
        );
    }
    ok(json!({ "message": "示例通知已创建" }))
}
