use crate::db::{exec_sql, get_settings, get_str, query_one, settings_bool, settings_str, uuid_v4, SqlVal};
use crate::common::auth::{check_access, hash_password_async, is_too_short, sign_jwt, verify_password_async, AccessOptions, Identity};
use crate::common::permissions::ROLE_ANY;
use crate::common::response::{fail, ok};
use crate::modules::{client_ip, plugin_error_response, JsonBody, P};
use crate::state::AppState;
use axum::extract::{ConnectInfo, Extension, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{get, post};
use axum::Router;
use rand::Rng;
use serde_json::{json, Map, Value};
use std::net::SocketAddr;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    let mut r = Router::new()
        .route(&format!("{}/auth/send-register-code", P), post(send_register_code))
        .route(&format!("{}/auth/login", P), post(login))
        .route(&format!("{}/auth/register", P), post(register))
        .route(&format!("{}/auth/verify", P), post(verify))
        .route(&format!("{}/auth/resend-verification", P), post(resend_verification))
        .route(&format!("{}/auth/me", P), get(me));
    // 与 Node 一致：只有 DEV_LOGIN=1 时路由才存在，否则 404
    // 在 main 里按需合并 dev_login_router()
    r = r;
    r
}

pub fn dev_login_router() -> Router<Arc<AppState>> {
    Router::new().route(&format!("{}/auth/dev-login", P), post(dev_login))
}

fn random_code() -> String {
    const CHARS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let mut rng = rand::thread_rng();
    (0..6).map(|_| CHARS[rng.gen_range(0..CHARS.len())] as char).collect()
}

fn expires_in_from_settings(settings: &Map<String, Value>, fallback: &str) -> String {
    settings_str(settings, "sessionTimeout")
        .filter(|s| !s.is_empty())
        .unwrap_or(fallback)
        .to_string()
}

fn user_public(user: &Map<String, Value>, with_timestamps: bool) -> Value {
    let mut out = json!({
        "id": get_str(user, "id").unwrap_or_default(),
        "username": get_str(user, "username").unwrap_or_default(),
        "email": get_str(user, "email").unwrap_or_default(),
        "role": get_str(user, "role").unwrap_or_default(),
        "status": get_str(user, "status").unwrap_or_default(),
    });
    if with_timestamps {
        let obj = out.as_object_mut().unwrap();
        obj.insert("created_at".to_string(), json!(get_str(user, "created_at").unwrap_or_default()));
        obj.insert("updated_at".to_string(), json!(get_str(user, "updated_at").unwrap_or_default()));
    }
    out
}

async fn send_register_code(
    State(state): State<Arc<AppState>>,
    JsonBody(body): JsonBody,
) -> Response {
    let email = body.get("email").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if email.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请提供邮箱地址");
    }
    let code = {
        let db = state.db.lock().unwrap();
        let settings = get_settings(&db);
        if settings_bool(&settings, "registrationEnabled") == Some(false) {
            return fail(StatusCode::FORBIDDEN, "本站当前未开放注册");
        }
        if query_one(&db, "SELECT id FROM users WHERE email = ?", &[SqlVal::text(&email)])
            .ok()
            .flatten()
            .is_some()
        {
            return fail(StatusCode::BAD_REQUEST, "该邮箱已被注册");
        }
        let code = random_code();
        let expires_at = crate::db::now_iso_from_millis(chrono::Utc::now().timestamp_millis() + 10 * 60 * 1000);
        let _ = exec_sql(
            &db,
            "INSERT OR REPLACE INTO register_codes (email, code, expires_at) VALUES (?, ?, ?)",
            &[SqlVal::text(&email), SqlVal::text(&code), SqlVal::text(&expires_at)],
        );
        code
    };
    let mail_result = state.mailer
        .send_verification_email_async(&state.db, email.clone(), "用户".to_string(), code)
        .await;
    let mail_sent = mail_result.get("success").and_then(|v| v.as_bool()).unwrap_or(false);
    if mail_sent {
        println!("注册验证码已发送到 {}", email);
    } else {
        eprintln!("发送验证邮件失败: {:?}", mail_result.get("message"));
    }
    {
        let db = state.db.lock().unwrap();
        let _ = exec_sql(
            &db,
            "INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)",
            &[
                SqlVal::text(uuid_v4()),
                SqlVal::Null,
                SqlVal::text("register_request"),
                SqlVal::text("新用户注册请求"),
                SqlVal::text(format!("用户请求注册，邮箱：{}，邮件发送：{}", email, if mail_sent { "成功" } else { "失败" })),
                SqlVal::text("/admin/users"),
            ],
        );
    }
    if !mail_sent {
        return fail(StatusCode::INTERNAL_SERVER_ERROR, "邮件发送失败，请稍后重试或联系管理员");
    }
    ok(json!({ "message": "验证码已发送到您的邮箱，请在10分钟内完成注册", "email": email }))
}

