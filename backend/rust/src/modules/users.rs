use crate::db::{exec_sql, get_str, query_one, query_rows, uuid_v4, SqlVal};
use crate::common::auth::{check_access, hash_password_async, is_too_short, AccessOptions, Identity};
use crate::common::permissions::{ROLE_ADMIN_ONLY, ROLE_ANY};
use crate::common::response::{fail, ok, ok_status};
use crate::modules::{plugin_error_response, JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::get;
use axum::Router;
use serde_json::{json, Map};
use std::sync::Arc;

const USER_COLUMNS: &str = "id, username, email, role, status, created_at, updated_at";

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/users", P), get(list_users).post(create_user))
        .route(&format!("{}/users/{{id}}", P), get(get_user).put(update_user).delete(delete_user))
}

async fn list_users(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "users:read", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    let users = query_rows(&db, &format!("SELECT {} FROM users ORDER BY created_at DESC", USER_COLUMNS), &[])
        .unwrap_or_default();
    let count = users.len();
    ok(json!({ "data": users, "count": count }))
}

async fn get_user(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "users:read", AccessOptions::roles(ROLE_ANY)) {
        return resp;
    }
    let Some(requester) = ident.user() else {
        return fail(StatusCode::FORBIDDEN, "权限不足");
    };
    let role = query_one(&db, "SELECT role FROM users WHERE id = ?", &[SqlVal::text(&requester.id)])
        .ok().flatten().and_then(|r| get_str(&r, "role"));
    if requester.id != id && role.as_deref() != Some("administrator") {
        return fail(StatusCode::FORBIDDEN, "权限不足");
    }
    let user = query_one(&db, &format!("SELECT {} FROM users WHERE id = ?", USER_COLUMNS), &[SqlVal::text(&id)])
        .ok().flatten();
    let Some(user) = user else { return fail(StatusCode::NOT_FOUND, "用户不存在"); };
    ok(json!({ "data": user }))
}

async fn create_user(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let (username, email, password) = {
        let db = state.db.lock().unwrap();
        if let Err(resp) = check_access(&mut ident, &db, "users:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
            return resp;
        }
        let username = body.get("username").and_then(|v| v.as_str()).unwrap_or("");
        let email = body.get("email").and_then(|v| v.as_str()).unwrap_or("");
        let password = body.get("password").and_then(|v| v.as_str()).unwrap_or("");
        if username.is_empty() || email.is_empty() || password.is_empty() {
            return fail(StatusCode::BAD_REQUEST, "请填写用户名、邮箱和密码");
        }
        if is_too_short(password) {
            return fail(StatusCode::BAD_REQUEST, "密码长度至少6位");
        }
        (username, email, password)
    };
    let mut hook = Map::new();
    hook.insert("username".to_string(), json!(username));
    hook.insert("password".to_string(), json!(password));
    hook.insert("mode".to_string(), json!("create"));
    if let Err(e) = state.hooks.emit(&state, "user.beforeSave", &mut hook) {
        return plugin_error_response(e);
    }
    {
        let db = state.db.lock().unwrap();
        if query_one(&db, "SELECT id FROM users WHERE username = ? OR email = ?",
            &[SqlVal::text(username), SqlVal::text(email)]).ok().flatten().is_some()
        {
            return fail(StatusCode::BAD_REQUEST, "用户名或邮箱已存在");
        }
    }
    let new_id = uuid_v4();
    let role = body.get("role").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or("author");
    let status = body.get("status").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or("active");
    let hashed = hash_password_async(password.to_string()).await;
    let user = {
        let db = state.db.lock().unwrap();
        let _ = exec_sql(
            &db,
            "INSERT INTO users (id, username, email, password, role, status) VALUES (?, ?, ?, ?, ?, ?)",
            &[
                SqlVal::text(&new_id), SqlVal::text(username), SqlVal::text(email),
                SqlVal::text(&hashed), SqlVal::text(role), SqlVal::text(status),
            ],
        );
        query_one(&db, &format!("SELECT {} FROM users WHERE id = ?", USER_COLUMNS), &[SqlVal::text(&new_id)])
            .ok().flatten()
    };
    ok_status(json!({ "message": "用户创建成功", "data": user }), StatusCode::CREATED)
}

