use crate::db::{exec_sql, query_one, query_rows, uuid_v4, SqlVal};
use crate::common::auth::{check_access, hash_password_async, AccessOptions, Identity};
use crate::common::permissions::{readonly_scopes, high_risk_scopes, sanitize_scopes, scope_groups, WILDCARD_SCOPE, ROLE_ADMIN_ONLY};
use crate::common::response::{fail, ok, ok_status};
use crate::modules::{JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{delete, get, post};
use axum::Router;
use rand::Rng;
use serde_json::{json, Map, Value};
use std::sync::Arc;

const KEY_COLUMNS: &str = "id, name, key_prefix, scopes, expires_at, last_used_at, request_count, created_by, created_at, revoked_at";
const NAME_MAX_LENGTH: usize = 100;

fn no_key_access() -> AccessOptions {
    AccessOptions { roles: ROLE_ADMIN_ONLY, anonymous: false, allow_key: false }
}

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/api-keys", P), get(list_keys).post(create_key))
        .route(&format!("{}/api-keys/scopes", P), get(scopes_catalog))
        .route(&format!("{}/api-keys/{{id}}/revoke", P), post(revoke_key))
        .route(&format!("{}/api-keys/{{id}}/rotate", P), post(rotate_key))
        .route(&format!("{}/api-keys/{{id}}", P), delete(delete_key))
}

fn generate_key() -> (String, String) {
    let mut rng = rand::thread_rng();
    let hex: &[u8] = b"0123456789abcdef";
    let mut random_hex = |n: usize| -> String {
        (0..n).map(|_| hex[rng.gen_range(0..16)] as char).collect()
    };
    let prefix = random_hex(8);
    let secret = random_hex(32);
    (format!("hhk_{}_{}", prefix, secret), prefix)
}

fn to_public_row(row: Map<String, Value>) -> Map<String, Value> {
    let mut out = row;
    let scopes_raw = out.get("scopes").and_then(|v| v.as_str()).unwrap_or("[]");
    let scopes: Vec<String> = serde_json::from_str(scopes_raw).unwrap_or_default();
    out.insert("scopes".to_string(), Value::Array(scopes.into_iter().map(Value::String).collect()));
    out
}

fn find_key(db: &rusqlite::Connection, id: &str) -> Option<Map<String, Value>> {
    query_one(db, &format!("SELECT {} FROM api_keys WHERE id = ?", KEY_COLUMNS), &[SqlVal::text(id)])
        .ok().flatten().map(to_public_row)
}

/// 与 Node validateInput 一致。
fn validate_input(body: &Value, ident: &Identity) -> Result<(String, Vec<String>, Option<String>), String> {
    let name = body.get("name").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    if name.is_empty() {
        return Err("请填写备注名".to_string());
    }
    if name.chars().count() > NAME_MAX_LENGTH {
        return Err(format!("备注名不能超过 {} 个字符", NAME_MAX_LENGTH));
    }
    let scopes = sanitize_scopes(body.get("scopes"));
    if scopes.is_empty() {
        return Err("请至少选择一项权限".to_string());
    }
    let mut expires_at = None;
    if let Some(raw) = body.get("expiresAt").and_then(|v| v.as_str()) {
        let parsed = crate::common::datetime::parse_js_date(raw)
            .ok_or_else(|| "有效期格式不正确".to_string())?;
        if parsed.timestamp_millis() <= chrono::Utc::now().timestamp_millis() {
            return Err("有效期必须晚于当前时间".to_string());
        }
        expires_at = Some(crate::db::now_iso_from_millis(parsed.timestamp_millis()));
    }
    let _ = ident;
    Ok((name, scopes, expires_at))
}

async fn list_keys(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "apikeys:read", no_key_access()) {
        return resp;
    }
    let keys: Vec<Value> = query_rows(&db, &format!("SELECT {} FROM api_keys ORDER BY created_at DESC", KEY_COLUMNS), &[])
        .unwrap_or_default().into_iter().map(|r| Value::Object(to_public_row(r))).collect();
    let count = keys.len();
    ok(json!({ "data": keys, "count": count }))
}

