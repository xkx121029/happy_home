use crate::common::jwt;
use crate::common::permissions::{is_anonymous_allowed, scopes_include};
use crate::common::response::fail;
use crate::db::{exec_sql, get_str, query_one, SqlVal};
use crate::state::AppState;
use axum::extract::{Request, State};
use axum::http::StatusCode;
use axum::middleware::Next;
use axum::response::Response;
use rusqlite::Connection;
use serde_json::{Map, Value};
use std::sync::Arc;

const KEY_PREFIX_MARK: &str = "hhk_";
const TOUCH_INTERVAL_MS: i64 = 60 * 1000;

#[derive(Clone, Debug)]
pub struct AuthUser {
    pub id: String,
    pub username: String,
}

#[derive(Clone, Debug)]
pub enum AuthKind {
    Anonymous,
    Invalid,
    User(AuthUser),
    Key {
        scopes: Vec<String>,
        created_by: Option<String>,
        name: String,
    },
}

#[derive(Clone, Debug)]
pub struct Identity {
    pub auth: AuthKind,
    pub level: Option<&'static str>,
    pub role: Option<String>,
}

impl Identity {
    pub fn new(auth: AuthKind) -> Self {
        Self { auth, level: None, role: None }
    }
    pub fn is_public(&self) -> bool {
        self.level == Some("public")
    }
    pub fn is_admin(&self) -> bool {
        self.role.as_deref() == Some("administrator")
    }
    pub fn user(&self) -> Option<&AuthUser> {
        match &self.auth {
            AuthKind::User(u) => Some(u),
            _ => None,
        }
    }
    pub fn auth_type(&self) -> &'static str {
        match &self.auth {
            AuthKind::Anonymous => "anonymous",
            AuthKind::Invalid => "invalid",
            AuthKind::User(_) => "user",
            AuthKind::Key { .. } => "key",
        }
    }
}

pub struct AccessOptions {
    pub roles: &'static [&'static str],
    pub anonymous: bool,
    pub allow_key: bool,
}

impl AccessOptions {
    pub fn roles(roles: &'static [&'static str]) -> Self {
        Self { roles, anonymous: false, allow_key: true }
    }
    pub fn public(roles: &'static [&'static str]) -> Self {
        Self { roles, anonymous: true, allow_key: true }
    }
}

/// 与 Express 的 requireAccess 行为保持一致。通过时设置 level 与实时 role。
pub fn check_access(
    ident: &mut Identity,
    db: &Connection,
    scope: &str,
    opts: AccessOptions,
) -> Result<(), Response> {
    let anonymous_ok = opts.anonymous && is_anonymous_allowed(scope);
    match &ident.auth {
        AuthKind::Invalid => Err(fail(StatusCode::FORBIDDEN, "无效的令牌")),
        AuthKind::Key { scopes, .. } => {
            if !opts.allow_key {
                return Err(fail(
                    StatusCode::FORBIDDEN,
                    format!("该端点不接受 API 密钥（{}）", scope),
                ));
            }
            if scopes_include(scopes, scope) {
                ident.level = Some("full");
                Ok(())
            } else {
                Err(fail(StatusCode::FORBIDDEN, format!("该密钥没有 {} 权限", scope)))
            }
        }
        AuthKind::User(user) => {
            let row = query_one(db, "SELECT role FROM users WHERE id = ?", &[SqlVal::text(&user.id)])
                .ok()
                .flatten();
            let role = row.as_ref().and_then(|r| get_str(r, "role"));
            if let Some(ref r) = role {
                if opts.roles.contains(&r.as_str()) {
                    ident.level = Some("full");
                    ident.role = Some(r.clone());
                    return Ok(());
                }
            }
            if anonymous_ok {
                ident.level = Some("public");
                return Ok(());
            }
            Err(fail(StatusCode::FORBIDDEN, "权限不足"))
        }
        AuthKind::Anonymous => {
            if anonymous_ok {
                ident.level = Some("public");
                Ok(())
            } else {
                Err(fail(StatusCode::UNAUTHORIZED, "未授权访问"))
            }
        }
    }
}

pub fn sign_jwt(payload: &Map<String, Value>, expires_in: Option<&str>, config: &crate::config::Config) -> String {
    jwt::sign(payload, expires_in, &config.jwt_secret)
}

fn verify_jwt(token: &str, secret: &str) -> Option<AuthUser> {
    let claims = jwt::verify(token, secret)?;
    Some(AuthUser {
        id: get_str(&claims, "id").unwrap_or_default(),
        username: get_str(&claims, "username").unwrap_or_default(),
    })
}

fn extract_raw_key(headers: &axum::http::HeaderMap) -> Option<String> {
    if let Some(v) = headers.get("x-api-key").and_then(|v| v.to_str().ok()) {
        if !v.trim().is_empty() {
            return Some(v.trim().to_string());
        }
    }
    let token = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.split_whitespace().nth(1));
    token
        .filter(|t| t.starts_with(KEY_PREFIX_MARK))
        .map(|t| t.trim().to_string())
}