async fn update_user(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
    JsonBody(body): JsonBody,
) -> Response {
    let (user, hook) = {
        let db = state.db.lock().unwrap();
        if let Err(resp) = check_access(&mut ident, &db, "users:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
            return resp;
        }
        let Some(user) = query_one(&db, "SELECT * FROM users WHERE id = ?", &[SqlVal::text(&id)])
            .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "用户不存在"); };
        let password = body.get("password").and_then(|v| v.as_str()).unwrap_or("");
        if !password.is_empty() && is_too_short(password) {
            return fail(StatusCode::BAD_REQUEST, "密码长度至少6位");
        }
        let hook = if !password.is_empty() {
            let mut hook = Map::new();
            let hook_username = body.get("username").and_then(|v| v.as_str()).map(|s| s.to_string())
                .unwrap_or_else(|| get_str(&user, "username").unwrap_or_default());
            hook.insert("username".to_string(), json!(hook_username));
            hook.insert("password".to_string(), json!(password));
            hook.insert("mode".to_string(), json!("update"));
            Some(hook)
        } else {
            None
        };
        (user, hook)
    };
    if let Some(mut hook) = hook {
        if let Err(e) = state.hooks.emit(&state, "user.beforeSave", &mut hook) {
            return plugin_error_response(e);
        }
    }
    let password = body.get("password").and_then(|v| v.as_str()).unwrap_or("");
    let username = body.get("username").and_then(|v| v.as_str()).filter(|s| !s.is_empty())
        .map(|s| s.to_string()).unwrap_or_else(|| get_str(&user, "username").unwrap_or_default());
    let email = body.get("email").and_then(|v| v.as_str()).filter(|s| !s.is_empty())
        .map(|s| s.to_string()).unwrap_or_else(|| get_str(&user, "email").unwrap_or_default());
    let role = body.get("role").and_then(|v| v.as_str()).filter(|s| !s.is_empty())
        .map(|s| s.to_string()).unwrap_or_else(|| get_str(&user, "role").unwrap_or_default());
    let status = body.get("status").and_then(|v| v.as_str()).filter(|s| !s.is_empty())
        .map(|s| s.to_string()).unwrap_or_else(|| get_str(&user, "status").unwrap_or_default());
    let hashed = if password.is_empty() {
        None
    } else {
        Some(hash_password_async(password.to_string()).await)
    };
    let updated = {
        let db = state.db.lock().unwrap();
        if let Some(hashed) = hashed {
            let _ = exec_sql(
                &db,
                "UPDATE users SET username = ?, email = ?, role = ?, status = ?, password = ?, updated_at = datetime(\"now\") WHERE id = ?",
                &[SqlVal::text(&username), SqlVal::text(&email), SqlVal::text(&role), SqlVal::text(&status),
                    SqlVal::text(&hashed), SqlVal::text(&id)],
            );
        } else {
            let _ = exec_sql(
                &db,
                "UPDATE users SET username = ?, email = ?, role = ?, status = ?, updated_at = datetime(\"now\") WHERE id = ?",
                &[SqlVal::text(&username), SqlVal::text(&email), SqlVal::text(&role), SqlVal::text(&status), SqlVal::text(&id)],
            );
        }
        query_one(&db, &format!("SELECT {} FROM users WHERE id = ?", USER_COLUMNS), &[SqlVal::text(&id)])
            .ok().flatten()
    };
    ok(json!({ "message": "用户更新成功", "data": updated }))
}

async fn delete_user(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "users:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    let Some(user) = query_one(&db, "SELECT * FROM users WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "用户不存在"); };
    if get_str(&user, "role").as_deref() == Some("administrator") {
        return fail(StatusCode::BAD_REQUEST, "不能删除管理员账户");
    }
    let _ = exec_sql(&db, "DELETE FROM users WHERE id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "用户删除成功", "data": user }))
}