async fn login(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: axum::http::HeaderMap,
    JsonBody(body): JsonBody,
) -> Response {
    let username = body.get("username").and_then(|v| v.as_str()).unwrap_or("");
    let password = body.get("password").and_then(|v| v.as_str()).unwrap_or("");
    if username.is_empty() || password.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请输入用户名和密码");
    }
    let ip = client_ip(&headers, Some(addr));
    let rate_key = format!("login:{}:{}", ip, username.to_lowercase());
    let (user, settings) = {
        let db = state.db.lock().unwrap();
        let settings = get_settings(&db);
        let login_limit = settings.get("loginLimit").and_then(crate::db::as_i64).unwrap_or(0);
        if !state.rate.check_login_rate(&rate_key, login_limit).0 {
            return fail(StatusCode::TOO_MANY_REQUESTS, "登录尝试过于频繁，请 10 分钟后再试");
        }
        let user = query_one(
            &db,
            "SELECT * FROM users WHERE username = ? OR email = ?",
            &[SqlVal::text(username), SqlVal::text(username)],
        )
        .ok()
        .flatten();
        (user, settings)
    };
    // bcrypt 约 100ms；必须在全局 DB 锁外执行，避免登录负载拖垮所有读接口。
    let Some(user) = user else {
        state.rate.record_login_failure(&rate_key);
        return fail(StatusCode::UNAUTHORIZED, "用户名或密码错误");
    };
    if !verify_password_async(password.to_string(), get_str(&user, "password").unwrap_or_default()).await {
        state.rate.record_login_failure(&rate_key);
        return fail(StatusCode::UNAUTHORIZED, "用户名或密码错误");
    }
    if get_str(&user, "status").as_deref() != Some("active") {
        state.rate.record_login_failure(&rate_key);
        return fail(StatusCode::UNAUTHORIZED, "账户未激活");
    }
    state.rate.clear_login_failures(&rate_key);

    let mut hook_payload = Map::new();
    hook_payload.insert("user".to_string(), Value::Object(user.clone()));
    hook_payload.insert("ip".to_string(), json!(ip));
    if let Err(e) = state.hooks.emit(&state, "auth.loginSucceeded", &mut hook_payload) {
        eprintln!("登录插件钩子执行失败: {}", e.message);
    }

    let mut claims = Map::new();
    claims.insert("id".to_string(), json!(get_str(&user, "id").unwrap_or_default()));
    claims.insert("username".to_string(), json!(get_str(&user, "username").unwrap_or_default()));
    claims.insert("role".to_string(), json!(get_str(&user, "role").unwrap_or_default()));
    let expires = expires_in_from_settings(&settings, &state.config.jwt_expires_in);
    let token = sign_jwt(&claims, Some(&expires), &state.config);
    ok(json!({
        "message": "登录成功",
        "token": token,
        "user": user_public(&user, false),
    }))
}

async fn dev_login(State(state): State<Arc<AppState>>) -> Response {
    let db = state.db.lock().unwrap();
    let rows = crate::db::query_rows(
        &db,
        "SELECT * FROM users WHERE role = 'administrator' AND status = 'active' ORDER BY created_at ASC LIMIT 1",
        &[],
    )
    .unwrap_or_default();
    let Some(user) = rows.into_iter().next() else {
        return fail(StatusCode::NOT_FOUND, "库里还没有可用的管理员账号，请先执行 npm run init-db");
    };
    let settings = get_settings(&db);
    let mut claims = Map::new();
    claims.insert("id".to_string(), json!(get_str(&user, "id").unwrap_or_default()));
    claims.insert("username".to_string(), json!(get_str(&user, "username").unwrap_or_default()));
    claims.insert("role".to_string(), json!(get_str(&user, "role").unwrap_or_default()));
    let expires = expires_in_from_settings(&settings, &state.config.jwt_expires_in);
    let token = sign_jwt(&claims, Some(&expires), &state.config);
    println!("[开发模式] 一键进入后台：{}（该入口由 backend/.env 的 DEV_LOGIN=1 打开）", get_str(&user, "username").unwrap_or_default());
    ok(json!({
        "message": "开发模式免密登录成功",
        "token": token,
        "user": user_public(&user, false),
    }))
}