fn touch_key(state: &AppState, key_id: &str) {
    let now = chrono::Utc::now().timestamp_millis();
    {
        let mut touched = state.touched_keys.lock().unwrap();
        if let Some(last) = touched.get(key_id) {
            if now - *last < TOUCH_INTERVAL_MS {
                return;
            }
        }
        touched.insert(key_id.to_string(), now);
    }
    let db = state.db.lock().unwrap();
    if let Err(e) = exec_sql(
        &db,
        "UPDATE api_keys SET last_used_at = datetime('now'), request_count = request_count + 1 WHERE id = ?",
        &[SqlVal::text(key_id)],
    ) {
        eprintln!("更新密钥使用统计失败: {}", e);
    }
}

pub async fn authenticate(
    State(state): State<Arc<AppState>>,
    mut req: Request,
    next: Next,
) -> Response {
    let headers = req.headers().clone();
    let identity = if let Some(raw_key) = extract_raw_key(&headers) {
        let prefix = raw_key.split('_').nth(1).unwrap_or("").to_string();
        if prefix.is_empty() {
            Identity::new(AuthKind::Invalid)
        } else {
            // 1) 只在短锁内查出候选密钥行；绝不握着全局 DB 锁做 bcrypt 校验。
            //    原实现在锁内跑约 200ms 的 bcrypt，导致所有 API 密钥请求串行且拖垮全库读。
            let candidate = {
                let db = state.db.lock().unwrap();
                query_one(
                    &db,
                    "SELECT * FROM api_keys WHERE key_prefix = ? AND revoked_at IS NULL LIMIT 1",
                    &[SqlVal::text(&prefix)],
                )
                .ok()
                .flatten()
            };
            // 2) bcrypt 放到阻塞线程池并行计算，不占用 Tokio 异步执行线程。
            let row = match candidate {
                Some(c) => {
                    let hash = get_str(&c, "key_hash").unwrap_or_default();
                    if verify_password_async(raw_key, hash).await {
                        Some(c)
                    } else {
                        None
                    }
                }
                None => None,
            };
            match row {
                None => Identity::new(AuthKind::Invalid),
                Some(row) => {
                    let expires = get_str(&row, "expires_at").unwrap_or_default();
                    let expired = !expires.is_empty()
                        && crate::common::datetime::parse_js_date(&expires)
                            .map(|dt| dt.timestamp_millis() < chrono::Utc::now().timestamp_millis())
                            .unwrap_or(false);
                    if expired {
                        Identity::new(AuthKind::Invalid)
                    } else {
                        let scopes: Vec<String> = get_str(&row, "scopes")
                            .and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok())
                            .unwrap_or_default();
                        let key_id = get_str(&row, "id").unwrap_or_default();
                        let created_by = get_str(&row, "created_by");
                        let name = get_str(&row, "name").unwrap_or_default();
                        touch_key(&state, &key_id);
                        Identity::new(AuthKind::Key { scopes, created_by, name })
                    }
                }
            }
        }
    } else {
        let token = headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.split_whitespace().nth(1));
        match token {
            None => Identity::new(AuthKind::Anonymous),
            Some(token) => match verify_jwt(token, &state.config.jwt_secret) {
                Some(user) => Identity::new(AuthKind::User(user)),
                None => Identity::new(AuthKind::Invalid),
            },
        }
    };

    req.extensions_mut().insert(identity);
    next.run(req).await
}

fn hash_password(password: &str) -> String {
    bcrypt::hash(password, 10).unwrap_or_default()
}

fn verify_password(plain: &str, hashed: &str) -> bool {
    bcrypt::verify(plain, hashed).unwrap_or(false)
}

/// 在 tokio 阻塞线程池中执行 bcrypt，避免阻塞异步 reactor 与全局 DB 锁。
pub async fn hash_password_async(password: String) -> String {
    tokio::task::spawn_blocking(move || hash_password(&password))
        .await
        .unwrap_or_default()
}

pub async fn verify_password_async(plain: String, hashed: String) -> bool {
    tokio::task::spawn_blocking(move || verify_password(&plain, &hashed))
        .await
        .unwrap_or(false)
}

pub fn is_too_short(password: &str) -> bool {
    password.chars().count() < 6
}

/// 与 Express 的 req.user.username 保持一致（密钥为 `API:<name>`）。
pub fn identity_username(ident: &Identity) -> String {
    match &ident.auth {
        AuthKind::User(u) => u.username.clone(),
        AuthKind::Key { name, .. } => format!("API:{}", name),
        _ => String::new(),
    }
}

pub fn identity_user_id(ident: &Identity) -> Option<String> {
    match &ident.auth {
        AuthKind::User(u) => Some(u.id.clone()),
        AuthKind::Key { created_by, .. } => created_by.clone(),
        _ => None,
    }
}