async fn scopes_catalog(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "apikeys:read", no_key_access()) {
        return resp;
    }
    ok(json!({
        "data": {
            "groups": scope_groups(),
            "defaults": readonly_scopes(),
            "highRisk": high_risk_scopes(),
            "wildcard": WILDCARD_SCOPE,
        }
    }))
}

async fn create_key(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    {
        let db = state.db.lock().unwrap();
        if let Err(resp) = check_access(&mut ident, &db, "apikeys:write", no_key_access()) {
            return resp;
        }
    }
    let (name, scopes, expires_at) = match validate_input(&body, &ident) {
        Ok(v) => v,
        Err(e) => return fail(StatusCode::BAD_REQUEST, e),
    };
    let (plaintext, prefix) = generate_key();
    let id = uuid_v4();
    let created_by = ident.user().map(|u| u.id.clone());
    let hashed = hash_password_async(plaintext.clone()).await;
    let mut data = {
        let db = state.db.lock().unwrap();
        let _ = exec_sql(
            &db,
            "INSERT INTO api_keys (id, name, key_hash, key_prefix, scopes, expires_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
            &[
                SqlVal::text(&id),
                SqlVal::text(&name),
                SqlVal::text(&hashed),
                SqlVal::text(&prefix),
                SqlVal::text(serde_json::to_string(&scopes).unwrap_or_else(|_| "[]".to_string())),
                SqlVal::from_string_opt(expires_at),
                SqlVal::from_string_opt(created_by),
            ],
        );
        find_key(&db, &id).map(Value::Object).unwrap_or(Value::Null)
    };
    if let Some(obj) = data.as_object_mut() {
        obj.insert("key".to_string(), json!(plaintext));
    }
    ok_status(json!({
        "message": "密钥创建成功，请立即保存明文，此后再无法查看",
        "data": data,
    }), StatusCode::CREATED)
}

async fn revoke_key(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "apikeys:write", no_key_access()) {
        return resp;
    }
    let Some(existing) = find_key(&db, &id) else { return fail(StatusCode::NOT_FOUND, "密钥不存在"); };
    if existing.get("revoked_at").and_then(|v| v.as_str()).is_some() {
        return fail(StatusCode::BAD_REQUEST, "该密钥已撤销");
    }
    let _ = exec_sql(&db, "UPDATE api_keys SET revoked_at = datetime('now') WHERE id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "密钥已撤销", "data": find_key(&db, &id) }))
}

async fn rotate_key(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    {
        let db = state.db.lock().unwrap();
        if let Err(resp) = check_access(&mut ident, &db, "apikeys:write", no_key_access()) {
            return resp;
        }
        let Some(existing) = find_key(&db, &id) else { return fail(StatusCode::NOT_FOUND, "密钥不存在"); };
        if existing.get("revoked_at").and_then(|v| v.as_str()).is_some() {
            return fail(StatusCode::BAD_REQUEST, "已撤销的密钥不能轮换");
        }
    }
    let (plaintext, prefix) = generate_key();
    let hashed = hash_password_async(plaintext.clone()).await;
    let mut data = {
        let db = state.db.lock().unwrap();
        let _ = exec_sql(
            &db,
            "UPDATE api_keys SET key_hash = ?, key_prefix = ?, request_count = 0, last_used_at = NULL WHERE id = ?",
            &[SqlVal::text(&hashed), SqlVal::text(&prefix), SqlVal::text(&id)],
        );
        find_key(&db, &id).map(Value::Object).unwrap_or(Value::Null)
    };
    if let Some(obj) = data.as_object_mut() {
        obj.insert("key".to_string(), json!(plaintext));
    }
    ok(json!({
        "message": "密钥已轮换，旧密钥立即失效，请保存新的明文",
        "data": data,
    }))
}

async fn delete_key(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "apikeys:write", no_key_access()) {
        return resp;
    }
    let Some(existing) = find_key(&db, &id) else { return fail(StatusCode::NOT_FOUND, "密钥不存在"); };
    let _ = exec_sql(&db, "DELETE FROM api_keys WHERE id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "密钥已删除", "data": existing }))
}