async fn register(
    State(state): State<Arc<AppState>>,
    JsonBody(body): JsonBody,
) -> Response {
    let username = body.get("username").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let email = body.get("email").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let password = body.get("password").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let code = body.get("code").and_then(|v| v.as_str()).unwrap_or("").to_string();

    let settings = {
        let db = state.db.lock().unwrap();
        get_settings(&db)
    };
    if settings_bool(&settings, "registrationEnabled") == Some(false) {
        return fail(StatusCode::FORBIDDEN, "本站当前未开放注册");
    }
    let require_code = settings_bool(&settings, "emailVerification") != Some(false);
    if username.is_empty() || email.is_empty() || password.is_empty() || (require_code && code.is_empty()) {
        return fail(
            StatusCode::BAD_REQUEST,
            if require_code { "请填写所有字段，包括验证码" } else { "请填写用户名、邮箱和密码" },
        );
    }
    if is_too_short(&password) {
        return fail(StatusCode::BAD_REQUEST, "密码长度至少6位");
    }
    let mut hook_payload = Map::new();
    hook_payload.insert("username".to_string(), json!(username));
    hook_payload.insert("password".to_string(), json!(password));
    hook_payload.insert("mode".to_string(), json!("register"));
    if let Err(e) = state.hooks.emit(&state, "user.beforeSave", &mut hook_payload) {
        return plugin_error_response(e);
    }

    {
        let db = state.db.lock().unwrap();
        if query_one(&db, "SELECT id FROM users WHERE username = ? OR email = ?",
            &[SqlVal::text(&username), SqlVal::text(&email)]).ok().flatten().is_some()
        {
            return fail(StatusCode::BAD_REQUEST, "用户名或邮箱已存在");
        }
        if require_code {
            let row = query_one(&db, "SELECT * FROM register_codes WHERE email = ?", &[SqlVal::text(&email)])
                .ok().flatten();
            let Some(rc) = row else { return fail(StatusCode::BAD_REQUEST, "请先获取验证码"); };
            if get_str(&rc, "code").unwrap_or_default() != code.to_uppercase() {
                return fail(StatusCode::BAD_REQUEST, "验证码错误");
            }
            let expired = parse_expiry(&get_str(&rc, "expires_at").unwrap_or_default())
                .map(|dt| dt < chrono::Utc::now()).unwrap_or(false);
            if expired {
                let _ = exec_sql(&db, "DELETE FROM register_codes WHERE email = ?", &[SqlVal::text(&email)]);
                return fail(StatusCode::BAD_REQUEST, "验证码已过期，请重新获取");
            }
        }
    }
    let new_id = uuid_v4();
    let role = settings_str(&settings, "defaultRole").unwrap_or("author").to_string();
    let hashed = hash_password_async(password).await;
    {
        let db = state.db.lock().unwrap();
        let _ = exec_sql(
            &db,
            "INSERT INTO users (id, username, email, password, role, status) VALUES (?, ?, ?, ?, ?, ?)",
            &[
                SqlVal::text(&new_id),
                SqlVal::text(&username),
                SqlVal::text(&email),
                SqlVal::text(&hashed),
                SqlVal::text(&role),
                SqlVal::text("active"),
            ],
        );
        let _ = exec_sql(&db, "DELETE FROM register_codes WHERE email = ?", &[SqlVal::text(&email)]);
    }
    let mut claims = Map::new();
    claims.insert("id".to_string(), json!(new_id));
    claims.insert("username".to_string(), json!(username));
    claims.insert("role".to_string(), json!(role));
    let expires = expires_in_from_settings(&settings, &state.config.jwt_expires_in);
    let token = sign_jwt(&claims, Some(&expires), &state.config);
    ok(json!({
        "message": "注册成功！",
        "token": token,
        "user": { "id": new_id, "username": username, "email": email, "role": role, "status": "active" },
    }))
}

fn parse_expiry(s: &str) -> Option<chrono::DateTime<chrono::Utc>> {
    crate::common::datetime::parse_js_date(s)
}

async fn verify(State(state): State<Arc<AppState>>, JsonBody(body): JsonBody) -> Response {
    let user_id = body.get("userId").and_then(|v| v.as_str()).unwrap_or("");
    let code = body.get("code").and_then(|v| v.as_str()).unwrap_or("");
    if user_id.is_empty() || code.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请提供用户ID和验证码");
    }
    let db = state.db.lock().unwrap();
    let Some(user) = query_one(&db, "SELECT * FROM users WHERE id = ?", &[SqlVal::text(user_id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "用户不存在"); };
    if get_str(&user, "status").as_deref() == Some("active") {
        return fail(StatusCode::BAD_REQUEST, "用户已验证");
    }
    if get_str(&user, "verification_code").unwrap_or_default() != code.to_uppercase() {
        return fail(StatusCode::BAD_REQUEST, "验证码错误");
    }
    if parse_expiry(&get_str(&user, "verification_expires").unwrap_or_default())
        .map(|d| d < chrono::Utc::now()).unwrap_or(false)
    {
        return fail(StatusCode::BAD_REQUEST, "验证码已过期，请重新获取");
    }
    let _ = exec_sql(
        &db,
        "UPDATE users SET status = ?, verification_code = NULL, verification_expires = NULL WHERE id = ?",
        &[SqlVal::text("active"), SqlVal::text(user_id)],
    );
    let mut claims = Map::new();
    claims.insert("id".to_string(), json!(user_id));
    claims.insert("username".to_string(), json!(get_str(&user, "username").unwrap_or_default()));
    claims.insert("role".to_string(), json!(get_str(&user, "role").unwrap_or_default()));
    let token = sign_jwt(&claims, None, &state.config);
    ok(json!({
        "message": "邮箱验证成功！",
        "token": token,
        "user": { "id": user_id, "username": get_str(&user, "username").unwrap_or_default(),
            "email": get_str(&user, "email").unwrap_or_default(), "role": get_str(&user, "role").unwrap_or_default(), "status": "active" },
    }))
}

async fn resend_verification(State(state): State<Arc<AppState>>, JsonBody(body): JsonBody) -> Response {
    let user_id = body.get("userId").and_then(|v| v.as_str()).unwrap_or("");
    if user_id.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请提供用户ID");
    }
    let (user, code) = {
        let db = state.db.lock().unwrap();
        let Some(user) = query_one(&db, "SELECT * FROM users WHERE id = ?", &[SqlVal::text(user_id)])
            .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "用户不存在"); };
        if get_str(&user, "status").as_deref() == Some("active") {
            return fail(StatusCode::BAD_REQUEST, "用户已验证");
        }
        let code = random_code();
        let expires_at = crate::db::now_iso_from_millis(chrono::Utc::now().timestamp_millis() + 10 * 60 * 1000);
        let _ = exec_sql(
            &db,
            "UPDATE users SET verification_code = ?, verification_expires = ? WHERE id = ?",
            &[SqlVal::text(&code), SqlVal::text(&expires_at), SqlVal::text(user_id)],
        );
        (user, code)
    };
    let result = state.mailer
        .send_verification_email_async(
            &state.db,
            get_str(&user, "email").unwrap_or_default(),
            get_str(&user, "username").unwrap_or_default(),
            code,
        )
        .await;
    if !result.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
        eprintln!("发送验证邮件失败: {:?}", result.get("message"));
    }
    ok(json!({ "message": "验证邮件已重新发送，请查收邮箱" }))
}

async fn me(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(_body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "users:read", AccessOptions::roles(ROLE_ANY)) {
        return resp;
    }
    let Some(user) = ident.user() else {
        return fail(StatusCode::UNAUTHORIZED, "未授权访问");
    };
    let row = query_one(&db, "SELECT * FROM users WHERE id = ?", &[SqlVal::text(&user.id)])
        .ok().flatten();
    let Some(row) = row else { return fail(StatusCode::NOT_FOUND, "用户不存在"); };
    ok(json!({ "user": user_public(&row, true) }))
}
